<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import gsap from 'gsap'
import { useDrawStore } from '~/stores/useDrawStore'
import { cryptoRandomInt } from '~/utils/cryptoRandom'
import StagePrizeBanner from '~/components/stage/StagePrizeBanner.vue'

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

const ITEM_HEIGHT = 144
const DEPT_TARGET_INDEX = 32
const PERSON_TARGET_INDEX = 44

interface ReelRow {
  key: string
  title: string
  subtitle: string
}

const store = useDrawStore()
const reelRef = ref<HTMLElement | null>(null)
const stripLabels = ref<ReelRow[]>([])
const landedIndex = ref<number>(-1)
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

const deptCountMap = computed(() => {
  const counts = new Map<string, number>()
  for (const p of store.publicParticipants) {
    counts.set(p.department, (counts.get(p.department) ?? 0) + 1)
  }
  return counts
})

const displayPeers = computed(() =>
  store.publicLockedDepartmentPeers.length > 0
    ? store.publicLockedDepartmentPeers
    : store.lockedDepartmentPeers,
)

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

function makeDeptRow(dept: string): ReelRow {
  const count = deptCountMap.value.get(dept) ?? 0
  return {
    key: dept,
    title: dept,
    subtitle: count > 0 ? `${count} ỨNG VIÊN` : 'BỘ PHẬN ỨNG VIÊN',
  }
}

function pickRandomDept(excludeDepts: string[] = []): string {
  const pool = store.publicDepartmentsPool.length > 0
    ? store.publicDepartmentsPool
    : store.departmentsPool.length > 0
      ? store.departmentsPool
      : ['Phòng Kinh doanh', 'QC', 'Kỹ thuật', 'Kế toán']
  const excludeSet = new Set(excludeDepts)
  const filtered = pool.length > 1
    ? pool.filter(d => !excludeSet.has(d))
    : pool
  const source = filtered.length > 0 ? filtered : pool
  return source[cryptoRandomInt(source.length)]!
}

function pickRandomPeerRow(excludeIds: string[] = []): ReelRow {
  const peers = displayPeers.value
  const excludeSet = new Set(excludeIds)
  const filtered = peers.length > 1
    ? peers.filter(p => !excludeSet.has(p.id))
    : peers
  const source = filtered.length > 0 ? filtered : peers
  if (source.length === 0) {
    return { key: 'empty', title: '---', subtitle: store.lockedDepartment ?? '' }
  }
  const chosen = source[cryptoRandomInt(source.length)]!
  return { key: chosen.id, title: chosen.fullName, subtitle: chosen.department }
}

function buildDeptStrip(count: number, excludeFinal?: string): ReelRow[] {
  const list: ReelRow[] = []
  let prev = ''
  for (let i = 0; i < count; i++) {
    const exclude = i === count - 1 && excludeFinal ? [prev, excludeFinal] : [prev]
    const dept = pickRandomDept(exclude)
    list.push(makeDeptRow(dept))
    prev = dept
  }
  return list
}

function buildPeerStrip(count: number, excludeIdsFinal: string[] = [], initialPrevKey = ''): ReelRow[] {
  const peers = displayPeers.value
  if (peers.length === 1) {
    // Only 1 candidate in this department -> alternate with a suspense row so rows never duplicate back-to-back
    const solo = peers[0]!
    return Array.from({ length: count }, (_, idx) =>
      idx % 2 === 0
        ? { key: solo.id, title: solo.fullName, subtitle: solo.department }
        : { key: `solo-hint-${idx}`, title: store.lockedDepartment ?? 'Ứng viên duy nhất', subtitle: 'ỨNG VIÊN DUY NHẤT BỘ PHẬN' },
    )
  }

  if (peers.length === 2) {
    // Strictly alternate between the 2 members so they never repeat back-to-back
    const [p0, p1] = peers as [typeof peers[0], typeof peers[0]]
    let nextIdx = initialPrevKey === p0.id ? 1 : 0
    return Array.from({ length: count }, () => {
      const chosen = nextIdx === 0 ? p0 : p1
      nextIdx = 1 - nextIdx
      return { key: chosen.id, title: chosen.fullName, subtitle: chosen.department }
    })
  }

  const list: ReelRow[] = []
  let prevKey = initialPrevKey
  for (let i = 0; i < count; i++) {
    const exclude = i === count - 1 ? [prevKey, ...excludeIdsFinal] : [prevKey]
    const row = pickRandomPeerRow(exclude)
    list.push(row)
    prevKey = row.key
  }
  return list
}

