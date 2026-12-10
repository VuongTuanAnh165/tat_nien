<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import gsap from 'gsap'
import type { Participant } from '~~/shared/types/draw'
import { useDrawStore } from '~/stores/useDrawStore'
import { cryptoRandomInt } from '~/utils/cryptoRandom'

const props = defineProps<{
  onTick: (velocityRatio: number) => void
  onRevealed: () => void
}>()

const emit = defineEmits<{
  stop: []
  confirm: []
  reject: []
}>()

const ITEM_HEIGHT = 128
const TARGET_INDEX = 36

const store = useDrawStore()
const reelRef = ref<HTMLElement | null>(null)
const stripItems = ref<Participant[]>([])
const motionBlurPx = ref(0)

let spinTween: gsap.core.Tween | null = null
let loopFrame: number | null = null
let loopOffset = 0
let lastTickRow = -1

function killAnimations() {
  if (spinTween) {
    spinTween.kill()
    spinTween = null
  }
  if (loopFrame !== null && typeof cancelAnimationFrame !== 'undefined') {
    cancelAnimationFrame(loopFrame)
    loopFrame = null
  }
}

function pickRandomPeer(excludeId?: string): Participant {
  const pool = store.eligibleParticipants.length > 0
    ? store.eligibleParticipants
    : store.participants
  const filtered = excludeId && pool.length > 1
    ? pool.filter(p => p.id !== excludeId)
    : pool
  if (filtered.length === 0) {
    return { id: 'empty', fullName: '---', department: '---', enabled: true }
  }
  return filtered[cryptoRandomInt(filtered.length)]!
}

function buildLoopStrip(count = 24): Participant[] {
  return Array.from({ length: count }, () => pickRandomPeer())
}

function startHighSpeedSpin() {
  killAnimations()
  stripItems.value = buildLoopStrip(24)
  loopOffset = 0
  lastTickRow = 0
  motionBlurPx.value = 1.4

  const maxScroll = 12 * ITEM_HEIGHT
  const step = () => {
    loopOffset += 36
    if (loopOffset >= maxScroll) {
      loopOffset -= maxScroll
    }
    const currentRow = Math.floor(loopOffset / ITEM_HEIGHT)
    if (currentRow !== lastTickRow) {
      lastTickRow = currentRow
      props.onTick(0.92)
    }
    if (reelRef.value) {
      gsap.set(reelRef.value, { y: -loopOffset, force3D: true })
    }
    loopFrame = requestAnimationFrame(step)
  }

  if (typeof requestAnimationFrame !== 'undefined') {
    loopFrame = requestAnimationFrame(step)
  }
}

function decelerateToWinner() {
  killAnimations()
  const winner = store.activeCandidates[0]
  if (!winner) return

  // Build 39-item landing strip with winner at TARGET_INDEX (36) and near-miss peers around it
  const landing: Participant[] = []
  for (let i = 0; i <= TARGET_INDEX + 2; i++) {
    if (i === TARGET_INDEX) {
      landing.push(winner)
    } else {
      landing.push(pickRandomPeer(winner.id))
    }
  }
  stripItems.value = landing

  if (!reelRef.value) {
    store.completeDeceleration()
    props.onRevealed()
    return
  }

  const targetY = -((TARGET_INDEX - 1) * ITEM_HEIGHT)
  const proxy = { y: 0 }
  lastTickRow = 0
  gsap.set(reelRef.value, { y: 0, force3D: true })

  spinTween = gsap.to(proxy, {
    y: targetY,
    duration: 3.6,
    ease: 'power4.out',
    onUpdate: () => {
      const progress = spinTween ? spinTween.progress() : 1
      const velocityRatio = Math.max(0.08, 1 - progress)
      motionBlurPx.value = progress < 0.55 ? (1 - progress) * 1.5 : 0

      const row = Math.floor(Math.abs(proxy.y) / ITEM_HEIGHT)
      if (row !== lastTickRow) {
        lastTickRow = row
        props.onTick(velocityRatio)
      }
      if (reelRef.value) {
        gsap.set(reelRef.value, { y: proxy.y, force3D: true })
      }
    },
    onComplete: () => {
      motionBlurPx.value = 0
      store.completeDeceleration()
      props.onRevealed()
    },
  })
}

watch(
  () => store.status,
  (next) => {
    if (next === 'SPINNING') {
      startHighSpeedSpin()
    } else if (next === 'DECELERATING') {
      decelerateToWinner()
    } else if (next === 'REVEALED') {
      killAnimations()
      motionBlurPx.value = 0
      const winner = store.activeCandidates[0]
      if (winner && stripItems.value.length === 0) {
        stripItems.value = [pickRandomPeer(winner.id), winner, pickRandomPeer(winner.id)]
        if (reelRef.value) {
          gsap.set(reelRef.value, { y: 0, force3D: true })
        }
      }
    }
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  killAnimations()
})
</script>

