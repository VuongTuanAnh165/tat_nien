<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import { useDrawStore } from '~/stores/useDrawStore'
import { useStagePluck, type PluckRect } from '~/composables/useStagePluck'
import StagePrizeBanner from '~/components/stage/StagePrizeBanner.vue'
import WinnerReveal from '~/components/stage/WinnerReveal.vue'

const props = defineProps<{ onRevealed?: () => void }>()

const store = useDrawStore()
const pluck = useStagePluck()
const revealFrom = ref<PluckRect | null>(null)
let runId = 0

// The sphere brakes onto the winner, the name glows, then it rises into the title (WinnerReveal :from)
async function pluckWinner() {
  const token = ++runId
  const winner = store.activeCandidates[0]
  if (!winner) return
  const rect = await pluck.lockOn(winner.id)
  if (token !== runId || store.status !== 'DECELERATING') return
  revealFrom.value = rect
  store.completeDeceleration()
  pluck.release()
}

watch(
  () => store.status,
  (next) => {
    if (next === 'DECELERATING') {
      pluckWinner()
    } else if (next !== 'REVEALED') {
      runId++
      revealFrom.value = null
    }
  },
  { immediate: true, flush: 'post' },
)

onBeforeUnmount(() => {
  runId++
  pluck.release()
})
</script>

<template>
  <div class="absolute inset-0">
    <WinnerReveal
      v-if="store.status === 'REVEALED' && store.activeCandidates[0]"
      label="CHÚC MỪNG TRÚNG GIẢI"
      :name="store.activeCandidates[0].fullName"
      :department="store.activeCandidates[0].department"
      :from="revealFrom"
      :on-landed="revealFrom ? props.onRevealed : undefined"
    />
    <StagePrizeBanner />
  </div>
</template>
