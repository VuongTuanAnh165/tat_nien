import gsap from 'gsap'
import type { PluckRect } from '~/composables/useStagePluck'

export interface FlyLabelOptions {
  text: string
  /** Where the label was on the sphere; null = rise from the sphere centre */
  from: PluckRect | null
  to: HTMLElement
  toFontPx: number
  durationSec?: number
  /** Fired at take-off with the horizontal travel (−1 left … 1 right) for the whoosh pan */
  onLaunch?: (panFrom: number, panTo: number, flightSec: number) => void
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
}

/**
 * Carry a label from the sphere to its slot: lift, fly along an arc while resizing, land.
 * Resolves at the moment of landing so the slot can light up in sync; never rejects.
 */
export function flyLabel(opts: FlyLabelOptions): Promise<void> {
  const layer = typeof document !== 'undefined' ? document.getElementById('pluck-layer') : null
  if (!layer || prefersReducedMotion()) return Promise.resolve()

  return new Promise((resolve) => {
    try {
      const vw = window.innerWidth
      const vh = window.innerHeight
      const target = opts.to.getBoundingClientRect()
      const x1 = target.left + target.width / 2
      const y1 = target.top + target.height / 2
      const from = opts.from ?? { x: vw / 2, y: vh * 0.55, fontPx: opts.toFontPx * 0.35 }

      const el = document.createElement('span')
      el.textContent = opts.text
      el.className = 'pluck-flyer gold-gradient-text vi-display-safe'
      el.style.fontSize = `${opts.toFontPx}px`
      layer.appendChild(el)

      // A one-line flyer must not land wider than its slot (the slot may wrap the name)
      const fitScale = Math.min(1, (target.width * 0.92) / Math.max(1, el.offsetWidth))
      const s0 = from.fontPx / opts.toFontPx
      const lift = { x: from.x, y: from.y - vh * 0.025 }
      // Arc control point: above both ends so the name rises out of the sphere before travelling
      const cx = (lift.x + x1) / 2
      const cy = Math.min(lift.y, y1) - vh * 0.14
      const flightSec = opts.durationSec ?? 0.75
      const path = { t: 0 }

      gsap.set(el, { x: from.x, y: from.y, xPercent: -50, yPercent: -50, scale: s0, opacity: 1 })
      const tl = gsap.timeline({
        onComplete: () => {
          el.remove()
        },
      })
      tl.to(el, { y: lift.y, scale: s0 * 1.35, duration: 0.22, ease: 'power2.out' })
        .add(() => opts.onLaunch?.((from.x / vw) * 2 - 1, (x1 / vw) * 2 - 1, flightSec))
        .to(path, {
          t: 1,
          duration: flightSec,
          ease: 'power2.inOut',
          onUpdate: () => {
            const t = path.t
            const u = 1 - t
            gsap.set(el, {
              x: u * u * lift.x + 2 * u * t * cx + t * t * x1,
              y: u * u * lift.y + 2 * u * t * cy + t * t * y1,
              scale: s0 * 1.35 + (fitScale - s0 * 1.35) * t,
            })
          },
        })
        .add(() => resolve())
        .to(el, { opacity: 0, duration: 0.18, ease: 'power1.out' })
    } catch {
      resolve()
    }
  })
}
