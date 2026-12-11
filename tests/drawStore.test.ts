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

    // Select Round 9 (Giải Nhất - Máy giặt - two-stage)
    store.selectRound('round-9-nhat-washer')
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
    store1.selectRound('round-9-nhat-washer')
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

    // Reserve emp-10 for Giải Nhất (Round 9), and assign emp-1 (1 of 3 slots) in Round 1
    const updated = store.rounds.map((r) => {
      if (r.id === 'round-1-kk-glass') return { ...r, presetWinnerIds: ['emp-1'] }
      if (r.id === 'round-9-nhat-washer') return { ...r, presetWinnerIds: ['emp-10'] }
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

    // Spin Round 9 (Giải Nhất): emp-10 MUST be selected via Two-Stage Reveal
    store.selectRound('round-9-nhat-washer')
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
})
