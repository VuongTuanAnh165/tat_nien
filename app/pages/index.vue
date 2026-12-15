<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, provide, reactive, ref, watch } from 'vue'
import type { RemoteCommand } from '~~/shared/types/draw'
import { MIN_SPIN_DURATION_MS, useDrawStore } from '~/stores/useDrawStore'
import { DEPT_HOLD_MS, TOP5_READY_HOLD_MS, autoSpinSec } from '~/utils/autoDraw'
import { STAGE_SOUND_KEY, useSoundEngine } from '~/composables/useSoundEngine'
import { useStagePluck } from '~/composables/useStagePluck'
import { fitIdleRadius } from '~/utils/sphereMotion'
import { useConfetti } from '~/composables/useConfetti'
import { useStageHotkeys } from '~/composables/useStageHotkeys'
import { useStageChannel } from '~/composables/useStageChannel'
import SphereCanvas from '~/components/stage/SphereCanvas.vue'
import HiddenSearchBar from '~/components/stage/HiddenSearchBar.vue'
import StageHeader from '~/components/stage/StageHeader.vue'
import PrizeShowcase from '~/components/stage/PrizeShowcase.vue'
import BatchDrawStage from '~/components/stage/BatchDrawStage.vue'
import SingleSlotStage from '~/components/stage/SingleSlotStage.vue'
import GrandFinaleStage from '~/components/stage/GrandFinaleStage.vue'
import Top5FinaleStage from '~/components/stage/Top5FinaleStage.vue'
import ParticipantsModal from '~/components/stage/ParticipantsModal.vue'
import StageControlDock from '~/components/stage/StageControlDock.vue'

const store = useDrawStore()
const sound = useSoundEngine(() => store.isMuted, () => store.soundVolume)
const confetti = useConfetti()
const pluck = useStagePluck()
provide(STAGE_SOUND_KEY, sound)
// Operator presses during the top-5 showdown: each bump eliminates one more finalist
const eliminateSignal = ref(0)
const viewport = reactive({ w: 1920, h: 1080 })
function syncViewport() {
  viewport.w = window.innerWidth || 1920
  viewport.h = window.innerHeight || 1080
}
const isRosterModalOpen = ref(false)
const isSearchBarOpen = ref(false)
let spotlightClearTimer: ReturnType<typeof setTimeout> | null = null

const isAnyOverlayOpen = computed(() => isRosterModalOpen.value || isSearchBarOpen.value)

// Idle: the search spotlight. During a draw: whatever the scene is plucking right now.
const sphereTargetId = computed(() =>
  store.status === 'IDLE' ? store.spotlightParticipantId : pluck.state.targetId,
)

// Two-stage step 1 shows departments, not names: the names gather into one label per department
const isDepartmentView = computed(() =>
  store.currentRound.mode === 'two-stage' && (store.status === 'SPINNING' || store.status === 'DECELERATING'),
)

const sphereHighlightDepartment = computed(() => {
  if (
    store.currentRound.mode === 'two-stage'
    && (store.status === 'DEPT_LOCKED'
      || store.status === 'SPINNING_PERSON'
      || store.status === 'DECELERATING_PERSON')
  ) {
    return store.lockedDepartment
  }
  return null
})

const isSphereDimmed = computed(() => {
  if (isRosterModalOpen.value) return true
  if (store.status === 'REVEALED' || store.status === 'TOP5_READY' || store.status === 'TOP5_ELIMINATING') {
    return true
  }
  return false
})

