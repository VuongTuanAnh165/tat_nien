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
  <section class="w-full max-w-6xl mx-auto px-6 py-4 flex flex-col items-center justify-center">
    <div class="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
      <!-- Left: Illuminated Product Pedestal -->
      <div class="lg:col-span-5 flex flex-col items-center justify-center">
        <div class="relative flex items-center justify-center">
          <div
            class="absolute -inset-4 rounded-3xl bg-amber-400/20 blur-2xl pointer-events-none"
          />
          <div
            class="relative bg-white p-6 md:p-8 rounded-3xl border-2 border-amber-300/90 shadow-[0_0_56px_rgba(245,208,97,0.35)] animate-float-slow w-64 h-64 md:w-80 md:h-80 flex items-center justify-center"
          >
            <img
              :src="store.currentRound.imageUrl"
              :alt="store.currentRound.prizeName"
              class="max-h-full max-w-full object-contain drop-shadow-md"
            />
            <span
              class="absolute -top-3.5 -right-3.5 px-4 py-1.5 rounded-full bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-500 text-stone-950 font-black text-sm md:text-base shadow-lg border border-white"
            >
              ×{{ store.currentRound.quantity }} GIẢI
            </span>
          </div>
        </div>
      </div>

      <!-- Right: Prize Hero Typography & Trigger -->
      <div class="lg:col-span-7 flex flex-col items-center lg:items-start text-center lg:text-left space-y-5">
        <div
          class="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-amber-400/15 border border-amber-300/50 text-amber-200 font-bold text-sm md:text-base tracking-[0.18em] uppercase"
        >
          <span class="w-2 h-2 rounded-full bg-amber-300 animate-ping" />
          {{ store.currentRound.tierLabel }}
        </div>

        <h1
          class="text-4xl sm:text-5xl xl:text-7xl font-black tracking-tight leading-tight gold-gradient-text drop-shadow-[0_4px_24px_rgba(0,0,0,0.65)]"
        >
          {{ store.currentRound.prizeName }}
        </h1>

        <div class="flex flex-wrap items-center justify-center lg:justify-start gap-3 text-sm md:text-base">
          <span class="px-4 py-2 rounded-xl bg-black/40 border border-white/15 text-white/90 font-semibold">
            Trị giá: <strong class="text-amber-300">{{ formattedValue }}đ</strong> / phần quà
          </span>
          <span class="px-4 py-2 rounded-xl bg-black/40 border border-white/15 text-white/90 font-semibold">
            Còn lại: <strong class="text-amber-300">{{ store.remainingSlotsInRound }}/{{ store.currentRound.quantity }}</strong>
          </span>
          <span class="px-4 py-2 rounded-xl bg-black/40 border border-white/15 text-white/90 font-semibold">
            Sẵn sàng: <strong class="text-emerald-300">{{ store.eligibleParticipants.length }} ứng viên</strong>
          </span>
        </div>

        <!-- Warning / Onboarding if empty -->
        <div
          v-if="store.participants.length === 0"
          role="status"
          class="w-full p-5 rounded-2xl bg-amber-950/60 border border-amber-300/45 text-amber-100 space-y-2"
        >
          <p class="font-bold text-lg">
            Chưa nạp danh sách nhân sự tham gia bốc thăm
          </p>
          <p class="text-sm text-amber-200/85">
            Nhấn <kbd class="px-2 py-0.5 rounded bg-black/60 border border-amber-300/40 font-mono">Ctrl + Shift + A</kbd> hoặc mở trang <a href="/admin" target="_blank" class="underline font-bold text-amber-300">/admin</a> trên màn hình kỹ thuật để đồng bộ Google Sheet.
          </p>
        </div>

        <!-- Completed Round State: Display Winners & Next Round Button -->
        <div
          v-else-if="store.isRoundCompleted"
          class="w-full space-y-4 pt-2"
        >
          <div class="p-4 rounded-2xl bg-emerald-950/55 border border-emerald-400/45">
            <p class="text-xs font-bold uppercase tracking-widest text-emerald-300 mb-2">
              Danh sách trúng giải hạng mục này
            </p>
            <div class="flex flex-wrap gap-2.5">
              <div
                v-for="rec in roundWinners"
                :key="rec.id"
                class="px-3.5 py-2 rounded-xl bg-black/45 border border-amber-300/35 flex items-center gap-2"
              >
                <span class="font-extrabold text-white text-base">{{ rec.participant.fullName }}</span>
                <span class="text-xs px-2 py-0.5 rounded-md bg-amber-400/20 text-amber-200 font-semibold">
                  {{ rec.participant.department }}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            class="px-7 py-4 rounded-2xl bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-500 text-stone-950 font-black text-lg tracking-wide shadow-[0_0_32px_rgba(245,208,97,0.45)] hover:brightness-105 transition cursor-pointer"
            @click="emit('nextRound')"
          >
            CHUYỂN SANG LƯỢT GIẢI TIẾP THEO (→)
          </button>
        </div>

        <!-- Ready to Spin CTA -->
        <div v-else class="pt-3 flex flex-col sm:flex-row items-center gap-4">
          <button
            type="button"
            class="relative px-9 py-4.5 rounded-2xl bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-500 text-stone-950 font-black text-xl md:text-2xl tracking-wider uppercase shadow-[0_0_40px_rgba(245,208,97,0.55)] hover:scale-[1.02] active:scale-[0.99] transition cursor-pointer"
            @click="emit('start')"
          >
            BẮT ĐẦU QUAY (SPACE)
          </button>
          <span class="text-xs md:text-sm text-white/60 font-medium">
            {{
              store.currentRound.mode === 'batch'
                ? `Quay đồng loạt ${store.remainingSlotsInRound} giải một lượt`
                : store.currentRound.mode === 'two-stage'
                  ? 'Chế độ Đặc biệt 2 Tầng: Bộ phận → Cá nhân'
                  : 'Quay trực tiếp • Nhấn Space lần 2 để chốt'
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
