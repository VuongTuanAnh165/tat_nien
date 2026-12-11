<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import gsap from 'gsap'
import type { DrawStatus, Participant, StageMode } from '~~/shared/types/draw'
import type { PluckRect } from '~/composables/useStagePluck'
import {
  buildFibonacciSphere,
  buildRingLayout,
  RING_LAYOUT_MAX,
  computeLockOnAngles,
  lerpSpherePoint,
  projectSpherePoint,
  sphereFontScale,
  type ProjectedSphereNode,
  type SpherePoint3D,
} from '~/utils/fibonacciSphere'
import {
  lockAngleAt,
  lockTotalSec,
  pitchAngleAt,
  planLock,
  planPitchLock,
  type LockPlan,
  type PitchLockPlan,
} from '~/utils/sphereMotion'

const props = withDefaults(
  defineProps<{
    participants: Participant[]
    status: DrawStatus
    mode: StageMode
    targetParticipantId?: string | null
    /** Two-stage step 1: lock onto this department's label instead of a name */
    targetDepartment?: string | null
    /** Two-stage step 1: names gather into one label per department */
    departmentView?: boolean
    highlightDepartment?: string | null
    dimmed?: boolean
    centerXRatio?: number
    centerYRatio?: number
    radiusRatio?: number
    decelerationSec?: number
    /** Lock time from (near) rest, e.g. between batch names */
    lockDurationSec?: number | null
    onTick?: (velocityRatio: number) => void
    /** A draw lock settled and the label glowed: it is now plucked (hidden here) at this screen rect */
    onLockComplete?: (rect: PluckRect | null) => void
  }>(),
  {
    targetParticipantId: null,
    targetDepartment: null,
    departmentView: false,
    highlightDepartment: null,
    dimmed: false,
    centerXRatio: 0.5,
    centerYRatio: 0.51,
    radiusRatio: 0.42,
    decelerationSec: 3.2,
    lockDurationSec: null,
  },
)

interface CachedSprite {
  canvas: HTMLCanvasElement
  width: number
  height: number
}

interface DustParticle {
  x: number
  y: number
  r: number
  vx: number
  vy: number
  alpha: number
}

interface ActiveLock {
  plan: LockPlan
  pitchPlan: PitchLockPlan
  t: number
  isDraw: boolean
  lastTickY: number
}

const BASE_FONT_PX = 17
const DEPT_FONT_PX = 30
const TARGET_FONT_PX = 72
// Angular speeds in rad/s (time based: the same on 50/60/120 Hz and after a dropped frame)
const SPIN_VEL = 3.0
// Strong enough diagonal tumble so names near top/bottom poles sweep dynamically across the front
const SPIN_PITCH_RATIO = 0.42
// A small department rides a carousel: slower, so each name stays readable as it passes
const RING_SPIN_VEL = 1.6
const IDLE_VEL = 0.19
const IDLE_VEL_DIMMED = 0.07
const DECEL_FLOOR_VEL = 0.21
const TRAIL_MIN_VEL = 1.2
const TICK_STEP_RAD = 0.28
const GLOW_SEC = 0.35
const GLOW_SWELL = 0.3

const canvasRef = ref<HTMLCanvasElement | null>(null)
const spriteCache = new Map<string, CachedSprite>()
const deptSpriteCache = new Map<string, CachedSprite>()
const participantById = new Map<string, Participant>()
const pointById = new Map<string, SpherePoint3D>()
const subPointById = new Map<string, SpherePoint3D>()
const deptAnchorByName = new Map<string, SpherePoint3D>()
const pluckedIds = new Set<string>()
let pluckedDept: string | null = null
let spherePoints: SpherePoint3D[] = []
let dustParticles: DustParticle[] = []
let targetSprite: (CachedSprite & { id: string }) | null = null

let rafId: number | null = null
let lastFrameTs: number | null = null
let lock: ActiveLock | null = null
let centerTween: gsap.core.Tween | null = null
let velTween: gsap.core.Tween | null = null
let zoomTween: gsap.core.Tween | null = null
let glowTween: gsap.core.Tween | null = null
let morphTween: gsap.core.Tween | null = null
let gatherTween: gsap.core.Tween | null = null
let dimTween: gsap.core.Tween | null = null
let rebuildTimer: ReturnType<typeof setTimeout> | null = null
let disposed = false

