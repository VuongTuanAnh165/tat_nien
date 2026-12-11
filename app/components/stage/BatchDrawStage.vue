<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import gsap from 'gsap'
import { useDrawStore } from '~/stores/useDrawStore'
import StagePrizeBanner from '~/components/stage/StagePrizeBanner.vue'

const props = defineProps<{
  onCardLocked: (index: number) => void
  onBatchComplete: () => void
}>()

const store = useDrawStore()
const rootRef = ref<HTMLElement | null>(null)
const cometRef = ref<HTMLElement | null>(null)
const cardRefs = ref<HTMLElement[]>([])
const lockedFlags = ref<boolean[]>([])

const CARD_STEP_MS = 900
const COMET_FLIGHT_SEC = 0.4

let autoStopTimer: ReturnType<typeof setTimeout> | null = null
const cascadeTimers: Array<ReturnType<typeof setTimeout>> = []
const tweens: gsap.core.Animation[] = []

const showCards = computed(() => !(store.status === 'SPINNING' && store.redrawingCardIndex === null))
const nameFontSize = computed(() => (store.activeCandidates.length >= 4 ? 'max(30px, 4.6vh)' : 'max(32px, 5.2vh)'))

function clearTimers() {
  if (autoStopTimer) {
    clearTimeout(autoStopTimer)
    autoStopTimer = null
  }
  while (cascadeTimers.length > 0) clearTimeout(cascadeTimers.pop())
  while (tweens.length > 0) tweens.pop()?.kill()
}

function setLocked(idx: number, value: boolean) {
  const next = [...lockedFlags.value]
  next[idx] = value
  lockedFlags.value = next
}

function revealCard(idx: number) {
  setLocked(idx, true)
  props.onCardLocked(idx)
  const card = cardRefs.value[idx]
  if (card) {
    tweens.push(gsap.fromTo(card, { scale: 1.08 }, { scale: 1, duration: 0.5, ease: 'back.out(2.2)', force3D: true }))
  }
}

// A gold comet flies from the sphere centre into the card, then the card opens
function launchComet(idx: number) {
  const root = rootRef.value
  const comet = cometRef.value
  const card = cardRefs.value[idx]
  if (!root || !comet || !card) {
    revealCard(idx)
    return
  }
  const rb = root.getBoundingClientRect()
  const cb = card.getBoundingClientRect()
  const tl = gsap.timeline()
  tl.set(comet, { x: rb.width / 2, y: rb.height * 0.53, opacity: 1, scale: 0.6 })
    .to(comet, {
      x: cb.left - rb.left + cb.width / 2,
      y: cb.top - rb.top + cb.height / 2,
      scale: 1.4,
      duration: COMET_FLIGHT_SEC,
      ease: 'power2.in',
    })
    .add(() => revealCard(idx))
    .to(comet, { opacity: 0, scale: 3.2, duration: 0.3, ease: 'power1.out' })
  tweens.push(tl)
}

function beginSpin() {
  clearTimers()
  const redrawIdx = store.redrawingCardIndex
  lockedFlags.value = store.activeCandidates.map((_, idx) => redrawIdx !== null && idx !== redrawIdx)
  // The sphere vortex plays briefly, then the cards start receiving comets on their own
  autoStopTimer = setTimeout(() => {
    if (store.status === 'SPINNING') store.requestStop()
  }, 2400)
}

function beginCascade() {
  if (autoStopTimer) {
    clearTimeout(autoStopTimer)
    autoStopTimer = null
  }
  const redrawIdx = store.redrawingCardIndex
  const indices = redrawIdx !== null ? [redrawIdx] : store.activeCandidates.map((_, idx) => idx)
  if (redrawIdx === null) lockedFlags.value = store.activeCandidates.map(() => false)

  indices.forEach((idx, step) => {
    const at = 250 + step * CARD_STEP_MS
    cascadeTimers.push(setTimeout(() => launchComet(idx), at))
    if (step === indices.length - 1) {
      cascadeTimers.push(
        setTimeout(() => {
          store.completeDeceleration()
          props.onBatchComplete()
        }, at + COMET_FLIGHT_SEC * 1000 + 450),
      )
    }
  })
}

watch(
  () => store.status,
  (next) => {
    if (next === 'SPINNING') {
      beginSpin()
    } else if (next === 'DECELERATING') {
      beginCascade()
    } else if (next === 'REVEALED') {
      clearTimers()
      lockedFlags.value = store.activeCandidates.map(() => true)
    }
  },
  { immediate: true, flush: 'post' },
)

onBeforeUnmount(clearTimers)
</script>

<template>
  <div ref="rootRef" class="absolute inset-0">
    <div
      v-if="showCards"
      class="absolute inset-x-[4vw] top-[20vh] bottom-[22vh] flex items-center justify-center gap-[1.8vw]"
    >
      <article
        v-for="(person, idx) in store.activeCandidates"
        :key="idx"
        ref="cardRefs"
        class="solid-card relative flex-1 max-w-[28vw] min-h-[34vh] px-[1.6vw] py-[3vh] flex flex-col items-center justify-center text-center transition-[border-color,box-shadow] duration-500"
        :class="{ 'is-won': lockedFlags[idx] }"
      >
        <span class="absolute top-[2vh] label-caps">Giải #{{ idx + 1 }}</span>
        <template v-if="lockedFlags[idx]">
          <p
            class="font-extrabold gold-gradient-text vi-display-safe text-balance-safe"
            :style="{ fontSize: nameFontSize }"
          >
            {{ person.fullName }}
          </p>
          <p class="mt-[1vh] font-semibold text-white/80 text-balance-safe" style="font-size: var(--fs-body)">
            {{ person.department }}
          </p>
        </template>
        <p v-else class="font-black text-amber-200/25 animate-pulse" style="font-size: var(--fs-hero)" aria-label="Đang chờ kết quả">
          ?
        </p>
      </article>
    </div>

    <span
      ref="cometRef"
      aria-hidden="true"
      class="absolute left-0 top-0 -ml-[2vh] -mt-[2vh] w-[4vh] h-[4vh] rounded-full opacity-0 pointer-events-none bg-[radial-gradient(circle,#fffbe0_0%,#f5d061_35%,rgba(245,208,97,0)_70%)] shadow-[0_0_4vh_2vh_rgba(245,208,97,0.55)]"
    />

    <StagePrizeBanner />
  </div>
</template>