<template>
  <section class="w-full max-w-5xl mx-auto px-6 py-2 flex flex-col items-center space-y-6">
    <!-- Docked Prize Pill -->
    <div
      class="px-5 py-2.5 rounded-2xl bg-black/45 border border-amber-300/40 backdrop-blur-md flex items-center gap-4 shadow-lg"
    >
      <div class="w-12 h-12 rounded-xl bg-white p-1.5 flex items-center justify-center shrink-0">
        <img :src="store.currentRound.imageUrl" :alt="store.currentRound.prizeName" class="max-h-full max-w-full object-contain" />
      </div>
      <div>
        <p class="text-xs font-bold uppercase tracking-[0.2em] text-amber-300">
          {{ store.currentRound.tierLabel }}
        </p>
        <h2 class="text-xl md:text-2xl font-black text-white">
          {{ store.currentRound.prizeName }}
        </h2>
      </div>
    </div>

    <!-- 3-Row Vertical 3D Slot Machine Viewport (3 * 128px = 384px) -->
    <div
      class="relative w-full rounded-3xl bg-black/60 border-2 border-amber-300/45 shadow-[0_24px_72px_rgba(0,0,0,0.75)] overflow-hidden"
      style="height: 384px"
    >
      <!-- Center Target Highlight Window (Row 1: top 128px, height 128px) -->
      <div
        class="absolute inset-x-3 top-[128px] h-[128px] rounded-2xl border-2 border-amber-300 bg-gradient-to-r from-amber-400/15 via-amber-300/22 to-amber-400/15 gold-border-glow pointer-events-none z-10 flex items-center justify-between px-4"
      >
        <span class="text-amber-300 text-2xl font-black drop-shadow">▶</span>
        <span class="text-amber-300 text-2xl font-black drop-shadow">◀</span>
      </div>

      <!-- Scrolling Reel Strip -->
      <div class="w-full h-full slot-mask-fade overflow-hidden">
        <div
          ref="reelRef"
          class="w-full will-change-transform"
          :style="{ filter: motionBlurPx > 0 ? `blur(${motionBlurPx.toFixed(2)}px)` : 'none' }"
        >
          <div
            v-for="(item, idx) in stripItems"
            :key="`${item.id}-${idx}`"
            class="w-full h-[128px] px-12 flex flex-col items-center justify-center text-center select-none"
          >
            <p
              class="text-3xl sm:text-4xl xl:text-6xl font-black tracking-tight truncate max-w-full"
              :class="
                store.status === 'REVEALED' && item.id === store.activeCandidates[0]?.id
                  ? 'gold-gradient-text scale-105 transition-transform duration-300'
                  : 'text-white'
              "
            >
              {{ item.fullName }}
            </p>
            <span class="mt-1.5 text-sm md:text-lg font-bold uppercase tracking-widest text-amber-200/90">
              {{ item.department }}
            </span>
          </div>
        </div>
      </div>
    </div>

    <!-- Interactive Stage Controls -->
    <div class="min-h-[64px] flex flex-wrap items-center justify-center gap-4">
      <button
        v-if="store.status === 'SPINNING'"
        type="button"
        class="px-9 py-4 rounded-2xl bg-gradient-to-r from-red-500 via-amber-400 to-yellow-300 text-stone-950 font-black text-xl tracking-wider uppercase shadow-[0_0_36px_rgba(245,208,97,0.55)] hover:brightness-105 transition cursor-pointer"
        @click="emit('stop')"
      >
        CHỐT NGƯỜI MAY MẮN (SPACE)
      </button>

      <p
        v-else-if="store.status === 'DECELERATING'"
        class="text-lg md:text-xl font-bold tracking-widest uppercase text-amber-300 animate-pulse"
      >
        Đang tìm chủ nhân may mắn...
      </p>

      <template v-else-if="store.status === 'REVEALED'">
        <button
          type="button"
          class="px-8 py-3.5 rounded-2xl bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-500 text-stone-950 font-black text-lg tracking-wide shadow-[0_0_32px_rgba(245,208,97,0.5)] hover:brightness-105 transition cursor-pointer"
          @click="emit('confirm')"
        >
          XÁC NHẬN TRAO GIẢI (ENTER)
        </button>
        <button
          type="button"
          class="px-6 py-3.5 rounded-2xl bg-white/10 hover:bg-red-500/30 border border-white/20 hover:border-red-300/50 text-white font-bold text-base transition cursor-pointer"
          @click="emit('reject')"
        >
          Vắng mặt • Quay lại (R)
        </button>
      </template>
    </div>
  </section>
</template>
