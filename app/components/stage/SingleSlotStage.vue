<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import gsap from 'gsap'
import type { Participant } from '~~/shared/types/draw'
import { useDrawStore } from '~/stores/useDrawStore'
import { cryptoRandomInt } from '~/utils/cryptoRandom'
import StagePrizeBanner from '~/components/stage/StagePrizeBanner.vue'

const props = defineProps<{
  onTick: (velocityRatio: number) => void
  onRevealed: () => void
}>()

const emit = defineEmits<{
  stop: []
  confirm: []
  reject: []
}>()

const ITEM_HEIGHT = 144
const TARGET_INDEX = 40

const store = useDrawStore()
const reelRef = ref<HTMLElement | null>(null)
const stripItems = ref<Participant[]>([])
const landedIndex = ref<number>(TARGET_INDEX)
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

function pickRandomPeer(excludeIds: string[] = []): Participant {
  const pool = store.eligibleParticipants.length > 0
    ? store.eligibleParticipants
    : store.participants
  const excludeSet = new Set(excludeIds)
  const filtered = pool.length > 1
    ? pool.filter(p => !excludeSet.has(p.id))
    : pool
  const source = filtered.length > 0 ? filtered : pool
  if (source.length === 0) {
    return { id: 'empty', fullName: '---', department: '---', enabled: true }
  }
  return source[cryptoRandomInt(source.length)]!
}

function buildNonRepeatingStrip(count: number): Participant[] {
  const list: Participant[] = []
  let prevId = ''
  for (let i = 0; i < count; i++) {
    const next = pickRandomPeer(prevId ? [prevId] : [])
    list.push(next)
    prevId = next.id
  }
  return list
}

