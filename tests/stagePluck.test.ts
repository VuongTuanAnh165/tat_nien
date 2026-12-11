import { afterEach, describe, expect, it, vi } from 'vitest'
import { useStagePluck } from '~/composables/useStagePluck'

describe('useStagePluck', () => {
  afterEach(() => {
    useStagePluck().release()
    vi.useRealTimers()
  })

  it('resolves with the on-screen rect once the sphere finishes the lock', async () => {
    const pluck = useStagePluck()
    const p = pluck.lockOn('emp-1', 1.1)
    expect(pluck.state.targetId).toBe('emp-1')
    expect(pluck.state.durationSec).toBe(1.1)
    pluck.handleLockComplete({ x: 10, y: 20, fontPx: 30 })
    await expect(p).resolves.toEqual({ x: 10, y: 20, fontPx: 30 })
    expect(pluck.lastRect.value).toEqual({ x: 10, y: 20, fontPx: 30 })
  })

  it('never hangs: resolves null after the safety timeout', async () => {
    vi.useFakeTimers()
    const pluck = useStagePluck()
    const p = pluck.lockOnDept('Kế toán')
    expect(pluck.state.targetDept).toBe('Kế toán')
    vi.advanceTimersByTime(12_000)
    await expect(p).resolves.toBeNull()
  })

  it('release (scene unmount) and a new lock both settle the pending one with null', async () => {
    const pluck = useStagePluck()
    const first = pluck.lockOn('a')
    const second = pluck.lockOn('b')
    await expect(first).resolves.toBeNull()
    pluck.release()
    await expect(second).resolves.toBeNull()
    expect(pluck.state.targetId).toBeNull()
    expect(pluck.state.targetDept).toBeNull()
  })
})

describe('flyLabel', () => {
  it('resolves at once when there is no flight layer (tests, reduced motion) so a draw never waits on it', async () => {
    const { flyLabel } = await import('~/utils/flyLabel')
    const to = document.createElement('div')
    await expect(flyLabel({ text: 'Nguyễn Văn An', from: null, to, toFontPx: 40 })).resolves.toBeUndefined()
  })
})
