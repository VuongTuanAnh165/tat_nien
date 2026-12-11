<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import gsap from 'gsap'
import { useDrawStore } from '~/stores/useDrawStore'
import { cryptoRandomInt, cryptoShuffle } from '~/utils/cryptoRandom'
import StagePrizeBanner from '~/components/stage/StagePrizeBanner.vue'

const props = defineProps<{
  onEliminateStep: (isFinalDuel: boolean) => void
  onFinaleRevealed: () => void
}>()

const emit = defineEmits<{
  space: []
  confirm: []
  reject: []
}>()

const store = useDrawStore()
const cardRefs = ref<HTMLElement[]>([])
const spotlightId = ref<string | null>(null)
const eliminatedSet = ref<Set<string>>(new Set())

let elimTimers: Array<ReturnType<typeof setTimeout>> = []
let autoDecelTimer: ReturnType<typeof setTimeout> | null = null

const champion = computed(() => store.activeCandidates[0] ?? null)

const remainingContenders = computed(() =>
  store.top5Finalists.filter(p => !eliminatedSet.value.has(p.id)),
)

function clearAllTimers() {
  if (autoDecelTimer) {
    clearTimeout(autoDecelTimer)
    autoDecelTimer = null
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
        props.onEliminateStep(true)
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
  (next) => {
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
      if (cardRefs.value.length > 0) {
        gsap.fromTo(
          cardRefs.value,
          { scale: 0.72, opacity: 0, y: 36 },
          { scale: 1, opacity: 1, y: 0, duration: 0.55, stagger: 0.1, ease: 'back.out(1.7)', force3D: true },
        )
      }
    } else if (next === 'TOP5_ELIMINATING') {
      runEliminationShowdown()
    } else if (next === 'REVEALED') {
      clearAllTimers()
      if (champion.value) {
        spotlightId.value = champion.value.id
      }
    }
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  clearAllTimers()
})
</script>

