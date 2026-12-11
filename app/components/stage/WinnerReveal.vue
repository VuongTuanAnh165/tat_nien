<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import gsap from 'gsap'

const props = defineProps<{
  label: string
  name: string
  department: string
  grand?: boolean
}>()

const flashRef = ref<HTMLElement | null>(null)
const labelRef = ref<HTMLElement | null>(null)
const nameRef = ref<HTMLElement | null>(null)
const deptRef = ref<HTMLElement | null>(null)
let tl: gsap.core.Timeline | null = null

onMounted(() => {
  const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  if (reduced) return
  tl = gsap.timeline()
  tl.fromTo(flashRef.value, { opacity: 0 }, { opacity: props.grand ? 0.9 : 0.65, duration: 0.12, ease: 'power1.in' })
    .to(flashRef.value, { opacity: 0, duration: 0.8, ease: 'power2.out' })
    .fromTo(labelRef.value, { opacity: 0, y: '2vh' }, { opacity: 1, y: 0, duration: 0.5, ease: 'power3.out' }, 0.05)
    .fromTo(
      nameRef.value,
      { opacity: 0, scale: 0.6, filter: 'blur(14px)' },
      { opacity: 1, scale: 1, filter: 'blur(0px)', duration: 0.85, ease: 'expo.out' },
      0.05,
    )
    .fromTo(deptRef.value, { opacity: 0, y: '2vh' }, { opacity: 1, y: 0, duration: 0.5, ease: 'power3.out' }, 0.4)
})

onBeforeUnmount(() => {
  tl?.kill()
})
</script>

<template>
  <div class="absolute inset-0 flex flex-col items-center justify-center text-center px-[5vw] pt-[10vh]">
    <div class="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_53%,rgba(10,0,2,0.7)_0%,rgba(10,0,2,0.35)_45%,transparent_78%)]" />
    <div
      class="absolute left-1/2 top-[53%] w-[150vh] h-[150vh] -translate-x-1/2 -translate-y-1/2 pointer-events-none"
      aria-hidden="true"
    >
      <div class="w-full h-full stage-sunburst animate-spin-slow" :class="grand ? 'opacity-90' : 'opacity-60'" />
    </div>
    <div
      ref="flashRef"
      class="absolute inset-0 opacity-0 bg-[radial-gradient(circle_at_50%_53%,rgba(255,246,210,0.95),rgba(245,208,97,0.3)_38%,transparent_70%)]"
      aria-hidden="true"
    />

    <p ref="labelRef" class="relative label-caps" style="font-size: max(18px, 2.8vh)">
      {{ label }}
    </p>
    <h2
      ref="nameRef"
      class="relative font-black gold-gradient-text vi-display-safe text-balance-safe max-w-[88vw] drop-shadow-[0_0.6vh_3vh_rgba(0,0,0,0.6)]"
      style="font-size: var(--fs-hero)"
    >
      {{ name }}
    </h2>
    <p ref="deptRef" class="relative font-semibold text-white/85 text-balance-safe max-w-[80vw]" style="font-size: var(--fs-title)">
      {{ department }}
    </p>
  </div>
</template>
