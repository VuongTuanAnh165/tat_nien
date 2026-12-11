<script setup lang="ts">
import { computed, onBeforeUnmount, watch } from 'vue'
import { useDrawStore } from '~/stores/useDrawStore'
import StagePrizeBanner from '~/components/stage/StagePrizeBanner.vue'

const props = defineProps<{
  onDepartmentLocked: () => void
  onStartPersonSpin: () => void
}>()

const emit = defineEmits<{
  space: []
  confirm: []
  reject: []
}>()

const store = useDrawStore()
let deptTimer: ReturnType<typeof setTimeout> | null = null

const actStep = computed(() => {
  if (store.status === 'SPINNING' || store.status === 'DECELERATING') return 1
  if (store.status === 'DEPT_LOCKED') return 2
  return 3
})

const displayPeersCount = computed(() =>
  store.publicLockedDepartmentPeers.length > 0
    ? store.publicLockedDepartmentPeers.length
    : store.lockedDepartmentPeers.length,
)

function clearTimers() {
  if (deptTimer) {
    clearTimeout(deptTimer)
    deptTimer = null
  }
}

watch(
  () => store.status,
  (next) => {
    clearTimers()
    if (next === 'DECELERATING') {
      // Vortex slowdown on 3D Sphere before locking department
      deptTimer = setTimeout(() => {
        if (store.status === 'DECELERATING') {
          store.completeDeceleration()
          props.onDepartmentLocked()
        }
      }, 2200)
    } else if (next === 'SPINNING_PERSON') {
      props.onStartPersonSpin()
    }
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  clearTimers()
})
</script>

<template>
  <section class="relative w-full max-w-6xl mx-auto px-6 xl:px-10 py-2 flex flex-col items-center space-y-5">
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
        <span>1. LỌC SÁNG BỘ PHẬN TRÊN CẦU</span>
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
        2. KHÓA CHỦ NHÂN {{ store.currentRound.prizeName.toUpperCase() }}
      </div>
    </div>

    <!-- STATE A: Department Locked Banner over Gold-Highlighted Sphere -->
    <div
      v-if="store.status === 'DEPT_LOCKED'"
      class="relative w-full max-w-4xl rounded-3xl p-8 md:p-11 bg-gradient-to-b from-amber-500/26 via-black/75 to-black/90 border-2 gold-border-glow animate-winner-flash flex flex-col items-center text-center space-y-5 overflow-hidden"
    >
      <span class="px-5 py-1.5 rounded-full bg-amber-300 text-stone-950 font-black text-xs md:text-sm tracking-[0.22em] uppercase shadow-lg">
        ĐÃ LỌC SÁNG BỘ PHẬN MAY MẮN TRÊN CẦU 3D
      </span>

      <h2 class="text-4xl sm:text-6xl xl:text-7xl font-black tracking-tight uppercase gold-gradient-text vi-display-safe text-balance">
        {{ store.lockedDepartment }}
      </h2>

      <p class="text-lg md:text-2xl text-white/90 font-semibold max-w-3xl text-balance leading-relaxed">
        Toàn bộ
        <strong class="text-amber-300 text-2xl md:text-3xl font-black">
          {{ displayPeersCount }} thành viên
        </strong>
        của <strong class="text-amber-200">{{ store.lockedDepartment }}</strong> đang tỏa sáng trên Quả cầu! Ai sẽ nhận
        <strong class="text-amber-300 whitespace-nowrap">{{ store.currentRound.prizeName }}</strong>?
      </p>

      <button
        type="button"
        class="btn-gold-shimmer whitespace-nowrap mt-2 px-10 py-4 rounded-2xl bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-500 text-stone-950 font-black text-xl md:text-2xl tracking-wider uppercase shadow-[0_0_44px_rgba(245,208,97,0.65)] hover:scale-[1.02] transition cursor-pointer"
        @click="emit('space')"
      >
        QUAY TÌM CHỦ NHÂN (SPACE)
      </button>
    </div>

    <!-- STATE B: Champion Revealed Trophy Stage -->
    <div
      v-else-if="store.status === 'REVEALED' && store.activeCandidates[0]"
      class="relative w-full rounded-3xl p-8 md:p-12 xl:p-14 bg-gradient-to-b from-amber-500/30 via-black/78 to-black/94 border-2 gold-border-glow animate-winner-flash flex flex-col items-center text-center space-y-6 overflow-hidden"
    >
      <div class="pointer-events-none absolute -inset-32 stage-sunburst animate-spin-slow opacity-70" />

      <div class="relative z-10 flex items-center gap-2.5 px-6 py-2 rounded-full bg-gradient-to-r from-amber-200 via-amber-300 to-yellow-400 text-stone-950 font-black text-sm md:text-base tracking-[0.2em] uppercase shadow-xl border border-white">
        <span>★ VINH DANH CHỦ NHÂN {{ store.currentRound.tierLabel }} ★</span>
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

    <!-- STATE C: 3D Sphere Target Reticle while spinning Act 1 or Act 2 -->
    <template v-else>
      <div class="relative h-[320px] w-full flex items-center justify-center pointer-events-none">
        <div
          class="relative w-72 h-72 rounded-full border-2 flex items-center justify-center transition-all duration-500"
          :class="
            store.status === 'DECELERATING' || store.status === 'DECELERATING_PERSON'
              ? 'border-amber-300 shadow-[0_0_64px_rgba(245,208,97,0.65)] scale-105'
              : 'border-amber-300/45'
          "
        >
          <div class="absolute inset-4 rounded-full border border-dashed border-amber-200/45 animate-spin-slow" />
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
              ? 'Bão sáng đang khóa Bộ phận...'
              : 'Trống dồn... Đang khóa hồng tâm chủ nhân!'
          }}
        </p>
      </div>
    </template>
  </section>
</template>
