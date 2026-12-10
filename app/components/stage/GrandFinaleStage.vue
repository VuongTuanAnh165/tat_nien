<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import gsap from 'gsap'
import { useDrawStore } from '~/stores/useDrawStore'
import { cryptoRandomInt } from '~/utils/cryptoRandom'

const props = defineProps<{
  onTick: (velocityRatio: number) => void
  onDepartmentLocked: () => void
  onStartPersonSpin: () => void
  onFinaleRevealed: () => void
}>()

const emit = defineEmits<{
  space: []
  confirm: []
  reject: []
}>()

const ITEM_HEIGHT = 132
const DEPT_TARGET_INDEX = 30
const PERSON_TARGET_INDEX = 42

const store = useDrawStore()
const reelRef = ref<HTMLElement | null>(null)
const stripLabels = ref<Array<{ title: string; subtitle: string }>>([])
const motionBlurPx = ref(0)

let activeTween: gsap.core.Tween | null = null
let loopFrame: number | null = null
let loopOffset = 0
let lastTickRow = -1

const isGrandFirstPrize = computed(() => store.currentRound.order >= 9)

const actStep = computed(() => {
  if (store.status === 'SPINNING' || store.status === 'DECELERATING') return 1
  if (store.status === 'DEPT_LOCKED') return 2
  return 3
})

function killAnimations() {
  if (activeTween) {
    activeTween.kill()
    activeTween = null
  }
  if (loopFrame !== null && typeof cancelAnimationFrame !== 'undefined') {
    cancelAnimationFrame(loopFrame)
    loopFrame = null
  }
}

function pickRandomDept(excludeDept?: string): string {
  const pool = store.departmentsPool.length > 0
    ? store.departmentsPool
    : ['Phòng Kinh doanh', 'QC', 'Kỹ thuật', 'Kế toán']
  const filtered = excludeDept && pool.length > 1
    ? pool.filter(d => d !== excludeDept)
    : pool
  return filtered[cryptoRandomInt(filtered.length)]!
}

function pickRandomPeerLabel(excludeId?: string): { title: string; subtitle: string } {
  const peers = store.lockedDepartmentPeers
  const filtered = excludeId && peers.length > 1
    ? peers.filter(p => p.id !== excludeId)
    : peers
  if (filtered.length === 0) {
    return { title: '---', subtitle: store.lockedDepartment ?? '' }
  }
  const chosen = filtered[cryptoRandomInt(filtered.length)]!
  return { title: chosen.fullName, subtitle: chosen.department }
}

