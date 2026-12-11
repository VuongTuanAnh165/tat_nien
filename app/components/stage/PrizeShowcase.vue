<script setup lang="ts">
import { computed } from 'vue'
import { useDrawStore } from '~/stores/useDrawStore'

const emit = defineEmits<{
  start: []
  nextRound: []
  clearSpotlight: []
  toggleFullSphere: []
}>()

const store = useDrawStore()

const formattedValue = computed(() =>
  new Intl.NumberFormat('vi-VN').format(store.currentRound.unitValue),
)

const roundWinners = computed(() =>
  store.history.filter(
    r => r.roundId === store.currentRound.id && r.status === 'won',
  ),
)

const spotlightPerson = computed(() => {
  if (!store.spotlightParticipantId) return null
  return store.participants.find(p => p.id === store.spotlightParticipantId) ?? null
})
</script>

<template>
  <section class="w-full max-w-7xl mx-auto px-6 xl:px-10 py-2 flex flex-col justify-center">
    <!-- Spotlight Floating Banner when searching a person on the 3D Sphere -->
    <div
      v-if="spotlightPerson"
      class="mx-auto mb-4 px-6 py-3.5 rounded-2xl bg-stone-950/90 border-2 border-amber-300 gold-border-glow flex items-center gap-4 shadow-2xl z-20"
    >
      <span class="px-3 py-1 rounded-full bg-amber-300 text-stone-950 text-xs font-black uppercase tracking-wider">
        ★ SPOTLIGHT 3D
      </span>
      <div>
        <p class="text-xl md:text-2xl font-black gold-gradient-text leading-tight">
          {{ spotlightPerson.fullName }}
        </p>
        <p class="text-xs md:text-sm font-bold text-amber-200/90">
          {{ spotlightPerson.department }}
        </p>
      </div>
      <button
        type="button"
        class="ml-2 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold text-white cursor-pointer"
        @click="emit('clearSpotlight')"
      >
        Đóng (Esc)
      </button>
    </div>

    <!-- MODE A: Welcome Full-Sphere Mode (Phím V) — Minimal docked pill so 328-name 3D Sphere fills LED! -->
    <div
      v-if="store.isSphereFullView"
      class="min-h-[420px] flex flex-col items-center justify-between py-2 pointer-events-none"
    >
      <div class="pointer-events-auto px-5 py-2.5 rounded-2xl bg-black/65 border border-amber-300/45 backdrop-blur-md flex flex-wrap items-center justify-center gap-4 shadow-xl">
        <div class="w-11 h-11 rounded-xl bg-white p-1 flex items-center justify-center shrink-0">
          <img :src="store.currentRound.imageUrl" :alt="store.currentRound.prizeName" class="max-h-full max-w-full object-contain" />
        </div>
        <div>
          <p class="text-[11px] font-black uppercase tracking-[0.18em] text-amber-300">
            {{ store.currentRound.tierLabel }}
          </p>
          <p class="text-lg font-black text-white leading-tight">
            {{ store.currentRound.prizeName }} ({{ store.remainingSlotsInRound }}/{{ store.currentRound.quantity }})
          </p>
        </div>
        <button
          type="button"
          class="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-bold text-amber-200 cursor-pointer"
          @click="emit('toggleFullSphere')"
        >
          Hiện Bệ Quà (V)
        </button>
      </div>

      <div class="pointer-events-auto flex flex-col items-center gap-2">
        <button
          v-if="!store.isRoundCompleted && store.participants.length > 0"
          type="button"
          class="btn-gold-shimmer whitespace-nowrap px-9 py-4 rounded-2xl bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-500 text-stone-950 font-black text-xl tracking-wider uppercase shadow-[0_0_44px_rgba(245,208,97,0.65)] hover:scale-[1.02] transition cursor-pointer"
          @click="emit('start')"
        >
          BẮT ĐẦU QUAY (SPACE)
        </button>
        <p class="px-4 py-1.5 rounded-full bg-black/55 border border-white/15 text-xs font-bold text-amber-100/90">
          Chế độ Đón Khách Quả Cầu 3D • Nhấn <kbd class="px-1.5 py-0.5 rounded bg-white/15 font-mono text-amber-300">/</kbd> để tìm tên bạn trên quả cầu!
        </p>
      </div>
    </div>

    <!-- MODE B: Standard Gala Idle (Left Prize Showcase, Right Space Open for Rotating 3D Sphere) -->
    <div v-else class="w-full max-w-3xl mr-auto p-6 md:p-8 rounded-3xl bg-black/48 border border-amber-300/30 backdrop-blur-md shadow-2xl space-y-5">
      <div class="flex flex-col sm:flex-row items-center gap-6">
        <div class="relative shrink-0">
          <div class="pointer-events-none absolute -inset-4 rounded-3xl bg-amber-400/20 blur-2xl" />
          <div class="relative bg-white p-4 md:p-5 rounded-2xl border-2 border-amber-300 shadow-[0_0_44px_rgba(245,208,97,0.38)] animate-float-slow w-40 h-40 md:w-48 md:h-48 flex items-center justify-center">
            <img
              :src="store.currentRound.imageUrl"
              :alt="store.currentRound.prizeName"
              class="max-h-full max-w-full object-contain drop-shadow-md"
            />
            <span
              class="absolute -top-3 -right-3 px-3.5 py-1 rounded-full bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-500 text-stone-950 font-black text-xs md:text-sm shadow-lg border border-white whitespace-nowrap"
            >
              ×{{ store.currentRound.quantity }} GIẢI
            </span>
          </div>
        </div>

        <div class="flex flex-col items-center sm:items-start text-center sm:text-left space-y-3 min-w-0">
          <div
            class="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-amber-400/15 border border-amber-300/60 text-amber-200 font-extrabold text-xs md:text-sm tracking-[0.18em] uppercase"
          >
            <span class="w-2 h-2 rounded-full bg-amber-300 animate-ping" />
            {{ store.currentRound.tierLabel }}
          </div>

          <h1
            class="text-3xl sm:text-4xl xl:text-5xl font-black tracking-tight gold-gradient-text vi-display-safe text-balance drop-shadow-[0_6px_28px_rgba(0,0,0,0.7)]"
          >
            {{ store.currentRound.prizeName }}
          </h1>

          <div class="flex flex-wrap items-center justify-center sm:justify-start gap-2 text-xs md:text-sm">
            <span class="px-3 py-1.5 rounded-xl bg-black/50 border border-white/15 text-white/90 font-semibold">
              Trị giá: <strong class="text-amber-300 font-black">{{ formattedValue }}đ</strong>
            </span>
            <span class="px-3 py-1.5 rounded-xl bg-black/50 border border-white/15 text-white/90 font-semibold">
              Còn lại: <strong class="text-amber-300 font-black">{{ store.remainingSlotsInRound }}/{{ store.currentRound.quantity }}</strong>
            </span>
            <span class="px-3 py-1.5 rounded-xl bg-black/50 border border-white/15 text-white/90 font-semibold">
              Sẵn sàng: <strong class="text-emerald-300 font-black">{{ store.publicParticipants.length }} ứng viên</strong>
            </span>
          </div>
        </div>
      </div>

      <!-- Warning / Onboarding if empty -->
      <div
        v-if="store.participants.length === 0"
        role="status"
        class="w-full p-4 rounded-2xl bg-amber-950/65 border border-amber-300/50 text-amber-100 space-y-1.5"
      >
        <p class="font-bold text-base">
          Chưa nạp danh sách nhân sự tham gia bốc thăm
        </p>
        <p class="text-xs md:text-sm text-amber-200/90">
          Nhấn <kbd class="px-2 py-0.5 rounded bg-black/60 border border-amber-300/40 font-mono">Ctrl + Shift + A</kbd> hoặc mở trang <a href="/admin" target="_blank" class="underline font-bold text-amber-300">/admin</a> để đồng bộ Google Sheet.
        </p>
      </div>

      <!-- Completed Round State -->
      <div
        v-else-if="store.isRoundCompleted"
        class="w-full space-y-4 pt-1"
      >
        <div class="p-4 rounded-2xl bg-emerald-950/60 border border-emerald-400/50 shadow-xl space-y-2.5">
          <p class="text-xs font-black uppercase tracking-[0.2em] text-emerald-300">
            ★ Bảng Vàng Đã Trúng Giải Hạng Mục Này ★
          </p>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div
              v-for="rec in roundWinners"
              :key="rec.id"
              class="px-3.5 py-2.5 rounded-xl bg-black/50 border border-amber-300/45 flex flex-wrap items-center justify-between gap-2 min-w-0"
            >
              <span class="font-black text-amber-100 text-sm md:text-base min-w-0 break-words">{{ rec.participant.fullName }}</span>
              <span class="text-xs px-2 py-0.5 rounded-lg bg-amber-400/20 border border-amber-300/30 text-amber-200 font-bold max-w-full break-words">
                {{ rec.participant.department }}
              </span>
            </div>
          </div>
        </div>

        <button
          type="button"
          class="btn-gold-shimmer whitespace-nowrap px-7 py-3.5 rounded-2xl bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-500 text-stone-950 font-black text-base md:text-lg tracking-wide shadow-[0_0_32px_rgba(245,208,97,0.5)] hover:brightness-105 transition cursor-pointer"
          @click="emit('nextRound')"
        >
          CHUYỂN SANG LƯỢT GIẢI TIẾP THEO (→)
        </button>
      </div>

      <!-- Ready to Spin CTA -->
      <div v-else class="flex flex-wrap items-center gap-3 pt-1">
        <button
          type="button"
          class="btn-gold-shimmer whitespace-nowrap shrink-0 px-8 py-4 rounded-2xl bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-500 text-stone-950 font-black text-lg md:text-xl tracking-wider uppercase shadow-[0_0_40px_rgba(245,208,97,0.55)] hover:scale-[1.02] active:scale-[0.99] transition cursor-pointer"
          @click="emit('start')"
        >
          BẮT ĐẦU QUAY (SPACE)
        </button>
        <button
          type="button"
          class="px-4 py-4 rounded-2xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs md:text-sm font-bold text-amber-100 cursor-pointer transition"
          @click="emit('toggleFullSphere')"
        >
          Bung Full Cầu 3D (V)
        </button>
      </div>

      <p
        v-if="store.lastError"
        role="alert"
        class="text-sm font-semibold text-red-300 bg-red-950/70 border border-red-400/40 px-4 py-2 rounded-xl"
      >
        {{ store.lastError }}
      </p>
    </div>
  </section>
</template>