// Sphere placement per scene (ratios of viewport); SphereCanvas tweens between them
const sphereLayout = computed(() => {
  const status = store.status
  if (status === 'IDLE') {
    if (store.spotlightParticipantId) return { x: 0.5, y: 0.47, r: 0.35 }
    if (store.isSphereFullView) return { x: 0.5, y: 0.54, r: 0.43 }
    return { x: 0.69, y: 0.54, r: fitIdleRadius(viewport.w, viewport.h) }
  }
  // Batch / top-5 draw: the sphere rises so the empty slots can wait in a row underneath it
  const mode = store.currentRound.mode
  if ((mode === 'batch' || mode === 'top5-finale') && (status === 'SPINNING' || status === 'DECELERATING')) {
    return { x: 0.5, y: 0.37, r: 0.23 }
  }
  if (
    store.currentRound.mode === 'two-stage'
    && (status === 'DEPT_LOCKED' || status === 'SPINNING_PERSON' || status === 'DECELERATING_PERSON')
  ) {
    return { x: 0.5, y: 0.62, r: 0.27 }
  }
  return { x: 0.5, y: 0.56, r: 0.36 }
})

const vignetteOpacity = computed(() => {
  switch (store.status) {
    case 'IDLE':
      return 0
    case 'SPINNING':
      return 0.35
    case 'DECELERATING':
    case 'DECELERATING_PERSON':
    case 'DEPT_LOCKED':
    case 'SPINNING_PERSON':
      return 0.85
    default:
      return 0.6
  }
})

// Braking time after the coast (the coast itself is 0–2s, set by where the target is)
const sphereDecelSec = computed(() => {
  switch (store.currentRound.mode) {
    case 'two-stage':
      return 3.2
    case 'single':
      return 3.2
    default:
      return 2.6
  }
})

function clearSpotlightTimer() {
  if (spotlightClearTimer) {
    clearTimeout(spotlightClearTimer)
    spotlightClearTimer = null
  }
}

function triggerSpotlight(participantId: string | null) {
  clearSpotlightTimer()
  isRosterModalOpen.value = false
  isSearchBarOpen.value = false
  store.setSpotlightParticipant(participantId)
  if (participantId) {
    sound.playSpotlightChime()
    spotlightClearTimer = setTimeout(() => {
      store.setSpotlightParticipant(null)
    }, 6000)
  }
  emitSnapshot()
}

function emitSnapshot() {
  broadcastStageSnapshot({
    status: store.status,
    currentRoundId: store.currentRoundId,
    activeCandidates: store.activeCandidates,
    top5Finalists: store.top5Finalists,
    top5EliminatedIds: store.top5EliminatedIds,
    lockedDepartment: store.lockedDepartment,
    redrawingCardIndex: store.redrawingCardIndex,
    isSphereFullView: store.isSphereFullView,
    spotlightParticipantId: store.spotlightParticipantId,
    lastError: store.lastError,
    updatedAt: Date.now(),
  })
}

function triggerSpace() {
  sound.unlockAudio()
  clearSpotlightTimer()
  const before = store.status
  if (before === 'TOP5_ELIMINATING') {
    eliminateSignal.value++
    return
  }
  const after = store.handleSpaceAction()
  if (before === 'IDLE' && after === 'SPINNING') {
    confetti.clearConfetti()
    sound.playSpinLoop()
  }
}

// Switching rounds is only safe between draws: on REVEALED it would drop an unconfirmed result
function triggerSelectRound(roundId: string) {
  if (store.status !== 'IDLE') return
  sound.stopAllSounds()
  confetti.clearConfetti()
  if (store.selectRound(roundId)) {
    notifyStoreMutated()
  }
}

function triggerStepRound(dir: -1 | 1) {
  if (store.status !== 'IDLE') return
  sound.stopAllSounds()
  confetti.clearConfetti()
  if (store.stepRound(dir)) {
    notifyStoreMutated()
  }
}

function triggerConfirm() {
  sound.unlockAudio()
  if (store.status === 'REVEALED') {
    store.confirmCurrentWinners()
    confetti.clearConfetti()
    notifyStoreMutated()
  } else if (store.status === 'IDLE' && store.isRoundCompleted) {
    triggerStepRound(1)
  }
}

