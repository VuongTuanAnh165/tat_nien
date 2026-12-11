<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import gsap from 'gsap'
import type { DrawStatus, Participant, StageMode } from '~~/shared/types/draw'
import {
  buildFibonacciSphere,
  computeLockOnAngles,
  projectSpherePoint,
  type ProjectedSphereNode,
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
    radiusRatio: 0.42,
    decelerationSec: 3.6,
  },
)

interface CachedSprite {
  normal: HTMLCanvasElement
  gold: HTMLCanvasElement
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

const canvasRef = ref<HTMLCanvasElement | null>(null)
const spriteCache = new Map<string, CachedSprite>()
const participantById = new Map<string, Participant>()
let spherePoints: SpherePoint3D[] = []
let dustParticles: DustParticle[] = []

let rafId: number | null = null
let lockTween: gsap.core.Tween | null = null
let centerTween: gsap.core.Tween | null = null

const rot = { x: 0.14, y: 0 }
const visualCenter = { xRatio: props.centerXRatio, rRatio: props.radiusRatio }
let lockStep = 0
let lastTickAngle = 0
let pulsePhase = 0

function createTextSprite(label: string, isGold: boolean, dpr: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  const ctx = c.getContext('2d')
  if (!ctx) return null

  const fontSize = isGold ? 18 : 15
  const font = `${isGold ? '800' : '700'} ${fontSize}px "Be Vietnam Pro", "Segoe UI", sans-serif`
  ctx.font = font
  const metrics = ctx.measureText(label)
  const padX = isGold ? 14 : 8
  const padY = isGold ? 8 : 6
  const w = Math.ceil(metrics.width + padX * 2)
  const h = Math.ceil(fontSize + padY * 2)

  c.width = w * dpr
  c.height = h * dpr
  ctx.scale(dpr, dpr)
  ctx.font = font
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'

  if (isGold) {
    ctx.fillStyle = 'rgba(245, 208, 97, 0.22)'
    ctx.strokeStyle = 'rgba(255, 238, 168, 0.9)'
    ctx.lineWidth = 1.4
    ctx.beginPath()
    ctx.roundRect(1, 1, w - 2, h - 2, 8)
    ctx.fill()
    ctx.stroke()

    ctx.shadowColor = 'rgba(245, 208, 97, 0.9)'
    ctx.shadowBlur = 10
    ctx.fillStyle = '#FFF7CC'
  } else {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.85)'
    ctx.shadowBlur = 4
    ctx.fillStyle = '#FFFFFF'
  }

  ctx.fillText(label, w / 2, h / 2 + 0.5)
  return c
}

function rebuildSpritesAndSphere() {
  spriteCache.clear()
  participantById.clear()

  const dpr = typeof window !== 'undefined' ? Math.min(2, window.devicePixelRatio || 1) : 1
  const ids: string[] = []

  for (const p of props.participants) {
    ids.push(p.id)
    participantById.set(p.id, p)
    const normal = createTextSprite(p.fullName, false, dpr)
    const gold = createTextSprite(p.fullName, true, dpr)
    if (normal && gold) {
      spriteCache.set(p.id, {
        normal,
        gold,
        width: gold.width / dpr,
        height: gold.height / dpr,
      })
    }
  }

  spherePoints = buildFibonacciSphere(ids)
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
  if (lockTween) {
    lockTween.kill()
    lockTween = null
  }
}

function startLockOnAnimation(targetId: string, extraSpinsY: number, durationSec: number, emitTicks: boolean) {
  const pt = spherePoints.find(p => p.id === targetId)
  if (!pt) {
    props.onLockComplete?.()
    return
  }

  killLockTween()
  const { targetRotX, targetRotY } = computeLockOnAngles(pt, rot.x, rot.y, extraSpinsY)
  lastTickAngle = rot.y
  const tickStepRad = 0.28

  lockTween = gsap.to(rot, {
    x: targetRotX,
    y: targetRotY,
    duration: durationSec,
    ease: 'power4.out',
    onUpdate: () => {
      if (emitTicks && lockTween) {
        const progress = lockTween.progress()
        if (Math.abs(rot.y - lastTickAngle) >= tickStepRad) {
          lastTickAngle = rot.y
          props.onTick?.(Math.max(0.08, 1 - progress))
        }
      }
    },
    onComplete: () => {
      lockTween = null
      props.onLockComplete?.()
    },
  })
}

