<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import gsap from 'gsap'
import type { DrawStatus, Participant, StageMode } from '~~/shared/types/draw'
import {
  buildFibonacciSphere,
  computeLockOnAngles,
  lerpSpherePoint,
  projectSpherePoint,
  sphereFontScale,
  type SpherePoint3D,
} from '~/utils/fibonacciSphere'

const props = withDefaults(
  defineProps<{
    participants: Participant[]
    status: DrawStatus
    mode: StageMode
    targetParticipantId?: string | null
    highlightDepartment?: string | null
    dimmed?: boolean
    centerXRatio?: number
    centerYRatio?: number
    radiusRatio?: number
    decelerationSec?: number
    onTick?: (velocityRatio: number) => void
    onLockComplete?: () => void
  }>(),
  {
    targetParticipantId: null,
    highlightDepartment: null,
    dimmed: false,
    centerXRatio: 0.5,
    centerYRatio: 0.51,
    radiusRatio: 0.42,
    decelerationSec: 3.6,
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

const BASE_FONT_PX = 17
const TARGET_FONT_PX = 72
const SPIN_VEL = 0.06
const IDLE_VEL = 0.0032
const IDLE_VEL_DIMMED = 0.0012
const TICK_STEP_RAD = 0.28

const canvasRef = ref<HTMLCanvasElement | null>(null)
const spriteCache = new Map<string, CachedSprite>()
const participantById = new Map<string, Participant>()
const pointById = new Map<string, SpherePoint3D>()
const subPointById = new Map<string, SpherePoint3D>()
let spherePoints: SpherePoint3D[] = []
let dustParticles: DustParticle[] = []
let targetSprite: (CachedSprite & { id: string }) | null = null

let rafId: number | null = null
let lockTween: gsap.core.Tween | null = null
let centerTween: gsap.core.Tween | null = null
let velTween: gsap.core.Tween | null = null
let zoomTween: gsap.core.Tween | null = null
let morphTween: gsap.core.Tween | null = null
let dimTween: gsap.core.Tween | null = null
let rebuildTimer: ReturnType<typeof setTimeout> | null = null
let disposed = false

const rot = { x: 0.14, y: 0 }
const visualCenter = { xRatio: props.centerXRatio, yRatio: props.centerYRatio, rRatio: props.radiusRatio }
const motion = { vel: IDLE_VEL }
const zoom = { t: 0 }
const morph = { t: 0 }
const dim = { v: props.dimmed ? 1 : 0 }
let morphDept: string | null = null
let memberScale = 1.25
let builtForHeight = 0
let fontScale = 1
let tickAccumulator = 0
let pulsePhase = 0

function viewportHeight(): number {
  return typeof window !== 'undefined' ? window.innerHeight || 1080 : 1080
}

function spriteResolution(): number {
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1
  return Math.min(3, dpr * 1.5)
}

function createNameSprite(label: string, fontPx: number, variant: 'normal' | 'target'): CachedSprite | null {
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  const ctx = c.getContext('2d')
  if (!ctx) return null

  const res = spriteResolution()
  const font = `${variant === 'target' ? 800 : 700} ${fontPx}px "Be Vietnam Pro", "Segoe UI", sans-serif`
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
    ctx.fillStyle = '#FFFFFF'
  }
  ctx.fillText(label, w / 2, h / 2)
  return { canvas: c, width: w, height: h }
}

function rebuildSprites() {
  spriteCache.clear()
  builtForHeight = viewportHeight()
  fontScale = sphereFontScale(builtForHeight)
  const fontPx = BASE_FONT_PX * fontScale
  for (const p of props.participants) {
    const sprite = createNameSprite(p.fullName, fontPx, 'normal')
    if (sprite) spriteCache.set(p.id, sprite)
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
  const sprite = createNameSprite(person.fullName, TARGET_FONT_PX * fontScale, 'target')
  targetSprite = sprite ? { ...sprite, id } : null
}

function rebuildSphere() {
  participantById.clear()
  pointById.clear()
  const ids: string[] = []
  for (const p of props.participants) {
    ids.push(p.id)
    participantById.set(p.id, p)
  }
  spherePoints = buildFibonacciSphere(ids)
  for (const pt of spherePoints) pointById.set(pt.id, pt)
  if (morphDept) buildSubSphere(morphDept)
  rebuildSprites()
}

function buildSubSphere(department: string) {
  subPointById.clear()
  const memberIds = props.participants.filter(p => p.department === department).map(p => p.id)
  // Fewer members => more room: grow labels so a small department reads from the back of the hall
  memberScale = memberIds.length <= 30 ? 1.7 : memberIds.length <= 60 ? 1.4 : 1.2
  for (const pt of buildFibonacciSphere(memberIds)) subPointById.set(pt.id, pt)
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
    vx: (Math.random() - 0.5) * 0.00025,
    vy: -0.00018 - Math.random() * 0.0003,
    alpha: 0.16 + Math.random() * 0.4,
  }))
}