function triggerRejectCurrent() {
  sound.unlockAudio()
  if (store.status !== 'REVEALED') return
  const spun = store.rejectAndRedrawCurrent()
  confetti.clearConfetti()
  if (spun) {
    if (store.currentRound.mode !== 'top5-finale') {
      sound.playSpinLoop()
    }
  } else {
    sound.stopAllSounds()
  }
  notifyStoreMutated()
}

function triggerRejectCard(cardIndex: number) {
  sound.unlockAudio()
  if (store.rejectSingleBatchCard(cardIndex)) {
    sound.playSpinLoop()
    notifyStoreMutated()
  } else {
    emitSnapshot()
  }
}

function toggleFullscreen() {
  if (typeof document === 'undefined') return
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen?.().catch(() => {})
  } else {
    document.exitFullscreen?.().catch(() => {})
  }
}

function toggleMuteFromStage() {
  store.toggleMute()
  if (!store.isMuted) {
    sound.unlockAudio()
  }
  notifyStoreMutated()
}

function toggleFullSphereFromStage() {
  if (store.status !== 'IDLE') return
  store.toggleSphereFullView()
  emitSnapshot()
}

function handleRemoteCommand(cmd: RemoteCommand) {
  switch (cmd.type) {
    case 'SPACE':
      triggerSpace()
      break
    case 'CONFIRM':
      triggerConfirm()
      break
    case 'REJECT_ALL_OR_CURRENT':
      triggerRejectCurrent()
      break
    case 'REJECT_CARD':
      triggerRejectCard(cmd.cardIndex)
      break
    case 'SELECT_ROUND':
      triggerSelectRound(cmd.roundId)
      break
    case 'SET_THEME':
      store.setTheme(cmd.theme)
      break
    case 'TOGGLE_MUTE':
      store.toggleMute()
      break
    case 'SET_VOLUME':
      store.setSoundVolume(cmd.volume)
      break
    case 'TEST_SOUND':
      sound.playTestSound()
      break
    case 'TOGGLE_FULL_SPHERE':
      store.toggleSphereFullView()
      emitSnapshot()
      break
    case 'SPOTLIGHT_PARTICIPANT':
      if (store.status === 'IDLE') {
        triggerSpotlight(cmd.participantId)
      }
      break
    case 'TOGGLE_TOP5_FINALE':
      store.toggleGrandPrizeTop5Mode(cmd.enabled)
      notifyStoreMutated()
      emitSnapshot()
      break
    case 'REQUEST_SNAPSHOT':
      emitSnapshot()
      break
    case 'RESET_STAGE':
      sound.stopAllSounds()
      confetti.clearConfetti()
      store.$hydrate()
      store.clearTransientSpinState()
      emitSnapshot()
      break
  }
}

const { broadcastStageSnapshot, notifyStoreMutated } = useStageChannel({
  onCommand: handleRemoteCommand,
  onStoreMutated: () => {
    store.$hydrate()
    store.reconcileHydratedSpinState()
    emitSnapshot()
  },
})

const { isCursorHidden } = useStageHotkeys({
  onSpace: () => {
    if (!isAnyOverlayOpen.value) triggerSpace()
  },
  onConfirm: () => {
    if (!isAnyOverlayOpen.value) triggerConfirm()
  },
  onRejectCurrent: () => {
    if (!isAnyOverlayOpen.value) triggerRejectCurrent()
  },
  onRejectCard: (cardIndex) => {
    if (!isAnyOverlayOpen.value) triggerRejectCard(cardIndex)
  },
  onStepRound: (dir) => {
    if (!isAnyOverlayOpen.value) triggerStepRound(dir)
  },
  onToggleFullscreen: toggleFullscreen,
  onToggleMute: toggleMuteFromStage,
  onOpenAdmin: () => {
    window.open('/admin', '_blank')
  },
  onToggleRoster: () => {
    isSearchBarOpen.value = false
    isRosterModalOpen.value = !isRosterModalOpen.value
  },
  onOpenSearch: () => {
    if (store.status === 'IDLE') {
      isRosterModalOpen.value = false
      isSearchBarOpen.value = !isSearchBarOpen.value
    }
  },
  onToggleFullSphere: toggleFullSphereFromStage,
  onCloseModal: () => {
    isRosterModalOpen.value = false
    isSearchBarOpen.value = false
    if (store.spotlightParticipantId) {
      triggerSpotlight(null)
    }
  },
})

