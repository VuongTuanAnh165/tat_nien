<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { Participant, PrizeRound } from '~~/shared/types/draw'
import { useDrawStore } from '~/stores/useDrawStore'

const emit = defineEmits<{
  mutated: []
  resetStage: []
}>()

const store = useDrawStore()
const draftRounds = ref<PrizeRound[]>([])
const savedNotice = ref('')
const confirmResetDefaults = ref(false)
const searchByRound = ref<Record<string, string>>({})

watch(
  () => store.sortedRounds,
  (list) => {
    draftRounds.value = list.map(r => ({
      ...r,
      presetWinnerIds: [...(r.presetWinnerIds ?? [])],
    }))
  },
  { immediate: true, deep: true },
)

const participantById = computed(() =>
  new Map(store.participants.map(p => [p.id, p])),
)

const allAssignedIds = computed(() => {
  const set = new Set<string>()
  for (const round of draftRounds.value) {
    for (const id of round.presetWinnerIds ?? []) {
      set.add(id)
    }
  }
  return set
})

function getPresetParticipants(round: PrizeRound): Participant[] {
  const result: Participant[] = []
  for (const id of round.presetWinnerIds ?? []) {
    const p = participantById.value.get(id)
    if (p) result.push(p)
  }
  return result
}

function getSearchMatches(round: PrizeRound): Participant[] {
  const q = (searchByRound.value[round.id] ?? '').trim().toLowerCase()
  if (!q) return []
  return store.eligibleParticipants
    .filter(
      p =>
        !allAssignedIds.value.has(p.id)
        && (p.fullName.toLowerCase().includes(q) || p.department.toLowerCase().includes(q)),
    )
    .slice(0, 8)
}

function addPresetWinner(roundIndex: number, participantId: string) {
  const round = draftRounds.value[roundIndex]
  if (!round) return
  const current = round.presetWinnerIds ?? []
  if (current.includes(participantId) || current.length >= round.quantity) return

  round.presetWinnerIds = [...current, participantId]
  searchByRound.value[round.id] = ''
  saveChanges()
}

function removePresetWinner(roundIndex: number, participantId: string) {
  const round = draftRounds.value[roundIndex]
  if (!round) return
  round.presetWinnerIds = (round.presetWinnerIds ?? []).filter(id => id !== participantId)
  saveChanges()
}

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
          Có thể tải ảnh độ phân giải cao (PNG/WebP tách nền) hoặc gán trước người nhận giải cho từng lượt (hệ thống vẫn quay như ngẫu nhiên trên sân khấu).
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

        <!-- Preset / Rigged Winners Selector (Strictly visible in Admin only) -->
        <div class="pt-3 border-t border-white/10 flex flex-col gap-2.5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="text-xs font-bold text-amber-200/90">
              Cơ cấu người nhận giải trước (tùy chọn • {{ getPresetParticipants(round).length }}/{{ round.quantity }} người):
            </span>
            <span class="text-[11px] text-white/50">
              {{
                getPresetParticipants(round).length === 0
                  ? 'Để trống = quay ngẫu nhiên 100%'
                  : getPresetParticipants(round).length < round.quantity
                    ? `Đã gán ${getPresetParticipants(round).length} người • Còn lại tự quay ngẫu nhiên & xáo trộn vị trí`
                    : 'Đã gán đủ • Khi quay vẫn chạy ngẫu nhiên & xáo trộn vị trí'
              }}
            </span>
          </div>

          <!-- Selected Preset Winner Chips -->
          <div v-if="getPresetParticipants(round).length > 0" class="flex flex-wrap gap-2">
            <div
              v-for="person in getPresetParticipants(round)"
              :key="person.id"
              class="px-3 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-2"
              :class="
                !person.enabled || store.excludedParticipantIds.has(person.id)
                  ? 'bg-red-950/70 border-red-400/60 text-red-200'
                  : 'bg-amber-400/15 border-amber-300/50 text-amber-100'
              "
            >
              <span>{{ person.fullName }}</span>
              <span class="text-white/60">({{ person.department }})</span>
              <span v-if="!person.enabled" class="text-[10px] px-1.5 py-0.5 rounded bg-red-600/80 text-white">
                Đã tạm khoá
              </span>
              <span v-else-if="store.excludedParticipantIds.has(person.id)" class="text-[10px] px-1.5 py-0.5 rounded bg-white/15 text-white">
                Đã quay trước
              </span>
              <button
                type="button"
                aria-label="Gỡ người đã gán"
                class="ml-1 px-1.5 rounded hover:bg-red-500/40 text-white/80 hover:text-white cursor-pointer"
                @click="removePresetWinner(idx, person.id)"
              >
                ×
              </button>
            </div>
          </div>

          <!-- Searchable Picker (Shown when slots remain and participants exist) -->
          <div
            v-if="getPresetParticipants(round).length < round.quantity && store.participants.length > 0"
            class="relative"
          >
            <input
              v-model="searchByRound[round.id]"
              type="search"
              :aria-label="`Tìm nhân sự gán cho lượt ${round.order}`"
              :placeholder="`Tìm họ tên hoặc bộ phận để gán vào lượt ${round.order}...`"
              class="w-full sm:w-96 px-3 py-1.5 rounded-lg bg-stone-950 border border-white/15 text-xs text-white placeholder-white/40 focus:border-amber-300 focus:outline-none"
            />

            <div
              v-if="getSearchMatches(round).length > 0"
              class="mt-1.5 w-full sm:w-96 rounded-xl bg-stone-950 border border-amber-300/40 shadow-xl divide-y divide-white/10 max-h-48 overflow-y-auto"
            >
              <button
                v-for="candidate in getSearchMatches(round)"
                :key="candidate.id"
                type="button"
                :data-test="`pick-preset-${round.id}-${candidate.id}`"
                class="w-full px-3 py-2 text-left text-xs hover:bg-amber-400/15 flex items-center justify-between gap-2 cursor-pointer"
                @click="addPresetWinner(idx, candidate.id)"
              >
                <span class="font-bold text-white">{{ candidate.fullName }}</span>
                <span class="text-amber-200/80">{{ candidate.department }}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
