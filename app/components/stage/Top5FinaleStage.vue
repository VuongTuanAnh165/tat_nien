<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import type { Participant } from '~~/shared/types/draw'
import { useDrawStore } from '~/stores/useDrawStore'
import { useStagePluck, type PluckRect } from '~/composables/useStagePluck'
import { useStageSound } from '~/composables/useSoundEngine'
import { cryptoRandomInt, cryptoShuffle } from '~/utils/cryptoRandom'
import { flyLabel } from '~/utils/flyLabel'
import { sweepPath } from '~/utils/sphereMotion'
import { TOP5_ELIMINATION_GAP_MS } from '~/utils/autoDraw'
import StagePrizeBanner from '~/components/stage/StagePrizeBanner.vue'
import WinnerReveal from '~/components/stage/WinnerReveal.vue'

const props = defineProps<{
  onEliminateStep: (isFinalDuel: boolean) => void
  onEliminateDrop?: (isLast: boolean) => void
  onFinaleRevealed: () => void
  /** Bumped by the operator (Space) during TOP5_ELIMINATING: eliminate the next finalist */
  eliminateSignal?: number
}>()

const store = useDrawStore()
const pluck = useStagePluck()
const sfx = useStageSound()
const cardRefs = ref<Array<HTMLElement | null>>([])
const nameRefs = ref<Array<HTMLElement | null>>([])
const spotlightId = ref<string | null>(null)
const landedIds = ref<Set<string>>(new Set())
const eliminatedSet = ref<Set<string>>(new Set())
const busy = ref(false)
const showChampion = ref(false)
const revealFrom = ref<PluckRect | null>(null)
let losersQueue: Participant[] = []
let timers: Array<ReturnType<typeof setTimeout>> = []
let runId = 0

const champion = computed(() => store.activeCandidates[0] ?? null)
const isDrawing = computed(() => store.status === 'SPINNING' || store.status === 'DECELERATING')
const remainingContenders = computed(() =>
  store.top5Finalists.filter(p => !eliminatedSet.value.has(p.id)),
)
const showPillars = computed(() =>
  isDrawing.value
  || store.status === 'TOP5_READY'
  || store.status === 'TOP5_ELIMINATING'
  || (store.status === 'REVEALED' && !showChampion.value),
)

function clearAllTimers() {
  while (timers.length > 0) clearTimeout(timers.pop())
  timers = []
}

function schedule(ms: number, fn: () => void) {
  timers.push(setTimeout(fn, ms))
}

function wait(ms: number): Promise<void> {
  return new Promise(resolve => schedule(ms, resolve))
}

function compactFontPx(): number {
  return typeof window !== 'undefined' ? Math.max(20, window.innerHeight * 0.028) : 20
}

// The five finalists leave the sphere one by one and land on their pedestals
async function pickFinalists() {
  const token = ++runId
  landedIds.value = new Set()
  const flights: Promise<void>[] = []
  for (const [i, person] of store.top5Finalists.entries()) {
    const rect = await pluck.lockOn(person.id, 1.0)
    if (token !== runId) return
    sfx?.playPluck(i)
    const pillar = cardRefs.value[i]
    const flight = pillar
      ? flyLabel({
          text: person.fullName,
          from: rect,
          to: pillar,
          toFontPx: compactFontPx(),
          durationSec: 0.75,
          onLaunch: (a, b, sec) => sfx?.playWhoosh(a, b, sec),
        })
      : Promise.resolve()
    flights.push(flight.then(() => {
      if (token !== runId) return
      landedIds.value = new Set([...landedIds.value, person.id])
      sfx?.playLand(i)
    }))
  }
  await Promise.all(flights)
  if (token !== runId) return
  pluck.release()
  await wait(600)
  if (token === runId && store.status === 'DECELERATING') store.completeDeceleration()
}

function planShowdown() {
  clearAllTimers()
  busy.value = false
  const winner = champion.value
  // Seed already-absent IDs if recovering from an absent champion inside Top 5
  eliminatedSet.value = new Set(store.top5EliminatedIds)
  spotlightId.value = null
  losersQueue = winner
    ? cryptoShuffle(store.top5Finalists.filter(p => !eliminatedSet.value.has(p.id) && p.id !== winner.id))
    : []
}