function runContinuousLoop(items: Array<{ title: string; subtitle: string }>) {
  killAnimations()
  stripLabels.value = items
  loopOffset = 0
  lastTickRow = 0
  motionBlurPx.value = 1.5

  const maxScroll = Math.max(1, Math.floor(items.length / 2)) * ITEM_HEIGHT
  const step = () => {
    loopOffset += 38
    if (loopOffset >= maxScroll) loopOffset -= maxScroll

    const row = Math.floor(loopOffset / ITEM_HEIGHT)
    if (row !== lastTickRow) {
      lastTickRow = row
      props.onTick(0.95)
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

function runDeceleration(
  landingStrip: Array<{ title: string; subtitle: string }>,
  targetIndex: number,
  durationSec: number,
  onDone: () => void,
) {
  killAnimations()
  stripLabels.value = landingStrip

  if (!reelRef.value) {
    onDone()
    return
  }

  const targetY = -((targetIndex - 1) * ITEM_HEIGHT)
  const proxy = { y: 0 }
  lastTickRow = 0
  gsap.set(reelRef.value, { y: 0, force3D: true })

  activeTween = gsap.to(proxy, {
    y: targetY,
    duration: durationSec,
    ease: 'power4.out',
    onUpdate: () => {
      const progress = activeTween ? activeTween.progress() : 1
      motionBlurPx.value = progress < 0.5 ? (1 - progress) * 1.6 : 0
      const row = Math.floor(Math.abs(proxy.y) / ITEM_HEIGHT)
      if (row !== lastTickRow) {
        lastTickRow = row
        props.onTick(Math.max(0.06, 1 - progress))
      }
      if (reelRef.value) {
        gsap.set(reelRef.value, { y: proxy.y, force3D: true })
      }
    },
    onComplete: () => {
      motionBlurPx.value = 0
      onDone()
    },
  })
}

watch(
  () => store.status,
  (next) => {
    if (next === 'SPINNING') {
      // Act 1: Spin departments
      const items = Array.from({ length: 24 }, () => ({
        title: pickRandomDept(),
        subtitle: 'BỘ PHẬN ỨNG VIÊN',
      }))
      runContinuousLoop(items)
    } else if (next === 'DECELERATING') {
      const targetDept = store.lockedDepartment ?? pickRandomDept()
      const landing = Array.from({ length: DEPT_TARGET_INDEX + 3 }, (_, idx) => ({
        title: idx === DEPT_TARGET_INDEX ? targetDept : pickRandomDept(targetDept),
        subtitle: idx === DEPT_TARGET_INDEX ? 'BỘ PHẬN ĐƯỢC KHÓA!' : 'BỘ PHẬN ỨNG VIÊN',
      }))
      runDeceleration(landing, DEPT_TARGET_INDEX, 3.2, () => {
        store.completeDeceleration()
        props.onDepartmentLocked()
      })
    } else if (next === 'SPINNING_PERSON') {
      props.onStartPersonSpin()
      // Act 2: Spin ONLY members of the locked department (padded cleanly even if 1 person)
      const items = Array.from({ length: 28 }, () => pickRandomPeerLabel())
      runContinuousLoop(items)
    } else if (next === 'DECELERATING_PERSON') {
      const winner = store.activeCandidates[0]
      if (!winner) return
      const landing = Array.from({ length: PERSON_TARGET_INDEX + 3 }, (_, idx) =>
        idx === PERSON_TARGET_INDEX
          ? { title: winner.fullName, subtitle: winner.department }
          : pickRandomPeerLabel(winner.id),
      )
      const duration = isGrandFirstPrize.value ? 5.4 : 4.6
      runDeceleration(landing, PERSON_TARGET_INDEX, duration, () => {
        store.completeDeceleration()
        props.onFinaleRevealed()
      })
    } else if (next === 'REVEALED') {
      killAnimations()
      motionBlurPx.value = 0
    }
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  killAnimations()
})
</script>

<template>
  <section class="relative w-full max-w-5xl mx-auto px-6 py-2 flex flex-col items-center space-y-5">
    <!-- Two-Stage Stepper Header -->
    <div class="flex flex-wrap items-center justify-center gap-3">
      <div
        class="px-4 py-2 rounded-xl border text-xs md:text-sm font-extrabold tracking-wider uppercase flex items-center gap-2 transition-all"
        :class="
          actStep === 1
            ? 'bg-amber-400 text-stone-950 border-white shadow-[0_0_24px_rgba(245,208,97,0.6)]'
            : 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
        "
      >
        <span>1. KHÓA BỘ PHẬN</span>
        <span v-if="actStep > 1">✓ {{ store.lockedDepartment }}</span>
      </div>

      <span class="text-amber-300/60 font-black">➔</span>

      <div
        class="px-4 py-2 rounded-xl border text-xs md:text-sm font-extrabold tracking-wider uppercase transition-all"
        :class="
          actStep >= 3
            ? 'bg-amber-400 text-stone-950 border-white shadow-[0_0_24px_rgba(245,208,97,0.6)]'
            : 'bg-black/40 border-white/15 text-white/60'
        "
      >
        2. TÌM CHỦ NHÂN {{ store.currentRound.prizeName.toUpperCase() }}
      </div>
    </div>

    <!-- STATE A: Department Locked Intermission Banner (Table Cheering Moment!) -->
    <div
      v-if="store.status === 'DEPT_LOCKED'"
      class="w-full rounded-3xl p-8 md:p-11 bg-gradient-to-b from-amber-500/25 via-black/75 to-black/90 border-2 gold-border-glow flex flex-col items-center text-center space-y-5"
    >
      <span class="px-4 py-1.5 rounded-full bg-amber-300 text-stone-950 font-black text-xs md:text-sm tracking-[0.22em] uppercase">
        ĐÃ KHÓA BỘ PHẬN MAY MẮN
      </span>

      <h2 class="text-4xl sm:text-6xl xl:text-7xl font-black tracking-tight uppercase gold-gradient-text">
        {{ store.lockedDepartment }}
      </h2>

      <p class="text-lg md:text-2xl text-white/90 font-semibold max-w-2xl">
        Ai trong
        <strong class="text-amber-300 text-2xl md:text-3xl font-black">
          {{ store.lockedDepartmentPeers.length }} thành viên
        </strong>
        của <strong class="text-amber-200">{{ store.lockedDepartment }}</strong> sẽ trở thành chủ nhân
        <strong class="text-amber-300">{{ store.currentRound.prizeName }}</strong>?
      </p>

      <button
        type="button"
        class="mt-2 px-9 py-4 rounded-2xl bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-500 text-stone-950 font-black text-xl tracking-wider uppercase shadow-[0_0_40px_rgba(245,208,97,0.6)] hover:scale-[1.02] transition cursor-pointer"
        @click="emit('space')"
      >
        QUAY TÌM CHỦ NHÂN (SPACE)
      </button>
    </div>

    <!-- STATE B: Champion Revealed Trophy Card -->
    <div
      v-else-if="store.status === 'REVEALED' && store.activeCandidates[0]"
      class="relative w-full rounded-3xl p-8 md:p-11 bg-gradient-to-b from-amber-500/28 via-black/75 to-black/92 border-2 gold-border-glow flex flex-col items-center text-center space-y-4 overflow-hidden"
    >
      <div class="flex items-center gap-3 px-5 py-1.5 rounded-full bg-amber-300 text-stone-950 font-black text-sm tracking-[0.2em] uppercase shadow-lg">
        <span>★ VINH DANH CHỦ NHÂN {{ store.currentRound.tierLabel }} ★</span>
      </div>

      <div class="flex flex-col md:flex-row items-center justify-center gap-6 pt-2">
        <div class="w-28 h-28 md:w-36 md:h-36 rounded-2xl bg-white p-3 border-2 border-amber-300 shadow-xl flex items-center justify-center shrink-0">
          <img :src="store.currentRound.imageUrl" :alt="store.currentRound.prizeName" class="max-h-full max-w-full object-contain" />
        </div>

        <div class="text-center md:text-left space-y-2">
          <p class="text-amber-200/90 font-bold text-base md:text-lg uppercase tracking-wider">
            {{ store.currentRound.prizeName }}
          </p>
          <h2 class="text-4xl sm:text-6xl xl:text-7xl font-black tracking-tight gold-gradient-text leading-tight">
            {{ store.activeCandidates[0].fullName }}
          </h2>
          <div class="inline-flex items-center px-5 py-2 rounded-full bg-amber-400/20 border border-amber-300/60 text-amber-100 font-extrabold text-lg md:text-2xl tracking-wide">
            {{ store.activeCandidates[0].department }}
          </div>
        </div>
      </div>

      <div class="pt-4 flex flex-wrap items-center justify-center gap-4">
        <button
          type="button"
          class="px-8 py-3.5 rounded-2xl bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-500 text-stone-950 font-black text-lg tracking-wide shadow-[0_0_32px_rgba(245,208,97,0.55)] hover:brightness-105 transition cursor-pointer"
          @click="emit('confirm')"
        >
          XÁC NHẬN VINH DANH (ENTER)
        </button>
        <button
          type="button"
          class="px-6 py-3.5 rounded-2xl bg-white/10 hover:bg-red-500/30 border border-white/20 hover:border-red-300/50 text-white font-bold text-base transition cursor-pointer"
          @click="emit('reject')"
        >
          Vắng mặt • Quay lại (R)
        </button>
      </div>
    </div>

    <!-- STATE C: Active 3-Row Vertical Reel (Act 1 or Act 2) -->
    <template v-else>
      <div
        class="relative w-full rounded-3xl bg-black/70 border-2 border-amber-300/55 shadow-[0_28px_80px_rgba(0,0,0,0.85)] overflow-hidden"
        style="height: 396px"
      >
        <div
          class="absolute inset-x-3 top-[132px] h-[132px] rounded-2xl border-2 border-amber-300 bg-gradient-to-r from-amber-400/18 via-amber-300/26 to-amber-400/18 gold-border-glow pointer-events-none z-10 flex items-center justify-between px-4"
        >
          <span class="text-amber-300 text-2xl font-black">▶</span>
          <span class="text-amber-300 text-2xl font-black">◀</span>
        </div>

        <div class="w-full h-full slot-mask-fade overflow-hidden">
          <div
            ref="reelRef"
            class="w-full will-change-transform"
            :style="{ filter: motionBlurPx > 0 ? `blur(${motionBlurPx.toFixed(2)}px)` : 'none' }"
          >
            <div
              v-for="(entry, idx) in stripLabels"
              :key="idx"
              class="w-full h-[132px] px-12 flex flex-col items-center justify-center text-center select-none"
            >
              <p class="text-3xl sm:text-5xl xl:text-6xl font-black tracking-tight text-white truncate max-w-full">
                {{ entry.title }}
              </p>
              <span class="mt-1.5 text-xs md:text-base font-bold uppercase tracking-[0.22em] text-amber-300/90">
                {{ entry.subtitle }}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div class="min-h-[60px] flex items-center justify-center">
        <button
          v-if="store.status === 'SPINNING' || store.status === 'SPINNING_PERSON'"
          type="button"
          class="px-9 py-4 rounded-2xl bg-gradient-to-r from-red-500 via-amber-400 to-yellow-300 text-stone-950 font-black text-xl tracking-wider uppercase shadow-[0_0_40px_rgba(245,208,97,0.6)] hover:brightness-105 transition cursor-pointer"
          @click="emit('space')"
        >
          {{ store.status === 'SPINNING' ? 'KHÓA BỘ PHẬN (SPACE)' : 'CHỐT CHỦ NHÂN GIẢI THƯỞNG (SPACE)' }}
        </button>
        <p
          v-else
          class="text-lg md:text-xl font-extrabold tracking-widest uppercase text-amber-300 animate-pulse"
        >
          {{
            store.status === 'DECELERATING'
              ? 'Đang khóa bộ phận may mắn...'
              : 'Trống dồn... Chủ nhân sắp lộ diện!'
          }}
        </p>
      </div>
    </template>
  </section>
</template>
