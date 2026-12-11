<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import gsap from 'gsap'
import { useDrawStore } from '~/stores/useDrawStore'
import { cryptoRandomInt, cryptoShuffle } from '~/utils/cryptoRandom'
import StagePrizeBanner from '~/components/stage/StagePrizeBanner.vue'
import WinnerReveal from '~/components/stage/WinnerReveal.vue'

const props = defineProps<{
  onEliminateStep: (isFinalDuel: boolean) => void
  onEliminateDrop?: () => void
  onFinaleRevealed: () => void
}>()

const store = useDrawStore()
const cardRefs = ref<HTMLElement[]>([])
const spotlightId = ref<string | null>(null)
const eliminatedSet = ref<Set<string>>(new Set())
// Winner pillar glows for a beat before the full-screen reveal takes over
const showChampion = ref(false)

let elimTimers: Array<ReturnType<typeof setTimeout>> = []
let autoDecelTimer: ReturnType<typeof setTimeout> | null = null
let championTimer: ReturnType<typeof setTimeout> | null = null

const champion = computed(() => store.activeCandidates[0] ?? null)

const remainingContenders = computed(() =>
  store.top5Finalists.filter(p => !eliminatedSet.value.has(p.id)),
)

function clearAllTimers() {
  if (autoDecelTimer) {
    clearTimeout(autoDecelTimer)
    autoDecelTimer = null
  }
  if (championTimer) {
    clearTimeout(championTimer)
    championTimer = null
  }
  while (elimTimers.length > 0) {
    const t = elimTimers.pop()
    if (t) clearTimeout(t)
  }
}

function runEliminationShowdown() {
  clearAllTimers()
  const winner = champion.value
  if (!winner) return

  // Seed already-absent IDs if recovering from an absent champion inside Top 5
  const initialEliminated = new Set(store.top5EliminatedIds)
  eliminatedSet.value = initialEliminated

  const activeList = store.top5Finalists.filter(p => !initialEliminated.has(p.id))
  const losersToEliminate = cryptoShuffle(activeList.filter(p => p.id !== winner.id))

  if (losersToEliminate.length === 0) {
    spotlightId.value = winner.id
    store.completeTop5Elimination()
    props.onFinaleRevealed()
    return
  }

  let cursorMs = 0
  const workingActive = [...activeList]

  losersToEliminate.forEach((loser, roundIdx) => {
    const isFinalDuel = workingActive.length === 2
    const hops = isFinalDuel ? 9 : 5
    const baseHopMs = isFinalDuel ? 185 : 105

    for (let h = 0; h < hops; h++) {
      const hopDelay = cursorMs
      const snapshotCandidates = [...workingActive]
      elimTimers.push(
        setTimeout(() => {
          const picked = snapshotCandidates[cryptoRandomInt(snapshotCandidates.length)]
          if (picked) {
            spotlightId.value = picked.id
            props.onEliminateStep(isFinalDuel)
          }
        }, hopDelay),
      )
      cursorMs += baseHopMs + (isFinalDuel ? h * 24 : h * 10)
    }

    // Drop the loser
    const dropAt = cursorMs + (isFinalDuel ? 260 : 120)
    elimTimers.push(
      setTimeout(() => {
        const nextSet = new Set(eliminatedSet.value)
        nextSet.add(loser.id)
        eliminatedSet.value = nextSet
        spotlightId.value = isFinalDuel ? winner.id : null
        if (props.onEliminateDrop) props.onEliminateDrop()
        else props.onEliminateStep(true)
      }, dropAt),
    )

    const removeIdx = workingActive.findIndex(p => p.id === loser.id)
    if (removeIdx !== -1) workingActive.splice(removeIdx, 1)
    cursorMs = dropAt + (roundIdx === losersToEliminate.length - 1 ? 350 : 320)
  })

  // Lock champion and explode trophy screen
  elimTimers.push(
    setTimeout(() => {
      spotlightId.value = winner.id
      store.completeTop5Elimination()
      props.onFinaleRevealed()
    }, cursorMs),
  )
}