// The spotlight walks pillar to pillar in order, slowing like a wheel, and stops on the one who leaves
function eliminateNext() {
  if (busy.value || store.status !== 'TOP5_ELIMINATING') return
  const loser = losersQueue.shift()
  if (!loser) return
  busy.value = true
  const token = runId
  const contenders = remainingContenders.value
  const endIdx = Math.max(0, contenders.findIndex(p => p.id === loser.id))
  const isFinalDuel = contenders.length === 2
  const path = sweepPath(contenders.length, cryptoRandomInt(contenders.length), endIdx, isFinalDuel ? 10 : 9 + cryptoRandomInt(5))

  let at = 0
  path.forEach((ci, k) => {
    const p = path.length > 1 ? k / (path.length - 1) : 1
    schedule(at, () => {
      if (token !== runId) return
      spotlightId.value = contenders[ci]?.id ?? null
      props.onEliminateStep(isFinalDuel)
    })
    at += isFinalDuel ? 170 + 430 * p * p : 80 + 340 * p * p
  })
  // Hold on the chosen pillar for a breath, then its light goes out
  schedule(at + 500, () => {
    if (token !== runId) return
    eliminatedSet.value = new Set([...eliminatedSet.value, loser.id])
    spotlightId.value = null
    if (props.onEliminateDrop) props.onEliminateDrop(losersQueue.length === 0)
    else props.onEliminateStep(true)
  })
  schedule(at + 1100, () => {
    if (token !== runId) return
    busy.value = false
    if (losersQueue.length === 0) crownChampion()
    // Auto-pilot: the next sweep starts by itself (a Space press only brings it forward)
    else schedule(TOP5_ELIMINATION_GAP_MS, eliminateNext)
  })
}

// Last one standing: the pillar glows, then the name rises from it into the reveal
function crownChampion() {
  const winner = champion.value
  if (!winner) return
  busy.value = true
  spotlightId.value = winner.id
  const token = runId
  schedule(900, () => {
    if (token !== runId || store.status !== 'TOP5_ELIMINATING') return
    const idx = store.top5Finalists.findIndex(p => p.id === winner.id)
    const el = nameRefs.value[idx]
    if (el) {
      const box = el.getBoundingClientRect()
      revealFrom.value = { x: box.left + box.width / 2, y: box.top + box.height / 2, fontPx: parseFloat(getComputedStyle(el).fontSize) || 28 }
    }
    showChampion.value = true
    store.completeTop5Elimination()
    if (!revealFrom.value) props.onFinaleRevealed()
  })
}

watch(
  () => store.status,
  (next) => {
    if (next !== 'REVEALED') {
      showChampion.value = false
      revealFrom.value = null
    }
    if (next === 'SPINNING') {
      runId++
      clearAllTimers()
      busy.value = false
      landedIds.value = new Set()
      eliminatedSet.value = new Set()
      spotlightId.value = null
    } else if (next === 'DECELERATING') {
      pickFinalists()
    } else if (next === 'TOP5_READY') {
      runId++
      clearAllTimers()
      busy.value = false
      landedIds.value = new Set(store.top5Finalists.map(p => p.id))
      eliminatedSet.value = new Set(store.top5EliminatedIds)
      spotlightId.value = null
    } else if (next === 'TOP5_ELIMINATING') {
      runId++
      landedIds.value = new Set(store.top5Finalists.map(p => p.id))
      planShowdown()
      // The press that started the showdown eliminates the first finalist; each next press one more
      if (losersQueue.length === 0) crownChampion()
      else eliminateNext()
    } else if (next === 'REVEALED') {
      clearAllTimers()
      busy.value = false
      landedIds.value = new Set(store.top5Finalists.map(p => p.id))
      if (champion.value) spotlightId.value = champion.value.id
      showChampion.value = true
    } else {
      runId++
      clearAllTimers()
    }
  },
  { immediate: true, flush: 'post' },
)

