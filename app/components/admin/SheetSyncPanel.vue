<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Participant } from '~~/shared/types/draw'
import { useDrawStore } from '~/stores/useDrawStore'
import { parseParticipantsCsv } from '~/utils/participantNormalizer'

const emit = defineEmits<{
  mutated: []
  resetStage: []
}>()

const store = useDrawStore()
const isSyncing = ref(false)
const feedback = ref<{ type: 'success' | 'error'; text: string } | null>(null)
const showOfflineImport = ref(false)
const pastedCsv = ref('')
const searchQuery = ref('')

const filteredParticipants = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  if (!q) return store.participants
  return store.participants.filter(
    p =>
      p.fullName.toLowerCase().includes(q)
      || p.department.toLowerCase().includes(q),
  )
})

const lockedParticipantsCount = computed(() =>
  store.participants.filter(p => !p.enabled && !store.excludedParticipantIds.has(p.id)).length,
)

const lastSyncedLabel = computed(() =>
  store.lastSyncedAt ? new Date(store.lastSyncedAt).toLocaleString('vi-VN') : 'Chưa đồng bộ',
)

async function syncFromGoogleSheet() {
  isSyncing.value = true
  feedback.value = null
  try {
    const res = await $fetch<{
      syncedAt: number
      participants: Participant[]
      duplicateWarnings: string[]
    }>('/api/participants')

    store.setParticipants(res.participants, res.duplicateWarnings, res.syncedAt)
    emit('resetStage')
    feedback.value = {
      type: 'success',
      text: `Đã đồng bộ thành công ${res.participants.length} nhân sự từ Google Sheet! Toàn bộ dữ liệu đã lưu an toàn Offline.`,
    }
  } catch (err: unknown) {
    const msg = (err as { data?: { statusMessage?: string } })?.data?.statusMessage
      || 'Không thể đồng bộ Google Sheet. Vui lòng kiểm tra kết nối mạng hoặc dùng Nhập CSV Offline bên dưới.'
    feedback.value = { type: 'error', text: msg }
  } finally {
    isSyncing.value = false
  }
}

function applyOfflineCsvText(rawText: string) {
  feedback.value = null
  try {
    const parsed = parseParticipantsCsv(rawText)
    store.setParticipants(parsed.participants, parsed.duplicateWarnings, Date.now())
    emit('resetStage')
    pastedCsv.value = ''
    showOfflineImport.value = false
    feedback.value = {
      type: 'success',
      text: `Đã nạp Offline thành công ${parsed.participants.length} nhân sự (${parsed.departments.length} bộ phận).`,
    }
  } catch (err: unknown) {
    feedback.value = {
      type: 'error',
      text: err instanceof Error ? err.message : 'Dữ liệu CSV không hợp lệ.',
    }
  }
}

function handleCsvFileUpload(ev: Event) {
  const input = ev.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  const reader = new FileReader()
  reader.onload = () => {
    if (typeof reader.result === 'string') {
      applyOfflineCsvText(reader.result)
    }
    input.value = ''
  }
  reader.readAsText(file, 'utf-8')
}

function toggleDepartment(deptName: string, currentlyEnabled: boolean) {
  store.toggleDepartmentEligibility(deptName, !currentlyEnabled)
  emit('mutated')
}

function togglePerson(id: string, currentlyEnabled: boolean) {
  store.toggleParticipantEligibility(id, !currentlyEnabled)
  emit('mutated')
}
</script>

