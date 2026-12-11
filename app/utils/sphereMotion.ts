const TWO_PI = Math.PI * 2
// Below this speed the sphere is "at rest": move with an ease instead of coasting
const COAST_MIN_VEL = 0.8

export interface LockPlan {
  kind: 'coast' | 'ease'
  startY: number
  totalDelta: number
  v0: number
  cruiseSec: number
  decelSec: number
}

function mod2pi(a: number): number {
  return ((a % TWO_PI) + TWO_PI) % TWO_PI
}

/**
 * Brake onto a target angle without a jump in speed: coast at the current speed, then power3.out
 * (its starting slope equals v0), so the sphere never lurches forward when the operator presses stop.
 */
export function planLock(startY: number, baseTargetY: number, v0: number, decelSec: number, slowSec: number): LockPlan {
  if (v0 >= COAST_MIN_VEL) {
    const brake = (v0 * decelSec) / 3
    const cruise = mod2pi(baseTargetY - startY - brake)
    return { kind: 'coast', startY, totalDelta: cruise + brake, v0, cruiseSec: cruise / v0, decelSec }
  }
  return { kind: 'ease', startY, totalDelta: mod2pi(baseTargetY - startY), v0, cruiseSec: 0, decelSec: slowSec }
}

export function lockTotalSec(plan: LockPlan): number {
  return plan.cruiseSec + plan.decelSec
}

export function lockAngleAt(plan: LockPlan, tSec: number): { y: number; done: boolean } {
  const done = tSec >= lockTotalSec(plan)
  if (plan.kind === 'ease') {
    const p = Math.min(1, Math.max(0, tSec / plan.decelSec))
    const e = p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2
    return { y: plan.startY + plan.totalDelta * e, done }
  }
  if (tSec < plan.cruiseSec) return { y: plan.startY + plan.v0 * tSec, done: false }
  const p = Math.min(1, (tSec - plan.cruiseSec) / plan.decelSec)
  const brake = plan.totalDelta - plan.v0 * plan.cruiseSec
  return { y: plan.startY + plan.v0 * plan.cruiseSec + brake * (1 - (1 - p) ** 3), done }
}

export interface PitchLockPlan {
  startX: number
  delta: number
  v0x: number
  totalSec: number
}

/**
 * Momentum-matched vertical pitch deceleration synchronized to finish at the exact same `totalSec`
 * as the horizontal Y lock. Guarantees zero speed drop at stop-press and monotonic forward travel.
 */
export function planPitchLock(
  startX: number,
  baseTargetX: number,
  v0x: number,
  totalSec: number,
): PitchLockPlan {
  const safeTotal = Math.max(0.05, totalSec)
  if (Math.abs(v0x) < 0.15) {
    let delta = (baseTargetX - startX) % TWO_PI
    if (delta > Math.PI) delta -= TWO_PI
    if (delta < -Math.PI) delta += TWO_PI
    return { startX, delta, v0x: 0, totalSec: safeTotal }
  }

  // Require delta >= v0x * T / 3 so the cubic Hermite curve never reverses backward
  const minBrake = (v0x * safeTotal) / 3
  const extra = mod2pi(baseTargetX - startX - minBrake)
  return { startX, delta: minBrake + extra, v0x, totalSec: safeTotal }
}

export function pitchAngleAt(plan: PitchLockPlan, tSec: number): number {
  const p = Math.min(1, Math.max(0, tSec / plan.totalSec))
  const s = plan.v0x * plan.totalSec
  const d = plan.delta
  const offset = s * p + (3 * d - 2 * s) * p * p + (s - 2 * d) * p * p * p
  return plan.startX + offset
}

/** Idle sphere radius ratio: 0.36 on 16:9, smaller when the screen is narrower so it clears the 48vw prize column. */
export function fitIdleRadius(w: number, h: number): number {
  return Math.min(0.36, (0.21 * w) / (1.04 * Math.min(w, h)))
}

/** Ping-pong spotlight path over `count` pillars that ends on `endIdx` after at least `minHops` positions. */
export function sweepPath(count: number, startIdx: number, endIdx: number, minHops: number): number[] {
  if (count <= 1) return [0]
  const path = [startIdx]
  let pos = startIdx
  let dir = startIdx >= count - 1 ? -1 : 1
  while (path.length < minHops || pos !== endIdx) {
    if (pos + dir < 0 || pos + dir >= count) dir = -dir
    pos += dir
    path.push(pos)
  }
  return path
}
