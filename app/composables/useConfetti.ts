import { onBeforeUnmount } from 'vue'
import confetti from 'canvas-confetti'

const GALA_COLORS = ['#FFF3B0', '#F5D061', '#D4AF37', '#EF4444', '#FFFFFF', '#34D399']

export function useConfetti() {
  let launcher: confetti.CreateTypes | null = null
  const timers: Array<ReturnType<typeof setTimeout>> = []

  function getLauncher(): confetti.CreateTypes | null {
    if (typeof window === 'undefined') return null
    if (!launcher) {
      launcher = confetti.create(undefined, {
        resize: true,
        useWorker: true,
      })
    }
    return launcher
  }

  function clearScheduled() {
    while (timers.length > 0) {
      const t = timers.pop()
      if (t) clearTimeout(t)
    }
  }

  function fireBatchConfetti() {
    const fire = getLauncher()
    if (!fire) return
    clearScheduled()

    fire({
      particleCount: 85,
      spread: 80,
      startVelocity: 45,
      origin: { x: 0.5, y: 0.72 },
      colors: GALA_COLORS,
    })
  }

  function fireSingleConfetti() {
    const fire = getLauncher()
    if (!fire) return
    clearScheduled()

    fire({
      particleCount: 70,
      angle: 60,
      spread: 58,
      startVelocity: 52,
      origin: { x: 0.05, y: 0.75 },
      colors: GALA_COLORS,
    })
    fire({
      particleCount: 70,
      angle: 120,
      spread: 58,
      startVelocity: 52,
      origin: { x: 0.95, y: 0.75 },
      colors: GALA_COLORS,
    })
  }

  function fireDepartmentLockBurst() {
    const fire = getLauncher()
    if (!fire) return
    fire({
      particleCount: 55,
      spread: 100,
      startVelocity: 35,
      scalar: 1.1,
      origin: { x: 0.5, y: 0.52 },
      colors: ['#FFF3B0', '#F5D061', '#D4AF37', '#FFFFFF'],
    })
  }

  function fireGrandFinaleFireworks() {
    const fire = getLauncher()
    if (!fire) return
    clearScheduled()

    const waves = [0, 380, 820, 1350, 1950, 2600]
    for (const delay of waves) {
      timers.push(
        setTimeout(() => {
          fire({
            particleCount: 65,
            angle: 62,
            spread: 62,
            startVelocity: 58,
            scalar: 1.18,
            origin: { x: 0.02, y: 0.8 },
            colors: GALA_COLORS,
          })
          fire({
            particleCount: 65,
            angle: 118,
            spread: 62,
            startVelocity: 58,
            scalar: 1.18,
            origin: { x: 0.98, y: 0.8 },
            colors: GALA_COLORS,
          })
        }, delay),
      )
    }

    timers.push(
      setTimeout(() => {
        fire({
          particleCount: 130,
          spread: 130,
          startVelocity: 48,
          scalar: 1.25,
          origin: { x: 0.5, y: 0.45 },
          colors: GALA_COLORS,
        })
      }, 480),
    )
  }

  function clearConfetti() {
    clearScheduled()
    launcher?.reset()
  }

  onBeforeUnmount(() => {
    clearScheduled()
  })

  return {
    fireBatchConfetti,
    fireSingleConfetti,
    fireDepartmentLockBurst,
    fireGrandFinaleFireworks,
    clearConfetti,
  }
}