const rot = { x: 0.14, y: 0 }
const visualCenter = { xRatio: props.centerXRatio, yRatio: props.centerYRatio, rRatio: props.radiusRatio }
const motion = { vel: IDLE_VEL }
const zoom = { t: 0 }
const glow = { t: 0 }
const morph = { t: 0 }
const gather = { t: 0 }
const dim = { v: props.dimmed ? 1 : 0 }
let morphDept: string | null = null
let memberScale = 1.25
let ringLayout = false
let builtForHeight = 0
let fontScale = 1
let pulsePhase = 0
let lastFrameVel = 0
let lastFrameVelX = 0
// Set once a draw lock has settled: the sphere holds still until the scene releases the target
let holding = false

function viewportHeight(): number {
  return typeof window !== 'undefined' ? window.innerHeight || 1080 : 1080
}

function spriteResolution(): number {
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1
  return Math.min(3, dpr * 1.5)
}

function createLabelSprite(label: string, fontPx: number, variant: 'normal' | 'target' | 'dept'): CachedSprite | null {
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  const ctx = c.getContext('2d')
  if (!ctx) return null

  const res = spriteResolution()
  const font = `${variant === 'normal' ? 700 : 800} ${fontPx}px "Be Vietnam Pro", "Segoe UI", sans-serif`
  ctx.font = font
  const textW = ctx.measureText(label).width
  const pad = fontPx * (variant === 'target' ? 0.6 : 0.35)
  const w = Math.ceil(textW + pad * 2)
  const h = Math.ceil(fontPx * 1.6 + pad)

  c.width = Math.ceil(w * res)
  c.height = Math.ceil(h * res)
  ctx.scale(res, res)
  ctx.font = font
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'

  if (variant === 'target') {
    const grad = ctx.createLinearGradient(0, h * 0.2, 0, h * 0.85)
    grad.addColorStop(0, '#FFFBE0')
    grad.addColorStop(0.5, '#F7D56B')
    grad.addColorStop(1, '#C89216')
    ctx.shadowColor = 'rgba(245, 208, 97, 0.85)'
    ctx.shadowBlur = fontPx * 0.35
    ctx.fillStyle = grad
  } else {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.9)'
    ctx.shadowBlur = fontPx * 0.25
    ctx.fillStyle = variant === 'dept' ? '#FFF1C2' : '#FFFFFF'
  }
  ctx.fillText(label, w / 2, h / 2)
  return { canvas: c, width: w, height: h }
}

function departmentCounts(): Map<string, number> {
  const counts = new Map<string, number>()
  for (const p of props.participants) counts.set(p.department, (counts.get(p.department) ?? 0) + 1)
  return counts
}

function rebuildSprites() {
  spriteCache.clear()
  deptSpriteCache.clear()
  builtForHeight = viewportHeight()
  fontScale = sphereFontScale(builtForHeight)
  const fontPx = BASE_FONT_PX * fontScale
  for (const p of props.participants) {
    const sprite = createLabelSprite(p.fullName, fontPx, 'normal')
    if (sprite) spriteCache.set(p.id, sprite)
  }
  for (const [dept, count] of departmentCounts()) {
    const sprite = createLabelSprite(`${dept.toUpperCase()} · ${count}`, DEPT_FONT_PX * fontScale, 'dept')
    if (sprite) deptSpriteCache.set(dept, sprite)
  }
  targetSprite = null
  ensureTargetSprite()
}

function ensureTargetSprite() {
  const id = props.targetParticipantId
  if (!id) {
    targetSprite = null
    return
  }
  if (targetSprite?.id === id) return
  const person = participantById.get(id)
  if (!person) return
  const sprite = createLabelSprite(person.fullName, TARGET_FONT_PX * fontScale, 'target')
  targetSprite = sprite ? { ...sprite, id } : null
}

function rebuildSphere() {
  participantById.clear()
  pointById.clear()
  deptAnchorByName.clear()
  const ids: string[] = []
  for (const p of props.participants) {
    ids.push(p.id)
    participantById.set(p.id, p)
  }
  spherePoints = buildFibonacciSphere(ids)
  for (const pt of spherePoints) pointById.set(pt.id, pt)
  for (const pt of buildFibonacciSphere(Array.from(departmentCounts().keys()))) deptAnchorByName.set(pt.id, pt)
  if (morphDept) buildSubSphere(morphDept)
  rebuildSprites()
}

