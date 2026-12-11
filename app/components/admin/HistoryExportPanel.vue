<script setup lang="ts">
import { computed, ref } from 'vue'
import { useDrawStore } from '~/stores/useDrawStore'
import { downloadHistoryCsv } from '~/utils/exportHistoryCsv'

const emit = defineEmits<{
  mutated: []
  resetStage: []
}>()

const store = useDrawStore()
const confirmResetAll = ref(false)

const reversedHistory = computed(() => [...store.history].reverse())

function handleUndo(recordId: string) {
  store.undoHistoryRecord(recordId)
  emit('mutated')
}

function handleResetHistory() {
  store.resetDrawHistory()
  confirmResetAll.value = false
  emit('resetStage')
}
</script>

<template>
  <section class="p-6 rounded-2xl bg-stone-900/90 border border-white/15 space-y-5">
    <div class="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h2 class="text-lg font-black text-white">
          Lịch Sử Kết Quả & Xuất Báo Cáo Excel ({{ store.totalWonCount }} người trúng giải)
        </h2>
        <p class="text-xs text-white/65">
          Hỗ trợ Hoàn tác (Undo) ngay lập tức nếu kỹ thuật viên lỡ bấm nhầm Vắng mặt.
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-3">
        <button
          type="button"
          :disabled="store.history.length === 0"
          class="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-500 text-stone-950 font-black text-xs uppercase tracking-wider shadow disabled:opacity-40 cursor-pointer"
          @click="downloadHistoryCsv(store.history)"
        >
          Xuất File Excel (.CSV UTF-8)
        </button>

        <button
          v-if="!confirmResetAll"
          type="button"
          :disabled="store.history.length === 0"
          class="px-4 py-2.5 rounded-xl bg-red-950/70 hover:bg-red-900/80 border border-red-400/40 text-red-200 font-bold text-xs uppercase disabled:opacity-35 cursor-pointer"
          @click="confirmResetAll = true"
        >
          Reset Kết Quả Quay Thử
        </button>
        <div v-else class="flex items-center gap-2">
          <button
            type="button"
            class="px-4 py-2.5 rounded-xl bg-red-600 text-white font-black text-xs uppercase cursor-pointer"
            @click="handleResetHistory"
          >
            Xác Nhận Xóa Toàn Bộ Kết Quả!
          </button>
          <button
            type="button"
            class="px-3 py-2.5 rounded-xl bg-white/10 text-white text-xs font-bold cursor-pointer"
            @click="confirmResetAll = false"
          >
            Hủy
          </button>
        </div>
      </div>
    </div>

    <div v-if="reversedHistory.length === 0" class="py-12 text-center text-white/50 text-sm">
      Chưa có lượt quay nào được ghi nhận.
    </div>

    <div v-else class="overflow-x-auto rounded-xl border border-white/10">
      <table class="w-full text-left text-sm">
        <thead class="bg-black/70 text-xs uppercase text-white/60">
          <tr>
            <th class="py-3 px-4 whitespace-nowrap">Thời gian</th>
            <th class="py-3 px-4">Hạng giải</th>
            <th class="py-3 px-4">Phần quà</th>
            <th class="py-3 px-4">Họ và tên</th>
            <th class="py-3 px-4">Bộ phận</th>
            <th class="py-3 px-4 whitespace-nowrap">Trạng thái</th>
            <th class="py-3 px-4 text-right whitespace-nowrap">Thao tác</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-white/10">
          <tr v-for="rec in reversedHistory" :key="rec.id" class="hover:bg-white/5">
            <td class="py-3 px-4 text-xs text-white/55 tabular-nums">
              {{ new Date(rec.timestamp).toLocaleTimeString('vi-VN') }}
            </td>
            <td class="py-3 px-4 font-semibold text-amber-200">{{ rec.tierLabel }}</td>
            <td class="py-3 px-4 text-white">{{ rec.prizeName }}</td>
            <td class="py-3 px-4 font-black text-white">{{ rec.participant.fullName }}</td>
            <td class="py-3 px-4 text-white/80">{{ rec.participant.department }}</td>
            <td class="py-3 px-4 whitespace-nowrap">
              <span
                class="inline-flex whitespace-nowrap px-2.5 py-1 rounded-full text-xs font-bold"
                :class="
                  rec.status === 'won'
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                    : 'bg-red-500/20 text-red-300 border border-red-400/40'
                "
              >
                {{ rec.status === 'won' ? 'Đã nhận giải' : 'Vắng mặt' }}
              </span>
            </td>
            <td class="py-3 px-4 text-right whitespace-nowrap">
              <button
                type="button"
                class="whitespace-nowrap px-3 py-1 rounded-lg bg-white/10 hover:bg-amber-400/25 border border-white/15 text-xs font-bold text-amber-200 cursor-pointer transition"
                @click="handleUndo(rec.id)"
              >
                Hoàn tác (Undo)
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>
