<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import gsap from 'gsap'
import type { Participant } from '~~/shared/types/draw'
import { useDrawStore } from '~/stores/useDrawStore'
import { cryptoRandomInt } from '~/utils/cryptoRandom'
import StagePrizeBanner from '~/components/stage/StagePrizeBanner.vue'

const props = defineProps<{
  onCardLocked: (index: number) => void
  onBatchComplete: () => void
}>()

const emit = defineEmits<{
  confirm: []
  rejectCard: [cardIndex: number]
}>()

const store = useDrawStore()
const cardRefs = ref<HTMLElement[]>([])

const displaySlots = ref<Participant[]>([])
const lockedFlags = ref<boolean[]>([])
const flashFlags = ref<boolean[]>([])

let spinInterval: ReturnType<typeof setInterval> | null = null
let autoStopTimer: ReturnType<typeof setTimeout> | null = null
const cascadeTimers: Array<ReturnType<typeof setTimeout>> = []

const isFourOrMore = computed(() => store.activeCandidates.length >= 4)

const gridClass = computed(() =>
  store.activeCandidates.length === 4
    ? 'grid-cols-1 md:grid-cols-2 max-w-5xl'
    : 'grid-cols-1 md:grid-cols-3 max-w-7xl',
)

function clearTimers() {
  if (spinInterval) {
    clearInterval(spinInterval)
    spinInterval = null
  }
  if (autoStopTimer) {
    clearTimeout(autoStopTimer)
    autoStopTimer = null
  }
  while (cascadeTimers.length > 0) {
    const t = cascadeTimers.pop()
    if (t) clearTimeout(t)
  }
}

function randomDecoy(excludeId?: string): Participant {
  const pool = store.publicParticipants.length > 0
    ? store.publicParticipants
    : store.participants
  const filtered = excludeId && pool.length > 1
    ? pool.filter(p => p.id !== excludeId)
    : pool
  if (filtered.length === 0) {
    return { id: 'placeholder', fullName: '---', department: '---', enabled: true }
  }
  return filtered[cryptoRandomInt(filtered.length)]!
}

function beginSpinAnimation() {
  clearTimers()
  const count = store.activeCandidates.length
  const singleIdx = store.redrawingCardIndex

  if (singleIdx !== null) {
    displaySlots.value = store.activeCandidates.map((c, idx) =>
      idx === singleIdx ? randomDecoy(c.id) : c,
    )
    lockedFlags.value = store.activeCandidates.map((_, idx) => idx !== singleIdx)
  } else {
    displaySlots.value = Array.from({ length: count }, () => randomDecoy())
    lockedFlags.value = Array.from({ length: count }, () => false)
  }
  flashFlags.value = Array.from({ length: count }, () => false)

  spinInterval = setInterval(() => {
    displaySlots.value = displaySlots.value.map((cur, idx) =>
      lockedFlags.value[idx] ? cur : randomDecoy(cur.id),
    )
  }, 58)

    // Auto-trigger cascade after 2.4s so the 3D sphere vortex plays dramatically before shooting firework cards
  autoStopTimer = setTimeout(() => {
    if (store.status === 'SPINNING') {
      store.requestStop()
    }
  }, 2400)
}

function lockCardAtIndex(cardIdx: number) {
  const winner = store.activeCandidates[cardIdx]
  if (winner) {
    const nextDisplay = [...displaySlots.value]
    nextDisplay[cardIdx] = winner
    displaySlots.value = nextDisplay
  }
  const nextFlags = [...lockedFlags.value]
  nextFlags[cardIdx] = true
  lockedFlags.value = nextFlags

  const nextFlash = [...flashFlags.value]
  nextFlash[cardIdx] = true
  flashFlags.value = nextFlash

  props.onCardLocked(cardIdx)

  const el = cardRefs.value[cardIdx]
  if (el) {
    gsap.fromTo(
      el,
      { scale: 1.1 },
      { scale: 1, duration: 0.52, ease: 'back.out(2.3)', force3D: true },
    )
  }
}

function beginLockCascade() {
  if (autoStopTimer) {
    clearTimeout(autoStopTimer)
    autoStopTimer = null
  }

  const singleIdx = store.redrawingCardIndex
  const indicesToLock = singleIdx !== null
    ? [singleIdx]
    : store.activeCandidates.map((_, idx) => idx)

  indicesToLock.forEach((cardIdx, stepIdx) => {
    const baseDelay = stepIdx * 680

    // Brief suspense slow-step flicker right before card slams into lock
    cascadeTimers.push(
      setTimeout(() => {
        if (!lockedFlags.value[cardIdx]) {
          const nextDisplay = [...displaySlots.value]
          nextDisplay[cardIdx] = randomDecoy(nextDisplay[cardIdx]?.id)
          displaySlots.value = nextDisplay
        }
      }, Math.max(0, baseDelay - 140)),
    )

    cascadeTimers.push(
      setTimeout(() => {
        lockCardAtIndex(cardIdx)

        if (stepIdx === indicesToLock.length - 1) {
          if (spinInterval) {
            clearInterval(spinInterval)
            spinInterval = null
          }
          cascadeTimers.push(
            setTimeout(() => {
              store.completeDeceleration()
              props.onBatchComplete()
            }, 300),
          )
        }
      }, baseDelay),
    )
  })
}