function buildSubSphere(department: string) {
  subPointById.clear()
  const memberIds = props.participants.filter(p => p.department === department).map(p => p.id)
  // Fewer members => more room: grow labels so a small department reads from the back of the hall
  memberScale = memberIds.length <= 30 ? 1.7 : memberIds.length <= 60 ? 1.4 : 1.2
  ringLayout = memberIds.length <= RING_LAYOUT_MAX
  for (const pt of ringLayout ? buildRingLayout(memberIds) : buildFibonacciSphere(memberIds)) subPointById.set(pt.id, pt)
}

async function waitForStageFont() {
  if (typeof document === 'undefined' || !document.fonts) return
  try {
    // unicode-range subsets: request Vietnamese glyphs explicitly or only Latin loads
    await Promise.race([
      Promise.all([
        document.fonts.load('700 20px "Be Vietnam Pro"', 'Nguyễn Ấắ'),
        document.fonts.load('800 20px "Be Vietnam Pro"', 'Nguyễn Ấắ'),
      ]),
      new Promise(resolve => setTimeout(resolve, 3000)),
    ])
  } catch {
    // fallback font stays
  }
}

function initDust() {
  dustParticles = Array.from({ length: 34 }, () => ({
    x: Math.random(),
    y: Math.random(),
    r: 1 + Math.random() * 2.2,
    vx: (Math.random() - 0.5) * 0.015,
    vy: -0.011 - Math.random() * 0.018,
    alpha: 0.16 + Math.random() * 0.4,
  }))
}

function resetZoomAndGlow() {
  zoomTween?.kill()
  zoomTween = null
  zoom.t = 0
  glowTween?.kill()
  glowTween = null
  glow.t = 0
}

function memberFactor(id: string): number {
  return morphDept && subPointById.has(id) ? 1 + (memberScale - 1) * morph.t : 1
}

/** Where a name will be once running morphs finish: locks aim at the settled position, not a moving one. */
function settledPointOf(id: string): SpherePoint3D | undefined {
  const sub = morphDept ? subPointById.get(id) : undefined
  return sub ?? pointById.get(id)
}

/** Where a name is drawn right now (department gather and sub-sphere morph applied). */
function livePointOf(pt: SpherePoint3D): { p: SpherePoint3D; isMember: boolean } {
  let base = pt
  if (gather.t > 0) {
    const anchor = deptAnchorByName.get(participantById.get(pt.id)?.department ?? '')
    if (anchor) base = lerpSpherePoint(pt, anchor, gather.t)
  }
  const sub = morphDept ? subPointById.get(pt.id) : undefined
  if (sub && morph.t > 0) return { p: lerpSpherePoint(base, sub, morph.t), isMember: true }
  return { p: base, isMember: false }
}

function tweenVelocity(to: number, duration: number, ease: string) {
  velTween?.kill()
  velTween = gsap.to(motion, { vel: to, duration, ease })
}

// Carousel only once the members have settled on their rings (morph done), never while bursting out
function onRing(): boolean {
  return ringLayout && Boolean(morphDept) && morph.t > 0.99
}

function spinVel(): number {
  return morphDept && ringLayout ? RING_SPIN_VEL : SPIN_VEL
}

function idleVelocity() {
  return props.dimmed ? IDLE_VEL_DIMMED : IDLE_VEL
}

function isSpinningStatus(s: DrawStatus) {
  return s === 'SPINNING' || s === 'SPINNING_PERSON'
}

function isDeceleratingStatus(s: DrawStatus) {
  return s === 'DECELERATING' || s === 'DECELERATING_PERSON'
}

function startLock(pt: SpherePoint3D, isDraw: boolean) {
  // Brake from the speed the sphere really has, so pressing stop never makes it lurch forward
  const v0 = holding ? 0 : Math.abs(lock ? lastFrameVel : motion.vel)
  const v0x = holding ? 0 : Math.max(0, lastFrameVelX)
  velTween?.kill()
  velTween = null
  resetZoomAndGlow()
  holding = false
  lastTargetNode = null
  const { targetRotX, targetRotY } = computeLockOnAngles(pt, rot.x, rot.y, 0)
  const slowSec = props.lockDurationSec ?? (isDraw ? 1.0 : 1.35)
  const plan = planLock(rot.y, targetRotY, v0, props.decelerationSec, slowSec)
  const pitchPlan = planPitchLock(rot.x, targetRotX, v0x, lockTotalSec(plan))
  lock = {
    plan,
    pitchPlan,
    t: 0,
    isDraw,
    lastTickY: rot.y,
  }
}