watch(
  () => store.status,
  (next, prev) => {
    if (next !== 'REVEALED') showChampion.value = false
    if (next === 'SPINNING') {
      clearAllTimers()
      eliminatedSet.value = new Set()
      spotlightId.value = null
    } else if (next === 'DECELERATING') {
      clearAllTimers()
      autoDecelTimer = setTimeout(() => {
        if (store.status === 'DECELERATING') {
          store.completeDeceleration()
        }
      }, 1700)
    } else if (next === 'TOP5_READY') {
      clearAllTimers()
      eliminatedSet.value = new Set(store.top5EliminatedIds)
      spotlightId.value = null
      // flush: 'post' so the pillars exist; clearProps hands transforms back to the CSS states
      if (cardRefs.value.length > 0) {
        gsap.fromTo(
          cardRefs.value,
          { scale: 0.4, opacity: 0, y: '-8vh' },
          { scale: 1, opacity: 1, y: 0, duration: 0.7, stagger: 0.22, ease: 'back.out(1.5)', force3D: true, clearProps: 'transform,opacity' },
        )
      }
    } else if (next === 'TOP5_ELIMINATING') {
      runEliminationShowdown()
    } else if (next === 'REVEALED') {
      clearAllTimers()
      if (champion.value) {
        spotlightId.value = champion.value.id
      }
      if (prev === 'TOP5_ELIMINATING') {
        championTimer = setTimeout(() => {
          showChampion.value = true
        }, 900)
      } else {
        showChampion.value = true
      }
    }
  },
  { immediate: true, flush: 'post' },
)

const arenaCaption = computed(() => {
  if (store.status === 'TOP5_READY') return `Chung kết Giải Nhất · ${store.top5Finalists.length} ỨNG VIÊN`
  if (store.status === 'REVEALED') return 'Nhà vô địch'
  return remainingContenders.value.length <= 2
    ? 'Đối đầu cuối cùng'
    : `Đang loại dần · còn ${remainingContenders.value.length} ứng viên`
})

onBeforeUnmount(() => {
  clearAllTimers()
})
</script>

<template>
  <div class="absolute inset-0">
    <Transition name="fade">
      <p
        v-if="store.status === 'SPINNING' || store.status === 'DECELERATING'"
        class="absolute inset-x-0 top-[12vh] text-center label-caps"
      >
        Chung kết Giải Nhất · Chọn 5 ứng viên
      </p>
    </Transition>

    <WinnerReveal
      v-if="store.status === 'REVEALED' && showChampion && champion"
      label="VINH DANH NHÀ VÔ ĐỊCH"
      :name="champion.fullName"
      :department="champion.department"
      grand
    />

    <template v-else-if="store.status === 'TOP5_READY' || store.status === 'TOP5_ELIMINATING' || store.status === 'REVEALED'">
      <p class="absolute inset-x-0 top-[12vh] text-center label-caps">{{ arenaCaption }}</p>

      <div class="absolute inset-x-[3vw] top-[18vh] bottom-[23vh] flex items-stretch justify-center gap-[1.4vw]">
        <article
          v-for="(person, idx) in store.top5Finalists"
          :key="person.id"
          ref="cardRefs"
          class="solid-card relative flex-1 max-w-[19vw] px-[1.2vw] py-[3vh] flex flex-col items-center justify-center text-center transition-all duration-500"
          :class="
            eliminatedSet.has(person.id)
              ? 'brightness-[0.4] grayscale translate-y-[5vh]'
              : spotlightId === person.id
                ? 'is-won scale-[1.04] z-10'
                : ''
          "
        >
          <!-- Light cone from above follows the sweeping spotlight -->
          <span
            aria-hidden="true"
            class="pointer-events-none absolute -top-[7vh] left-1/2 -translate-x-1/2 w-[130%] h-[7vh] transition-opacity duration-300 bg-[linear-gradient(to_bottom,rgba(255,236,170,0),rgba(255,236,170,0.28))] [clip-path:polygon(42%_0,58%_0,100%_100%,0_100%)]"
            :class="spotlightId === person.id && !eliminatedSet.has(person.id) ? 'opacity-100' : 'opacity-0'"
          />
          <span class="absolute top-[2vh] label-caps">#{{ idx + 1 }}</span>
          <p
            class="font-extrabold vi-display-safe text-balance-safe"
            :class="spotlightId === person.id && !eliminatedSet.has(person.id) ? 'gold-gradient-text' : 'text-white'"
            style="font-size: max(28px, 4.2vh)"
          >
            {{ person.fullName }}
          </p>
          <p class="mt-[1vh] font-semibold text-white/70 text-balance-safe" style="font-size: var(--fs-body)">
            {{ person.department }}
          </p>
          <span v-if="eliminatedSet.has(person.id)" class="absolute bottom-[2vh] label-caps text-white!">Dừng bước</span>
        </article>
      </div>
    </template>

    <StagePrizeBanner />
  </div>
</template>
