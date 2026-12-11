<script setup lang="ts">
import { computed, onBeforeUnmount, watch } from 'vue'
import { useDrawStore } from '~/stores/useDrawStore'
import StagePrizeBanner from '~/components/stage/StagePrizeBanner.vue'
import WinnerReveal from '~/components/stage/WinnerReveal.vue'

const props = defineProps<{
  onDepartmentLocked: () => void
  onStartPersonSpin: () => void
}>()

const store = useDrawStore()
let deptTimer: ReturnType<typeof setTimeout> | null = null

const isDeptPhase = computed(() =>
  store.status === 'DEPT_LOCKED' || store.status === 'SPINNING_PERSON' || store.status === 'DECELERATING_PERSON',
)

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
  <div class="absolute inset-0">
    <Transition name="fade">
      <p
        v-if="store.status === 'SPINNING' || store.status === 'DECELERATING'"
        class="absolute inset-x-0 top-[12vh] text-center label-caps"
      >
        Bước 1/2 · Tìm bộ phận may mắn
      </p>
    </Transition>

    <!-- Department title sits above the filtered sub-sphere, never on top of it -->
    <Transition name="fade">
      <div v-if="isDeptPhase" class="absolute inset-x-0 top-[11vh] flex flex-col items-center text-center px-[6vw]">
        <p class="label-caps">
          {{ store.status === 'DEPT_LOCKED' ? 'Bộ phận may mắn' : 'Bước 2/2 · Tìm chủ nhân giải thưởng' }}
        </p>
        <h2
          class="font-extrabold gold-gradient-text vi-display-safe text-balance-safe max-w-[88vw] transition-[font-size] duration-700"
          :style="{ fontSize: store.status === 'DEPT_LOCKED' ? 'var(--fs-display)' : 'var(--fs-title)' }"
        >
          {{ store.lockedDepartment }}
        </h2>
        <p class="font-semibold text-white/75 tabular-nums" style="font-size: var(--fs-body)">
          {{ displayPeersCount }} người
        </p>
      </div>
    </Transition>

    <WinnerReveal
      v-if="store.status === 'REVEALED' && store.activeCandidates[0]"
      label="VINH DANH CHỦ NHÂN"
      :name="store.activeCandidates[0].fullName"
      :department="store.activeCandidates[0].department"
      grand
    />

    <StagePrizeBanner />
  </div>
</template>