function startHighSpeedSpin() {
  killAnimations()
  stripItems.value = buildNonRepeatingStrip(26)
  landedIndex.value = -1
  loopOffset = 0
  lastTickRow = 0
  motionBlurPx.value = 1.4

  const maxScroll = 14 * ITEM_HEIGHT
  const step = () => {
    loopOffset += 38
    if (loopOffset >= maxScroll) {
      loopOffset -= maxScroll
    }
    const currentRow = Math.floor(loopOffset / ITEM_HEIGHT)
    if (currentRow !== lastTickRow) {
      lastTickRow = currentRow
      props.onTick(0.94)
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
  const currentRow = Math.max(0, Math.floor(loopOffset / ITEM_HEIGHT))
  const subRowOffset = loopOffset % ITEM_HEIGHT
  const visibleTop = stripItems.value[currentRow]
  const visibleMid = stripItems.value[currentRow + 1]
  const visibleBot = stripItems.value[currentRow + 2]

  killAnimations()
  const winner = store.activeCandidates[0]
  if (!winner) return

  // Preserve the currently visible 3 rows at indices 0..2 for a zero-jump velocity handoff
  const landing: Participant[] = []
  landing.push(visibleTop ?? pickRandomPeer([winner.id]))
  landing.push(visibleMid ?? pickRandomPeer([winner.id, landing[0]!.id]))
  landing.push(visibleBot ?? pickRandomPeer([winner.id, landing[1]!.id]))

  for (let i = 3; i <= TARGET_INDEX + 2; i++) {
    if (i === TARGET_INDEX) {
      landing.push(winner)
    } else {
      const prevId = landing[i - 1]?.id ?? ''
      const forbid = i === TARGET_INDEX - 1 ? [prevId, winner.id] : [prevId, winner.id]
      landing.push(pickRandomPeer(forbid))
    }
  }
  stripItems.value = landing
  landedIndex.value = TARGET_INDEX

  if (!reelRef.value) {
    store.completeDeceleration()
    props.onRevealed()
    return
  }

  const startY = -subRowOffset
  const targetY = -((TARGET_INDEX - 1) * ITEM_HEIGHT)
  const proxy = { y: startY }
  lastTickRow = 0
  gsap.set(reelRef.value, { y: startY, force3D: true })

  spinTween = gsap.to(proxy, {
    y: targetY,
    duration: 4.1,
    ease: 'power4.out',
    onUpdate: () => {
      const progress = spinTween ? spinTween.progress() : 1
      const velocityRatio = Math.max(0.06, 1 - progress)
      motionBlurPx.value = progress < 0.5 ? (1 - progress) * 1.5 : 0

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
        stripItems.value = [pickRandomPeer([winner.id]), winner, pickRandomPeer([winner.id])]
        landedIndex.value = 1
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
  <section class="w-full max-w-6xl mx-auto px-6 xl:px-10 py-2 flex flex-col items-center space-y-6">
    <StagePrizeBanner />

    <!-- 3-Row Vertical Slot Machine Viewport (3 * 144px = 432px) -->
    <div
      class="relative w-full rounded-3xl bg-black/65 border-2 border-amber-300/50 shadow-[0_28px_80px_rgba(0,0,0,0.8)] overflow-hidden"
      style="height: 432px"
    >
      <!-- Center Target Highlight Window (Row 1: top 144px, height 144px) -->
      <div
        class="absolute inset-x-3 top-[144px] h-[144px] rounded-2xl border-2 border-amber-300 bg-gradient-to-r from-amber-400/18 via-amber-300/24 to-amber-400/18 gold-border-glow pointer-events-none z-10 flex items-center justify-between px-5 transition-all duration-500"
        :class="store.status === 'REVEALED' ? 'animate-winner-flash' : ''"
      >
        <span class="text-amber-300 text-2xl md:text-3xl font-black drop-shadow">▶</span>
        <span
          v-if="store.status === 'REVEALED'"
          class="absolute -top-3.5 left-1/2 -translate-x-1/2 px-4 py-0.5 rounded-full bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-500 text-stone-950 text-xs font-black tracking-[0.18em] uppercase shadow-lg border border-white whitespace-nowrap"
        >
          ★ CHÚC MỪNG TRÚNG GIẢI ★
        </span>
        <span class="text-amber-300 text-2xl md:text-3xl font-black drop-shadow">◀</span>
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
            class="w-full h-[144px] px-12 md:px-16 flex flex-col items-center justify-center text-center select-none transition-all duration-500"
            :class="
              store.status === 'REVEALED'
                ? idx === landedIndex
                  ? 'opacity-100 scale-[1.03]'
                  : 'opacity-20 scale-90 blur-[1px]'
                : 'opacity-100'
            "
          >
            <p
              class="text-3xl sm:text-4xl xl:text-[54px] font-black tracking-tight vi-display-safe max-w-full truncate"
              :class="
                store.status === 'REVEALED' && idx === landedIndex
                  ? 'gold-gradient-text'
                  : 'text-white'
              "
            >
              {{ item.fullName }}
            </p>
            <span class="mt-1.5 text-sm md:text-base font-extrabold uppercase tracking-[0.18em] text-amber-200/90">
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
        class="btn-gold-shimmer whitespace-nowrap px-10 py-4 rounded-2xl bg-gradient-to-r from-red-500 via-amber-400 to-yellow-300 text-stone-950 font-black text-xl tracking-wider uppercase shadow-[0_0_40px_rgba(245,208,97,0.6)] hover:brightness-105 transition cursor-pointer"
        @click="emit('stop')"
      >
        CHỐT NGƯỜI MAY MẮN (SPACE)
      </button>

      <p
        v-else-if="store.status === 'DECELERATING'"
        class="text-lg md:text-2xl font-extrabold tracking-widest uppercase text-amber-300 animate-pulse"
      >
        Đang tìm chủ nhân may mắn...
      </p>

      <template v-else-if="store.status === 'REVEALED'">
        <button
          type="button"
          class="btn-gold-shimmer whitespace-nowrap px-9 py-4 rounded-2xl bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-500 text-stone-950 font-black text-lg md:text-xl tracking-wide shadow-[0_0_36px_rgba(245,208,97,0.55)] hover:brightness-105 transition cursor-pointer"
          @click="emit('confirm')"
        >
          XÁC NHẬN TRAO GIẢI (ENTER)
        </button>
        <button
          type="button"
          class="whitespace-nowrap px-6 py-4 rounded-2xl bg-white/10 hover:bg-red-500/30 border border-white/20 hover:border-red-300/50 text-white font-bold text-base transition cursor-pointer"
          @click="emit('reject')"
        >
          Vắng mặt • Quay lại (R)
        </button>
      </template>
    </div>
  </section>
</template>
