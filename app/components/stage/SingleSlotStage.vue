<script setup lang="ts">
import { useDrawStore } from '~/stores/useDrawStore'
import StagePrizeBanner from '~/components/stage/StagePrizeBanner.vue'
import WinnerReveal from '~/components/stage/WinnerReveal.vue'

const store = useDrawStore()
</script>

<template>
  <div class="absolute inset-0">
    <!-- Spinning / braking: the sphere is the show; only the prize lower-third stays -->
    <WinnerReveal
      v-if="store.status === 'REVEALED' && store.activeCandidates[0]"
      label="CHÚC MỪNG TRÚNG GIẢI"
      :name="store.activeCandidates[0].fullName"
      :department="store.activeCandidates[0].department"
    />
    <StagePrizeBanner />
  </div>
</template>
