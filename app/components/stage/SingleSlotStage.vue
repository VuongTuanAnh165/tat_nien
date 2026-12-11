<script setup lang="ts">
import { useDrawStore } from '~/stores/useDrawStore'
import StagePrizeBanner from '~/components/stage/StagePrizeBanner.vue'

const emit = defineEmits<{
  stop: []
  confirm: []
  reject: []
}>()

const store = useDrawStore()
</script>

<template>
  <section class="w-full max-w-5xl mx-auto px-6 xl:px-10 py-2 flex flex-col items-center space-y-6">
    <StagePrizeBanner />

    <!-- STATE A: 3D Sphere Target Reticle Overlay (SPINNING / DECELERATING) -->
    <template v-if="store.status === 'SPINNING' || store.status === 'DECELERATING'">
      <div class="relative h-[340px] w-full flex items-center justify-center pointer-events-none">
        <!-- Golden Target Reticle framing the center of the 3D Sphere -->
        <div
          class="relative w-72 h-72 sm:w-80 sm:h-80 rounded-full border-2 flex items-center justify-center transition-all duration-500"
          :class="
            store.status === 'DECELERATING'
              ? 'border-amber-300 shadow-[0_0_64px_rgba(245,208,97,0.65)] scale-105'
              : 'border-amber-300/45 shadow-[0_0_28px_rgba(245,208,97,0.22)]'
          "
        >
          <div class="absolute inset-4 rounded-full border border-dashed border-amber-200/45 animate-spin-slow" />
          <span class="absolute -top-3.5 px-3.5 py-0.5 rounded-full bg-black/80 border border-amber-300/60 text-amber-200 text-[11px] font-black tracking-[0.2em] uppercase">
            {{ store.status === 'SPINNING' ? 'QUẢ CẦU ĐANG XOAY' : 'ĐANG KHÓA MỤC TIÊU' }}
          </span>
        </div>
      </div>

      <div class="min-h-[64px] flex items-center justify-center">
        <button
          v-if="store.status === 'SPINNING'"
          type="button"
          class="btn-gold-shimmer whitespace-nowrap px-10 py-4 rounded-2xl bg-gradient-to-r from-red-500 via-amber-400 to-yellow-300 text-stone-950 font-black text-xl tracking-wider uppercase shadow-[0_0_40px_rgba(245,208,97,0.6)] hover:brightness-105 transition cursor-pointer"
          @click="emit('stop')"
        >
          CHỐT NGƯỜI MAY MẮN (SPACE)
        </button>

        <p
          v-else
          class="text-lg md:text-2xl font-extrabold tracking-widest uppercase text-amber-300 animate-pulse"
        >
          Quả cầu đang hãm tốc khóa chủ nhân...
        </p>
      </div>
    </template>

    <!-- STATE B: Champion Winner Card (REVEALED) -->
    <div
      v-else-if="store.status === 'REVEALED' && store.activeCandidates[0]"
      class="relative w-full rounded-3xl p-8 md:p-12 bg-gradient-to-b from-amber-500/28 via-black/78 to-black/94 border-2 gold-border-glow animate-winner-flash flex flex-col items-center text-center space-y-5 overflow-hidden"
    >
      <div class="pointer-events-none absolute -inset-24 stage-sunburst animate-spin-slow opacity-60" />

      <span class="relative z-10 px-5 py-1.5 rounded-full bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-500 text-stone-950 text-xs md:text-sm font-black tracking-[0.2em] uppercase shadow-lg border border-white">
        ★ CHÚC MỪNG TRÚNG GIẢI ★
      </span>

      <h2 class="relative z-10 text-4xl sm:text-6xl xl:text-7xl font-black tracking-tight gold-gradient-text vi-display-safe text-balance drop-shadow-[0_4px_24px_rgba(0,0,0,0.8)]">
        {{ store.activeCandidates[0].fullName }}
      </h2>

      <span class="relative z-10 px-6 py-2 rounded-full bg-amber-400/20 border border-amber-300/60 text-amber-100 font-black text-lg md:text-2xl tracking-wide">
        {{ store.activeCandidates[0].department }}
      </span>

      <div class="relative z-10 pt-3 flex flex-wrap items-center justify-center gap-4">
        <button
          type="button"
          class="btn-gold-shimmer whitespace-nowrap px-9 py-4 rounded-2xl bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-500 text-stone-950 font-black text-lg md:text-xl tracking-wide shadow-[0_0_36px_rgba(245,208,97,0.55)] hover:brightness-105 transition cursor-pointer"
          @click="emit('confirm')"
        >
          XÁC NHẬN TRAO GIẢI (ENTER)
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
  </section>
</template>
