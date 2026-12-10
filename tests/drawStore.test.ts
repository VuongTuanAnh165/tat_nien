import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { Participant } from '~~/shared/types/draw'
import { useDrawStore } from '~/stores/useDrawStore'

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
})