watch(
  () => store.status,
  (nextStatus) => {
    if (nextStatus === 'SPINNING') {
      beginSpinAnimation()
    } else if (nextStatus === 'DECELERATING') {
      beginLockCascade()
    } else if (nextStatus === 'REVEALED') {
      clearTimers()
      displaySlots.value = [...store.activeCandidates]
      lockedFlags.value = store.activeCandidates.map(() => true)
    }
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  clearTimers()
})
</script>

<template>
  <section class="w-full px-6 xl:px-10 py-1 flex flex-col items-center justify-center space-y-4 md:space-y-5">
    <StagePrizeBanner />

    <!-- When SPINNING on full draw: showcase the 3D sphere vortex first before shooting out cards -->
    <div
      v-if="store.status === 'SPINNING' && store.redrawingCardIndex === null"
      class="min-h-[340px] flex flex-col items-center justify-end pb-4 space-y-4"
    >
      <div class="px-6 py-2.5 rounded-full bg-black/60 border border-amber-300/60 backdrop-blur-md text-amber-200 font-black text-sm md:text-lg tracking-[0.2em] uppercase shadow-xl animate-pulse">
        QUẢ CẦU ĐANG QUAY TỐC ĐỘ CAO... SẮP BẮN PHÁO HOA!
      </div>
    </div>

    <!-- Winner Cards Grid -->
    <div v-else class="w-full mx-auto grid gap-4 md:gap-5" :class="gridClass">
      <article
        v-for="(person, idx) in displaySlots"
        :key="idx"
        ref="cardRefs"
        class="relative rounded-3xl transition-colors duration-300 flex flex-col items-center justify-center text-center border-2"
        :class="[
          isFourOrMore
            ? 'p-5 md:p-6 min-h-[175px] md:min-h-[195px]'
            : 'p-6 md:p-8 min-h-[220px] md:min-h-[250px]',
          lockedFlags[idx]
            ? 'bg-gradient-to-b from-amber-500/24 via-black/68 to-black/85 gold-border-glow'
            : 'bg-black/55 border-white/20',
          flashFlags[idx] ? 'animate-winner-flash' : '',
        ]"
      >
        <div class="w-full flex items-center justify-between">
          <span
            class="px-3 py-1 rounded-full text-xs font-black tracking-wider uppercase"
            :class="lockedFlags[idx] ? 'bg-amber-300 text-stone-950 shadow' : 'bg-white/15 text-white/70'"
          >
            Giải #{{ idx + 1 }}
          </span>
          <span
            v-if="lockedFlags[idx]"
            class="px-2.5 py-0.5 rounded-full bg-emerald-500/25 border border-emerald-400/50 text-emerald-200 text-[11px] font-extrabold uppercase tracking-wider"
          >
            ★ Đã chốt
          </span>
        </div>

        <div
          class="w-full flex items-center justify-center mt-2"
          :class="isFourOrMore ? 'min-h-[3.8rem] md:min-h-[4.4rem]' : 'min-h-[4.8rem] md:min-h-[5.5rem]'"
        >
          <p
            class="font-black tracking-tight vi-display-safe text-balance break-words"
            :class="[
              isFourOrMore ? 'text-2xl sm:text-3xl xl:text-[32px]' : 'text-2xl sm:text-3xl xl:text-4xl',
              lockedFlags[idx] ? 'gold-gradient-text' : 'text-white/85 blur-[0.6px]',
            ]"
          >
            {{ person.fullName }}
          </p>
        </div>

        <span
          class="mt-2 px-4 py-1 rounded-full text-sm md:text-base font-extrabold tracking-wide"
          :class="
            lockedFlags[idx]
              ? 'bg-amber-400/20 border border-amber-300/55 text-amber-100'
              : 'bg-white/10 text-white/60'
          "
        >
          {{ person.department }}
        </span>

        <!-- Single-Card Absent Re-draw Trigger -->
        <button
          v-if="store.status === 'REVEALED'"
          type="button"
          class="mt-3 px-3.5 py-1.5 rounded-lg bg-white/10 hover:bg-red-500/30 border border-white/15 hover:border-red-300/50 text-xs text-white/80 hover:text-white font-semibold transition cursor-pointer"
          @click="emit('rejectCard', idx)"
        >
          Vắng mặt • Quay lại (Phím {{ idx + 1 }})
        </button>
      </article>
    </div>

    <!-- Action Bar when Revealed -->
    <div
      v-if="store.status === 'REVEALED'"
      class="flex flex-wrap items-center justify-center gap-4 pt-0.5"
    >
      <button
        type="button"
        class="btn-gold-shimmer whitespace-nowrap px-9 py-3.5 rounded-2xl bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-500 text-stone-950 font-black text-lg md:text-xl tracking-wide shadow-[0_0_36px_rgba(245,208,97,0.5)] hover:brightness-105 transition cursor-pointer"
        @click="emit('confirm')"
      >
        XÁC NHẬN TRAO GIẢI (ENTER)
      </button>
    </div>
  </section>
</template>
