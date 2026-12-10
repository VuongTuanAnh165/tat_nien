<script setup lang="ts">
import { useDrawStore } from '~/stores/useDrawStore'

const emit = defineEmits<{
  selectRound: [roundId: string]
}>()

const store = useDrawStore()
</script>

<template>
  <header class="w-full px-6 pt-5 pb-3 flex items-center justify-between gap-4 select-none z-20">
    <!-- Left: An Cuong Luminous Brand Capsule -->
    <div class="flex items-center gap-4">
      <div
        class="bg-white/95 px-3.5 py-2 rounded-xl border border-amber-300/80 shadow-[0_0_24px_rgba(245,208,97,0.28)] flex items-center"
      >
        <img
          src="/logo.webp"
          alt="Logo Công ty An Cường"
          class="h-9 md:h-10 w-auto object-contain"
        />
      </div>
      <div class="hidden sm:flex flex-col">
        <span class="text-xs md:text-sm font-bold tracking-[0.26em] uppercase text-amber-300/90">
          CÔNG TY AN CƯỜNG
        </span>
        <span class="text-base md:text-xl font-extrabold tracking-wide text-white drop-shadow">
          TIỆC TẤT NIÊN • LUCKY DRAW
        </span>
      </div>
    </div>

    <!-- Center: 9-Round Progress Dots -->
    <nav
      aria-label="Tiến độ các lượt quay giải"
      class="hidden lg:flex items-center gap-2 px-4 py-2 rounded-full bg-black/35 border border-amber-300/25 backdrop-blur-md"
    >
      <button
        v-for="round in store.sortedRounds"
        :key="round.id"
        type="button"
        :disabled="store.status !== 'IDLE' && store.status !== 'REVEALED'"
        :aria-label="`Chuyển tới ${round.tierLabel}: ${round.prizeName}`"
        class="group relative flex items-center transition-all duration-300 focus:outline-none"
        @click="emit('selectRound', round.id)"
      >
        <span
          class="block rounded-full transition-all duration-300"
          :class="[
            round.id === store.currentRound.id
              ? 'w-8 h-2.5 bg-amber-300 shadow-[0_0_12px_rgba(245,208,97,0.9)]'
              : (store.wonCountByRound.get(round.id) ?? 0) >= round.quantity
                ? 'w-2.5 h-2.5 bg-emerald-400/90'
                : 'w-2.5 h-2.5 bg-white/25 hover:bg-white/55',
          ]"
        />
      </button>
    </nav>

    <!-- Right: Pool & Prize Progress Counters -->
    <div class="flex items-center gap-3">
      <div
        v-if="store.isMuted"
        class="px-3 py-1.5 rounded-lg bg-red-950/80 border border-red-400/50 text-red-200 text-xs font-bold tracking-wider uppercase"
      >
        Đang tắt tiếng (M)
      </div>

      <div
        class="px-4 py-2 rounded-xl bg-black/40 border border-amber-300/30 backdrop-blur-md flex items-center gap-4 text-xs md:text-sm"
      >
        <div class="flex flex-col items-end">
          <span class="text-white/60 text-[11px] uppercase tracking-wider">Ứng viên</span>
          <span class="font-extrabold text-amber-200 tabular-nums">
            {{ store.eligibleParticipants.length }} người
          </span>
        </div>
        <div class="w-px h-7 bg-amber-300/25" />
        <div class="flex flex-col items-end">
          <span class="text-white/60 text-[11px] uppercase tracking-wider">Đã trao</span>
          <span class="font-extrabold text-white tabular-nums">
            {{ store.totalWonCount }} / {{ store.totalPrizesCount }} giải
          </span>
        </div>
      </div>
    </div>
  </header>
</template>
