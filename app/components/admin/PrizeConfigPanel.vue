<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { PrizeRound } from '~~/shared/types/draw'
import { useDrawStore } from '~/stores/useDrawStore'

const emit = defineEmits<{
  mutated: []
  resetStage: []
}>()

const store = useDrawStore()
const draftRounds = ref<PrizeRound[]>([])
const savedNotice = ref('')
const confirmResetDefaults = ref(false)

watch(
  () => store.sortedRounds,
  (list) => {
    draftRounds.value = list.map(r => ({ ...r }))
  },
  { immediate: true, deep: true },
)

function saveChanges() {
  store.updateRounds(draftRounds.value)
  emit('mutated')
  savedNotice.value = 'Đã lưu cấu hình cơ cấu giải thưởng!'
  setTimeout(() => {
    savedNotice.value = ''
  }, 3000)
}

function handlePrizeImageUpload(index: number, ev: Event) {
  const input = ev.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file || !draftRounds.value[index]) return

  const reader = new FileReader()
  reader.onload = () => {
    if (typeof reader.result === 'string' && draftRounds.value[index]) {
      draftRounds.value[index].imageUrl = reader.result
      saveChanges()
    }
    input.value = ''
  }
  reader.readAsDataURL(file)
}

function restoreDefaults() {
  store.resetRoundsToDefault()
  confirmResetDefaults.value = false
  emit('resetStage')
  savedNotice.value = 'Đã khôi phục mặc định 9 lượt quay (16 giải An Cường).'
}
</script>

<template>
  <section class="p-6 rounded-2xl bg-stone-900/90 border border-white/15 space-y-5">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 class="text-lg font-black text-white">
          Cấu Hình 9 Lượt Quay & Hình Ảnh Phần Quà (Tổng {{ store.totalPrizesCount }} Giải)
        </h2>
        <p class="text-xs text-white/65">
          Có thể tải ảnh độ phân giải cao (PNG/WebP tách nền) cho từng lượt quay (hệ thống quay ngẫu nhiên 100% trên sân khấu).
        </p>
      </div>

      <div class="flex items-center gap-3">
        <button
          v-if="!confirmResetDefaults"
          type="button"
          class="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold uppercase text-white cursor-pointer"
          @click="confirmResetDefaults = true"
        >
          Khôi Phục Mặc Định
        </button>
        <button
          v-else
          type="button"
          class="px-4 py-2.5 rounded-xl bg-red-600 text-white text-xs font-black uppercase cursor-pointer"
          @click="restoreDefaults"
        >
          Xác Nhận Khôi Phục Gốc?
        </button>

        <button
          type="button"
          class="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-500 text-stone-950 font-black text-xs uppercase tracking-wider shadow cursor-pointer"
          @click="saveChanges"
        >
          Lưu Thay Đổi
        </button>
      </div>
    </div>

    <p v-if="savedNotice" role="status" class="p-3 rounded-xl bg-emerald-950/70 border border-emerald-400/50 text-emerald-200 text-sm font-semibold">
      {{ savedNotice }}
    </p>

    <div class="space-y-4">
      <div
        v-for="(round, idx) in draftRounds"
        :key="round.id"
        class="p-4 rounded-xl bg-black/45 border border-white/10 space-y-3"
      >
        <div class="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
          <div class="md:col-span-2 flex items-center gap-3">
            <div class="w-14 h-14 rounded-xl bg-white p-1.5 flex items-center justify-center shrink-0">
              <img :src="round.imageUrl" :alt="round.prizeName" class="max-h-full max-w-full object-contain" />
            </div>
            <label class="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-[11px] font-bold text-amber-200 cursor-pointer">
              Đổi ảnh
              <input type="file" accept="image/*" class="hidden" @change="handlePrizeImageUpload(idx, $event)" />
            </label>
          </div>

          <div class="md:col-span-3">
            <label :for="`tier-${round.id}`" class="block text-[11px] text-white/55 mb-1">Nhãn hạng giải</label>
            <input
              :id="`tier-${round.id}`"
              v-model="round.tierLabel"
              type="text"
              class="w-full px-3 py-2 rounded-lg bg-stone-950 border border-white/15 text-sm font-bold text-amber-200"
            />
          </div>

          <div class="md:col-span-3">
            <label :for="`name-${round.id}`" class="block text-[11px] text-white/55 mb-1">Tên phần quà</label>
            <input
              :id="`name-${round.id}`"
              v-model="round.prizeName"
              type="text"
              class="w-full px-3 py-2 rounded-lg bg-stone-950 border border-white/15 text-sm font-bold text-white"
            />
          </div>

          <div class="md:col-span-1">
            <label :for="`qty-${round.id}`" class="block text-[11px] text-white/55 mb-1">SL</label>
            <input
              :id="`qty-${round.id}`"
              v-model.number="round.quantity"
              type="number"
              min="1"
              max="20"
              class="w-full px-2.5 py-2 rounded-lg bg-stone-950 border border-white/15 text-sm font-bold text-white text-center"
            />
          </div>

          <div class="md:col-span-2">
            <label :for="`mode-${round.id}`" class="block text-[11px] text-white/55 mb-1">Chế độ sân khấu</label>
            <select
              :id="`mode-${round.id}`"
              v-model="round.mode"
              class="w-full px-3 py-2 rounded-lg bg-stone-950 border border-white/15 text-xs font-bold text-white"
            >
              <option value="batch">Batch Draw (Pháo hoa nhiều thẻ)</option>
              <option value="single">Single Slot (Ống ngắm 3D trên cầu)</option>
              <option value="two-stage">Two-Stage (Lọc sáng Bộ phận 2 nhịp)</option>
              <option value="top5-finale">Top 5 Chung kết (Rút 5 ứng viên & loại dần)</option>
            </select>
          </div>

          <div class="md:col-span-1">
            <label :for="`sec-${round.id}`" class="block text-[11px] text-white/55 mb-1" title="Từ lúc bấm quay đến lúc ra kết quả">Giây</label>
            <input
              :id="`sec-${round.id}`"
              v-model.number="round.durationSec"
              type="number"
              min="10"
              max="600"
              class="w-full px-2.5 py-2 rounded-lg bg-stone-950 border border-white/15 text-sm font-bold text-white text-center"
            />
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
