<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import gsap from 'gsap'
import { useDrawStore } from '~/stores/useDrawStore'
import { useStagePluck } from '~/composables/useStagePluck'
import { useStageSound } from '~/composables/useSoundEngine'
import { flyLabel } from '~/utils/flyLabel'
import StagePrizeBanner from '~/components/stage/StagePrizeBanner.vue'

const props = defineProps<{
  onCardLocked: (index: number) => void
  onBatchComplete: () => void
}>()

const store = useDrawStore()
const pluck = useStagePluck()
const sfx = useStageSound()
const cardRefs = ref<Array<HTMLElement | null>>([])
const lockedFlags = ref<boolean[]>([])

let autoStopTimer: ReturnType<typeof setTimeout> | null = null
const timers: Array<ReturnType<typeof setTimeout>> = []
const tweens: gsap.core.Animation[] = []
let runId = 0

// While names are being picked the row sits low and compact under the sphere; the result fills the stage
const isDrawing = computed(() => store.status === 'SPINNING' || store.status === 'DECELERATING')
const nameFontSize = computed(() => {
  if (isDrawing.value) return 'max(22px, 3.2vh)'
  return store.activeCandidates.length >= 4 ? 'max(30px, 4.6vh)' : 'max(32px, 5.2vh)'
})

function compactFontPx(): number {
  return typeof window !== 'undefined' ? Math.max(22, window.innerHeight * 0.032) : 22
}

function clearTimers() {
  if (autoStopTimer) {
    clearTimeout(autoStopTimer)
    autoStopTimer = null
  }
  while (timers.length > 0) clearTimeout(timers.pop())
  while (tweens.length > 0) tweens.pop()?.kill()
}

function wait(ms: number): Promise<void> {
  return new Promise(resolve => timers.push(setTimeout(resolve, ms)))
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
    tweens.push(gsap.fromTo(card, { scale: 1.1 }, { scale: 1, duration: 0.55, ease: 'back.out(2.4)', force3D: true, clearProps: 'transform' }))
  }
}

function beginSpin() {
  runId++
  clearTimers()
  const redrawIdx = store.redrawingCardIndex
  lockedFlags.value = store.activeCandidates.map((_, idx) => redrawIdx !== null && idx !== redrawIdx)
  // The sphere spins briefly, then brakes and starts handing names out on its own
  autoStopTimer = setTimeout(() => {
    if (store.status === 'SPINNING') store.requestStop()
  }, redrawIdx !== null ? 1600 : 2400)
}

// One name at a time: the sphere turns it to the front, it glows, lifts off and flies into its card.
// The next lock starts while the previous name is still in the air, so the rhythm never stalls.
async function pluckNames() {
  const token = ++runId
  if (autoStopTimer) {
    clearTimeout(autoStopTimer)
    autoStopTimer = null
  }
  const redrawIdx = store.redrawingCardIndex
  const indices = redrawIdx !== null ? [redrawIdx] : store.activeCandidates.map((_, idx) => idx)
  if (redrawIdx === null) lockedFlags.value = store.activeCandidates.map(() => false)
  const lockSec = Math.min(1.1, Math.max(0.6, 8 / indices.length))
  const flights: Promise<void>[] = []

  for (const [step, idx] of indices.entries()) {
    const person = store.activeCandidates[idx]
    if (!person) continue
    const rect = await pluck.lockOn(person.id, lockSec)
    if (token !== runId) return
    sfx?.playPluck(step)
    const card = cardRefs.value[idx]
    const flight = card
      ? flyLabel({
          text: person.fullName,
          from: rect,
          to: card,
          toFontPx: compactFontPx(),
          durationSec: 0.7,
          onLaunch: (a, b, sec) => sfx?.playWhoosh(a, b, sec),
        })
      : Promise.resolve()
    flights.push(flight.then(() => {
      if (token === runId) revealCard(idx)
    }))
  }
  await Promise.all(flights)
  if (token !== runId) return
  pluck.release()
  await wait(450)
  if (token !== runId || store.status !== 'DECELERATING') return
  store.completeDeceleration()
  props.onBatchComplete()
}

watch(
  () => store.status,
  (next) => {
    if (next === 'SPINNING') {
      beginSpin()
    } else if (next === 'DECELERATING') {
      pluckNames()
    } else {
      runId++
      clearTimers()
      if (next === 'REVEALED') lockedFlags.value = store.activeCandidates.map(() => true)
    }
  },
  { immediate: true, flush: 'post' },
)

onBeforeUnmount(() => {
  runId++
  clearTimers()
  pluck.release()
})
</script>

<template>
  <div class="absolute inset-0">
    <div
      class="absolute inset-x-[4vw] flex items-center justify-center gap-[1.8vw] transition-[top,bottom] duration-700 ease-out"
      :class="isDrawing ? 'top-[64vh] bottom-[17vh]' : 'top-[20vh] bottom-[22vh]'"
    >
      <article
        v-for="(person, idx) in store.activeCandidates"
        :key="idx"
        :ref="(el) => { cardRefs[idx] = el as HTMLElement | null }"
        class="solid-card relative flex-1 max-w-[28vw] h-full px-[1.6vw] flex flex-col items-center justify-center text-center transition-[border-color,box-shadow] duration-500"
        :class="[{ 'is-won': lockedFlags[idx] }, isDrawing ? 'py-[1.2vh]' : 'py-[3vh]']"
      >
        <span class="absolute top-[1.4vh] label-caps">Giải #{{ idx + 1 }}</span>
        <template v-if="lockedFlags[idx]">
          <p
            class="font-extrabold gold-gradient-text vi-display-safe text-balance-safe"
            :style="{ fontSize: nameFontSize }"
          >
            {{ person.fullName }}
          </p>
          <p
            v-if="!isDrawing"
            class="mt-[1vh] font-semibold text-white/80 text-balance-safe"
            style="font-size: var(--fs-body)"
          >
            {{ person.department }}
          </p>
        </template>
        <p
          v-else
          class="font-black text-amber-200/25 animate-pulse"
          :style="{ fontSize: isDrawing ? 'max(30px, 5vh)' : 'var(--fs-hero)' }"
          aria-label="Đang chờ kết quả"
        >
          ?
        </p>
      </article>
    </div>

    <StagePrizeBanner />
  </div>
</template>