function startLockOnCurrentTarget() {
  if (props.status === 'IDLE') {
    const pt = props.targetParticipantId ? settledPointOf(props.targetParticipantId) : undefined
    if (pt) startLock(pt, false)
    return
  }
  const dept = props.targetDepartment
  const pt = dept ? deptAnchorByName.get(dept) : props.targetParticipantId ? settledPointOf(props.targetParticipantId) : undefined
  if (!pt) {
    // Not on the sphere (filtered out): hand over at once so the draw never waits
    props.onLockComplete?.(null)
    return
  }
  startLock(pt, true)
}

function stepLock(dt: number) {
  if (!lock) return
  const prevY = rot.y
  const prevX = rot.x
  lock.t += dt
  const { y, done } = lockAngleAt(lock.plan, lock.t)
  rot.y = y
  rot.x = pitchAngleAt(lock.pitchPlan, lock.t)

  const vel = dt > 0 ? (rot.y - prevY) / dt : 0
  lastFrameVel = vel
  lastFrameVelX = dt > 0 ? (rot.x - prevX) / dt : 0
  if (lock.isDraw && Math.abs(rot.y - lock.lastTickY) >= TICK_STEP_RAD) {
    lock.lastTickY = rot.y
    props.onTick?.(Math.max(0.05, Math.min(1, vel / spinVel())))
  }
  if (!done) return

  const finished = lock
  lock = null
  holding = true
  motion.vel = 0
  if (finished.isDraw) {
    // "Sáng": the name swells in gold on the sphere, then it is plucked and handed to the flight layer
    glowTween = gsap.to(glow, {
      t: 1,
      duration: GLOW_SEC,
      ease: 'power2.out',
      onComplete: () => {
        glowTween = null
        handOver()
      },
    })
  } else {
    zoomTween = gsap.to(zoom, { t: 1, duration: 0.6, ease: 'power2.out', onComplete: () => (zoomTween = null) })
  }
}

let lastTargetNode: ProjectedSphereNode | null = null
let lastTargetFontPx = 0

function handOver() {
  const rect: PluckRect | null = lastTargetNode
    ? { x: lastTargetNode.screenX, y: lastTargetNode.screenY, fontPx: lastTargetFontPx }
    : null
  if (props.targetDepartment) pluckedDept = props.targetDepartment
  else if (props.targetParticipantId) pluckedIds.add(props.targetParticipantId)
  glow.t = 0
  props.onLockComplete?.(rect)
}

function drawTargetGlow(ctx: CanvasRenderingContext2D, node: ProjectedSphereNode, drawW: number, strength: number) {
  ctx.save()
  ctx.globalAlpha = (0.35 + Math.sin(pulsePhase * 2) * 0.12) * strength
  const g = ctx.createRadialGradient(node.screenX, node.screenY, 0, node.screenX, node.screenY, drawW * 0.7)
  g.addColorStop(0, 'rgba(245, 208, 97, 0.55)')
  g.addColorStop(1, 'rgba(245, 208, 97, 0)')
  ctx.fillStyle = g
  ctx.fillRect(node.screenX - drawW, node.screenY - drawW, drawW * 2, drawW * 2)
  ctx.restore()
}

