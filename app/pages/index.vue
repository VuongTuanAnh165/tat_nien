<script setup lang="ts">
import { watch } from 'vue'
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

const store = useDrawStore()
const sound = useSoundEngine(() => store.isMuted)
const confetti = useConfetti()

function triggerSpace() {
  sound.unlockAudio()
  const before = store.status
  const after = store.handleSpaceAction()
  if (before === 'IDLE' && after === 'SPINNING') {
    confetti.clearConfetti()
    sound.playSpinLoop()
  } else if (before === 'SPINNING' && after === 'DECELERATING') {
    sound.stopSpinLoop()
  } else if (before === 'SPINNING_PERSON' && after === 'DECELERATING_PERSON') {
    // Keep drumroll intensifying through deceleration until reveal!
  }
}

function triggerConfirm() {
  sound.unlockAudio()
  if (store.status === 'REVEALED') {
    store.confirmCurrentWinners()
    notifyStoreMutated()
  } else if (store.status === 'IDLE' && store.isRoundCompleted) {
    store.stepRound(1)
    notifyStoreMutated()
  }
}

function triggerRejectCurrent() {
  sound.unlockAudio()
  if (store.status !== 'REVEALED') return
  if (store.rejectAndRedrawCurrent()) {
    confetti.clearConfetti()
    sound.playSpinLoop()
    notifyStoreMutated()
  }
}

function triggerRejectCard(cardIndex: number) {
  sound.unlockAudio()
  if (store.rejectSingleBatchCard(cardIndex)) {
    sound.playSpinLoop()
    notifyStoreMutated()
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
      sound.stopAllSounds()
      confetti.clearConfetti()
      store.selectRound(cmd.roundId)
      break
    case 'SET_THEME':
      store.setTheme(cmd.theme)
      break
    case 'TOGGLE_MUTE':
      store.toggleMute()
      if (store.isMuted) sound.stopAllSounds()
      break
  }
}

const { broadcastStageSnapshot, notifyStoreMutated } = useStageChannel({
  onCommand: handleRemoteCommand,
  onStoreMutated: () => {
    store.$hydrate()
  },
})

const { isCursorHidden } = useStageHotkeys({
  onSpace: triggerSpace,
  onConfirm: triggerConfirm,
  onRejectCurrent: triggerRejectCurrent,
  onRejectCard: triggerRejectCard,
  onStepRound: (dir) => {
    if (store.stepRound(dir)) {
      confetti.clearConfetti()
      notifyStoreMutated()
    }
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
})

// Push live snapshots to /admin Director Desk whenever stage state changes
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
    broadcastStageSnapshot({
      status: store.status,
      currentRoundId: store.currentRoundId,
      activeCandidates: store.activeCandidates,
      lockedDepartment: store.lockedDepartment,
      redrawingCardIndex: store.redrawingCardIndex,
      lastError: store.lastError,
      updatedAt: Date.now(),
    })
  },
  { deep: true },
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
    <!-- Ambient Golden Radial Spotlight & Corner Glows -->
    <div
      class="pointer-events-none absolute inset-0 transition-opacity duration-700"
      :class="
        store.currentRound.mode === 'two-stage' && store.status !== 'IDLE'
          ? 'bg-[radial-gradient(circle_at_center,transparent_28%,rgba(0,0,0,0.72)_100%)] opacity-100'
          : 'opacity-0'
      "
    />

    <StageHeader />

    <!-- Center Stage Arena -->
    <div class="relative z-10 flex-1 flex items-center justify-center py-2">
      <PrizeShowcase
        v-if="store.status === 'IDLE'"
        @start="triggerSpace"
        @next-round="store.stepRound(1)"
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

    <!-- Discreet Hotkey Footer (Fades away while spinning) -->
    <footer
      class="z-10 px-6 pb-3 pt-1 flex items-center justify-between text-[11px] text-white/35 select-none transition-opacity duration-500"
      :class="store.status === 'IDLE' || store.status === 'REVEALED' ? 'opacity-100' : 'opacity-0'"
    >
      <span>AN CƯỜNG BUILDING MATERIALS • YEAR END PARTY</span>
      <span class="hidden md:inline">
        Phím tắt: [Space] Quay/Dừng • [Enter] Xác nhận • [R / 1-4] Vắng mặt • [←/→] Chuyển giải • [F] Toàn màn hình • [M] Âm thanh
      </span>
    </footer>
  </main>
</template>
