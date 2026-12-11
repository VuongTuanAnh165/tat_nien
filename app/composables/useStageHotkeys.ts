import { onBeforeUnmount, onMounted, ref } from 'vue'

export interface StageHotkeyHandlers {
  onSpace: () => void
  onConfirm: () => void
  onRejectCurrent: () => void
  onRejectCard: (cardIndex: number) => void
  onStepRound: (direction: -1 | 1) => void
  onToggleFullscreen: () => void
  onToggleMute: () => void
  onOpenAdmin: () => void
  onToggleRoster?: () => void
  onCloseModal?: () => void
  onOpenSearch?: () => void
  onToggleFullSphere?: () => void
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || !(target instanceof HTMLElement)) return false
  const tag = target.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true
  return target.isContentEditable
}

export function dispatchStageKeyEvent(
  event: KeyboardEvent,
  handlers: StageHotkeyHandlers,
): boolean {
  if (event.repeat || isEditableTarget(event.target)) {
    return false
  }

  if (event.ctrlKey && event.shiftKey && event.code === 'KeyA') {
    event.preventDefault()
    handlers.onOpenAdmin()
    return true
  }

  // Do not hijack browser shortcuts like Ctrl+R / Cmd+R
  if (event.ctrlKey || event.metaKey || event.altKey) {
    return false
  }

  switch (event.code) {
    case 'Space':
      event.preventDefault()
      handlers.onSpace()
      return true
    case 'Enter':
    case 'NumpadEnter':
      event.preventDefault()
      handlers.onConfirm()
      return true
    case 'KeyR':
      event.preventDefault()
      handlers.onRejectCurrent()
      return true
    case 'Digit1':
    case 'Numpad1':
      event.preventDefault()
      handlers.onRejectCard(0)
      return true
    case 'Digit2':
    case 'Numpad2':
      event.preventDefault()
      handlers.onRejectCard(1)
      return true
    case 'Digit3':
    case 'Numpad3':
      event.preventDefault()
      handlers.onRejectCard(2)
      return true
    case 'Digit4':
    case 'Numpad4':
      event.preventDefault()
      handlers.onRejectCard(3)
      return true
    case 'ArrowLeft':
      event.preventDefault()
      handlers.onStepRound(-1)
      return true
    case 'ArrowRight':
      event.preventDefault()
      handlers.onStepRound(1)
      return true
    case 'KeyF':
      event.preventDefault()
      handlers.onToggleFullscreen()
      return true
    case 'KeyM':
      event.preventDefault()
      handlers.onToggleMute()
      return true
    case 'KeyD':
      event.preventDefault()
      handlers.onToggleRoster?.()
      return true
    case 'Escape':
      handlers.onCloseModal?.()
      return true
    case 'Slash':
      event.preventDefault()
      handlers.onOpenSearch?.()
      return true
    case 'KeyV':
      event.preventDefault()
      handlers.onToggleFullSphere?.()
      return true
    default:
      return false
  }
}

export function useStageHotkeys(handlers: StageHotkeyHandlers) {
  const isCursorHidden = ref(false)
  let cursorTimer: ReturnType<typeof setTimeout> | null = null

  function scheduleHideCursor() {
    isCursorHidden.value = false
    if (cursorTimer) clearTimeout(cursorTimer)
    cursorTimer = setTimeout(() => {
      isCursorHidden.value = true
    }, 2200)
  }

  function handleKeyDown(ev: KeyboardEvent) {
    dispatchStageKeyEvent(ev, handlers)
  }

  onMounted(() => {
    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('mousemove', scheduleHideCursor, { passive: true })
    scheduleHideCursor()
  })

  onBeforeUnmount(() => {
    window.removeEventListener('keydown', handleKeyDown)
    window.removeEventListener('mousemove', scheduleHideCursor)
    if (cursorTimer) clearTimeout(cursorTimer)
  })

  return {
    isCursorHidden,
  }
}