<template>
  <section class="space-y-6">
    <!-- Sync Controls Card -->
    <div class="p-6 rounded-2xl bg-stone-900/90 border border-amber-300/30 space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 class="text-lg font-black text-white">
            Đồng Bộ Danh Sách Nhân Sự An Cường (Google Sheet)
          </h2>
          <p class="text-xs text-white/65">
            Lần cập nhật gần nhất: <strong class="text-amber-200">{{ lastSyncedLabel }}</strong> •
            Tổng: <strong>{{ store.participants.length }} người</strong> •
            Đủ điều kiện quay: <strong class="text-emerald-300">{{ store.eligibleParticipants.length }} người</strong> •
            Đã tạm khoá: <strong class="text-amber-300">{{ lockedParticipantsCount }} người</strong>
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-3">
          <button
            type="button"
            :disabled="isSyncing"
            class="px-5 py-3 rounded-xl bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-500 text-stone-950 font-black text-sm uppercase tracking-wider shadow hover:brightness-105 disabled:opacity-50 transition cursor-pointer"
            @click="syncFromGoogleSheet"
          >
            {{ isSyncing ? 'Đang tải Google Sheet...' : 'Đồng Bộ Google Sheet Ngay' }}
          </button>

          <button
            type="button"
            class="px-4 py-3 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold uppercase tracking-wider text-white transition cursor-pointer"
            @click="showOfflineImport = !showOfflineImport"
          >
            {{ showOfflineImport ? 'Đóng Nhập Offline' : 'Nhập CSV / Dán Excel Dự Phòng' }}
          </button>
        </div>
      </div>

      <!-- Feedback Alert -->
      <div
        v-if="feedback"
        role="status"
        class="p-3.5 rounded-xl border text-sm font-medium"
        :class="
          feedback.type === 'success'
            ? 'bg-emerald-950/70 border-emerald-400/50 text-emerald-200'
            : 'bg-red-950/75 border-red-400/50 text-red-200'
        "
      >
        {{ feedback.text }}
      </div>

      <!-- Duplicate Warnings -->
      <div
        v-if="store.duplicateWarnings.length > 0"
        class="p-4 rounded-xl bg-amber-950/70 border border-amber-400/50 text-amber-100 text-xs space-y-1"
      >
        <p class="font-bold text-sm text-amber-300">
          Phát hiện {{ store.duplicateWarnings.length }} trường hợp trùng cả Họ tên & Bộ phận trong danh sách:
        </p>
        <ul class="list-disc list-inside space-y-0.5">
          <li v-for="(w, i) in store.duplicateWarnings" :key="i">
            {{ w }}
          </li>
        </ul>
      </div>

      <!-- Offline Emergency CSV Upload / Paste -->
      <div
        v-if="showOfflineImport"
        class="p-5 rounded-xl bg-black/55 border border-white/15 space-y-4"
      >
        <div class="flex flex-wrap items-center justify-between gap-3">
          <p class="text-sm font-bold text-amber-200">
            Cứu hộ Offline: Tải file .CSV hoặc copy 2 cột (HoTen, BoPhan) từ Excel dán vào ô dưới
          </p>
          <label class="px-4 py-2 rounded-lg bg-amber-400/20 hover:bg-amber-400/30 border border-amber-300/50 text-amber-200 text-xs font-bold uppercase cursor-pointer">
            Chọn File .CSV
            <input type="file" accept=".csv,.txt,.tsv" class="hidden" @change="handleCsvFileUpload" />
          </label>
        </div>

        <textarea
          v-model="pastedCsv"
          rows="5"
          aria-label="Dán dữ liệu CSV hoặc Excel"
          placeholder="HoTen,BoPhan,Trạng thái&#10;Nguyễn Tất Lành,Chất lượng 1,Đã tạm khoá&#10;Lê Văn Ước,Chất lượng 1,Đủ điều kiện"
          class="w-full p-3 rounded-xl bg-stone-950 border border-white/20 text-xs font-mono text-white focus:border-amber-300 focus:outline-none"
        />

        <button
          type="button"
          :disabled="!pastedCsv.trim()"
          class="px-5 py-2.5 rounded-xl bg-emerald-500 text-stone-950 font-black text-xs uppercase tracking-wider disabled:opacity-40 cursor-pointer"
          @click="applyOfflineCsvText(pastedCsv)"
        >
          Nạp Dữ Liệu Đã Dán
        </button>
      </div>
    </div>

    <!-- Department Quick Filter Chips (e.g. toggle BLD in 1 click!) -->
    <div v-if="store.departmentsSummary.length > 0" class="p-6 rounded-2xl bg-stone-900/90 border border-white/15 space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h3 class="text-sm font-black uppercase tracking-wider text-amber-200">
          Lọc Tham Gia Nhanh Theo Bộ Phận ({{ store.departmentsSummary.length }} bộ phận)
        </h3>
        <span class="text-xs text-white/60">Bấm vào từng bộ phận (VD: BLĐ) để Bật/Tắt quyền tham gia quay thưởng</span>
      </div>

      <div class="flex flex-wrap gap-2">
        <button
          v-for="dept in store.departmentsSummary"
          :key="dept.name"
          type="button"
          class="px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-2 transition cursor-pointer"
          :class="
            dept.enabled
              ? 'bg-emerald-950/60 border-emerald-400/50 text-emerald-100'
              : 'bg-stone-950/80 border-white/15 text-white/40 line-through'
          "
          @click="toggleDepartment(dept.name, dept.enabled)"
        >
          <span>{{ dept.name }}</span>
          <span class="px-1.5 py-0.5 rounded bg-black/50 text-[11px]">
            {{ dept.eligible }}/{{ dept.total }}
          </span>
        </button>
      </div>
    </div>

    <!-- Roster Preview Table -->
    <div v-if="store.participants.length > 0" class="p-6 rounded-2xl bg-stone-900/90 border border-white/15 space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <h3 class="text-sm font-black uppercase tracking-wider text-amber-200">
          Danh Sách Chi Tiết ({{ filteredParticipants.length }} người)
        </h3>
        <input
          v-model="searchQuery"
          type="search"
          aria-label="Tìm nhân sự theo tên hoặc bộ phận"
          placeholder="Tìm họ tên hoặc bộ phận..."
          class="px-3.5 py-2 rounded-xl bg-black/55 border border-white/20 text-sm text-white focus:border-amber-300 focus:outline-none w-full sm:w-72"
        />
      </div>

      <div class="max-h-96 overflow-y-auto rounded-xl border border-white/10">
        <table class="w-full text-left text-sm">
          <thead class="bg-black/70 text-xs uppercase text-white/60 sticky top-0">
            <tr>
              <th class="py-3 px-4">STT</th>
              <th class="py-3 px-4">Họ và tên</th>
              <th class="py-3 px-4">Bộ phận</th>
              <th class="py-3 px-4 text-right">Trạng thái</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-white/10">
            <tr
              v-for="(p, idx) in filteredParticipants"
              :key="p.id"
              class="hover:bg-white/5"
            >
              <td class="py-2.5 px-4 text-white/50 tabular-nums">{{ idx + 1 }}</td>
              <td class="py-2.5 px-4 font-bold text-white">{{ p.fullName }}</td>
              <td class="py-2.5 px-4 text-amber-200/90">{{ p.department }}</td>
              <td class="py-2.5 px-4 text-right">
                <span
                  v-if="store.excludedParticipantIds.has(p.id)"
                  class="px-2.5 py-1 rounded-full bg-amber-400/20 text-amber-200 text-xs font-bold"
                >
                  Đã trúng / Đã quay
                </span>
                <button
                  v-else
                  type="button"
                  class="px-3 py-1 rounded-lg text-xs font-bold cursor-pointer transition"
                  :class="
                    p.enabled
                      ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                      : 'bg-white/10 text-white/45 border border-white/15'
                  "
                  @click="togglePerson(p.id, p.enabled)"
                >
                  {{ p.enabled ? 'Đủ điều kiện' : 'Đã tạm khoá' }}
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </section>
</template>
