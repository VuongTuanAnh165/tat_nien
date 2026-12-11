import { onBeforeUnmount } from 'vue'
import confetti from 'canvas-confetti'

// Gold / ivory / white only: red vanishes on the crimson stage, green clashes with it
const GALA_COLORS = ['#FFF7D1', '#F5D061', '#D4AF37', '#B8860B', '#FFFFFF']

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
      particleCount: 95,
      spread: 95,
      startVelocity: 50,
      scalar: 1.15,
      origin: { x: 0.5, y: 0.68 },
      colors: GALA_COLORS,
    })

    timers.push(
      setTimeout(() => {
        fire({
          particleCount: 65,
          angle: 62,
          spread: 60,
          startVelocity: 54,
          scalar: 1.12,
          origin: { x: 0.04, y: 0.78 },
          colors: GALA_COLORS,
        })
        fire({
          particleCount: 65,
          angle: 118,
          spread: 60,
          startVelocity: 54,
          scalar: 1.12,
          origin: { x: 0.96, y: 0.78 },
          colors: GALA_COLORS,
        })
      }, 280),
    )
  }

  function fireSingleConfetti() {
    const fire = getLauncher()
    if (!fire) return
    clearScheduled()

    const fireWings = (count: number, velocity: number) => {
      fire({
        particleCount: count,
        angle: 60,
        spread: 64,
        startVelocity: velocity,
        scalar: 1.18,
        origin: { x: 0.04, y: 0.76 },
        colors: GALA_COLORS,
      })
      fire({
        particleCount: count,
        angle: 120,
        spread: 64,
        startVelocity: velocity,
        scalar: 1.18,
        origin: { x: 0.96, y: 0.76 },
        colors: GALA_COLORS,
      })
    }

    fireWings(80, 56)
    timers.push(setTimeout(() => fireWings(65, 60), 420))
    timers.push(
      setTimeout(() => {
        fire({
          particleCount: 80,
          spread: 115,
          startVelocity: 38,
          gravity: 0.75,
          scalar: 1.1,
          origin: { x: 0.5, y: 0.38 },
          colors: GALA_COLORS,
        })
      }, 260),
    )
  }

  function fireDepartmentLockBurst() {
    const fire = getLauncher()
    if (!fire) return
    fire({
      particleCount: 75,
      spread: 115,
      startVelocity: 40,
      scalar: 1.18,
      origin: { x: 0.5, y: 0.52 },
      colors: GALA_COLORS,
    })
  }

  function fireGrandFinaleFireworks() {
    const fire = getLauncher()
    if (!fire) return
    clearScheduled()

    const waves = [0, 350, 760, 1250, 1850, 2500, 3250]
    for (const delay of waves) {
      timers.push(
        setTimeout(() => {
          fire({
            particleCount: 75,
            angle: 62,
            spread: 68,
            startVelocity: 62,
            scalar: 1.25,
            origin: { x: 0.02, y: 0.8 },
            colors: GALA_COLORS,
          })
          fire({
            particleCount: 75,
            angle: 118,
            spread: 68,
            startVelocity: 62,
            scalar: 1.25,
            origin: { x: 0.98, y: 0.8 },
            colors: GALA_COLORS,
          })
        }, delay),
      )
    }

    for (const [delay, y] of [[420, 0.42], [1500, 0.34], [2750, 0.4]] as const) {
      timers.push(
        setTimeout(() => {
          fire({
            particleCount: 140,
            spread: 145,
            startVelocity: 50,
            gravity: 0.78,
            scalar: 1.32,
            origin: { x: 0.5, y },
            colors: GALA_COLORS,
          })
        }, delay),
      )
    }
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