// Loops end whenever the draw leaves their phase, including an admin edit that resets a spin mid-way
watch(
  () => store.status,
  (next) => {
    // Full while spinning, low under braking and plucks, a bed while the top-5 finalists face off,
    // fading out whenever names are revealed
    if (next === 'DECELERATING' || next === 'DECELERATING_PERSON') sound.duckSpinLoop()
    else if (next === 'TOP5_READY' || next === 'TOP5_ELIMINATING') sound.bedSpinLoop()
    else if (next !== 'SPINNING' && next !== 'SPINNING_PERSON') sound.stopSpinLoop()
  },
)

// Auto-pilot: every step after the start press runs on its own; Space still stops/advances early.
// Any status change (an early press included) cancels the pending step.
let autoStepTimer: ReturnType<typeof setTimeout> | null = null
watch(
  () => store.status,
  (status) => {
    if (autoStepTimer) clearTimeout(autoStepTimer)
    autoStepTimer = null
    const round = store.currentRound
    let delayMs: number | null = null
    if (status === 'SPINNING' || status === 'SPINNING_PERSON') {
      const names = store.redrawingCardIndex !== null ? 1 : store.activeCandidates.length
      const elapsed = Date.now() - store.spinStartedAt
      delayMs = Math.max(MIN_SPIN_DURATION_MS, autoSpinSec(round.mode, round.durationSec, names) * 1000 - elapsed)
    } else if (status === 'DEPT_LOCKED') {
      delayMs = DEPT_HOLD_MS
    } else if (status === 'TOP5_READY') {
      delayMs = TOP5_READY_HOLD_MS
    }
    if (delayMs === null) return
    autoStepTimer = setTimeout(() => {
      autoStepTimer = null
      if (store.status === status) store.handleSpaceAction()
    }, delayMs)
  },
  { immediate: true },
)

watch(
  () => store.isMuted,
  (muted) => {
    if (muted) {
      sound.syncOutputGain()
      sound.stopAllSounds()
    } else {
      sound.resumeForStatus(store.status)
    }
  },
)

watch(
  () => store.soundVolume,
  () => {
    sound.syncOutputGain()
  },
)

watch(
  () => [
    store.status,
    store.currentRoundId,
    store.lockedDepartment,
    store.redrawingCardIndex,
    store.isSphereFullView,
    store.spotlightParticipantId,
    store.lastError,
    store.activeCandidates,
    store.top5Finalists,
    store.top5EliminatedIds,
  ],
  () => {
    emitSnapshot()
  },
  { deep: true, immediate: true },
)

function onBatchCardLocked(idx: number) {
  sound.playLand(idx)
}

function onBatchComplete() {
  sound.stopSpinLoop()
  sound.playWinFanfare('batch')
  confetti.fireBatchConfetti()
}

function onSingleRevealed() {
  sound.playWinFanfare('single')
  confetti.fireSingleConfetti()
}

function onFinaleDeptLocked() {
  sound.playDepartmentLock()
  confetti.fireDepartmentLockBurst()
}

function onFinalePersonSpin() {
  sound.playSpinLoop()
}

// Each sweep dips the music so the walking light and heartbeat carry it; it returns between eliminations
function onEliminateStep(isFinalDuel: boolean) {
  sound.duckSpinLoop()
  sound.playEliminationStep(isFinalDuel)
}

function onEliminateDrop(isLast: boolean) {
  sound.playEliminationDrop()
  if (!isLast) sound.bedSpinLoop(1)
}

function onFinaleRevealed() {
  sound.playWinFanfare('finale')
  confetti.fireGrandFinaleFireworks()
}

