<script setup lang="ts">
import { useDrawStore } from '~/stores/useDrawStore'

const store = useDrawStore()
</script>

<template>
  <!-- Lower-third: keeps the prize on screen without covering the sphere or the winner -->
  <div class="absolute left-[3vw] bottom-[4vh] z-20 flex items-center gap-[1.4vw] max-w-[42vw] pointer-events-none">
    <div class="prize-frame w-[11vh] h-[11vh] p-[0.9vh] shrink-0">
      <img :src="store.currentRound.imageUrl" :alt="store.currentRound.prizeName" />
    </div>
    <div class="min-w-0">
      <p class="label-caps">{{ store.currentRound.tierLabel }}</p>
      <h2 class="font-extrabold text-white vi-display-safe truncate" style="font-size: var(--fs-title)">
        {{ store.currentRound.prizeName }}
      </h2>
    </div>
  </div>
</template>
