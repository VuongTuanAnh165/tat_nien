import type { Participant } from '~~/shared/types/draw'

const UINT32_SPAN = 0x1_0000_0000

/**
 * Generates an unbiased random integer in [0, maxExclusive) using Web Crypto CSPRNG
 * with rejection sampling to eliminate modulo bias.
 */
export function cryptoRandomInt(maxExclusive: number): number {
  if (!Number.isInteger(maxExclusive) || maxExclusive <= 0 || maxExclusive > UINT32_SPAN) {
    throw new RangeError(`maxExclusive must be an integer in [1, 2^32], got ${maxExclusive}`)
  }
  if (maxExclusive === 1) return 0

  const limit = UINT32_SPAN - (UINT32_SPAN % maxExclusive)
  const buffer = new Uint32Array(1)

  let sample = 0
  do {
    globalThis.crypto.getRandomValues(buffer)
    sample = buffer[0]!
  } while (sample >= limit)

  return sample % maxExclusive
}

/**
 * Unbiased Fisher-Yates shuffle returning a new array.
 */
export function cryptoShuffle<T>(items: readonly T[]): T[] {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = cryptoRandomInt(i + 1)
    const tmp = copy[i]!
    copy[i] = copy[j]!
    copy[j] = tmp
  }
  return copy
}

/**
 * Picks `count` unique winners uniformly from `eligible`.
 */
export function pickWinners(eligible: readonly Participant[], count: number): Participant[] {
  if (!Number.isInteger(count) || count <= 0) {
    throw new RangeError(`Số lượng giải phải lớn hơn 0 (nhận ${count})`)
  }
  if (eligible.length < count) {
    throw new Error(`Không đủ ứng viên hợp lệ (cần ${count}, hiện còn ${eligible.length})`)
  }
  if (count === 1) {
    return [eligible[cryptoRandomInt(eligible.length)]!]
  }
  return cryptoShuffle(eligible).slice(0, count)
}

/**
 * Fair Two-Stage Reveal: picks the individual winner FIRST across all eligible participants
 * (guaranteeing exact 1/N probability regardless of department size), then derives the
 * locked department and its eligible peer list for the two-act stage animation.
 */
export function pickTwoStageWinner(eligible: readonly Participant[]): {
  winner: Participant
  department: string
  departmentPeers: Participant[]
  departmentsPool: string[]
} {
  if (eligible.length === 0) {
    throw new Error('Không đủ ứng viên hợp lệ để quay giải')
  }

  const winner = eligible[cryptoRandomInt(eligible.length)]!
  const department = winner.department
  const departmentPeers = cryptoShuffle(eligible.filter(p => p.department === department))
  const uniqueDepts = Array.from(new Set(eligible.map(p => p.department)))
  const departmentsPool = cryptoShuffle(uniqueDepts)

  return {
    winner,
    department,
    departmentPeers,
    departmentsPool,
  }
}