<template>
  <section class="relative w-full max-w-7xl mx-auto px-6 xl:px-10 py-2 flex flex-col items-center space-y-5">
    <StagePrizeBanner v-if="store.status !== 'REVEALED'" />

    <!-- STATE A: Sphere Spinning / Decelerating to Draw 5 Finalists -->
    <div
      v-if="store.status === 'SPINNING' || store.status === 'DECELERATING'"
      class="min-h-[380px] flex flex-col items-center justify-end pb-4 space-y-4"
    >
      <div class="px-6 py-2.5 rounded-full bg-black/60 border border-amber-300/60 backdrop-blur-md text-amber-200 font-black text-sm md:text-lg tracking-[0.2em] uppercase shadow-xl">
        {{
          store.status === 'SPINNING'
            ? 'ĐANG QUAY CHỌN TOP 5 CHUNG KẾT GIẢI NHẤT...'
            : 'ĐANG TRIỆU HỒI 5 ỨNG VIÊN CHUNG KẾT...'
        }}
      </div>

      <button
        v-if="store.status === 'SPINNING'"
        type="button"
        class="btn-gold-shimmer whitespace-nowrap px-10 py-4 rounded-2xl bg-gradient-to-r from-red-500 via-amber-400 to-yellow-300 text-stone-950 font-black text-xl tracking-wider uppercase shadow-[0_0_40px_rgba(245,208,97,0.6)] hover:brightness-105 transition cursor-pointer"
        @click="emit('space')"
      >
        CHỐT TOP 5 ỨNG VIÊN (SPACE)
      </button>
    </div>

    <!-- STATE B: Champion Revealed Trophy Card -->
    <div
      v-else-if="store.status === 'REVEALED' && champion"
      class="relative w-full max-w-5xl rounded-3xl p-8 md:p-12 xl:p-14 bg-gradient-to-b from-amber-500/32 via-black/82 to-black/95 border-2 gold-border-glow animate-winner-flash flex flex-col items-center text-center space-y-6 overflow-hidden"
    >
      <div class="pointer-events-none absolute -inset-32 stage-sunburst animate-spin-slow opacity-75" />

      <div class="relative z-10 flex items-center gap-2.5 px-6 py-2 rounded-full bg-gradient-to-r from-amber-200 via-amber-300 to-yellow-400 text-stone-950 font-black text-sm md:text-base tracking-[0.2em] uppercase shadow-xl border border-white">
        <span>★ VINH DANH NHÀ VÔ ĐỊCH {{ store.currentRound.tierLabel }} ★</span>
      </div>

      <div class="relative z-10 w-full flex flex-col md:flex-row items-center justify-center gap-8 md:gap-12 pt-2">
        <div class="relative shrink-0">
          <div class="pointer-events-none absolute -inset-4 rounded-3xl bg-amber-400/35 blur-2xl" />
          <div class="relative w-36 h-36 md:w-48 md:h-48 rounded-3xl bg-white p-4 border-2 border-amber-300 shadow-2xl flex items-center justify-center animate-float-slow">
            <img :src="store.currentRound.imageUrl" :alt="store.currentRound.prizeName" class="max-h-full max-w-full object-contain" />
          </div>
        </div>

        <div class="text-center md:text-left space-y-3 min-w-0">
          <p class="text-amber-200 font-extrabold text-lg md:text-2xl uppercase tracking-wider">
            {{ store.currentRound.prizeName }}
          </p>
          <h2 class="text-4xl sm:text-6xl xl:text-7xl font-black tracking-tight gold-gradient-text vi-display-safe text-balance drop-shadow-[0_4px_24px_rgba(0,0,0,0.85)]">
            {{ champion.fullName }}
          </h2>
          <div class="pt-1">
            <span class="inline-flex items-center px-6 py-2.5 rounded-full bg-amber-400/20 border border-amber-300/65 text-amber-100 font-black text-lg md:text-2xl tracking-wide shadow">
              {{ champion.department }}
            </span>
          </div>
        </div>
      </div>

      <div class="relative z-10 pt-3 flex flex-wrap items-center justify-center gap-4">
        <button
          type="button"
          class="btn-gold-shimmer whitespace-nowrap px-9 py-4 rounded-2xl bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-500 text-stone-950 font-black text-lg md:text-xl tracking-wide shadow-[0_0_36px_rgba(245,208,97,0.6)] hover:brightness-105 transition cursor-pointer"
          @click="emit('confirm')"
        >
          XÁC NHẬN TRAO GIẢI NHẤT (ENTER)
        </button>
        <button
          type="button"
          class="whitespace-nowrap px-6 py-4 rounded-2xl bg-white/10 hover:bg-red-500/30 border border-white/20 hover:border-red-300/50 text-white font-bold text-base transition cursor-pointer"
          @click="emit('reject')"
        >
          Vắng mặt • Chọn lại trong Top 5 (R)
        </button>
      </div>
    </div>

    <!-- STATE C: TOP5_READY & TOP5_ELIMINATING Showdown Arena -->
    <template v-else>
      <div class="text-center space-y-1">
        <span class="inline-flex px-4 py-1 rounded-full bg-amber-400/20 border border-amber-300/60 text-amber-200 font-black text-xs md:text-sm tracking-[0.22em] uppercase">
          {{
            store.status === 'TOP5_READY'
              ? `ĐẤU TRƯỜNG CHUNG KẾT • ${store.top5Finalists.length} ỨNG VIÊN XUẤT SẮC`
              : remainingContenders.length <= 2
                ? '🔥 ĐỐI ĐẦU QUYẾT ĐỊNH NGÔI VƯƠNG 🔥'
                : `ĐANG LOẠI DẦN (${remainingContenders.length} ỨNG VIÊN CÒN LẠI)`
          }}
        </span>
      </div>

      <!-- 5 Horizontal Contender Cards -->
      <div class="w-full grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <article
          v-for="(person, idx) in store.top5Finalists"
          :key="person.id"
          ref="cardRefs"
          class="relative rounded-3xl p-5 md:p-6 min-h-[220px] border-2 flex flex-col items-center justify-center text-center transition-all duration-300"
          :class="[
            eliminatedSet.has(person.id)
              ? 'bg-black/35 border-white/10 opacity-25 scale-90 grayscale'
              : spotlightId === person.id
                ? 'bg-gradient-to-b from-amber-400/35 via-amber-900/55 to-black/90 border-amber-200 gold-border-glow scale-105 z-10'
                : 'bg-black/70 border-amber-300/45 shadow-xl',
          ]"
        >
          <span
            class="absolute top-3 left-3.5 px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wider"
            :class="
              eliminatedSet.has(person.id)
                ? 'bg-white/10 text-white/40'
                : spotlightId === person.id
                  ? 'bg-amber-300 text-stone-950'
                  : 'bg-amber-400/20 text-amber-200'
            "
          >
            Ứng viên #{{ idx + 1 }}
          </span>

          <p
            class="mt-4 text-xl sm:text-2xl xl:text-[26px] font-black vi-display-safe text-balance break-words"
            :class="spotlightId === person.id ? 'gold-gradient-text' : 'text-white'"
          >
            {{ person.fullName }}
          </p>

          <span class="mt-2.5 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-xs md:text-sm font-bold text-amber-200/90 max-w-full break-words">
            {{ person.department }}
          </span>

          <span
            v-if="eliminatedSet.has(person.id)"
            class="mt-3 text-[11px] font-black uppercase tracking-widest text-red-300/80"
          >
            Đã dừng bước
          </span>
        </article>
      </div>

      <div class="min-h-[64px] flex items-center justify-center pt-1">
        <button
          v-if="store.status === 'TOP5_READY'"
          type="button"
          class="btn-gold-shimmer whitespace-nowrap px-10 py-4 rounded-2xl bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-500 text-stone-950 font-black text-xl tracking-wider uppercase shadow-[0_0_44px_rgba(245,208,97,0.65)] hover:scale-[1.02] transition cursor-pointer"
          @click="emit('space')"
        >
          BẮT ĐẦU LOẠI TRỪ TOP 5 (SPACE)
        </button>

        <p
          v-else-if="store.status === 'TOP5_ELIMINATING'"
          class="text-lg md:text-2xl font-black tracking-widest uppercase text-amber-300 animate-pulse"
        >
          Ai sẽ giành chiếc Máy giặt Giải Nhất?
        </p>
      </div>
    </template>
  </section>
</template>
