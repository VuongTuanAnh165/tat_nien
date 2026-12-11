<script setup lang="ts">
import { useDrawStore } from '~/stores/useDrawStore'

const emit = defineEmits<{
  selectRound: [roundId: string]
  openRoster: []
}>()

const store = useDrawStore()
</script>

<template>
  <header class="w-full px-6 xl:px-10 pt-5 pb-3 flex items-center justify-between gap-4 select-none z-20">
    <!-- Left: An Cuong Luminous Brand Capsule -->
    <div class="flex items-center gap-4 shrink-0">
      <div
        class="px-3.5 py-2 rounded-xl border border-amber-300/80 bg-black/35 shadow-[0_0_24px_rgba(245,208,97,0.3)] flex items-center"
      >
        <img
          src="/logo.webp"
          alt="Logo Công ty An Cường"
          class="h-9 md:h-11 w-auto object-contain"
        />
      </div>
      <div class="hidden sm:flex flex-col">
        <span class="text-xs md:text-sm font-extrabold tracking-[0.26em] uppercase text-amber-300">
          CÔNG TY AN CƯỜNG
        </span>
        <span class="text-base md:text-xl xl:text-2xl font-black tracking-wide text-white drop-shadow">
          TIỆC TẤT NIÊN • LUCKY DRAW
        </span>
      </div>
    </div>

    <!-- Center: 9-Round Numbered Progress Bar -->
    <nav
      aria-label="Tiến độ các lượt quay giải"
      class="hidden lg:flex items-center gap-1.5 xl:gap-2 px-3.5 py-2 rounded-full bg-black/45 border border-amber-300/30 backdrop-blur-md shadow-lg"
    >
      <button
        v-for="round in store.sortedRounds"
        :key="round.id"
        type="button"
        :disabled="store.status !== 'IDLE' && store.status !== 'REVEALED'"
        :title="`Lượt ${round.order}: ${round.prizeName}`"
        :aria-label="`Chuyển tới ${round.tierLabel}: ${round.prizeName}`"
        class="relative flex items-center justify-center rounded-full text-xs font-black transition-all duration-300 focus-visible:outline-2 focus-visible:outline-amber-300 cursor-pointer disabled:cursor-default"
        :class="[
          round.id === store.currentRound.id
            ? 'h-8 px-3.5 bg-gradient-to-r from-amber-300 to-yellow-400 text-stone-950 shadow-[0_0_18px_rgba(245,208,97,0.85)] scale-105'
            : (store.wonCountByRound.get(round.id) ?? 0) >= round.quantity
              ? 'w-8 h-8 bg-emerald-500/25 border border-emerald-400/70 text-emerald-200 hover:bg-emerald-500/40'
              : 'w-8 h-8 bg-white/10 border border-white/15 text-white/70 hover:bg-white/25 hover:text-white',
        ]"
        @click="emit('selectRound', round.id)"
      >
        <span v-if="round.id === store.currentRound.id" class="whitespace-nowrap">
          Lượt {{ round.order }}
        </span>
        <span v-else-if="(store.wonCountByRound.get(round.id) ?? 0) >= round.quantity" aria-hidden="true">
          ✓
        </span>
        <span v-else>{{ round.order }}</span>
      </button>
    </nav>

    <!-- Right: Pool & Prize Progress Counters -->
    <div class="flex items-center gap-3 shrink-0">
      <div
        v-if="store.isMuted"
        class="px-3.5 py-2 rounded-xl bg-red-950/85 border border-red-400/60 text-red-200 text-xs md:text-sm font-extrabold tracking-wider uppercase shadow"
      >
        Đang tắt tiếng (M)
      </div>

      <div
        class="px-4 py-2 rounded-2xl bg-black/45 border border-amber-300/35 backdrop-blur-md flex items-center gap-5 shadow-lg"
      >
        <button
          type="button"
          aria-label="Mở danh sách người chơi tham gia"
          class="group flex flex-col items-end text-right hover:brightness-125 transition cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-300 rounded-lg px-1"
          @click="emit('openRoster')"
        >
          <span class="text-white/65 group-hover:text-amber-200 text-[11px] md:text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 transition">
            <span>Ứng viên</span>
            <span class="px-1.5 py-0.2 rounded bg-amber-400/20 border border-amber-300/40 text-[10px] text-amber-200">
              Xem DS (D)
            </span>
          </span>
          <span class="font-black text-base md:text-lg xl:text-xl text-amber-200 tabular-nums leading-tight">
            {{ store.publicParticipants.length }} người
          </span>
        </button>
        <div class="w-px h-8 bg-amber-300/25" />
        <div class="flex flex-col items-end">
          <span class="text-white/65 text-[11px] md:text-xs font-bold uppercase tracking-wider">Đã trao</span>
          <span class="font-black text-base md:text-lg xl:text-xl text-white tabular-nums leading-tight">
            {{ store.totalWonCount }} / {{ store.totalPrizesCount }} giải
          </span>
        </div>
      </div>
    </div>
  </header>
</template>
