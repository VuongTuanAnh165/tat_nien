<script setup lang="ts">
import { useDrawStore } from '~/stores/useDrawStore'

const store = useDrawStore()
</script>

<template>
  <div :data-theme="store.theme" class="min-h-screen w-full text-white">
    <NuxtRouteAnnouncer />
    <NuxtPage />
  </div>
</template>
