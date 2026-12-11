import type { Participant } from '~~/shared/types/draw'

export interface SpherePoint3D {
  id: string
  x: number
  y: number
  z: number
}

export interface ProjectedSphereNode {
  id: string
  screenX: number
  screenY: number
  depthZ: number
  scale: number
  alpha: number
}

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5))
const TWO_PI = Math.PI * 2

/**
 * Distributes `ids` evenly on a unit sphere using the Fibonacci Lattice algorithm.
 */
export function buildFibonacciSphere(ids: readonly string[]): SpherePoint3D[] {
  const n = ids.length
  if (n === 0) return []
  if (n === 1) {
    return [{ id: ids[0]!, x: 0, y: 0, z: 1 }]
  }

  return ids.map((id, i) => {
    const y = 1 - (i / (n - 1)) * 2
    const r = Math.sqrt(Math.max(0, 1 - y * y))
    const theta = GOLDEN_ANGLE * i
    return {
      id,
      x: Math.cos(theta) * r,
      y,
      z: Math.sin(theta) * r,
    }
  })
}

/**
 * Applies Y-axis rotation then X-axis rotation and perspective-projects onto 2D screen.
 */
export function projectSpherePoint(
  pt: SpherePoint3D,
  rotX: number,
  rotY: number,
  radiusPx: number,
  centerX: number,
  centerY: number,
): ProjectedSphereNode {
  const cosY = Math.cos(rotY)
  const sinY = Math.sin(rotY)
  const x1 = pt.x * cosY + pt.z * sinY
  const z1 = -pt.x * sinY + pt.z * cosY
  const y1 = pt.y

  const cosX = Math.cos(rotX)
  const sinX = Math.sin(rotX)
  const y2 = y1 * cosX - z1 * sinX
  const z2 = y1 * sinX + z1 * cosX
  const x2 = x1

  // Perspective factor: front (+1) slightly larger, back (-1) smaller
  const perspective = 2.65 / (2.65 - z2 * 0.72)
  const depthNorm = (z2 + 1) * 0.5
  const scale = 0.52 + depthNorm * 0.68
  const alpha = 0.08 + Math.pow(Math.max(0, depthNorm), 1.65) * 0.92

  return {
    id: pt.id,
    screenX: centerX + x2 * radiusPx * perspective,
    screenY: centerY + y2 * radiusPx * perspective,
    depthZ: z2,
    scale,
    alpha: Math.min(1, alpha),
  }
}

/**
 * Computes exact (targetRotX, targetRotY) such that `pt` projects cleanly to
 * (centerX, centerY) with depthZ = +1, spinning forward along Y by `extraSpinsY`.
 */
export function computeLockOnAngles(
  pt: SpherePoint3D,
  currentRotX: number,
  currentRotY: number,
  extraSpinsY = 0,
): { targetRotX: number; targetRotY: number } {
  const baseRotY = Math.atan2(-pt.x, pt.z)
  const horiz = Math.hypot(pt.x, pt.z)
  const baseRotX = Math.atan2(pt.y, horiz)

  // Wrap targetRotY forward relative to currentRotY + extra full rotations
  const minTargetY = currentRotY + Math.max(0, extraSpinsY) * TWO_PI
  const deltaMod = ((baseRotY - minTargetY) % TWO_PI + TWO_PI) % TWO_PI
  const targetRotY = minTargetY + deltaMod

  // Shortest X tilt from currentRotX
  let deltaX = (baseRotX - currentRotX) % TWO_PI
  if (deltaX > Math.PI) deltaX -= TWO_PI
  if (deltaX < -Math.PI) deltaX += TWO_PI
  const targetRotX = currentRotX + deltaX

  return { targetRotX, targetRotY }
}

/**
 * Linear blend between two sphere points, re-normalised onto the unit sphere (keeps `a.id`).
 */
export function lerpSpherePoint(a: SpherePoint3D, b: SpherePoint3D, t: number): SpherePoint3D {
  if (t <= 0) return { id: a.id, x: a.x, y: a.y, z: a.z }
  const x = a.x + (b.x - a.x) * t
  const y = a.y + (b.y - a.y) * t
  const z = a.z + (b.z - a.z) * t
  const len = Math.hypot(x, y, z) || 1
  return { id: a.id, x: x / len, y: y / len, z: z / len }
}

/** Sphere label size multiplier: 1080p is the reference, 4K doubles, tiny windows floor at 0.7. */
export function sphereFontScale(viewportH: number): number {
  return Math.max(0.7, viewportH / 1080)
}

function normalizeVietnamese(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

export function searchParticipantsAccentInsensitive(
  list: readonly Participant[],
  query: string,
  limit = 10,
): Participant[] {
  const normQuery = normalizeVietnamese(query)
  if (!normQuery) return []

  const matches: Participant[] = []
  for (const person of list) {
    const haystack = `${normalizeVietnamese(person.fullName)} ${normalizeVietnamese(person.department)}`
    if (haystack.includes(normQuery)) {
      matches.push(person)
      if (matches.length >= limit) break
    }
  }
  return matches
}

/** Above this a department keeps the Fibonacci sphere; at or below it, names ride even rings. */
export const RING_LAYOUT_MAX = 35
const RING_SIZE = 7
const RING_GAP_Y = 0.22

/**
 * Carousel layout for a small group: up to 5 rings close to the equator, names evenly spaced.
 * Every ring has (almost) the same radius, so all names travel at the same speed when it spins.
 */
export function buildRingLayout(ids: readonly string[]): SpherePoint3D[] {
  const n = ids.length
  if (n === 0) return []
  const bands = Math.min(5, Math.ceil(n / RING_SIZE))
  const perBand = Math.ceil(n / bands)
  return ids.map((id, i) => {
    const band = Math.floor(i / perBand)
    const inBand = Math.min(perBand, n - band * perBand)
    const y = (band - (bands - 1) / 2) * RING_GAP_Y
    const r = Math.sqrt(1 - y * y)
    // Alternate rings are offset half a step so names never stack vertically
    const a = ((i % perBand) + (band % 2) * 0.5) * (Math.PI * 2 / inBand)
    return { id, x: r * Math.cos(a), y, z: r * Math.sin(a) }
  })
}