function killLockTween() {
  lockTween?.kill()
  lockTween = null
}

function resetZoom() {
  zoomTween?.kill()
  zoomTween = null
  zoom.t = 0
}

function currentPointOf(id: string): SpherePoint3D | undefined {
  const pt = pointById.get(id)
  if (!pt) return undefined
  const sub = morphDept ? subPointById.get(id) : undefined
  return sub && morph.t > 0 ? lerpSpherePoint(pt, sub, morph.t) : pt
}

function tweenVelocity(to: number, duration: number, ease: string) {
  velTween?.kill()
  velTween = gsap.to(motion, { vel: to, duration, ease })
}

function idleVelocity() {
  return props.dimmed ? IDLE_VEL_DIMMED : IDLE_VEL
}

function startLockOnAnimation(targetId: string, extraSpinsY: number, durationSec: number, isDrawLock: boolean) {
  const pt = currentPointOf(targetId)
  if (!pt) {
    props.onLockComplete?.()
    return
  }

  killLockTween()
  resetZoom()
  const { targetRotX, targetRotY } = computeLockOnAngles(pt, rot.x, rot.y, extraSpinsY)
  let lastTickAngle = rot.y

  lockTween = gsap.to(rot, {
    x: targetRotX,
    y: targetRotY,
    duration: durationSec,
    ease: 'power4.out',
    onUpdate: () => {
      if (isDrawLock && lockTween && Math.abs(rot.y - lastTickAngle) >= TICK_STEP_RAD) {
        lastTickAngle = rot.y
        props.onTick?.(Math.max(0.08, 1 - lockTween.progress()))
      }
    },
    onComplete: () => {
      lockTween = null
      motion.vel = idleVelocity()
      // Hold on the winner: the name swells at centre before the reveal scene takes over
      zoomTween = gsap.to(zoom, {
        t: 1,
        duration: isDrawLock ? 0.75 : 0.6,
        ease: 'power2.out',
        onComplete: () => {
          zoomTween = null
          if (isDrawLock) props.onLockComplete?.()
        },
      })
    },
  })
}

function isSpinningStatus(s: DrawStatus) {
  return s === 'SPINNING' || s === 'SPINNING_PERSON'
}

function isDeceleratingStatus(s: DrawStatus) {
  return s === 'DECELERATING' || s === 'DECELERATING_PERSON'
}