watch(
  () => props.eliminateSignal,
  () => {
    if (store.status === 'TOP5_ELIMINATING') eliminateNext()
  },
)

const arenaCaption = computed(() => {
  if (isDrawing.value) return 'Chung kết Giải Nhất · Chọn 5 ứng viên'
  if (store.status === 'TOP5_READY') return `Chung kết Giải Nhất · ${remainingContenders.value.length} ỨNG VIÊN`
  if (store.status === 'REVEALED') return 'Nhà vô địch'
  return remainingContenders.value.length <= 2
    ? 'Đối đầu cuối cùng'
    : `Còn ${remainingContenders.value.length} ứng viên`
})

onBeforeUnmount(() => {
  runId++
  clearAllTimers()
  pluck.release()
})
</script>

<template>
  <div class="absolute inset-0">
    <WinnerReveal
      v-if="store.status === 'REVEALED' && showChampion && champion"
      label="VINH DANH NHÀ VÔ ĐỊCH"
      :name="champion.fullName"
      :department="champion.department"
      :from="revealFrom"
      :on-landed="revealFrom ? props.onFinaleRevealed : undefined"
      grand
    />

    <template v-if="showPillars">
      <p class="absolute inset-x-0 top-[12vh] text-center label-caps">{{ arenaCaption }}</p>

      <div
        class="absolute inset-x-[3vw] flex items-stretch justify-center gap-[1.4vw] transition-[top,bottom] duration-700 ease-out"
        :class="isDrawing ? 'top-[64vh] bottom-[17vh]' : 'top-[18vh] bottom-[23vh]'"
      >
        <article
          v-for="(person, idx) in store.top5Finalists"
          :key="person.id"
          :ref="(el) => { cardRefs[idx] = el as HTMLElement | null }"
          class="solid-card relative flex-1 max-w-[19vw] px-[1.2vw] flex flex-col items-center justify-center text-center transition-[filter,translate,scale,border-color,box-shadow] duration-500"
          :class="[
            isDrawing ? 'py-[1.2vh]' : 'py-[3vh]',
            eliminatedSet.has(person.id)
              ? 'brightness-[0.4] grayscale translate-y-[5vh]'
              : spotlightId === person.id
                ? 'is-won scale-[1.04] z-10'
                : '',
          ]"
        >
          <!-- Light cone from above follows the sweeping spotlight -->
          <span
            aria-hidden="true"
            class="pointer-events-none absolute -top-[7vh] left-1/2 -translate-x-1/2 w-[130%] h-[7vh] transition-opacity duration-150 bg-[linear-gradient(to_bottom,rgba(255,236,170,0),rgba(255,236,170,0.28))] [clip-path:polygon(42%_0,58%_0,100%_100%,0_100%)]"
            :class="spotlightId === person.id && !eliminatedSet.has(person.id) ? 'opacity-100' : 'opacity-0'"
          />
          <span class="absolute top-[1.4vh] label-caps">#{{ idx + 1 }}</span>
          <template v-if="landedIds.has(person.id)">
            <p
              :ref="(el) => { nameRefs[idx] = el as HTMLElement | null }"
              class="font-extrabold vi-display-safe text-balance-safe"
              :class="spotlightId === person.id && !eliminatedSet.has(person.id) ? 'gold-gradient-text' : 'text-white'"
              :style="{ fontSize: isDrawing ? 'max(20px, 2.8vh)' : 'max(28px, 4.2vh)' }"
            >
              {{ person.fullName }}
            </p>
            <p
              v-if="!isDrawing"
              class="mt-[1vh] font-semibold text-white/70 text-balance-safe"
              style="font-size: var(--fs-body)"
            >
              {{ person.department }}
            </p>
          </template>
          <p
            v-else
            class="font-black text-amber-200/25 animate-pulse"
            style="font-size: max(30px, 5vh)"
            aria-label="Đang chờ ứng viên"
          >
            ?
          </p>
          <span v-if="eliminatedSet.has(person.id)" class="absolute bottom-[2vh] label-caps text-white!">Dừng bước</span>
        </article>
      </div>
    </template>

    <StagePrizeBanner />
  </div>
</template>
