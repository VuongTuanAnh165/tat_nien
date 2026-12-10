<script setup lang="ts">
import { computed } from 'vue'
import { useDrawStore } from '~/stores/useDrawStore'

const store = useDrawStore()

const formattedValue = computed(() =>
  new Intl.NumberFormat('vi-VN').format(store.currentRound.unitValue),
)
</script>

<template>
  <div
    class="px-5 py-2.5 rounded-2xl bg-black/50 border border-amber-300/45 backdrop-blur-md flex items-center gap-4 shadow-[0_12px_36px_rgba(0,0,0,0.45)] max-w-full"
  >
    <div class="w-14 h-14 md:w-16 md:h-16 rounded-xl bg-white p-1.5 border border-amber-300/70 flex items-center justify-center shrink-0 shadow-md">
      <img
        :src="store.currentRound.imageUrl"
        :alt="store.currentRound.prizeName"
        class="max-h-full max-w-full object-contain"
      />
    </div>
    <div class="min-w-0">
      <div class="flex flex-wrap items-center gap-2">
        <p class="text-xs md:text-sm font-extrabold uppercase tracking-[0.18em] text-amber-300">
          {{ store.currentRound.tierLabel }}
        </p>
        <span class="px-2 py-0.5 rounded-md bg-amber-400/15 border border-amber-300/35 text-[11px] md:text-xs font-bold text-amber-200 tabular-nums">
          {{ formattedValue }}đ
        </span>
      </div>
      <h2 class="text-xl md:text-2xl xl:text-3xl font-black text-white vi-display-safe truncate">
        {{ store.currentRound.prizeName }}
      </h2>
    </div>
  </div>
</template>
