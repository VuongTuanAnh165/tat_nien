import { describe, expect, it } from 'vitest'
import {
  fitIdleRadius,
  lockAngleAt,
  lockTotalSec,
  pitchAngleAt,
  planLock,
  planPitchLock,
  sweepPath,
} from '~/utils/sphereMotion'

const TWO_PI = Math.PI * 2
const mod = (a: number) => ((a % TWO_PI) + TWO_PI) % TWO_PI

describe('planLock', () => {
  it('starts braking at exactly the current spin speed (no lurch) and lands on the target', () => {
    for (const target of [0, 1.1, 2.9, 5.5]) {
      const plan = planLock(10.3, target, 3, 3.2, 1)
      expect(plan.kind).toBe('coast')
      expect(plan.cruiseSec).toBeGreaterThanOrEqual(0)
      expect(plan.cruiseSec).toBeLessThan(TWO_PI / 3)
      const dt = 1e-4
      const v = (lockAngleAt(plan, dt).y - lockAngleAt(plan, 0).y) / dt
      expect(Math.abs(v - 3) / 3).toBeLessThan(0.03)
      const end = lockAngleAt(plan, lockTotalSec(plan) + 0.01)
      expect(end.done).toBe(true)
      expect(Math.min(mod(end.y - target), TWO_PI - mod(end.y - target))).toBeLessThan(1e-6)
    }
  })

  it('velocity stays continuous where the cruise hands over to braking', () => {
    const plan = planLock(0, 4, 3, 3.2, 1)
    const t = plan.cruiseSec
    const before = (lockAngleAt(plan, t).y - lockAngleAt(plan, t - 1e-4).y) / 1e-4
    const after = (lockAngleAt(plan, t + 1e-4).y - lockAngleAt(plan, t).y) / 1e-4
    expect(Math.abs(before - after)).toBeLessThan(0.05)
  })

  it('from (near) rest takes the shortest forward path with an ease', () => {
    const plan = planLock(1, 1.5, 0.1, 3.2, 0.9)
    expect(plan.kind).toBe('ease')
    expect(plan.totalDelta).toBeCloseTo(0.5, 6)
    expect(lockTotalSec(plan)).toBe(0.9)
    expect(lockAngleAt(plan, 0.45).y).toBeCloseTo(1.25, 6)
    expect(lockAngleAt(plan, 1).done).toBe(true)
  })
})

describe('fitIdleRadius', () => {
  it('keeps the 16:9 layout and shrinks the sphere on narrower screens so it clears the prize column', () => {
    expect(fitIdleRadius(1920, 1080)).toBeCloseTo(0.36, 2)
    expect(fitIdleRadius(3840, 2160)).toBeCloseTo(0.36, 2)
    expect(fitIdleRadius(1920, 1200)).toBeLessThan(0.33)
    expect(fitIdleRadius(1600, 1200)).toBeLessThan(0.28)
    expect(fitIdleRadius(2560, 1080)).toBeCloseTo(0.36, 5)
  })
})

describe('sweepPath', () => {
  it('moves one pillar at a time, bounces at the ends and stops on the eliminated pillar', () => {
    for (const [count, start, end] of [[5, 0, 3], [4, 2, 0], [3, 1, 1], [5, 4, 4]] as const) {
      const path = sweepPath(count, start, end, 9)
      expect(path[0]).toBe(start)
      expect(path.at(-1)).toBe(end)
      expect(path.length).toBeGreaterThanOrEqual(9)
      for (let i = 1; i < path.length; i++) expect(Math.abs(path[i]! - path[i - 1]!)).toBe(1)
      expect(path.every(i => i >= 0 && i < count)).toBe(true)
    }
  })

  it('alternates between the last two contenders', () => {
    expect(sweepPath(2, 0, 1, 6)).toEqual([0, 1, 0, 1, 0, 1])
    expect(sweepPath(1, 0, 0, 5)).toEqual([0])
  })
})

describe('planPitchLock', () => {
  it('preserves active vertical spin velocity without stalling and lands monotonically on targetX at totalSec', () => {
    const totalSec = 3.6
    const v0x = 1.26

    for (const targetX of [-1.4, -0.5, 0, 0.9, 1.5]) {
      const plan = planPitchLock(2.3, targetX, v0x, totalSec)
      const dt = 1e-4
      const vStart = (pitchAngleAt(plan, dt) - pitchAngleAt(plan, 0)) / dt
      expect(Math.abs(vStart - v0x)).toBeLessThan(0.05)

      // Never reverses backward during deceleration
      let prev = pitchAngleAt(plan, 0)
      for (let i = 1; i <= 50; i++) {
        const cur = pitchAngleAt(plan, (totalSec * i) / 50)
        expect(cur).toBeGreaterThanOrEqual(prev - 1e-9)
        prev = cur
      }

      const end = pitchAngleAt(plan, totalSec)
      const diff = mod(end - targetX)
      expect(Math.min(diff, TWO_PI - diff)).toBeLessThan(1e-6)

      // Smooth stop at end (zero velocity)
      const vEnd = (pitchAngleAt(plan, totalSec) - pitchAngleAt(plan, totalSec - dt)) / dt
      expect(Math.abs(vEnd)).toBeLessThan(0.05)
    }
  })

  it('uses shortest signed path when starting from rest (v0x = 0)', () => {
    const plan = planPitchLock(0.3, -0.4, 0, 1.2)
    expect(plan.delta).toBeCloseTo(-0.7, 6)
    expect(pitchAngleAt(plan, 1.2)).toBeCloseTo(-0.4, 6)
  })
})
