import { beforeEach, describe, expect, it } from 'vitest'
import { createApp } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import piniaPluginPersistedstate from 'pinia-plugin-persistedstate'
import type { Participant } from '~~/shared/types/draw'
import { useDrawStore } from '~/stores/useDrawStore'

function createPersistedTestPinia() {
  const app = createApp({})
  const pinia = createPinia()
  pinia.use(piniaPluginPersistedstate)
  app.use(pinia)
  setActivePinia(pinia)
  return pinia
}

function createSampleRoster(count = 25): Participant[] {
  const depts = ['BLĐ', 'QC', 'Phòng Kinh doanh', 'Kế toán', 'Kỹ thuật']
  return Array.from({ length: count }, (_, idx) => ({
    id: `emp-${idx + 1}`,
    fullName: `Nhân sự ${idx + 1}`,
    department: depts[idx % depts.length]!,
    enabled: true,
  }))
}

describe('useDrawStore stage FSM & rules', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('enforces 1000ms Anti-Panic debounce on Space/Stop and ignores stops during deceleration', () => {
    const store = useDrawStore()
    store.setParticipants(createSampleRoster(20))

    // Round 1 is Batch (3 winners)
    expect(store.startSpin(1_000)).toBe(true)
    expect(store.status).toBe('SPINNING')
    expect(store.activeCandidates).toHaveLength(3)

    // Accidental double-press 450ms later -> MUST be ignored
    expect(store.requestStop(1_450)).toBe(false)
    expect(store.status).toBe('SPINNING')

    // Valid stop at >= 1000ms -> transitions to DECELERATING
    expect(store.requestStop(2_050)).toBe(true)
    expect(store.status).toBe('DECELERATING')

    // Pressing stop again while decelerating -> ignored
    expect(store.requestStop(2_500)).toBe(false)

    store.completeDeceleration()
    expect(store.status).toBe('REVEALED')
  })

  it('permanently excludes confirmed winners from all subsequent rounds', () => {
    const store = useDrawStore()
    store.setParticipants(createSampleRoster(15))

    store.startSpin(1_000)
    const batchWinners = store.activeCandidates.map(p => p.id)
    store.requestStop(2_100)
    store.completeDeceleration()

    const saved = store.confirmCurrentWinners(3_000)
    expect(saved).toHaveLength(3)
    expect(store.status).toBe('IDLE')
    expect(store.eligibleParticipants).toHaveLength(12)

    for (const wonId of batchWinners) {
      expect(store.eligibleParticipants.some(p => p.id === wonId)).toBe(false)
    }
  })

  it('re-draws ONLY the absent card in Batch mode without duplicating active sibling cards, and supports Undo', () => {
    const store = useDrawStore()
    store.setParticipants(createSampleRoster(10))
    // Select Round 3 (4 kettles)
    store.selectRound('round-3-kk-kettle')

    store.startSpin(1_000)
    store.requestStop(2_100)
    store.completeDeceleration()

    const initialFour = [...store.activeCandidates]
    expect(initialFour).toHaveLength(4)
    const absentPerson = initialFour[1]!

    // Mark card index 1 absent -> re-spins only card 1
    expect(store.rejectSingleBatchCard(1, 5_000)).toBe(true)
    expect(store.status).toBe('SPINNING')
    expect(store.redrawingCardIndex).toBe(1)

    // Sibling cards 0, 2, 3 remain untouched
    expect(store.activeCandidates[0]?.id).toBe(initialFour[0]?.id)
    expect(store.activeCandidates[2]?.id).toBe(initialFour[2]?.id)
    expect(store.activeCandidates[3]?.id).toBe(initialFour[3]?.id)

    // Replacement at index 1 is brand new and unique among all 4 active cards
    const replacement = store.activeCandidates[1]!
    expect(replacement.id).not.toBe(absentPerson.id)
    expect(new Set(store.activeCandidates.map(c => c.id)).size).toBe(4)

    // Absent person is logged in history and excluded from eligible pool
    const absentRecord = store.history.find(h => h.participant.id === absentPerson.id)
    expect(absentRecord?.status).toBe('absent')
    expect(store.eligibleParticipants.some(p => p.id === absentPerson.id)).toBe(false)

    // Settle card 1 spin
    store.requestStop(6_200)
    store.completeDeceleration()
    expect(store.status).toBe('REVEALED')
    expect(store.redrawingCardIndex).toBeNull()

    // Undo absent record -> person becomes eligible again for future rounds
    store.undoHistoryRecord(absentRecord!.id)
    expect(store.eligibleParticipants.some(p => p.id === absentPerson.id)).toBe(true)
  })

  it('walks through full Two-Stage Grand Finale lifecycle and supports department eligibility toggle (e.g. BLD)', () => {
    const store = useDrawStore()
    store.setParticipants(createSampleRoster(20))

    // Exclude BLĐ department via 1-click toggle
    store.toggleDepartmentEligibility('BLĐ', false)
    expect(store.eligibleParticipants.every(p => p.department !== 'BLĐ')).toBe(true)

    // Select Round 8 (Giải Nhì - Cây lọc nước - two-stage)
    store.updateRounds(store.rounds.map(r => r.id === 'round-8-nhi-dispenser' ? { ...r, mode: 'two-stage' as const } : r))
    store.selectRound('round-8-nhi-dispenser')
    expect(store.handleSpaceAction(1_000)).toBe('SPINNING')
    expect(store.lockedDepartment).toBeTruthy()
    expect(store.lockedDepartment).not.toBe('BLĐ')

    // Stop Act 1 (Department lock)
    expect(store.handleSpaceAction(2_200)).toBe('DECELERATING')
    store.completeDeceleration()
    expect(store.status).toBe('DEPT_LOCKED')

    // Start Act 2 (Person spin within locked department)
    expect(store.handleSpaceAction(4_000)).toBe('SPINNING_PERSON')
    // Anti-panic check on Act 2
    expect(store.handleSpaceAction(4_500)).toBe('SPINNING_PERSON')
    // Valid stop Act 2
    expect(store.handleSpaceAction(5_200)).toBe('DECELERATING_PERSON')
    store.completeDeceleration()
    expect(store.status).toBe('REVEALED')
    expect(store.activeCandidates[0]?.department).toBe(store.lockedDepartment)
  })

  it('preserves REVEALED winners across localStorage F5 reload, recovers SPINNING_PERSON to DEPT_LOCKED, and clamps round quantity >= 1', () => {
    window.localStorage.clear()
    createPersistedTestPinia()

    const store1 = useDrawStore()
    store1.setParticipants(createSampleRoster(20))
    store1.updateRounds(store1.rounds.map(r => r.id === 'round-8-nhi-dispenser' ? { ...r, mode: 'two-stage' as const } : r))
    store1.selectRound('round-8-nhi-dispenser')
    store1.startSpin(1_000)
    const announcedWinner = store1.activeCandidates[0]!
    const announcedDept = store1.lockedDepartment!
    store1.requestStop(2_200)
    store1.completeDeceleration()
    store1.advanceTwoStageToPersonSpin(3_000)

    // Simulate F5 mid-Act-2 (SPINNING_PERSON) -> must recover to DEPT_LOCKED with same winner & dept
    createPersistedTestPinia()
    const store2 = useDrawStore()
    expect(store2.status).toBe('DEPT_LOCKED')
    expect(store2.lockedDepartment).toBe(announcedDept)
    expect(store2.activeCandidates[0]?.id).toBe(announcedWinner.id)

    // Complete Act 2 to REVEALED, then simulate F5 before pressing Enter -> winner MUST stay REVEALED!
    store2.advanceTwoStageToPersonSpin(4_000)
    store2.requestStop(5_200)
    store2.completeDeceleration()
    expect(store2.status).toBe('REVEALED')

    createPersistedTestPinia()
    const store3 = useDrawStore()
    expect(store3.status).toBe('REVEALED')
    expect(store3.activeCandidates[0]?.id).toBe(announcedWinner.id)

    // Clamp invalid 0 quantity in updateRounds
    store3.updateRounds([{ ...store3.currentRound, quantity: 0 }])
    expect(store3.currentRound.quantity).toBe(1)
  })

  it('keeps locked (enabled: false) users in publicParticipants while strictly excluding them from random selection, and preserves history on re-sync', () => {
    const store = useDrawStore()
    const roster: Participant[] = [
      { id: 'emp-1', fullName: 'Người Bị Khoá 1', department: 'Chất lượng 1', enabled: false },
      { id: 'emp-2', fullName: 'Người Bị Khoá 2', department: 'QC', enabled: false },
      { id: 'emp-3', fullName: 'Người Bị Khoá 3', department: 'Kế toán', enabled: false },
      { id: 'emp-4', fullName: 'Người Bị Khoá 4', department: 'Kho vận', enabled: false },
      { id: 'emp-ok', fullName: 'Người Hợp Lệ Duy Nhất', department: 'Chất lượng 1', enabled: true },
    ]
    store.setParticipants(roster)

    expect(store.publicParticipants).toHaveLength(5)
    expect(store.eligibleParticipants.map(p => p.id)).toEqual(['emp-ok'])

    // Single mode spin across 20 runs -> MUST never pick locked users
    store.selectRound('round-4-ba-hotpot')
    expect(store.startSpin(1_000)).toBe(true)
    expect(store.activeCandidates[0]?.id).toBe('emp-ok')
    store.requestStop(2_200)
    store.completeDeceleration()
    store.confirmCurrentWinners(3_000)

    // After winning, both public and eligible exclude the confirmed winner
    expect(store.publicParticipants).toHaveLength(4)
    expect(store.eligibleParticipants).toHaveLength(0)

    // Re-syncing Google Sheet mid-event preserves won history and keeps winner excluded
    store.setParticipants(roster)
    expect(store.history).toHaveLength(1)
    expect(store.publicParticipants).toHaveLength(4)
    expect(store.eligibleParticipants).toHaveLength(0)
  })

  it('protects preset winners in later rounds from accidental early wins and falls back to random if preset is absent', () => {
    const store = useDrawStore()
    const roster = createSampleRoster(10)
    store.setParticipants(roster)

    // Reserve emp-10 for Giải Nhì (Round 8 - two-stage), and assign emp-1 (1 of 3 slots) in Round 1
    const updated = store.rounds.map((r) => {
      if (r.id === 'round-1-kk-glass') return { ...r, presetWinnerIds: ['emp-1'] }
      if (r.id === 'round-8-nhi-dispenser') return { ...r, presetWinnerIds: ['emp-10'] }
      return r
    })
    store.updateRounds(updated)

    // Spin Round 1 (3 winners): emp-1 MUST be in activeCandidates, emp-10 MUST NOT be picked early
    store.selectRound('round-1-kk-glass')
    expect(store.startSpin(1_000)).toBe(true)
    expect(store.activeCandidates.some(p => p.id === 'emp-1')).toBe(true)
    expect(store.activeCandidates.some(p => p.id === 'emp-10')).toBe(false)
    store.requestStop(2_200)
    store.completeDeceleration()
    store.confirmCurrentWinners(3_000)

    // Spin Round 8 (Giải Nhì): emp-10 MUST be selected via Two-Stage Reveal
    store.updateRounds(store.rounds.map(r => r.id === 'round-8-nhi-dispenser' ? { ...r, mode: 'two-stage' as const } : r))
    store.selectRound('round-8-nhi-dispenser')
    expect(store.startSpin(4_000)).toBe(true)
    expect(store.activeCandidates[0]?.id).toBe('emp-10')
    expect(store.lockedDepartment).toBe(roster[9]!.department)
    store.requestStop(5_200)
    store.completeDeceleration()
    store.advanceTwoStageToPersonSpin(6_000)
    store.requestStop(7_200)
    store.completeDeceleration()

    // Suppose emp-10 is absent! Reject & redraw MUST pick a different random winner
    expect(store.rejectAndRedrawCurrent(8_000)).toBe(true)
    expect(store.activeCandidates[0]?.id).not.toBe('emp-10')
  })

  it('runs Top 5 Finale showdown with preset winner, smart absent replacement inside Top 5, <5 pool fallback, and F5 persistence', () => {
    window.localStorage.clear()
    createPersistedTestPinia()
    const store = useDrawStore()

    const roster = createSampleRoster(12)
    roster[0]!.enabled = false // locked user must NEVER enter Top 5
    roster[1]!.enabled = false
    store.setParticipants(roster)

    // Assign emp-12 as preset winner for Round 9 (which defaults to top5-finale)
    const rounds = store.rounds.map(r =>
      r.id === 'round-9-nhat-washer' ? { ...r, presetWinnerIds: ['emp-12'] } : r,
    )
    store.updateRounds(rounds)
    store.selectRound('round-9-nhat-washer')
    expect(store.currentRound.mode).toBe('top5-finale')

    // Act 1: Spin sphere -> Stop -> TOP5_READY
    expect(store.handleSpaceAction(1_000)).toBe('SPINNING')
    expect(store.top5Finalists).toHaveLength(5)
    expect(store.top5Finalists.some(p => p.id === 'emp-12')).toBe(true)
    expect(store.top5Finalists.every(p => p.enabled)).toBe(true)
    expect(store.activeCandidates[0]?.id).toBe('emp-12')

    expect(store.handleSpaceAction(2_200)).toBe('DECELERATING')
    store.completeDeceleration()
    expect(store.status).toBe('TOP5_READY')

    // Simulate F5 during TOP5_ELIMINATING -> must recover safely to TOP5_READY with exact 5 finalists
    expect(store.handleSpaceAction(3_000)).toBe('TOP5_ELIMINATING')
    createPersistedTestPinia()
    const storeAfterF5 = useDrawStore()
    expect(storeAfterF5.status).toBe('TOP5_READY')
    expect(storeAfterF5.top5Finalists).toHaveLength(5)
    expect(storeAfterF5.activeCandidates[0]?.id).toBe('emp-12')

    // Run elimination to REVEALED
    expect(storeAfterF5.handleSpaceAction(4_000)).toBe('TOP5_ELIMINATING')
    storeAfterF5.completeTop5Elimination()
    expect(storeAfterF5.status).toBe('REVEALED')
    expect(storeAfterF5.activeCandidates[0]?.id).toBe('emp-12')

    // Suppose emp-12 is ABSENT! Pressing R selects a new winner among the 4 remaining finalists without re-spinning sphere
    const initialFinalistIds = new Set(storeAfterF5.top5Finalists.map(p => p.id))
    expect(storeAfterF5.rejectAndRedrawCurrent(5_000)).toBe(true)
    expect(storeAfterF5.status).toBe('TOP5_ELIMINATING')
    expect(storeAfterF5.top5EliminatedIds).toContain('emp-12')
    const backupWinner = storeAfterF5.activeCandidates[0]!
    expect(backupWinner.id).not.toBe('emp-12')
    expect(initialFinalistIds.has(backupWinner.id)).toBe(true)

    storeAfterF5.completeTop5Elimination()
    storeAfterF5.confirmCurrentWinners(6_000)
    expect(storeAfterF5.history.filter(h => h.status === 'won')).toHaveLength(1)

    // Toggle safety switch off -> switches grand prize to two-stage
    storeAfterF5.toggleGrandPrizeTop5Mode(false)
    expect(storeAfterF5.rounds.find(r => r.id === 'round-9-nhat-washer')?.mode).toBe('two-stage')
  })
})