function runContinuousLoop(items: ReelRow[]) {
  killAnimations()
  stripLabels.value = items
  landedIndex.value = -1
  loopOffset = 0
  lastTickRow = 0
  motionBlurPx.value = 1.5

  const maxScroll = Math.max(1, Math.floor(items.length / 2)) * ITEM_HEIGHT
  const step = () => {
    loopOffset += 40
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
  landingStrip: ReelRow[],
  targetIndex: number,
  durationSec: number,
  startSubOffset: number,
  onDone: () => void,
) {
  killAnimations()
  stripLabels.value = landingStrip
  landedIndex.value = targetIndex

  if (!reelRef.value) {
    onDone()
    return
  }

  const startY = -startSubOffset
  const targetY = -((targetIndex - 1) * ITEM_HEIGHT)
  const proxy = { y: startY }
  lastTickRow = 0
  gsap.set(reelRef.value, { y: startY, force3D: true })

  activeTween = gsap.to(proxy, {
    y: targetY,
    duration: durationSec,
    ease: 'power4.out',
    onUpdate: () => {
      const progress = activeTween ? activeTween.progress() : 1
      motionBlurPx.value = progress < 0.5 ? (1 - progress) * 1.55 : 0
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

function captureCurrentWindow(fallbackFactory: () => ReelRow): { rows: ReelRow[]; subOffset: number } {
  const curRow = Math.max(0, Math.floor(loopOffset / ITEM_HEIGHT))
  const subOffset = loopOffset % ITEM_HEIGHT
  const rows = [
    stripLabels.value[curRow] ?? fallbackFactory(),
    stripLabels.value[curRow + 1] ?? fallbackFactory(),
    stripLabels.value[curRow + 2] ?? fallbackFactory(),
  ]
  return { rows, subOffset }
}

watch(
  () => store.status,
  (next) => {
    if (next === 'SPINNING') {
      // Act 1: Spin departments without adjacent repeats
      runContinuousLoop(buildDeptStrip(26))
    } else if (next === 'DECELERATING') {
      const targetDept = store.lockedDepartment ?? pickRandomDept()
      const { rows: headRows, subOffset } = captureCurrentWindow(() => makeDeptRow(pickRandomDept([targetDept])))
      const landing: ReelRow[] = [...headRows]
      let prev = landing[landing.length - 1]?.key ?? ''

      for (let i = 3; i <= DEPT_TARGET_INDEX + 2; i++) {
        if (i === DEPT_TARGET_INDEX) {
          landing.push({ key: targetDept, title: targetDept, subtitle: 'BỘ PHẬN ĐƯỢC KHÓA!' })
          prev = targetDept
        } else {
          const d = pickRandomDept([prev, targetDept])
          landing.push(makeDeptRow(d))
          prev = d
        }
      }

      runDeceleration(landing, DEPT_TARGET_INDEX, 3.4, subOffset, () => {
        store.completeDeceleration()
        props.onDepartmentLocked()
      })
    } else if (next === 'SPINNING_PERSON') {
      props.onStartPersonSpin()
      // Act 2: Spin ONLY members of the locked department with zero adjacent repeats
      runContinuousLoop(buildPeerStrip(28))
    } else if (next === 'DECELERATING_PERSON') {
      const winner = store.activeCandidates[0]
      if (!winner) return
      const { rows: headRows, subOffset } = captureCurrentWindow(() => pickRandomPeerRow([winner.id]))
      const landing: ReelRow[] = [...headRows]
      const tailCount = PERSON_TARGET_INDEX + 3 - headRows.length
      const lastHeadKey = headRows[headRows.length - 1]?.key ?? ''
      const generated = buildPeerStrip(tailCount, [winner.id], lastHeadKey)
      for (let idx = 0; idx < generated.length; idx++) {
        const globalIdx = idx + headRows.length
        if (globalIdx === PERSON_TARGET_INDEX) {
          landing.push({ key: winner.id, title: winner.fullName, subtitle: winner.department })
        } else {
          landing.push(generated[idx]!)
        }
      }

      const duration = isGrandFirstPrize.value ? 5.4 : 4.6
      runDeceleration(landing, PERSON_TARGET_INDEX, duration, subOffset, () => {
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
  <section class="relative w-full max-w-6xl mx-auto px-6 xl:px-10 py-2 flex flex-col items-center space-y-5">
    <!-- Persistent Prize Banner (always visible in Act 1, Intermission & Act 2) -->
    <StagePrizeBanner v-if="store.status !== 'REVEALED'" />

    <!-- Two-Stage Stepper Header -->
    <div class="flex flex-wrap items-center justify-center gap-3">
      <div
        class="px-4 py-2 rounded-xl border text-xs md:text-sm font-extrabold tracking-wider uppercase flex items-center gap-2 transition-all"
        :class="
          actStep === 1
            ? 'bg-amber-400 text-stone-950 border-white shadow-[0_0_24px_rgba(245,208,97,0.6)]'
            : 'bg-emerald-500/25 border-emerald-400/60 text-emerald-200'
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
            : 'bg-black/45 border-white/20 text-white/65'
        "
      >
        2. TÌM CHỦ NHÂN {{ store.currentRound.prizeName.toUpperCase() }}
      </div>
    </div>

    <!-- STATE A: Department Locked Intermission Banner (Table Cheering Moment!) -->
    <div
      v-if="store.status === 'DEPT_LOCKED'"
      class="relative w-full rounded-3xl p-8 md:p-12 bg-gradient-to-b from-amber-500/28 via-black/75 to-black/92 border-2 gold-border-glow animate-winner-flash flex flex-col items-center text-center space-y-5 overflow-hidden"
    >
      <div class="pointer-events-none absolute -inset-24 stage-sunburst animate-spin-slow opacity-55" />

      <span class="relative z-10 px-5 py-1.5 rounded-full bg-amber-300 text-stone-950 font-black text-xs md:text-sm tracking-[0.22em] uppercase shadow-lg">
        ĐÃ KHÓA BỘ PHẬN MAY MẮN
      </span>

      <h2 class="relative z-10 text-4xl sm:text-6xl xl:text-7xl font-black tracking-tight uppercase gold-gradient-text vi-display-safe text-balance">
        {{ store.lockedDepartment }}
      </h2>

      <p class="relative z-10 text-lg md:text-2xl text-white/90 font-semibold max-w-3xl text-balance leading-relaxed">
        Ai trong
        <strong class="text-amber-300 text-2xl md:text-3xl font-black">
          {{ displayPeers.length }} thành viên
        </strong>
        của <strong class="text-amber-200">{{ store.lockedDepartment }}</strong> sẽ trở thành chủ nhân
        <strong class="text-amber-300 whitespace-nowrap">{{ store.currentRound.prizeName }}</strong>?
      </p>

      <button
        type="button"
        class="relative z-10 btn-gold-shimmer whitespace-nowrap mt-2 px-10 py-4 rounded-2xl bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-500 text-stone-950 font-black text-xl md:text-2xl tracking-wider uppercase shadow-[0_0_44px_rgba(245,208,97,0.65)] hover:scale-[1.02] transition cursor-pointer"
        @click="emit('space')"
      >
        QUAY TÌM CHỦ NHÂN (SPACE)
      </button>
    </div>

    <!-- STATE B: Champion Revealed Grand Trophy Stage -->
    <div
      v-else-if="store.status === 'REVEALED' && store.activeCandidates[0]"
      class="relative w-full rounded-3xl p-8 md:p-12 xl:p-14 bg-gradient-to-b from-amber-500/30 via-black/78 to-black/94 border-2 gold-border-glow animate-winner-flash flex flex-col items-center text-center space-y-6 overflow-hidden"
    >
      <!-- Rotating Golden Sunburst Aura -->
      <div class="pointer-events-none absolute -inset-32 stage-sunburst animate-spin-slow opacity-70" />

      <div class="relative z-10 flex items-center gap-2.5 px-6 py-2 rounded-full bg-gradient-to-r from-amber-200 via-amber-300 to-yellow-400 text-stone-950 font-black text-sm md:text-base tracking-[0.2em] uppercase shadow-xl border border-white">
        <svg class="w-5 h-5 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M5 16L3 5l5.5 5L12 4l3.5 6L21 5l-2 11H5zm14 3c0 .6-.4 1-1 1H6c-.6 0-1-.4-1-1v-1h14v1z" />
        </svg>
        <span>VINH DANH CHỦ NHÂN {{ store.currentRound.tierLabel }}</span>
        <svg class="w-5 h-5 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M5 16L3 5l5.5 5L12 4l3.5 6L21 5l-2 11H5zm14 3c0 .6-.4 1-1 1H6c-.6 0-1-.4-1-1v-1h14v1z" />
        </svg>
      </div>

      <div class="relative z-10 w-full flex flex-col md:flex-row items-center justify-center gap-8 md:gap-12 pt-2">
        <div class="relative shrink-0">
          <div class="pointer-events-none absolute -inset-4 rounded-3xl bg-amber-400/30 blur-2xl" />
          <div class="relative w-36 h-36 md:w-48 md:h-48 rounded-3xl bg-white p-4 border-2 border-amber-300 shadow-2xl flex items-center justify-center animate-float-slow">
            <img :src="store.currentRound.imageUrl" :alt="store.currentRound.prizeName" class="max-h-full max-w-full object-contain" />
          </div>
        </div>

        <div class="text-center md:text-left space-y-3 min-w-0">
          <p class="text-amber-200 font-extrabold text-lg md:text-2xl uppercase tracking-wider">
            {{ store.currentRound.prizeName }}
          </p>
          <h2 class="text-4xl sm:text-6xl xl:text-7xl font-black tracking-tight gold-gradient-text vi-display-safe text-balance drop-shadow-[0_4px_24px_rgba(0,0,0,0.8)]">
            {{ store.activeCandidates[0].fullName }}
          </h2>
          <div class="pt-1">
            <span class="inline-flex items-center px-6 py-2.5 rounded-full bg-amber-400/20 border border-amber-300/65 text-amber-100 font-black text-lg md:text-2xl tracking-wide shadow">
              {{ store.activeCandidates[0].department }}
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
          XÁC NHẬN VINH DANH (ENTER)
        </button>
        <button
          type="button"
          class="whitespace-nowrap px-6 py-4 rounded-2xl bg-white/10 hover:bg-red-500/30 border border-white/20 hover:border-red-300/50 text-white font-bold text-base transition cursor-pointer"
          @click="emit('reject')"
        >
          Vắng mặt • Quay lại (R)
        </button>
      </div>
    </div>

    <!-- STATE C: Active 3-Row Vertical Reel (Act 1 or Act 2, 3 * 144px = 432px) -->
    <template v-else>
      <div
        class="relative w-full rounded-3xl bg-black/70 border-2 border-amber-300/55 shadow-[0_28px_80px_rgba(0,0,0,0.85)] overflow-hidden"
        style="height: 432px"
      >
        <div
          class="absolute inset-x-3 top-[144px] h-[144px] rounded-2xl border-2 border-amber-300 bg-gradient-to-r from-amber-400/18 via-amber-300/26 to-amber-400/18 gold-border-glow pointer-events-none z-10 flex items-center justify-between px-5"
        >
          <span class="text-amber-300 text-2xl md:text-3xl font-black">▶</span>
          <span class="text-amber-300 text-2xl md:text-3xl font-black">◀</span>
        </div>

        <div class="w-full h-full slot-mask-fade overflow-hidden">
          <div
            ref="reelRef"
            class="w-full will-change-transform"
            :style="{ filter: motionBlurPx > 0 ? `blur(${motionBlurPx.toFixed(2)}px)` : 'none' }"
          >
            <div
              v-for="(entry, idx) in stripLabels"
              :key="`${entry.key}-${idx}`"
              class="w-full h-[144px] px-12 md:px-16 flex flex-col items-center justify-center text-center select-none"
            >
              <p class="text-3xl sm:text-4xl xl:text-[54px] font-black tracking-tight text-white vi-display-safe truncate max-w-full">
                {{ entry.title }}
              </p>
              <span class="mt-1.5 text-xs md:text-base font-extrabold uppercase tracking-[0.2em] text-amber-300/90">
                {{ entry.subtitle }}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div class="min-h-[64px] flex items-center justify-center">
        <button
          v-if="store.status === 'SPINNING' || store.status === 'SPINNING_PERSON'"
          type="button"
          class="btn-gold-shimmer whitespace-nowrap px-10 py-4 rounded-2xl bg-gradient-to-r from-red-500 via-amber-400 to-yellow-300 text-stone-950 font-black text-xl tracking-wider uppercase shadow-[0_0_40px_rgba(245,208,97,0.6)] hover:brightness-105 transition cursor-pointer"
          @click="emit('space')"
        >
          {{ store.status === 'SPINNING' ? 'KHÓA BỘ PHẬN (SPACE)' : 'CHỐT CHỦ NHÂN GIẢI THƯỞNG (SPACE)' }}
        </button>
        <p
          v-else
          class="text-lg md:text-2xl font-extrabold tracking-widest uppercase text-amber-300 animate-pulse"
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
