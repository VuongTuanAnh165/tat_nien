<script setup lang="ts">
import { ref, watch } from 'vue'
import type { RemoteCommand } from '~~/shared/types/draw'
import { useDrawStore } from '~/stores/useDrawStore'
import { useSoundEngine } from '~/composables/useSoundEngine'
import { useConfetti } from '~/composables/useConfetti'
import { useStageHotkeys } from '~/composables/useStageHotkeys'
import { useStageChannel } from '~/composables/useStageChannel'
import StageHeader from '~/components/stage/StageHeader.vue'
import PrizeShowcase from '~/components/stage/PrizeShowcase.vue'
import BatchDrawStage from '~/components/stage/BatchDrawStage.vue'
import SingleSlotStage from '~/components/stage/SingleSlotStage.vue'
import GrandFinaleStage from '~/components/stage/GrandFinaleStage.vue'
import ParticipantsModal from '~/components/stage/ParticipantsModal.vue'

const store = useDrawStore()
const sound = useSoundEngine(() => store.isMuted, () => store.soundVolume)
const confetti = useConfetti()
const isRosterModalOpen = ref(false)

function emitSnapshot() {
  broadcastStageSnapshot({
    status: store.status,
    currentRoundId: store.currentRoundId,
    activeCandidates: store.activeCandidates,
    lockedDepartment: store.lockedDepartment,
    redrawingCardIndex: store.redrawingCardIndex,
    lastError: store.lastError,
    updatedAt: Date.now(),
  })
}

function triggerSpace() {
  sound.unlockAudio()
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
    sound.playSpinLoop()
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
    if (!isRosterModalOpen.value) triggerSpace()
  },
  onConfirm: () => {
    if (!isRosterModalOpen.value) triggerConfirm()
  },
  onRejectCurrent: () => {
    if (!isRosterModalOpen.value) triggerRejectCurrent()
  },
  onRejectCard: (cardIndex) => {
    if (!isRosterModalOpen.value) triggerRejectCard(cardIndex)
  },
  onStepRound: (dir) => {
    if (!isRosterModalOpen.value) triggerStepRound(dir)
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
    isRosterModalOpen.value = !isRosterModalOpen.value
  },
  onCloseModal: () => {
    isRosterModalOpen.value = false
  },
})

// Ensure spin loop stops even when BatchDraw triggers auto-stop after 3s
watch(
  () => store.status,
  (next) => {
    if (next === 'DECELERATING') {
      sound.stopSpinLoop()
    }
  },
)

// Push live snapshots to /admin Director Desk immediately and on every state change
watch(
  () => [
    store.status,
    store.currentRoundId,
    store.lockedDepartment,
    store.redrawingCardIndex,
    store.lastError,
    store.activeCandidates,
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
</script>

<template>
  <main
    class="relative min-h-screen w-full stage-backdrop overflow-hidden flex flex-col justify-between"
    :class="{ 'cursor-none-stage': isCursorHidden && store.status !== 'IDLE' }"
  >
    <!-- Overhead Stage Light Beams -->
    <div class="pointer-events-none absolute inset-0 stage-beams" />

    <!-- Ambient Golden Radial Spotlight -->
    <div
      class="pointer-events-none absolute inset-0 transition-opacity duration-700"
      :class="
        store.currentRound.mode === 'two-stage' && store.status !== 'IDLE'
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
    />

    <!-- Global Stage Error Banner when outside IDLE (e.g. 0 backup candidates left on single-card redraw) -->
    <div
      v-if="store.status !== 'IDLE' && store.lastError"
      role="alert"
      class="z-30 mx-auto max-w-2xl px-5 py-2.5 rounded-xl bg-red-950/90 border border-red-400/60 text-red-100 text-sm font-bold text-center shadow-lg"
    >
      {{ store.lastError }}
    </div>

    <!-- Center Stage Arena -->
    <div class="relative z-10 flex-1 flex items-center justify-center py-2">
      <PrizeShowcase
        v-if="store.status === 'IDLE'"
        @start="triggerSpace"
        @next-round="triggerStepRound(1)"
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
        :on-tick="sound.playTick"
        :on-revealed="onSingleRevealed"
        @stop="triggerSpace"
        @confirm="triggerConfirm"
        @reject="triggerRejectCurrent"
      />

      <GrandFinaleStage
        v-else
        :on-tick="sound.playTick"
        :on-department-locked="onFinaleDeptLocked"
        :on-start-person-spin="onFinalePersonSpin"
        :on-finale-revealed="onFinaleRevealed"
        @space="triggerSpace"
        @confirm="triggerConfirm"
        @reject="triggerRejectCurrent"
      />
    </div>

    <!-- Discreet Hotkey Footer -->
    <footer
      class="z-10 px-6 xl:px-10 pb-3.5 pt-1 flex items-center justify-between text-xs text-white/50 select-none transition-opacity duration-500"
      :class="store.status === 'IDLE' || store.status === 'REVEALED' ? 'opacity-100' : 'opacity-0'"
    >
      <span class="font-semibold tracking-wider text-amber-200/60">AN CƯỜNG BUILDING MATERIALS • YEAR END PARTY</span>
      <div class="hidden lg:flex items-center gap-3">
        <span><kbd class="px-1.5 py-0.5 rounded bg-white/10 border border-white/15 font-mono text-amber-200">Space</kbd> Quay/Dừng</span>
        <span><kbd class="px-1.5 py-0.5 rounded bg-white/10 border border-white/15 font-mono text-amber-200">Enter</kbd> Xác nhận</span>
        <span><kbd class="px-1.5 py-0.5 rounded bg-white/10 border border-white/15 font-mono text-amber-200">R</kbd> / <kbd class="px-1.5 py-0.5 rounded bg-white/10 border border-white/15 font-mono text-amber-200">1-4</kbd> Vắng mặt</span>
        <span><kbd class="px-1.5 py-0.5 rounded bg-white/10 border border-white/15 font-mono text-amber-200">←/→</kbd> Đổi giải</span>
        <span><kbd class="px-1.5 py-0.5 rounded bg-white/10 border border-white/15 font-mono text-amber-200">D</kbd> Danh sách</span>
        <span><kbd class="px-1.5 py-0.5 rounded bg-white/10 border border-white/15 font-mono text-amber-200">F</kbd> Toàn màn hình</span>
        <span><kbd class="px-1.5 py-0.5 rounded bg-white/10 border border-white/15 font-mono text-amber-200">M</kbd> Âm thanh</span>
      </div>
    </footer>
  </main>
</template>
