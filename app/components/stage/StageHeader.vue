<script setup lang="ts">
import { useDrawStore } from '~/stores/useDrawStore'

const emit = defineEmits<{
  selectRound: [roundId: string]
  openRoster: []
}>()

const store = useDrawStore()

function isDone(roundId: string, quantity: number) {
  return (store.wonCountByRound.get(roundId) ?? 0) >= quantity
}
</script>

<template>
  <header
    class="relative z-20 w-full px-[3vw] pt-[2.4vh] pb-[1vh] flex items-center justify-between gap-[2vw] select-none transition-opacity duration-700"
    :class="store.status === 'IDLE' ? 'opacity-100' : 'opacity-55'"
  >
    <div class="flex items-center gap-[1.4vw] shrink-0">
      <img src="/logo.webp" alt="Logo Công ty An Cường" class="h-[5.6vh] w-auto object-contain drop-shadow-[0_0_2vh_rgba(245,208,97,0.35)]" />
      <div class="flex flex-col leading-tight">
        <span class="label-caps">CÔNG TY AN CƯỜNG</span>
        <span class="font-extrabold text-white tracking-wide" style="font-size: var(--fs-body)">
          Tiệc Tất Niên · Lucky Draw
        </span>
      </div>
    </div>

    <nav aria-label="Tiến độ các lượt quay giải" class="hidden lg:flex items-center">
      <template v-for="(round, idx) in store.sortedRounds" :key="round.id">
        <span
          v-if="idx > 0"
          aria-hidden="true"
          class="w-[1.6vw] h-px"
          :class="isDone(round.id, round.quantity) || round.id === store.currentRound.id ? 'bg-amber-300/70' : 'bg-white/20'"
        />
        <button
          type="button"
          :disabled="store.status !== 'IDLE' && store.status !== 'REVEALED'"
          :title="`Lượt ${round.order}: ${round.prizeName}`"
          :aria-label="`Chuyển tới ${round.tierLabel}: ${round.prizeName}`"
          class="flex items-center justify-center rounded-full font-extrabold tabular-nums transition-all duration-500 cursor-pointer disabled:cursor-default focus-visible:outline-2 focus-visible:outline-amber-300"
          :class="
            round.id === store.currentRound.id
              ? 'h-[4.2vh] px-[1.2vw] bg-gradient-to-b from-amber-200 to-amber-400 text-stone-950 shadow-[0_0_2.4vh_rgba(245,208,97,0.7)]'
              : isDone(round.id, round.quantity)
                ? 'w-[3.6vh] h-[3.6vh] bg-amber-300/90 text-stone-950'
                : 'w-[3.6vh] h-[3.6vh] border border-white/35 text-white/60'
          "
          style="font-size: var(--fs-label)"
          @click="emit('selectRound', round.id)"
        >
          <span v-if="round.id === store.currentRound.id" class="whitespace-nowrap">
            Lượt {{ round.order }}/{{ store.sortedRounds.length }}
          </span>
          <span v-else-if="isDone(round.id, round.quantity)" aria-hidden="true">✓</span>
          <span v-else>{{ round.order }}</span>
        </button>
      </template>
    </nav>

    <div class="flex items-center gap-[2vw] shrink-0 text-right">
      <button
        type="button"
        aria-label="Mở danh sách người chơi tham gia"
        class="flex flex-col items-end leading-tight cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-300 rounded-lg"
        @click="emit('openRoster')"
      >
        <span class="label-caps">Tham gia</span>
        <span class="font-extrabold text-white tabular-nums" style="font-size: var(--fs-body)">
          {{ store.publicParticipants.length }} người
        </span>
      </button>
      <span class="w-px h-[5vh] bg-amber-300/30" aria-hidden="true" />
      <div class="flex flex-col items-end leading-tight">
        <span class="label-caps">Đã trao</span>
        <span class="font-extrabold text-white tabular-nums" style="font-size: var(--fs-body)">
          {{ store.totalWonCount }}/{{ store.totalPrizesCount }} giải
        </span>
      </div>
    </div>
  </header>
</template>
