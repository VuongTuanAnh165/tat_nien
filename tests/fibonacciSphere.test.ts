import { describe, expect, it } from 'vitest'
import type { Participant } from '~~/shared/types/draw'
import {
  buildFibonacciSphere,
  computeLockOnAngles,
  lerpSpherePoint,
  projectSpherePoint,
  searchParticipantsAccentInsensitive,
  sphereFontScale,
} from '~/utils/fibonacciSphere'

describe('fibonacciSphere 3D projection, lock-on math & Vietnamese search', () => {
  it('distributes 328 participants uniformly onto a unit sphere (r = 1)', () => {
    const ids = Array.from({ length: 328 }, (_, idx) => `emp-${idx + 1}`)
    const points = buildFibonacciSphere(ids)

    expect(points).toHaveLength(328)
    for (const pt of points) {
      const r = Math.hypot(pt.x, pt.y, pt.z)
      expect(r).toBeCloseTo(1, 5)
    }

    // Single-point edge case still lands on valid unit sphere
    const single = buildFibonacciSphere(['only-one'])
    expect(single).toHaveLength(1)
    expect(Math.hypot(single[0]!.x, single[0]!.y, single[0]!.z)).toBeCloseTo(1, 5)
  })

  it('computes forward-spinning lock-on angles placing any sphere point dead-center at depthZ > 0.999', () => {
    const ids = Array.from({ length: 60 }, (_, idx) => `emp-${idx + 1}`)
    const points = buildFibonacciSphere(ids)
    const radiusPx = 300
    const cx = 500
    const cy = 400

    for (let i = 0; i < points.length; i += 3) {
      const pt = points[i]!
      const currentRotX = 0.25
      const currentRotY = 1.4
      const { targetRotX, targetRotY } = computeLockOnAngles(pt, currentRotX, currentRotY, 2)

      // Must always spin forward along Y at least 2 full rotations
      expect(targetRotY).toBeGreaterThanOrEqual(currentRotY + Math.PI * 3.9)

      const projected = projectSpherePoint(pt, targetRotX, targetRotY, radiusPx, cx, cy)
      expect(projected.depthZ).toBeGreaterThan(0.999)
      expect(projected.screenX).toBeCloseTo(cx, 1)
      expect(projected.screenY).toBeCloseTo(cy, 1)
      expect(projected.alpha).toBeCloseTo(1, 2)
    }
  })

  it('searches Vietnamese names & departments case- and accent-insensitively', () => {
    const roster: Participant[] = [
      { id: '1', fullName: 'Đỗ Quỳnh Mai', department: 'Kế toán', enabled: true },
      { id: '2', fullName: 'Nguyễn Tất Lành', department: 'Chất lượng 1', enabled: false },
      { id: '3', fullName: 'Hoàng Anh Tú', department: 'BLĐ', enabled: true },
      { id: '4', fullName: 'Lê Văn Ước', department: 'Chất lượng 1', enabled: true },
    ]

    expect(searchParticipantsAccentInsensitive(roster, 'quynh mai').map(p => p.id)).toEqual(['1'])
    expect(searchParticipantsAccentInsensitive(roster, 'đỗ').map(p => p.id)).toEqual(['1'])
    expect(searchParticipantsAccentInsensitive(roster, 'lành').map(p => p.id)).toEqual(['2'])
    expect(searchParticipantsAccentInsensitive(roster, 'bld').map(p => p.id)).toEqual(['3'])
    expect(searchParticipantsAccentInsensitive(roster, 'uoc').map(p => p.id)).toEqual(['4'])
    expect(searchParticipantsAccentInsensitive(roster, '   ')).toEqual([])
  })

  it('lerps between sphere points and stays on the unit sphere', () => {
    const a = { id: 'a', x: 1, y: 0, z: 0 }
    const b = { id: 'b', x: 0, y: 0, z: 1 }
    expect(lerpSpherePoint(a, b, 0)).toEqual({ id: 'a', x: 1, y: 0, z: 0 })
    const end = lerpSpherePoint(a, b, 1)
    expect(end.id).toBe('a')
    expect(end.x).toBeCloseTo(0, 9)
    expect(end.z).toBeCloseTo(1, 9)
    const mid = lerpSpherePoint(a, b, 0.5)
    expect(Math.hypot(mid.x, mid.y, mid.z)).toBeCloseTo(1, 9)
  })

  it('scales sphere text with viewport height, floored for small screens', () => {
    expect(sphereFontScale(1080)).toBe(1)
    expect(sphereFontScale(2160)).toBe(2)
    expect(sphereFontScale(600)).toBe(0.7)
  })
})