function renderFrame() {
  const canvas = canvasRef.value
  if (canvas) {
    const ctx = canvas.getContext('2d')
    if (ctx) {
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

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, cssW, cssH)

      pulsePhase += 0.045

      // Advance rotation when not actively locked by GSAP or spotlighted
      if (!lockTween) {
        if (props.status === 'SPINNING' || props.status === 'SPINNING_PERSON') {
          rot.y += 0.052
          rot.x += 0.011
        } else if (!props.targetParticipantId) {
          const speed = props.dimmed ? 0.0012 : 0.0032
          rot.y += speed
          rot.x = Math.sin(pulsePhase * 0.22) * 0.16
        }
      }

      // Draw gentle floating gold dust
      for (const d of dustParticles) {
        d.x = (d.x + d.vx + 1) % 1
        d.y = (d.y + d.vy + 1) % 1
        ctx.globalAlpha = d.alpha * (props.dimmed ? 0.35 : 0.9)
        ctx.fillStyle = '#F5D061'
        ctx.beginPath()
        ctx.arc(d.x * cssW, d.y * cssH, d.r, 0, Math.PI * 2)
        ctx.fill()
      }

      const cx = cssW * visualCenter.xRatio
      const cy = cssH * 0.51
      const radiusPx = Math.min(cssW, cssH) * visualCenter.rRatio

      // Subtle golden orbital wireframe rings around the sphere
      ctx.save()
      ctx.globalAlpha = props.dimmed ? 0.06 : 0.16
      ctx.strokeStyle = '#F5D061'
      ctx.lineWidth = 1.2
      ctx.beginPath()
      ctx.arc(cx, cy, radiusPx * 1.03, 0, Math.PI * 2)
      ctx.stroke()
      ctx.restore()

      // Project & depth-sort all 328+ points (back to front)
      const projected: ProjectedSphereNode[] = spherePoints.map(pt =>
        projectSpherePoint(pt, rot.x, rot.y, radiusPx, cx, cy),
      )
      projected.sort((a, b) => a.depthZ - b.depthZ)

      const hasDeptHighlight = Boolean(props.highlightDepartment)
      const activeTarget = props.targetParticipantId

      for (const node of projected) {
        const sprite = spriteCache.get(node.id)
        const person = participantById.get(node.id)
        if (!sprite || !person) continue

        const isTarget = activeTarget === node.id
        const isDeptMember = hasDeptHighlight && person.department === props.highlightDepartment

        let nodeAlpha = node.alpha
        let nodeScale = node.scale

        if (isTarget && !lockTween) {
          // Zoom spotlighted / locked-on target smoothly
          nodeAlpha = 1
          nodeScale = Math.max(node.scale, 1.95 + Math.sin(pulsePhase * 1.6) * 0.08)
        } else if (activeTarget && props.status === 'IDLE') {
          // Spotlight search dims other names slightly so the found name pops
          nodeAlpha *= 0.18
        } else if (hasDeptHighlight) {
          if (isDeptMember) {
            nodeAlpha = Math.max(0.45, node.alpha)
            nodeScale *= 1.16
          } else {
            nodeAlpha *= 0.09
          }
        }

        if (props.dimmed && !isTarget) {
          nodeAlpha *= 0.28
        }

        if (nodeAlpha < 0.03) continue

        const img = isTarget || isDeptMember ? sprite.gold : sprite.normal
        const drawW = sprite.width * nodeScale
        const drawH = sprite.height * nodeScale

        if (isTarget && node.depthZ > 0.7) {
          // Radiant spotlight ring behind the locked-on person
          ctx.save()
          ctx.globalAlpha = 0.55 + Math.sin(pulsePhase * 2) * 0.2
          ctx.strokeStyle = '#FFE58F'
          ctx.lineWidth = 2.5
          ctx.beginPath()
          ctx.ellipse(node.screenX, node.screenY, drawW * 0.62, drawH * 0.9, 0, 0, Math.PI * 2)
          ctx.stroke()
          ctx.restore()
        }

        ctx.globalAlpha = Math.min(1, nodeAlpha)
        ctx.drawImage(
          img,
          node.screenX - drawW * 0.5,
          node.screenY - drawH * 0.5,
          drawW,
          drawH,
        )
      }
      ctx.globalAlpha = 1
    }
  }

  if (typeof requestAnimationFrame !== 'undefined') {
    rafId = requestAnimationFrame(renderFrame)
  }
}

watch(
  () => props.participants,
  () => {
    rebuildSpritesAndSphere()
  },
  { deep: false },
)

watch(
  () => [props.centerXRatio, props.radiusRatio],
  ([nextX, nextR]) => {
    if (centerTween) centerTween.kill()
    centerTween = gsap.to(visualCenter, {
      xRatio: nextX,
      rRatio: nextR,
      duration: 0.7,
      ease: 'power3.out',
    })
  },
)

watch(
  () => [props.status, props.targetParticipantId] as const,
  ([nextStatus, nextTarget]) => {
    if ((nextStatus === 'DECELERATING' || nextStatus === 'DECELERATING_PERSON') && nextTarget) {
      lockStep++
      const spins = nextStatus === 'DECELERATING_PERSON' ? 4 : 3
      startLockOnAnimation(nextTarget, spins, props.decelerationSec, true)
    } else if (nextStatus === 'IDLE' && nextTarget) {
      // Spotlight Search smooth rotation to front center
      startLockOnAnimation(nextTarget, 1, 1.35, false)
    } else if (nextStatus === 'IDLE' && !nextTarget) {
      killLockTween()
    }
  },
)

onMounted(() => {
  initDust()
  rebuildSpritesAndSphere()
  if (typeof requestAnimationFrame !== 'undefined') {
    rafId = requestAnimationFrame(renderFrame)
  }
})

onBeforeUnmount(() => {
  killLockTween()
  if (centerTween) centerTween.kill()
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
