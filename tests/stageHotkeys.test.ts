import { describe, expect, it, vi } from 'vitest'
import { dispatchStageKeyEvent } from '~/composables/useStageHotkeys'

describe('dispatchStageKeyEvent', () => {
  function createHandlers() {
    return {
      onSpace: vi.fn(),
      onConfirm: vi.fn(),
      onRejectCurrent: vi.fn(),
      onRejectCard: vi.fn(),
      onStepRound: vi.fn(),
      onToggleFullscreen: vi.fn(),
      onToggleMute: vi.fn(),
      onOpenAdmin: vi.fn(),
      onToggleRoster: vi.fn(),
      onCloseModal: vi.fn(),
      onOpenSearch: vi.fn(),
      onToggleFullSphere: vi.fn(),
    }
  }

  it('dispatches Space, Enter, R, 1..4, Arrows, F, M and blocks held-down key repeats', () => {
    const handlers = createHandlers()

    expect(dispatchStageKeyEvent(new KeyboardEvent('keydown', { code: 'Space' }), handlers)).toBe(true)
    expect(handlers.onSpace).toHaveBeenCalledTimes(1)

    // Held-down key repeat MUST be ignored so holding Space doesn't stop spin accidentally
    expect(
      dispatchStageKeyEvent(new KeyboardEvent('keydown', { code: 'Space', repeat: true }), handlers),
    ).toBe(false)
    expect(handlers.onSpace).toHaveBeenCalledTimes(1)

    dispatchStageKeyEvent(new KeyboardEvent('keydown', { code: 'Enter' }), handlers)
    expect(handlers.onConfirm).toHaveBeenCalledTimes(1)

    dispatchStageKeyEvent(new KeyboardEvent('keydown', { code: 'KeyR' }), handlers)
    expect(handlers.onRejectCurrent).toHaveBeenCalledTimes(1)

    dispatchStageKeyEvent(new KeyboardEvent('keydown', { code: 'Digit3' }), handlers)
    expect(handlers.onRejectCard).toHaveBeenCalledWith(2)

    dispatchStageKeyEvent(new KeyboardEvent('keydown', { code: 'ArrowRight' }), handlers)
    expect(handlers.onStepRound).toHaveBeenCalledWith(1)

    dispatchStageKeyEvent(new KeyboardEvent('keydown', { code: 'KeyM' }), handlers)
    expect(handlers.onToggleMute).toHaveBeenCalledTimes(1)

    dispatchStageKeyEvent(
      new KeyboardEvent('keydown', { code: 'KeyA', ctrlKey: true, shiftKey: true }),
      handlers,
    )
    expect(handlers.onOpenAdmin).toHaveBeenCalledTimes(1)

    dispatchStageKeyEvent(new KeyboardEvent('keydown', { code: 'KeyD' }), handlers)
    expect(handlers.onToggleRoster).toHaveBeenCalledTimes(1)

    dispatchStageKeyEvent(new KeyboardEvent('keydown', { code: 'Escape' }), handlers)
    expect(handlers.onCloseModal).toHaveBeenCalledTimes(1)

    dispatchStageKeyEvent(new KeyboardEvent('keydown', { code: 'Slash' }), handlers)
    expect(handlers.onOpenSearch).toHaveBeenCalledTimes(1)

    dispatchStageKeyEvent(new KeyboardEvent('keydown', { code: 'KeyV' }), handlers)
    expect(handlers.onToggleFullSphere).toHaveBeenCalledTimes(1)
  })

  it('ignores shortcuts when focus is inside an input or textarea', () => {
    const handlers = createHandlers()
    const input = document.createElement('input')
    document.body.appendChild(input)

    const ev = new KeyboardEvent('keydown', { code: 'Space', bubbles: true })
    Object.defineProperty(ev, 'target', { value: input })

    expect(dispatchStageKeyEvent(ev, handlers)).toBe(false)
    expect(handlers.onSpace).not.toHaveBeenCalled()
    input.remove()
  })
})
