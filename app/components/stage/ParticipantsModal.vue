<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useDrawStore } from '~/stores/useDrawStore'

const props = defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  close: []
  spotlight: [participantId: string]
}>()

const store = useDrawStore()
const searchQuery = ref('')
const selectedDepartment = ref('')

watch(
  () => props.open,
  (isOpen) => {
    if (!isOpen) return
    searchQuery.value = ''
    selectedDepartment.value = ''
  },
)

const historyByParticipantId = computed(() => {
  const map = new Map<string, { status: 'won' | 'absent'; prizeName: string }>()
  for (const rec of store.history) {
    map.set(rec.participant.id, { status: rec.status, prizeName: rec.prizeName })
  }
  return map
})

const departmentOptions = computed(() => {
  const counts = new Map<string, number>()
  for (const p of store.participants) {
    counts.set(p.department, (counts.get(p.department) ?? 0) + 1)
  }
  return Array.from(counts.entries()).map(([name, count]) => ({ name, count }))
})

const filteredParticipants = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  const dept = selectedDepartment.value
  return store.participants.filter((p) => {
    if (dept && p.department !== dept) return false
    if (q && !p.fullName.toLowerCase().includes(q) && !p.department.toLowerCase().includes(q)) {
      return false
    }
    return true
  })
})
</script>

<template>
  <div
    v-if="open"
    role="dialog"
    aria-modal="true"
    aria-labelledby="roster-modal-title"
    class="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/80 backdrop-blur-md"
    @click.self="emit('close')"
  >
    <div
      class="w-full max-w-5xl max-h-[88vh] rounded-3xl bg-stone-950/95 border-2 border-amber-300/55 gold-border-glow flex flex-col overflow-hidden"
    >
      <!-- Modal Header -->
      <header class="px-6 py-5 border-b border-amber-300/20 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p class="text-xs font-extrabold uppercase tracking-[0.22em] text-amber-300">
            CÔNG TY AN CƯỜNG • DANH SÁCH THAM DỰ
          </p>
          <h2 id="roster-modal-title" class="text-2xl sm:text-3xl font-black gold-gradient-text mt-0.5">
            Danh Sách Người Chơi ({{ store.participants.length }} nhân sự)
          </h2>
        </div>

        <div class="flex items-center gap-3">
          <span class="px-3.5 py-1.5 rounded-xl bg-amber-400/15 border border-amber-300/35 text-xs sm:text-sm font-bold text-amber-200">
            Đang chờ quay: <strong>{{ store.publicParticipants.length }}</strong>
          </span>
          <button
            type="button"
            class="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-xs sm:text-sm font-bold text-white transition cursor-pointer"
            @click="emit('close')"
          >
            Đóng (Esc)
          </button>
        </div>
      </header>

      <!-- Search + Department Filters -->
      <div class="px-6 py-4 border-b border-white/10 bg-black/40 space-y-3">
        <div class="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <input
            v-model="searchQuery"
            type="search"
            aria-label="Tìm người chơi theo họ tên"
            placeholder="Tìm theo họ và tên..."
            class="sm:col-span-7 px-4 py-2.5 rounded-xl bg-stone-900 border border-white/20 text-sm text-white placeholder-white/40 focus:border-amber-300 focus:outline-none"
          />

          <select
            v-model="selectedDepartment"
            aria-label="Lọc theo bộ phận"
            class="sm:col-span-5 px-4 py-2.5 rounded-xl bg-stone-900 border border-white/20 text-sm font-semibold text-amber-100 focus:border-amber-300 focus:outline-none cursor-pointer"
          >
            <option value="">
              Tất cả bộ phận ({{ store.participants.length }} người)
            </option>
            <option
              v-for="dept in departmentOptions"
              :key="dept.name"
              :value="dept.name"
            >
              {{ dept.name }} ({{ dept.count }})
            </option>
          </select>
        </div>

        <!-- Quick Clickable Department Chips -->
        <div v-if="departmentOptions.length > 0" class="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
          <button
            type="button"
            class="px-3 py-1 rounded-lg text-xs font-bold border transition cursor-pointer"
            :class="
              selectedDepartment === ''
                ? 'bg-amber-300 text-stone-950 border-white'
                : 'bg-white/5 border-white/15 text-white/75 hover:bg-white/15'
            "
            @click="selectedDepartment = ''"
          >
            Tất cả ({{ store.participants.length }})
          </button>
          <button
            v-for="dept in departmentOptions"
            :key="dept.name"
            type="button"
            class="px-3 py-1 rounded-lg text-xs font-bold border transition cursor-pointer"
            :class="
              selectedDepartment === dept.name
                ? 'bg-amber-300 text-stone-950 border-white'
                : 'bg-white/5 border-white/15 text-white/75 hover:bg-white/15'
            "
            @click="selectedDepartment = dept.name"
          >
            {{ dept.name }} ({{ dept.count }})
          </button>
        </div>
      </div>

      <!-- Participants Table (Deliberately treats all non-drawn participants identically) -->
      <div class="flex-1 overflow-y-auto px-6 py-3">
        <div v-if="filteredParticipants.length === 0" class="py-12 text-center text-white/55 text-sm">
          Không tìm thấy nhân sự phù hợp với bộ lọc hiện tại.
        </div>

        <table v-else class="w-full text-left text-sm">
          <thead class="bg-stone-950/95 text-xs uppercase text-amber-200/75 sticky top-0 border-b border-white/10">
            <tr>
              <th class="py-3 px-3 w-16">STT</th>
              <th class="py-3 px-3">Họ và tên</th>
              <th class="py-3 px-3">Bộ phận</th>
              <th class="py-3 px-3 text-right">Trạng thái</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-white/10">
            <tr
              v-for="(p, idx) in filteredParticipants"
              :key="p.id"
              class="hover:bg-white/5"
            >
              <td class="py-2.5 px-3 text-white/50 tabular-nums">{{ idx + 1 }}</td>
              <td class="py-2.5 px-3 font-bold text-white">{{ p.fullName }}</td>
              <td class="py-2.5 px-3 text-amber-200/90">{{ p.department }}</td>
              <td class="py-2.5 px-3 text-right">
                <div class="inline-flex items-center justify-end gap-2">
                  <button
                    v-if="!historyByParticipantId.get(p.id)"
                    type="button"
                    title="Xoay quả cầu 3D phóng to tên người này"
                    class="px-2.5 py-1 rounded-lg bg-amber-400/15 hover:bg-amber-400/30 border border-amber-300/35 text-amber-200 text-xs font-bold cursor-pointer transition"
                    @click="emit('spotlight', p.id)"
                  >
                    Soi 3D
                  </button>
                  <span
                    v-if="historyByParticipantId.get(p.id)?.status === 'won'"
                    class="inline-flex px-3 py-1 rounded-full bg-amber-400/20 border border-amber-300/50 text-amber-200 text-xs font-bold"
                  >
                    Đã trúng • {{ historyByParticipantId.get(p.id)?.prizeName }}
                  </span>
                  <span
                    v-else-if="historyByParticipantId.get(p.id)?.status === 'absent'"
                    class="inline-flex px-3 py-1 rounded-full bg-red-500/20 border border-red-400/40 text-red-200 text-xs font-bold"
                  >
                    Vắng mặt
                  </span>
                  <span
                    v-else
                    class="inline-flex px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-xs font-bold"
                  >
                    Đang tham gia
                  </span>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>
