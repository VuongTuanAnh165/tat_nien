<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import type { RemoteCommand } from '~~/shared/types/draw'
import { useDrawStore } from '~/stores/useDrawStore'
import { useSoundEngine } from '~/composables/useSoundEngine'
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

const store = useDrawStore()
const sound = useSoundEngine(() => store.isMuted, () => store.soundVolume)
const confetti = useConfetti()
const isRosterModalOpen = ref(false)
const isSearchBarOpen = ref(false)
let spotlightClearTimer: ReturnType<typeof setTimeout> | null = null

const isAnyOverlayOpen = computed(() => isRosterModalOpen.value || isSearchBarOpen.value)

const sphereTargetId = computed(() => {
  if (store.status === 'IDLE') return store.spotlightParticipantId
  if (
    (store.currentRound.mode === 'single' && store.status === 'DECELERATING')
    || (store.currentRound.mode === 'two-stage' && store.status === 'DECELERATING_PERSON')
  ) {
    return store.activeCandidates[0]?.id ?? null
  }
  return null
})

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
  if (store.currentRound.mode === 'batch' && store.status === 'DECELERATING') {
    return true
  }
  return false
})

const sphereCenterXRatio = computed(() => {
  if (store.status === 'IDLE' && !store.isSphereFullView && !store.spotlightParticipantId) {
    return 0.72
  }
  return 0.5
})

const sphereRadiusRatio = computed(() => {
  if (store.status === 'IDLE' && store.isSphereFullView) return 0.43
  if (store.status === 'IDLE') return 0.36
  return 0.42
})

const sphereDecelSec = computed(() =>
  store.currentRound.mode === 'two-stage' ? 4.4 : 3.8,
)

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
  const after = store.handleSpaceAction()
  if (before === 'IDLE' && after === 'SPINNING') {
    confetti.clearConfetti()
    sound.playSpinLoop()
  } else if (before === 'SPINNING' && after === 'DECELERATING') {
    sound.stopSpinLoop()
  }
}

function triggerSelectRound(roundId: string) {
  sound.stopAllSounds()
  confetti.clearConfetti()
  if (store.selectRound(roundId)) {
    notifyStoreMutated()
  }
}

function triggerStepRound(dir: -1 | 1) {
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

function handleSphereLockComplete() {
  if (store.status === 'DECELERATING' && store.currentRound.mode === 'single') {
    store.completeDeceleration()
    onSingleRevealed()
  } else if (store.status === 'DECELERATING_PERSON' && store.currentRound.mode === 'two-stage') {
    store.completeDeceleration()
    onFinaleRevealed()
  }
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
      if (store.isMuted) sound.stopAllSounds()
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
  onToggleMute: () => {
    store.toggleMute()
    if (store.isMuted) sound.stopAllSounds()
    notifyStoreMutated()
  },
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
  onToggleFullSphere: () => {
    if (store.status === 'IDLE') {
      store.toggleSphereFullView()
      emitSnapshot()
    }
  },
  onCloseModal: () => {
    isRosterModalOpen.value = false
    isSearchBarOpen.value = false
    if (store.spotlightParticipantId) {
      triggerSpotlight(null)
    }
  },
})

