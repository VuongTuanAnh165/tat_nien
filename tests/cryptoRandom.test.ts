import { describe, expect, it } from 'vitest'
import type { Participant } from '~~/shared/types/draw'
import {
  cryptoRandomInt,
  cryptoShuffle,
  pickTwoStageWinner,
  pickWinners,
} from '~/utils/cryptoRandom'

function makeParticipants(specs: Array<{ dept: string; count: number }>): Participant[] {
  const list: Participant[] = []
  let idx = 1
  for (const spec of specs) {
    for (let i = 1; i <= spec.count; i++) {
      list.push({
        id: `emp-${idx}`,
        fullName: `Nhân viên ${idx}`,
        department: spec.dept,
        enabled: true,
      })
      idx++
    }
  }
  return list
}

describe('cryptoRandom engine', () => {
  it('generates integers strictly within [0, maxExclusive) and rejects invalid bounds', () => {
    expect(() => cryptoRandomInt(0)).toThrow()
    expect(() => cryptoRandomInt(-5)).toThrow()
    expect(cryptoRandomInt(1)).toBe(0)

    for (let i = 0; i < 500; i++) {
      const val = cryptoRandomInt(7)
      expect(val).toBeGreaterThanOrEqual(0)
      expect(val).toBeLessThan(7)
      expect(Number.isInteger(val)).toBe(true)
    }
  })

  it('shuffles without mutating input or losing elements', () => {
    const original = [1, 2, 3, 4, 5, 6, 7, 8]
    const copy = [...original]
    const shuffled = cryptoShuffle(original)

    expect(original).toEqual(copy)
    expect(shuffled).toHaveLength(original.length)
    expect([...shuffled].sort((a, b) => a - b)).toEqual(copy)
  })

  it('picks unique winners in batch mode and throws if pool is smaller than count', () => {
    const pool = makeParticipants([{ dept: 'QC', count: 20 }])
    const winners = pickWinners(pool, 4)

    expect(winners).toHaveLength(4)
    expect(new Set(winners.map(w => w.id)).size).toBe(4)
    expect(() => pickWinners(pool, 21)).toThrow(/Không đủ/)
  })

  it('guarantees equal 1/N individual probability in Two-Stage Reveal regardless of department size', () => {
    // Dept A has 2 members, Dept B has 8 members -> total 10 people (each must win ~10% of the time)
    const pool = makeParticipants([
      { dept: 'BLĐ', count: 2 },
      { dept: 'Sản xuất', count: 8 },
    ])

    const counts = new Map<string, number>()
    const runs = 30_000
    for (let i = 0; i < runs; i++) {
      const res = pickTwoStageWinner(pool)
      counts.set(res.winner.id, (counts.get(res.winner.id) ?? 0) + 1)
    }

    for (const person of pool) {
      const freq = (counts.get(person.id) ?? 0) / runs
      // True probability is 0.10; allow +-0.015 statistical tolerance
      expect(freq).toBeGreaterThan(0.085)
      expect(freq).toBeLessThan(0.115)
    }
  })

  it('handles single-person department edge case cleanly in Two-Stage Reveal', () => {
    const pool: Participant[] = [
      { id: 'emp-solo', fullName: 'Đỗ Quỳnh Mai', department: 'Kế toán', enabled: true },
    ]

    const result = pickTwoStageWinner(pool)
    expect(result.winner.id).toBe('emp-solo')
    expect(result.department).toBe('Kế toán')
    expect(result.departmentPeers).toHaveLength(1)
    expect(result.departmentPeers[0]?.id).toBe('emp-solo')
    expect(result.departmentsPool).toEqual(['Kế toán'])
  })
})
