<script setup lang="ts">
import { computed } from 'vue'
import { useDrawStore } from '~/stores/useDrawStore'

const emit = defineEmits<{
  start: []
  nextRound: []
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
</script>

<template>
  <section class="w-full max-w-7xl mx-auto px-6 xl:px-10 py-4 flex flex-col items-center justify-center">
    <div class="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-14 items-center">
      <!-- Left: Illuminated Product Pedestal with Rotating Sunburst -->
      <div class="lg:col-span-5 flex flex-col items-center justify-center">
        <div class="relative flex items-center justify-center">
          <div
            class="pointer-events-none absolute -inset-16 md:-inset-20 rounded-full stage-sunburst animate-spin-slow opacity-85"
          />
          <div
            class="pointer-events-none absolute -inset-6 rounded-3xl bg-amber-400/25 blur-3xl"
          />
          <div
            class="relative bg-white p-6 md:p-8 xl:p-10 rounded-3xl border-2 border-amber-300 shadow-[0_0_64px_rgba(245,208,97,0.42)] animate-float-slow w-64 h-64 sm:w-72 sm:h-72 md:w-80 md:h-80 xl:w-[390px] xl:h-[390px] flex items-center justify-center"
          >
            <img
              :src="store.currentRound.imageUrl"
              :alt="store.currentRound.prizeName"
              class="max-h-full max-w-full object-contain drop-shadow-md"
            />
            <span
              class="absolute -top-4 -right-4 px-5 py-2 rounded-full bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-500 text-stone-950 font-black text-sm md:text-base xl:text-lg shadow-xl border-2 border-white whitespace-nowrap"
            >
              ×{{ store.currentRound.quantity }} GIẢI
            </span>
          </div>
        </div>
      </div>

      <!-- Right: Prize Hero Typography & Trigger -->
      <div class="lg:col-span-7 flex flex-col items-center lg:items-start text-center lg:text-left space-y-5 xl:space-y-6">
        <div
          class="inline-flex items-center gap-2.5 px-5 py-2 rounded-full bg-amber-400/15 border border-amber-300/60 text-amber-200 font-extrabold text-sm md:text-base xl:text-lg tracking-[0.18em] uppercase shadow"
        >
          <span class="w-2.5 h-2.5 rounded-full bg-amber-300 animate-ping" />
          {{ store.currentRound.tierLabel }}
        </div>

        <h1
          class="text-4xl sm:text-5xl xl:text-7xl font-black tracking-tight gold-gradient-text vi-display-safe text-balance drop-shadow-[0_6px_28px_rgba(0,0,0,0.7)]"
        >
          {{ store.currentRound.prizeName }}
        </h1>

        <div class="flex flex-wrap items-center justify-center lg:justify-start gap-3 text-sm md:text-base xl:text-lg">
          <span class="px-4 py-2.5 rounded-xl bg-black/45 border border-white/15 text-white/90 font-semibold">
            Trị giá: <strong class="text-amber-300 font-black">{{ formattedValue }}đ</strong> / phần quà
          </span>
          <span class="px-4 py-2.5 rounded-xl bg-black/45 border border-white/15 text-white/90 font-semibold">
            Còn lại: <strong class="text-amber-300 font-black">{{ store.remainingSlotsInRound }}/{{ store.currentRound.quantity }}</strong>
          </span>
          <span class="px-4 py-2.5 rounded-xl bg-black/45 border border-white/15 text-white/90 font-semibold">
            Sẵn sàng: <strong class="text-emerald-300 font-black">{{ store.publicParticipants.length }} ứng viên</strong>
          </span>
        </div>

        <!-- Warning / Onboarding if empty -->
        <div
          v-if="store.participants.length === 0"
          role="status"
          class="w-full p-5 rounded-2xl bg-amber-950/65 border border-amber-300/50 text-amber-100 space-y-2"
        >
          <p class="font-bold text-lg">
            Chưa nạp danh sách nhân sự tham gia bốc thăm
          </p>
          <p class="text-sm text-amber-200/90">
            Nhấn <kbd class="px-2 py-0.5 rounded bg-black/60 border border-amber-300/40 font-mono">Ctrl + Shift + A</kbd> hoặc mở trang <a href="/admin" target="_blank" class="underline font-bold text-amber-300">/admin</a> trên màn hình kỹ thuật để đồng bộ Google Sheet.
          </p>
        </div>

        <!-- Completed Round State: Golden Hall of Fame & Next Round Button -->
        <div
          v-else-if="store.isRoundCompleted"
          class="w-full space-y-5 pt-1"
        >
          <div class="p-5 rounded-2xl bg-emerald-950/60 border border-emerald-400/50 shadow-xl space-y-3">
            <p class="text-xs md:text-sm font-black uppercase tracking-[0.2em] text-emerald-300">
              ★ Bảng Vàng Đã Trúng Giải Hạng Mục Này ★
            </p>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div
                v-for="rec in roundWinners"
                :key="rec.id"
                class="px-4 py-3 rounded-xl bg-black/50 border border-amber-300/45 flex flex-wrap items-center justify-between gap-2 min-w-0"
              >
                <span class="font-black text-amber-100 text-base md:text-lg min-w-0 break-words">{{ rec.participant.fullName }}</span>
                <span class="text-xs md:text-sm px-2.5 py-1 rounded-lg bg-amber-400/20 border border-amber-300/30 text-amber-200 font-bold max-w-full break-words">
                  {{ rec.participant.department }}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            class="btn-gold-shimmer whitespace-nowrap px-8 py-4 rounded-2xl bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-500 text-stone-950 font-black text-lg md:text-xl tracking-wide shadow-[0_0_36px_rgba(245,208,97,0.5)] hover:brightness-105 transition cursor-pointer"
            @click="emit('nextRound')"
          >
            CHUYỂN SANG LƯỢT GIẢI TIẾP THEO (→)
          </button>
        </div>

        <!-- Ready to Spin CTA -->
        <div v-else class="pt-3 flex flex-col items-center lg:items-start gap-3">
          <button
            type="button"
            class="btn-gold-shimmer whitespace-nowrap shrink-0 px-10 py-5 rounded-2xl bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-500 text-stone-950 font-black text-xl md:text-2xl xl:text-3xl tracking-wider uppercase shadow-[0_0_48px_rgba(245,208,97,0.6)] hover:scale-[1.02] active:scale-[0.99] transition cursor-pointer"
            @click="emit('start')"
          >
            BẮT ĐẦU QUAY (SPACE)
          </button>
          <span class="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-black/35 border border-white/10 text-xs md:text-sm text-amber-100/80 font-semibold">
            {{
              store.currentRound.mode === 'batch'
                ? `Quay đồng loạt ${store.remainingSlotsInRound} giải một lượt`
                : store.currentRound.mode === 'two-stage'
                  ? 'Chế độ Đặc biệt 2 Tầng: Khóa Bộ phận → Tìm Chủ nhân'
                  : 'Quay trực tiếp • Nhấn Space lần 2 để chốt kết quả'
            }}
          </span>
        </div>

        <p
          v-if="store.lastError"
          role="alert"
          class="text-sm font-semibold text-red-300 bg-red-950/70 border border-red-400/40 px-4 py-2 rounded-xl"
        >
          {{ store.lastError }}
        </p>
      </div>
    </div>
  </section>
</template>
