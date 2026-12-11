import { reactive, shallowRef } from 'vue'

/** Where a plucked label sits on screen (CSS px, centre) and how big it is drawn at that moment. */
export interface PluckRect {
  x: number
  y: number
  fontPx: number
}

// Far longer than any brake (coast ≤ 2.1s + 4.4s): a missing canvas must not freeze the draw
const LOCK_TIMEOUT_MS = 12_000

// Shared by the sphere (performs the lock) and the scenes (decide what to pluck and where it lands)
const state = reactive({
  targetId: null as string | null,
  targetDept: null as string | null,
  durationSec: null as number | null,
})
const lastRect = shallowRef<PluckRect | null>(null)
let pending: ((rect: PluckRect | null) => void) | null = null
let timeout: ReturnType<typeof setTimeout> | null = null

function settle(rect: PluckRect | null) {
  if (timeout) {
    clearTimeout(timeout)
    timeout = null
  }
  const resolve = pending
  pending = null
  resolve?.(rect)
}

function begin(targetId: string | null, targetDept: string | null, durationSec: number | null): Promise<PluckRect | null> {
  settle(null)
  state.targetId = targetId
  state.targetDept = targetDept
  state.durationSec = durationSec
  return new Promise((resolve) => {
    pending = resolve
    timeout = setTimeout(() => settle(null), LOCK_TIMEOUT_MS)
  })
}

export function useStagePluck() {
  return {
    state,
    lastRect,
    lockOn: (id: string, durationSec?: number) => begin(id, null, durationSec ?? null),
    lockOnDept: (dept: string) => begin(null, dept, null),
    handleLockComplete(rect: PluckRect | null) {
      if (rect) lastRect.value = rect
      settle(rect)
    },
    release() {
      settle(null)
      state.targetId = null
      state.targetDept = null
      state.durationSec = null
    },
  }
}