// Ensure spin loop stops when decelerating
watch(
  () => store.status,
  (next) => {
    if (next === 'DECELERATING') {
      sound.stopSpinLoop()
    }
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
  sound.playCardLock(idx)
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
  sound.playDrumroll()
}

function onFinaleRevealed() {
  sound.stopDrumroll()
  sound.playWinFanfare('finale')
  confetti.fireGrandFinaleFireworks()
}

onBeforeUnmount(() => {
  clearSpotlightTimer()
})
</script>

<template>
  <main
    class="relative min-h-screen w-full stage-backdrop overflow-hidden flex flex-col justify-between"
    :class="{ 'cursor-none-stage': isCursorHidden && store.status !== 'IDLE' && !isAnyOverlayOpen }"
  >
    <!-- Layer 1: Persistent 60fps 3D Fibonacci Name Sphere -->
    <SphereCanvas
      :participants="store.publicParticipants"
      :status="store.status"
      :mode="store.currentRound.mode"
      :target-participant-id="sphereTargetId"
      :highlight-department="sphereHighlightDepartment"
      :dimmed="isSphereDimmed"
      :center-x-ratio="sphereCenterXRatio"
      :radius-ratio="sphereRadiusRatio"
      :deceleration-sec="sphereDecelSec"
      :on-tick="sound.playTick"
      :on-lock-complete="handleSphereLockComplete"
    />

    <!-- Overhead Stage Light Beams -->
    <div class="pointer-events-none absolute inset-0 stage-beams" />

    <!-- Ambient Golden Radial Spotlight -->
    <div
      class="pointer-events-none absolute inset-0 transition-opacity duration-700"
      :class="
        (store.currentRound.mode === 'two-stage' || store.currentRound.mode === 'top5-finale') && store.status !== 'IDLE'
          ? 'bg-[radial-gradient(circle_at_center,transparent_28%,rgba(0,0,0,0.72)_100%)] opacity-100'
          : 'opacity-0'
      "
    />

    <StageHeader
      @select-round="triggerSelectRound"
      @open-roster="isRosterModalOpen = true"
    />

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

    <!-- Global Stage Error Banner when outside IDLE -->
    <div
      v-if="store.status !== 'IDLE' && store.lastError"
      role="alert"
      class="z-30 mx-auto max-w-2xl px-5 py-2.5 rounded-xl bg-red-950/90 border border-red-400/60 text-red-100 text-sm font-bold text-center shadow-lg"
    >
      {{ store.lastError }}
    </div>

    <!-- Layer 2: Center Stage Scenario Overlay -->
    <div class="relative z-10 flex-1 flex items-center justify-center py-2">
      <PrizeShowcase
        v-if="store.status === 'IDLE'"
        @start="triggerSpace"
        @next-round="triggerStepRound(1)"
        @clear-spotlight="triggerSpotlight(null)"
        @toggle-full-sphere="store.toggleSphereFullView()"
      />

      <BatchDrawStage
        v-else-if="store.currentRound.mode === 'batch'"
        :on-card-locked="onBatchCardLocked"
        :on-batch-complete="onBatchComplete"
        @confirm="triggerConfirm"
        @reject-card="triggerRejectCard"
      />

      <SingleSlotStage
        v-else-if="store.currentRound.mode === 'single'"
        @stop="triggerSpace"
        @confirm="triggerConfirm"
        @reject="triggerRejectCurrent"
      />

      <Top5FinaleStage
        v-else-if="store.currentRound.mode === 'top5-finale'"
        :on-eliminate-step="sound.playEliminationStep"
        :on-finale-revealed="onFinaleRevealed"
        @space="triggerSpace"
        @confirm="triggerConfirm"
        @reject="triggerRejectCurrent"
      />

      <GrandFinaleStage
        v-else
        :on-department-locked="onFinaleDeptLocked"
        :on-start-person-spin="onFinalePersonSpin"
        @space="triggerSpace"
        @confirm="triggerConfirm"
        @reject="triggerRejectCurrent"
      />
    </div>

    <!-- Discreet Hotkey Footer -->
    <footer
      class="z-10 px-6 xl:px-10 pb-3.5 pt-1 flex items-center justify-between text-xs text-white/50 select-none transition-opacity duration-500"
      :class="store.status === 'IDLE' || store.status === 'REVEALED' || store.status === 'TOP5_READY' ? 'opacity-100' : 'opacity-0'"
    >
      <span class="font-semibold tracking-wider text-amber-200/60">AN CƯỜNG BUILDING MATERIALS • YEAR END PARTY</span>
      <div class="hidden lg:flex items-center gap-3">
        <span><kbd class="px-1.5 py-0.5 rounded bg-white/10 border border-white/15 font-mono text-amber-200">Space</kbd> Quay/Dừng</span>
        <span><kbd class="px-1.5 py-0.5 rounded bg-white/10 border border-white/15 font-mono text-amber-200">Enter</kbd> Xác nhận</span>
        <span><kbd class="px-1.5 py-0.5 rounded bg-white/10 border border-white/15 font-mono text-amber-200">R</kbd> / <kbd class="px-1.5 py-0.5 rounded bg-white/10 border border-white/15 font-mono text-amber-200">1-4</kbd> Vắng mặt</span>
        <span><kbd class="px-1.5 py-0.5 rounded bg-white/10 border border-white/15 font-mono text-amber-200">/</kbd> Soi tên</span>
        <span><kbd class="px-1.5 py-0.5 rounded bg-white/10 border border-white/15 font-mono text-amber-200">V</kbd> Full Cầu</span>
        <span><kbd class="px-1.5 py-0.5 rounded bg-white/10 border border-white/15 font-mono text-amber-200">D</kbd> Danh sách</span>
        <span><kbd class="px-1.5 py-0.5 rounded bg-white/10 border border-white/15 font-mono text-amber-200">F</kbd> Fullscreen</span>
      </div>
    </footer>
  </main>
</template>