function renderFrame(ts: number) {
  const dt = lastFrameTs === null ? 1 / 60 : Math.min(0.05, Math.max(0, (ts - lastFrameTs) / 1000))
  lastFrameTs = ts
  const canvas = canvasRef.value
  const ctx = canvas?.getContext('2d')
  if (canvas && ctx) {
    // The canvas is fixed inset-0: the window size is its size, no per-frame layout read
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const cssW = Math.max(320, window.innerWidth)
    const cssH = Math.max(240, window.innerHeight)
    const targetW = Math.floor(cssW * dpr)
    const targetH = Math.floor(cssH * dpr)
    let resized = false
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW
      canvas.height = targetH
      resized = true
    }
    if (builtForHeight > 0 && Math.abs(cssH - builtForHeight) / builtForHeight > 0.1 && !rebuildTimer) {
      rebuildTimer = setTimeout(() => {
        rebuildTimer = null
        rebuildSprites()
      }, 300)
    }

    pulsePhase += 2.7 * dt
    const activeTarget = props.targetParticipantId
    const activeDept = props.targetDepartment

    if (lock) {
      stepLock(dt)
    } else if (!holding) {
      const prevX = rot.x
      rot.y += motion.vel * dt
      lastFrameVel = motion.vel
      if (isSpinningStatus(props.status)) {
        if (onRing()) rot.x += (0.12 - rot.x) * Math.min(1, 3 * dt)
        else rot.x += motion.vel * SPIN_PITCH_RATIO * dt
      } else {
        rot.x += (Math.sin(pulsePhase * 0.22) * 0.16 - rot.x) * Math.min(1, 1.2 * dt)
      }
      lastFrameVelX = dt > 0 ? (rot.x - prevX) / dt : 0
    } else {
      lastFrameVel = 0
      lastFrameVelX = 0
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    const speed = Math.abs(lastFrameVel)
    if (speed > TRAIL_MIN_VEL && !resized) {
      // Motion trail: fade the last frame instead of wiping it, so fast names streak instead of strobing
      ctx.globalCompositeOperation = 'destination-out'
      ctx.globalAlpha = 1
      // Big department labels get short trails, or they read as stacked copies
      const minFade = gather.t > 0.5 ? 0.5 : 0.3
      ctx.fillStyle = `rgba(0,0,0,${Math.max(minFade, 0.62 - (speed - TRAIL_MIN_VEL) * 0.16)})`
      ctx.fillRect(0, 0, cssW, cssH)
      ctx.globalCompositeOperation = 'source-over'
    } else {
      ctx.clearRect(0, 0, cssW, cssH)
    }

    const dimFactor = 1 - 0.9 * dim.v

    for (const d of dustParticles) {
      d.x = (d.x + d.vx * dt + 1) % 1
      d.y = (d.y + d.vy * dt + 1) % 1
      ctx.globalAlpha = d.alpha * (0.9 - 0.6 * dim.v)
      ctx.fillStyle = '#F5D061'
      ctx.beginPath()
      ctx.arc(d.x * cssW, d.y * cssH, d.r * fontScale, 0, Math.PI * 2)
      ctx.fill()
    }

    const cx = cssW * visualCenter.xRatio
    const cy = cssH * visualCenter.yRatio
    const radiusPx = Math.min(cssW, cssH) * visualCenter.rRatio

    ctx.save()
    ctx.globalAlpha = 0.14 * dimFactor
    ctx.strokeStyle = '#F5D061'
    ctx.lineWidth = 1.2 * fontScale
    ctx.beginPath()
    ctx.arc(cx, cy, radiusPx * 1.04, 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()

    const mt = morph.t
    const nameAlpha = (1 - gather.t) ** 1.5
    const nodes = spherePoints.map((pt) => {
      const { p, isMember } = livePointOf(pt)
      let radiusMul = 1
      // Members burst out of their department label as readable names
      let alphaMul = isMember ? Math.max(nameAlpha, mt) : nameAlpha
      if (morphDept && mt > 0 && !isMember) {
        radiusMul = 1 + 0.6 * mt
        alphaMul *= Math.pow(1 - mt, 3)
      }
      return {
        node: projectSpherePoint(p, rot.x, rot.y, radiusPx * radiusMul, cx, cy),
        isMember,
        alphaMul,
      }
    })
    nodes.sort((a, b) => a.node.depthZ - b.node.depthZ)

    const zoomFade = 1 - 0.8 * zoom.t
    let targetNode: ProjectedSphereNode | null = null
    let targetIsMember = false

    for (const { node, isMember, alphaMul } of nodes) {
      if (pluckedIds.has(node.id)) continue
      if (activeTarget === node.id && (holding || zoom.t > 0)) {
        targetNode = node
        targetIsMember = isMember
        continue
      }
      const depthNorm = (node.depthZ + 1) * 0.5
      const baseAlpha = alphaMul * dimFactor * (activeTarget && props.status === 'IDLE' ? zoomFade : 1)

      if (node.depthZ < -0.05 || (gather.t > 0.6 && !isMember)) {
        // Back hemisphere (and gathered names) as faint gold dots: volume instead of a wall of text
        const a = Math.min(0.35, 0.12 + depthNorm * 0.4) * dimFactor * (gather.t > 0.6 ? 1 - mt : alphaMul)
        if (a < 0.02) continue
        ctx.globalAlpha = a
        ctx.fillStyle = '#F5D061'
        ctx.beginPath()
        ctx.arc(node.screenX, node.screenY, 1.6 * fontScale * node.scale, 0, Math.PI * 2)
        ctx.fill()
        continue
      }

      const sprite = spriteCache.get(node.id)
      if (!sprite) continue
      const a = Math.pow(depthNorm, 2.2) * baseAlpha
      if (a < 0.03) continue
      const scale = node.scale * (isMember ? 1 + (memberScale - 1) * mt : 1)
      const drawW = sprite.width * scale
      const drawH = sprite.height * scale
      ctx.globalAlpha = Math.min(1, a)
      ctx.drawImage(sprite.canvas, node.screenX - drawW / 2, node.screenY - drawH / 2, drawW, drawH)
    }

    // Department labels (two-stage step 1, and fading out while the lucky department bursts open)
    const deptAlpha = gather.t * (1 - mt) * dimFactor
    if (deptAlpha > 0.01) {
      const deptNodes = Array.from(deptAnchorByName.values(), pt => projectSpherePoint(pt, rot.x, rot.y, radiusPx, cx, cy))
      deptNodes.sort((a, b) => a.depthZ - b.depthZ)
      for (const node of deptNodes) {
        if (node.id === pluckedDept) continue
        const sprite = deptSpriteCache.get(node.id)
        if (!sprite) continue
        const isTarget = activeDept === node.id && holding
        const depthNorm = (node.depthZ + 1) * 0.5
        // Once the lucky department is chosen the others step back, so its label flies clear
        const settled = Boolean(activeDept && holding) || Boolean(pluckedDept)
        const a = (isTarget ? 1 : Math.pow(depthNorm, 1.8) * (settled ? 0.3 : 1)) * deptAlpha
        if (a < 0.03) continue
        const swell = isTarget ? 1 + GLOW_SWELL * glow.t : 1
        const drawW = sprite.width * node.scale * swell
        const drawH = sprite.height * node.scale * swell
        if (isTarget) {
          drawTargetGlow(ctx, node, drawW, glow.t)
          lastTargetNode = node
          lastTargetFontPx = DEPT_FONT_PX * fontScale * node.scale * swell
        }
        ctx.globalAlpha = Math.min(1, a)
        ctx.drawImage(sprite.canvas, node.screenX - drawW / 2, node.screenY - drawH / 2, drawW, drawH)
      }
    }

    if (targetNode && activeTarget) {
      ensureTargetSprite()
      const big = targetSprite
      if (big) {
        const restPx = BASE_FONT_PX * fontScale * targetNode.scale * (targetIsMember ? memberFactor(activeTarget) : 1)
        // Draw lock: swell gently in gold. Idle spotlight: zoom up to a readable size.
        const fontPx = zoom.t > 0
          ? restPx + (Math.max(40, cssH * 0.065) - restPx) * zoom.t
          : restPx * (1 + GLOW_SWELL * glow.t)
        const k = fontPx / (TARGET_FONT_PX * fontScale)
        const drawW = big.width * k
        const drawH = big.height * k
        drawTargetGlow(ctx, targetNode, drawW, Math.max(zoom.t, glow.t))
        ctx.globalAlpha = 1
        ctx.drawImage(big.canvas, targetNode.screenX - drawW / 2, targetNode.screenY - drawH / 2, drawW, drawH)
        lastTargetNode = targetNode
        lastTargetFontPx = fontPx
      }
    }
    ctx.globalAlpha = 1
  }

  if (!disposed && typeof requestAnimationFrame !== 'undefined') {
    rafId = requestAnimationFrame(renderFrame)
  }
}

function releaseHold() {
  lock = null
  holding = false
  resetZoomAndGlow()
  lastTargetNode = null
  if (isSpinningStatus(props.status)) motion.vel = spinVel()
  else tweenVelocity(isDeceleratingStatus(props.status) ? DECEL_FLOOR_VEL : idleVelocity(), 1.2, 'power2.out')
}

watch(() => props.participants, rebuildSphere, { deep: false })

watch(
  () => [props.centerXRatio, props.centerYRatio, props.radiusRatio] as const,
  ([nextX, nextY, nextR]) => {
    centerTween?.kill()
    centerTween = gsap.to(visualCenter, {
      xRatio: nextX,
      yRatio: nextY,
      rRatio: nextR,
      duration: 0.9,
      ease: 'power3.inOut',
    })
  },
)

watch(
  () => props.dimmed,
  (next) => {
    dimTween?.kill()
    dimTween = gsap.to(dim, { v: next ? 1 : 0, duration: 0.6, ease: 'power2.out' })
    if (!lock && !holding && !isSpinningStatus(props.status) && !isDeceleratingStatus(props.status)) {
      tweenVelocity(idleVelocity(), 0.8, 'power2.out')
    }
  },
)

watch(
  () => props.departmentView,
  (next) => {
    gatherTween?.kill()
    if (next) {
      gatherTween = gsap.to(gather, { t: 1, duration: 1.2, ease: 'power2.inOut' })
    } else if (!props.highlightDepartment) {
      gatherTween = gsap.to(gather, { t: 0, duration: 0.8, ease: 'power2.out' })
    }
    // With a highlighted department the members burst out of its label: the morph below resets gather
  },
)

watch(
  () => props.highlightDepartment,
  (next) => {
    morphTween?.kill()
    if (next) {
      morphDept = next
      buildSubSphere(next)
      morphTween = gsap.to(morph, {
        t: 1,
        duration: 1.4,
        ease: 'power3.inOut',
        onComplete: () => {
          // Members now sit on the sub-sphere; dropping the gather is invisible here
          gatherTween?.kill()
          gather.t = 0
        },
      })
    } else if (morphDept) {
      morphTween = gsap.to(morph, {
        t: 0,
        duration: 0.6,
        ease: 'power2.out',
        onComplete: () => {
          morphDept = null
          subPointById.clear()
        },
      })
    }
  },
)

watch(
  () => [props.targetParticipantId, props.targetDepartment] as const,
  ([nextId, nextDept], [prevId, prevDept]) => {
    if (nextId === prevId && nextDept === prevDept) return
    ensureTargetSprite()
    if (!nextId && !nextDept) {
      releaseHold()
      return
    }
    startLockOnCurrentTarget()
  },
)

watch(
  () => props.status,
  (next, prev) => {
    if (next === prev) return
    if (next === 'IDLE') {
      pluckedIds.clear()
      pluckedDept = null
    }
    if (lock || holding) return
    if (isSpinningStatus(next)) {
      tweenVelocity(spinVel(), 0.6, 'power2.in')
    } else if (isDeceleratingStatus(next)) {
      tweenVelocity(DECEL_FLOOR_VEL, props.decelerationSec * 0.55, 'power3.out')
    } else {
      tweenVelocity(idleVelocity(), 1.2, 'power2.out')
    }
  },
)

onMounted(async () => {
  initDust()
  if (props.highlightDepartment) {
    morphDept = props.highlightDepartment
    morph.t = 1
  }
  if (props.departmentView) gather.t = 1
  rebuildSphere()
  if (isSpinningStatus(props.status)) motion.vel = spinVel()
  if (props.targetParticipantId || props.targetDepartment) startLockOnCurrentTarget()
  if (typeof requestAnimationFrame !== 'undefined') {
    rafId = requestAnimationFrame(renderFrame)
  }
  await waitForStageFont()
  if (!disposed) rebuildSprites()
})

onBeforeUnmount(() => {
  disposed = true
  lock = null
  for (const t of [centerTween, velTween, zoomTween, glowTween, morphTween, gatherTween, dimTween]) t?.kill()
  if (rebuildTimer) clearTimeout(rebuildTimer)
  if (rafId !== null && typeof cancelAnimationFrame !== 'undefined') {
    cancelAnimationFrame(rafId)
    rafId = null
  }
  spriteCache.clear()
  deptSpriteCache.clear()
  participantById.clear()
})
</script>

<template>
  <canvas
    ref="canvasRef"
    aria-hidden="true"
    class="pointer-events-none fixed inset-0 w-full h-full z-0"
  />
</template>
