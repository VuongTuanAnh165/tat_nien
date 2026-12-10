<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import gsap from 'gsap'
import type { Participant } from '~~/shared/types/draw'
import { useDrawStore } from '~/stores/useDrawStore'
import { cryptoRandomInt } from '~/utils/cryptoRandom'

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

let spinInterval: ReturnType<typeof setInterval> | null = null
let autoStopTimer: ReturnType<typeof setTimeout> | null = null
const cascadeTimers: Array<ReturnType<typeof setTimeout>> = []

const gridClass = computed(() =>
  store.activeCandidates.length === 4
    ? 'grid-cols-1 md:grid-cols-2 max-w-5xl'
    : 'grid-cols-1 md:grid-cols-3 max-w-6xl',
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

function randomDecoy(): Participant {
  const pool = store.eligibleParticipants.length > 0
    ? store.eligibleParticipants
    : store.participants
  if (pool.length === 0) {
    return { id: 'placeholder', fullName: '---', department: '---', enabled: true }
  }
  return pool[cryptoRandomInt(pool.length)]!
}

function beginSpinAnimation() {
  clearTimers()
  const count = store.activeCandidates.length
  const singleIdx = store.redrawingCardIndex

  if (singleIdx !== null) {
    displaySlots.value = store.activeCandidates.map((c, idx) =>
      idx === singleIdx ? randomDecoy() : c,
    )
    lockedFlags.value = store.activeCandidates.map((_, idx) => idx !== singleIdx)
  } else {
    displaySlots.value = Array.from({ length: count }, () => randomDecoy())
    lockedFlags.value = Array.from({ length: count }, () => false)
  }

  spinInterval = setInterval(() => {
    displaySlots.value = displaySlots.value.map((cur, idx) =>
      lockedFlags.value[idx] ? cur : randomDecoy(),
    )
  }, 58)

  // Auto-trigger cascade after 3.0s if operator has not manually hit Space to stop
  autoStopTimer = setTimeout(() => {
    if (store.status === 'SPINNING') {
      store.requestStop()
    }
  }, 3000)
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
    const delay = stepIdx * 650
    cascadeTimers.push(
      setTimeout(() => {
        const winner = store.activeCandidates[cardIdx]
        if (winner) {
          const nextDisplay = [...displaySlots.value]
          nextDisplay[cardIdx] = winner
          displaySlots.value = nextDisplay
        }
        const nextFlags = [...lockedFlags.value]
        nextFlags[cardIdx] = true
        lockedFlags.value = nextFlags

        props.onCardLocked(cardIdx)

        const el = cardRefs.value[cardIdx]
        if (el) {
          gsap.fromTo(
            el,
            { scale: 1.08 },
            { scale: 1, duration: 0.45, ease: 'back.out(2.2)', force3D: true },
          )
        }

        if (stepIdx === indicesToLock.length - 1) {
          if (spinInterval) {
            clearInterval(spinInterval)
            spinInterval = null
          }
          cascadeTimers.push(
            setTimeout(() => {
              store.completeDeceleration()
              props.onBatchComplete()
            }, 260),
          )
        }
      }, delay),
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
  <section class="w-full px-6 py-2 flex flex-col items-center justify-center space-y-6">
    <!-- Compact Docked Prize Banner -->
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

    <!-- Winner Cards Grid -->
    <div class="w-full mx-auto grid gap-5 md:gap-6" :class="gridClass">
      <article
        v-for="(person, idx) in displaySlots"
        :key="idx"
        ref="cardRefs"
        class="relative rounded-3xl p-6 md:p-8 transition-colors duration-300 flex flex-col items-center justify-center text-center min-h-[190px] md:min-h-[220px] border-2"
        :class="[
          lockedFlags[idx]
            ? 'bg-gradient-to-b from-amber-500/22 via-black/65 to-black/80 gold-border-glow'
            : 'bg-black/50 border-white/20',
        ]"
      >
        <span
          class="absolute top-3.5 left-4 px-2.5 py-0.5 rounded-full text-xs font-extrabold tracking-wider uppercase"
          :class="lockedFlags[idx] ? 'bg-amber-300 text-stone-950' : 'bg-white/15 text-white/70'"
        >
          Giải #{{ idx + 1 }}
        </span>

        <p
          class="mt-3 text-2xl sm:text-3xl xl:text-4xl font-black tracking-tight leading-snug break-words"
          :class="lockedFlags[idx] ? 'gold-gradient-text' : 'text-white/85 blur-[0.6px]'"
        >
          {{ person.fullName }}
        </p>

        <span
          class="mt-3 px-4 py-1.5 rounded-full text-sm md:text-base font-bold tracking-wide"
          :class="
            lockedFlags[idx]
              ? 'bg-amber-400/20 border border-amber-300/50 text-amber-100'
              : 'bg-white/10 text-white/60'
          "
        >
          {{ person.department }}
        </span>

        <!-- Single-Card Absent Re-draw Trigger -->
        <button
          v-if="store.status === 'REVEALED'"
          type="button"
          class="mt-4 px-3 py-1 rounded-lg bg-white/10 hover:bg-red-500/30 border border-white/15 hover:border-red-300/50 text-xs text-white/75 hover:text-white font-semibold transition cursor-pointer"
          @click="emit('rejectCard', idx)"
        >
          Vắng mặt • Quay lại (Phím {{ idx + 1 }})
        </button>
      </article>
    </div>

    <!-- Action Hint Bar when Revealed -->
    <div
      v-if="store.status === 'REVEALED'"
      class="flex flex-wrap items-center justify-center gap-4 pt-1"
    >
      <button
        type="button"
        class="px-8 py-3.5 rounded-2xl bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-500 text-stone-950 font-black text-lg tracking-wide shadow-[0_0_32px_rgba(245,208,97,0.45)] hover:brightness-105 transition cursor-pointer"
        @click="emit('confirm')"
      >
        XÁC NHẬN TRAO GIẢI (ENTER)
      </button>
    </div>
  </section>
</template>