function renderFrame() {
  const canvas = canvasRef.value
  const ctx = canvas?.getContext('2d')
  if (canvas && ctx) {
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const rect = canvas.getBoundingClientRect()
    const cssW = Math.max(320, rect.width || window.innerWidth)
    const cssH = Math.max(240, rect.height || window.innerHeight)
    const targetW = Math.floor(cssW * dpr)
    const targetH = Math.floor(cssH * dpr)
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW
      canvas.height = targetH
    }
    if (builtForHeight > 0 && Math.abs(cssH - builtForHeight) / builtForHeight > 0.1 && !rebuildTimer) {
      rebuildTimer = setTimeout(() => {
        rebuildTimer = null
        rebuildSprites()
      }, 300)
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, cssW, cssH)
    pulsePhase += 0.045

    const activeTarget = props.targetParticipantId
    const holdingTarget = Boolean(activeTarget) && !lockTween
    if (!lockTween && !holdingTarget) {
      rot.y += motion.vel
      if (isSpinningStatus(props.status)) {
        rot.x += motion.vel * 0.21
      } else {
        rot.x += (Math.sin(pulsePhase * 0.22) * 0.16 - rot.x) * 0.02
      }
      // Free deceleration (department / top-5 lock): ticks slow down with the sphere
      if (isDeceleratingStatus(props.status) && props.mode !== 'batch') {
        tickAccumulator += motion.vel
        if (tickAccumulator >= TICK_STEP_RAD) {
          tickAccumulator = 0
          props.onTick?.(Math.max(0.08, motion.vel / SPIN_VEL))
        }
      }
    }

    const dimFactor = 1 - 0.9 * dim.v

    for (const d of dustParticles) {
      d.x = (d.x + d.vx + 1) % 1
      d.y = (d.y + d.vy + 1) % 1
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

    const dept = morphDept
    const mt = morph.t
    const nodes = spherePoints.map((pt) => {
      const person = participantById.get(pt.id)
      const sub = dept ? subPointById.get(pt.id) : undefined
      let p = pt
      let radiusMul = 1
      let alphaMul = 1
      if (dept && mt > 0) {
        if (sub) {
          p = lerpSpherePoint(pt, sub, mt)
        } else {
          radiusMul = 1 + 0.6 * mt
          alphaMul = Math.pow(1 - mt, 3)
        }
      }
      return {
        node: projectSpherePoint(p, rot.x, rot.y, radiusPx * radiusMul, cx, cy),
        isMember: Boolean(sub) && mt > 0,
        alphaMul,
        person,
      }
    })
    nodes.sort((a, b) => a.node.depthZ - b.node.depthZ)

    const zoomFade = 1 - 0.8 * zoom.t
    let targetNode: (typeof nodes)[number]['node'] | null = null

    for (const { node, isMember, alphaMul, person } of nodes) {
      if (!person) continue
      if (activeTarget === node.id && holdingTarget) {
        targetNode = node
        continue
      }
      const depthNorm = (node.depthZ + 1) * 0.5
      const baseAlpha = alphaMul * dimFactor * (activeTarget ? zoomFade : 1)

      if (node.depthZ < -0.05) {
        // Back hemisphere as faint gold dots: gives the ball volume instead of a wall of text
        const a = Math.min(0.35, 0.12 + depthNorm * 0.4) * baseAlpha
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

    if (targetNode && activeTarget) {
      ensureTargetSprite()
      const big = targetSprite
      if (big) {
        const startPx = BASE_FONT_PX * fontScale * targetNode.scale
        const endPx = Math.max(40, cssH * 0.065)
        const fontPx = startPx + (endPx - startPx) * zoom.t
        const k = fontPx / (TARGET_FONT_PX * fontScale)
        const drawW = big.width * k
        const drawH = big.height * k

        ctx.save()
        ctx.globalAlpha = (0.35 + Math.sin(pulsePhase * 2) * 0.12) * zoom.t
        const glow = ctx.createRadialGradient(targetNode.screenX, targetNode.screenY, 0, targetNode.screenX, targetNode.screenY, drawW * 0.7)
        glow.addColorStop(0, 'rgba(245, 208, 97, 0.55)')
        glow.addColorStop(1, 'rgba(245, 208, 97, 0)')
        ctx.fillStyle = glow
        ctx.fillRect(targetNode.screenX - drawW, targetNode.screenY - drawW, drawW * 2, drawW * 2)
        ctx.restore()

        ctx.globalAlpha = 1
        ctx.drawImage(big.canvas, targetNode.screenX - drawW / 2, targetNode.screenY - drawH / 2, drawW, drawH)
      }
    }
    ctx.globalAlpha = 1
  }

  if (!disposed && typeof requestAnimationFrame !== 'undefined') {
    rafId = requestAnimationFrame(renderFrame)
  }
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
    if (!isSpinningStatus(props.status) && !isDeceleratingStatus(props.status)) {
      tweenVelocity(idleVelocity(), 0.8, 'power2.out')
    }
  },
)

watch(
  () => props.highlightDepartment,
  (next) => {
    morphTween?.kill()
    if (next) {
      morphDept = next
      buildSubSphere(next)
      morphTween = gsap.to(morph, { t: 1, duration: 1.4, ease: 'power3.inOut' })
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
  () => [props.status, props.targetParticipantId] as const,
  ([nextStatus, nextTarget], [prevStatus, prevTarget]) => {
    if (nextTarget !== prevTarget) {
      resetZoom()
      ensureTargetSprite()
    }

    if (isDeceleratingStatus(nextStatus) && nextTarget) {
      if (nextStatus !== prevStatus || nextTarget !== prevTarget) {
        startLockOnAnimation(nextTarget, nextStatus === 'DECELERATING_PERSON' ? 4 : 3, props.decelerationSec, true)
      }
      return
    }
    if (nextStatus === 'IDLE' && nextTarget) {
      if (nextTarget !== prevTarget) startLockOnAnimation(nextTarget, 1, 1.35, false)
      return
    }
    if (!nextTarget) killLockTween()

    if (nextStatus === prevStatus) return
    if (isSpinningStatus(nextStatus)) {
      tweenVelocity(SPIN_VEL, 0.6, 'power2.in')
    } else if (isDeceleratingStatus(nextStatus)) {
      tickAccumulator = 0
      tweenVelocity(0.0035, props.decelerationSec * 0.55, 'power3.out')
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
  rebuildSphere()
  if (isSpinningStatus(props.status)) motion.vel = SPIN_VEL
  if (typeof requestAnimationFrame !== 'undefined') {
    rafId = requestAnimationFrame(renderFrame)
  }
  await waitForStageFont()
  if (!disposed) rebuildSprites()
})

onBeforeUnmount(() => {
  disposed = true
  killLockTween()
  for (const t of [centerTween, velTween, zoomTween, morphTween, dimTween]) t?.kill()
  if (rebuildTimer) clearTimeout(rebuildTimer)
  if (rafId !== null && typeof cancelAnimationFrame !== 'undefined') {
    cancelAnimationFrame(rafId)
    rafId = null
  }
  spriteCache.clear()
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
