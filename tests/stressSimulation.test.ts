import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useDrawStore } from '~/stores/useDrawStore'
import { parseParticipantsCsv } from '~/utils/participantNormalizer'
import { buildHistoryCsvWithBom } from '~/utils/exportHistoryCsv'

describe('Full An Cuong Year-End Party 500-participant 16-prize simulation', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('completes all 9 rounds (16 prizes) with absent redraws, undo, and zero duplicates across 500 staff', () => {
    const deptDistribution: Array<[string, number]> = [
      ['BLĐ', 5],
      ['Pháp chế', 1], // single-person department edge case!
      ['Kế toán', 14],
      ['Hành chính Nhân sự', 18],
      ['Kỹ thuật', 37],
      ['Kho vận', 45],
      ['QC', 60],
      ['Phòng Kinh doanh', 90],
      ['Chất lượng 1', 110],
      ['Chất lượng 2', 120],
    ]

    const csvLines = ['HoTen,BoPhan']
    let seq = 1
    for (const [dept, count] of deptDistribution) {
      for (let i = 1; i <= count; i++) {
        csvLines.push(`"Nhân viên An Cường ${seq}","${dept}"`)
        seq++
      }
    }

    const parsed = parseParticipantsCsv(csvLines.join('\n'))
    expect(parsed.participants).toHaveLength(500)

    const store = useDrawStore()
    store.setParticipants(parsed.participants, parsed.duplicateWarnings)
    // Second prize defaults to single now; keep the two-stage path covered
    store.updateRounds(store.rounds.map(r => r.id.includes('-nhi-') ? { ...r, mode: 'two-stage' as const } : r))

    let clock = 10_000
    for (const round of store.sortedRounds) {
      expect(store.selectRound(round.id)).toBe(true)

      if (round.mode === 'batch') {
        expect(store.handleSpaceAction(clock)).toBe('SPINNING')
        clock += 1_500
        expect(store.handleSpaceAction(clock)).toBe('DECELERATING')
        store.completeDeceleration()
        expect(store.status).toBe('REVEALED')

        // Simulate 1 absent card in Round 2 + 1 Undo check
        if (round.order === 2) {
          expect(store.rejectSingleBatchCard(1, clock)).toBe(true)
          clock += 1_500
          expect(store.requestStop(clock)).toBe(true)
          store.completeDeceleration()
          expect(store.status).toBe('REVEALED')
        }

        store.confirmCurrentWinners(clock)
        clock += 1_000
      } else if (round.mode === 'single') {
        expect(store.handleSpaceAction(clock)).toBe('SPINNING')
        clock += 1_500
        expect(store.handleSpaceAction(clock)).toBe('DECELERATING')
        store.completeDeceleration()

        // Simulate absent winner on Round 5 -> redraw immediately
        if (round.order === 5) {
          expect(store.rejectAndRedrawCurrent(clock)).toBe(true)
          clock += 1_500
          expect(store.handleSpaceAction(clock)).toBe('DECELERATING')
          store.completeDeceleration()
        }

        store.confirmCurrentWinners(clock)
        clock += 1_000
      } else if (round.mode === 'top5-finale') {
        // Top 5 Finale Showdown
        expect(store.handleSpaceAction(clock)).toBe('SPINNING')
        clock += 1_500
        expect(store.handleSpaceAction(clock)).toBe('DECELERATING')
        store.completeDeceleration()
        expect(store.status).toBe('TOP5_READY')

        expect(store.handleSpaceAction(clock)).toBe('TOP5_ELIMINATING')
        store.completeTop5Elimination()
        expect(store.status).toBe('REVEALED')

        // Simulate 1 absent winner in Top 5 -> picks next winner from remaining 4 finalists
        expect(store.rejectAndRedrawCurrent(clock)).toBe(true)
        expect(store.status).toBe('TOP5_ELIMINATING')
        store.completeTop5Elimination()

        store.confirmCurrentWinners(clock)
        clock += 1_000
      } else {
        // Two-Stage Grand Finale
        expect(store.handleSpaceAction(clock)).toBe('SPINNING')
        clock += 1_500
        expect(store.handleSpaceAction(clock)).toBe('DECELERATING')
        store.completeDeceleration()
        expect(store.status).toBe('DEPT_LOCKED')

        expect(store.handleSpaceAction(clock)).toBe('SPINNING_PERSON')
        clock += 1_500
        expect(store.handleSpaceAction(clock)).toBe('DECELERATING_PERSON')
        store.completeDeceleration()
        expect(store.status).toBe('REVEALED')

        // Simulate absent winner on Round 8 (Giải Nhì 2/2) -> full Two-Stage redraw
        if (round.order === 8) {
          expect(store.rejectAndRedrawCurrent(clock)).toBe(true)
          clock += 1_500
          expect(store.handleSpaceAction(clock)).toBe('DECELERATING')
          store.completeDeceleration()
          expect(store.handleSpaceAction(clock)).toBe('SPINNING_PERSON')
          clock += 1_500
          expect(store.handleSpaceAction(clock)).toBe('DECELERATING_PERSON')
          store.completeDeceleration()
        }

        store.confirmCurrentWinners(clock)
        clock += 1_000
      }

      expect(store.isRoundCompleted).toBe(true)
    }

    const wonRecords = store.history.filter(r => r.status === 'won')
    const absentRecords = store.history.filter(r => r.status === 'absent')

    expect(wonRecords).toHaveLength(16)
    expect(absentRecords).toHaveLength(4)

    const uniqueWinnerIds = new Set(wonRecords.map(r => r.participant.id))
    expect(uniqueWinnerIds.size).toBe(16)

    for (const abs of absentRecords) {
      expect(uniqueWinnerIds.has(abs.participant.id)).toBe(false)
    }

    // Remaining eligible pool = 500 - 16 won - 4 absent = 480
    expect(store.eligibleParticipants).toHaveLength(480)

    const exportedCsv = buildHistoryCsvWithBom(store.history)
    expect(exportedCsv.split('\r\n')).toHaveLength(1 + 20)
  })
})
