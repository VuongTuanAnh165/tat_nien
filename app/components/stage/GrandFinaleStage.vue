<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useDrawStore } from '~/stores/useDrawStore'
import { useStagePluck, type PluckRect } from '~/composables/useStagePluck'
import { useStageSound } from '~/composables/useSoundEngine'
import { flyLabel } from '~/utils/flyLabel'
import StagePrizeBanner from '~/components/stage/StagePrizeBanner.vue'
import WinnerReveal from '~/components/stage/WinnerReveal.vue'

const props = defineProps<{
  onDepartmentLocked: () => void
  onStartPersonSpin: () => void
  onFinaleRevealed?: () => void
}>()

const store = useDrawStore()
const pluck = useStagePluck()
const sfx = useStageSound()
const titleRef = ref<HTMLElement | null>(null)
// The department label is in the air: its title slot exists (invisible) so the flight has a target
const deptFlying = ref(false)
const deptLanded = ref(false)
const revealFrom = ref<PluckRect | null>(null)
let runId = 0

const isDeptPhase = computed(() =>
  store.status === 'DEPT_LOCKED' || store.status === 'SPINNING_PERSON' || store.status === 'DECELERATING_PERSON',
)

const displayPeersCount = computed(() =>
  store.publicLockedDepartmentPeers.length > 0
    ? store.publicLockedDepartmentPeers.length
    : store.lockedDepartmentPeers.length,
)

const deptTitle = computed(() => (store.lockedDepartment ?? '').toUpperCase())

function titleFontPx(): number {
  return typeof window !== 'undefined' ? Math.max(40, window.innerHeight * 0.065) : 40
}

// Step 1: the department sphere brakes onto the lucky department; its label flies up into the title
async function pluckDepartment() {
  const token = ++runId
  const dept = store.lockedDepartment
  if (!dept) return
  const rect = await pluck.lockOnDept(dept)
  if (token !== runId || store.status !== 'DECELERATING') return
  sfx?.playPluck(0)
  deptFlying.value = true
  await nextTick()
  if (titleRef.value) {
    await flyLabel({
      text: deptTitle.value,
      from: rect,
      to: titleRef.value,
      toFontPx: titleFontPx(),
      durationSec: 0.85,
      onLaunch: (a, b, sec) => sfx?.playWhoosh(a, b, sec),
    })
  }
  if (token !== runId || store.status !== 'DECELERATING') return
  deptLanded.value = true
  pluck.release()
  store.completeDeceleration()
  props.onDepartmentLocked()
}

// Step 2: the members' sphere brakes onto the winner, whose name rises into the reveal title
async function pluckWinner() {
  const token = ++runId
  const winner = store.activeCandidates[0]
  if (!winner) return
  const rect = await pluck.lockOn(winner.id)
  if (token !== runId || store.status !== 'DECELERATING_PERSON') return
  revealFrom.value = rect
  store.completeDeceleration()
  pluck.release()
}

watch(
  () => store.status,
  (next) => {
    if (next === 'DECELERATING') {
      pluckDepartment()
    } else if (next === 'DECELERATING_PERSON') {
      pluckWinner()
    } else {
      runId++
      if (next === 'SPINNING_PERSON') props.onStartPersonSpin()
      if (next !== 'REVEALED') revealFrom.value = null
      deptFlying.value = false
      // After a reload straight into the department step the title is simply there
      deptLanded.value = next === 'DEPT_LOCKED' || next === 'SPINNING_PERSON'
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
    <Transition name="fade">
      <p
        v-if="(store.status === 'SPINNING' || store.status === 'DECELERATING') && !deptFlying"
        class="absolute inset-x-0 top-[12vh] text-center label-caps"
      >
        Bước 1/2 · Tìm bộ phận may mắn
      </p>
    </Transition>

    <!-- Department title sits above the filtered sub-sphere, never on top of it -->
    <Transition name="fade">
      <div v-if="isDeptPhase || deptFlying" class="absolute inset-x-0 top-[11vh] flex flex-col items-center text-center px-[6vw]">
        <p class="label-caps">
          {{ store.status === 'DEPT_LOCKED' || deptFlying ? 'Bộ phận may mắn' : 'Bước 2/2 · Tìm chủ nhân giải thưởng' }}
        </p>
        <h2
          ref="titleRef"
          class="font-extrabold gold-gradient-text vi-display-safe text-balance-safe max-w-[88vw] transition-[font-size] duration-700"
          :class="deptLanded || isDeptPhase ? 'opacity-100' : 'opacity-0'"
          :style="{ fontSize: store.status === 'SPINNING_PERSON' || store.status === 'DECELERATING_PERSON' ? 'var(--fs-title)' : 'var(--fs-display)' }"
        >
          {{ deptTitle }}
        </h2>
        <p
          class="font-semibold text-white/75 tabular-nums transition-opacity duration-500"
          :class="deptLanded || isDeptPhase ? 'opacity-100' : 'opacity-0'"
          style="font-size: var(--fs-body)"
        >
          {{ displayPeersCount }} người
        </p>
      </div>
    </Transition>

    <WinnerReveal
      v-if="store.status === 'REVEALED' && store.activeCandidates[0]"
      label="VINH DANH CHỦ NHÂN"
      :name="store.activeCandidates[0].fullName"
      :department="store.activeCandidates[0].department"
      :from="revealFrom"
      :on-landed="revealFrom ? props.onFinaleRevealed : undefined"
      grand
    />

    <StagePrizeBanner />
  </div>
</template>
