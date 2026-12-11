<script setup lang="ts">
import { computed } from 'vue'
import { useDrawStore } from '~/stores/useDrawStore'

// Operator-only controls: hidden on the LED unless the mouse moves or an error needs attention
defineProps<{ visible: boolean }>()

const emit = defineEmits<{
  space: []
  confirm: []
  reject: []
  rejectCard: [cardIndex: number]
  nextRound: []
  toggleFullSphere: []
  toggleMute: []
}>()

const store = useDrawStore()

const primaryLabel = computed(() => {
  switch (store.status) {
    case 'IDLE':
      return store.isRoundCompleted || store.participants.length === 0 ? null : 'Bắt đầu quay'
    case 'SPINNING':
    case 'SPINNING_PERSON':
      return 'Dừng'
    case 'DEPT_LOCKED':
    case 'TOP5_READY':
      return 'Tiếp tục'
    case 'TOP5_ELIMINATING':
      return 'Loại tiếp'
    default:
      return null
  }
})

const isBatchRevealed = computed(() => store.status === 'REVEALED' && store.currentRound.mode === 'batch')
</script>

<template>
  <div
    class="absolute right-[1.5vw] bottom-[2vh] z-40 max-w-[46vw] flex flex-col items-end gap-2 transition-opacity duration-300"
    :class="visible ? 'opacity-100' : 'opacity-0 pointer-events-none'"
  >
    <p
      v-if="store.lastError"
      role="alert"
      class="px-4 py-2 rounded-xl bg-red-950/90 border border-red-400/60 text-red-100 text-sm font-semibold"
    >
      {{ store.lastError }}
    </p>
    <div class="flex flex-wrap justify-end items-center gap-2 px-3 py-2 rounded-2xl bg-black/75 border border-white/15 backdrop-blur text-sm font-semibold text-white">
      <button v-if="primaryLabel" type="button" class="dock-btn dock-primary" @click="emit('space')">
        {{ primaryLabel }} <kbd>Space</kbd>
      </button>
      <template v-if="store.status === 'REVEALED'">
        <button type="button" class="dock-btn dock-primary" @click="emit('confirm')">
          Xác nhận <kbd>Enter</kbd>
        </button>
        <template v-if="isBatchRevealed">
          <button
            v-for="(_, idx) in store.activeCandidates"
            :key="idx"
            type="button"
            class="dock-btn"
            @click="emit('rejectCard', idx)"
          >
            Vắng #{{ idx + 1 }} <kbd>{{ idx + 1 }}</kbd>
          </button>
        </template>
        <button v-else type="button" class="dock-btn" @click="emit('reject')">
          Vắng mặt <kbd>R</kbd>
        </button>
      </template>
      <template v-if="store.status === 'IDLE'">
        <button v-if="store.isRoundCompleted" type="button" class="dock-btn dock-primary" @click="emit('nextRound')">
          Lượt tiếp <kbd>→</kbd>
        </button>
        <button type="button" class="dock-btn" @click="emit('toggleFullSphere')">
          {{ store.isSphereFullView ? 'Hiện quà' : 'Toàn cầu' }} <kbd>V</kbd>
        </button>
      </template>
      <button type="button" class="dock-btn" :aria-pressed="store.isMuted" @click="emit('toggleMute')">
        {{ store.isMuted ? 'Đang tắt tiếng' : 'Tiếng: bật' }} <kbd>M</kbd>
      </button>
    </div>
  </div>
</template>

<style scoped>
.dock-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.45rem 0.8rem;
  border-radius: 0.6rem;
  background: rgba(255, 255, 255, 0.1);
  border: 1px solid rgba(255, 255, 255, 0.16);
  cursor: pointer;
  transition: background 0.15s;
}
.dock-btn:hover {
  background: rgba(255, 255, 255, 0.2);
}
.dock-btn:focus-visible {
  outline: 2px solid #f5d061;
}
.dock-primary {
  background: #f5d061;
  color: #1c1003;
  border-color: #fff3b8;
}
.dock-primary:hover {
  background: #ffe28a;
}
kbd {
  font-family: ui-monospace, monospace;
  font-size: 0.72rem;
  padding: 0 0.3rem;
  border-radius: 0.3rem;
  background: rgba(0, 0, 0, 0.25);
}
</style>