onMounted(() => {
  syncViewport()
  window.addEventListener('resize', syncViewport)
})

onBeforeUnmount(() => {
  clearSpotlightTimer()
  if (autoStepTimer) clearTimeout(autoStepTimer)
  window.removeEventListener('resize', syncViewport)
  pluck.release()
})
</script>

<template>
  <main
    class="relative h-screen w-full stage-backdrop overflow-hidden flex flex-col"
    :class="{ 'cursor-none-stage': isCursorHidden && !isAnyOverlayOpen }"
  >
    <!-- Layer 1: persistent 3D name sphere -->
    <SphereCanvas
      :participants="store.publicParticipants"
      :status="store.status"
      :mode="store.currentRound.mode"
      :target-participant-id="sphereTargetId"
      :target-department="pluck.state.targetDept"
      :department-view="isDepartmentView"
      :highlight-department="sphereHighlightDepartment"
      :dimmed="isSphereDimmed"
      :center-x-ratio="sphereLayout.x"
      :center-y-ratio="sphereLayout.y"
      :radius-ratio="sphereLayout.r"
      :deceleration-sec="sphereDecelSec"
      :lock-duration-sec="pluck.state.durationSec"
      :on-tick="sound.playTick"
      :on-lock-complete="pluck.handleLockComplete"
    />

    <div class="pointer-events-none absolute inset-0 stage-beams" />

    <!-- Vignette tightens the focus while the draw brakes -->
    <div
      class="pointer-events-none absolute inset-0 transition-opacity duration-1000 bg-[radial-gradient(circle_at_50%_55%,transparent_30%,rgba(0,0,0,0.78)_100%)]"
      :style="{ opacity: vignetteOpacity }"
    />

    <StageHeader
      @select-round="triggerSelectRound"
      @open-roster="isRosterModalOpen = true"
    />

    <!-- Layer 2: one scene at a time, cross-faded -->
    <div class="absolute inset-0 z-10 pointer-events-none">
      <Transition name="scene">
        <PrizeShowcase v-if="store.status === 'IDLE'" />

        <BatchDrawStage
          v-else-if="store.currentRound.mode === 'batch'"
          :on-card-locked="onBatchCardLocked"
          :on-batch-complete="onBatchComplete"
        />

        <SingleSlotStage v-else-if="store.currentRound.mode === 'single'" :on-revealed="onSingleRevealed" />

        <Top5FinaleStage
          v-else-if="store.currentRound.mode === 'top5-finale'"
          :on-eliminate-step="onEliminateStep"
          :on-eliminate-drop="onEliminateDrop"
          :on-finale-revealed="onFinaleRevealed"
          :eliminate-signal="eliminateSignal"
        />

        <GrandFinaleStage
          v-else
          :on-department-locked="onFinaleDeptLocked"
          :on-start-person-spin="onFinalePersonSpin"
          :on-finale-revealed="onFinaleRevealed"
        />
      </Transition>
    </div>

    <!-- Names in flight from the sphere to their slot (utils/flyLabel.ts) -->
    <div id="pluck-layer" class="pointer-events-none fixed inset-0 z-30 overflow-hidden" aria-hidden="true" />

    <ParticipantsModal
      :open="isRosterModalOpen"
      @close="isRosterModalOpen = false"
      @spotlight="(id) => triggerSpotlight(id)"
    />

    <HiddenSearchBar
      :open="isSearchBarOpen"
      @close="isSearchBarOpen = false"
      @spotlight="(id) => triggerSpotlight(id)"
    />

    <StageControlDock
      :visible="!isCursorHidden || Boolean(store.lastError)"
      @space="triggerSpace"
      @confirm="triggerConfirm"
      @reject="triggerRejectCurrent"
      @reject-card="triggerRejectCard"
      @next-round="triggerStepRound(1)"
      @toggle-full-sphere="toggleFullSphereFromStage"
      @toggle-mute="toggleMuteFromStage"
    />
  </main>
</template>
