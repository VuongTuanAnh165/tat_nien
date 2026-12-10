<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useDrawStore } from '~/stores/useDrawStore'
import { useStageChannel } from '~/composables/useStageChannel'
import PinLoginCard from '~/components/admin/PinLoginCard.vue'
import LiveDirectorPanel from '~/components/admin/LiveDirectorPanel.vue'
import SheetSyncPanel from '~/components/admin/SheetSyncPanel.vue'
import PrizeConfigPanel from '~/components/admin/PrizeConfigPanel.vue'
import HistoryExportPanel from '~/components/admin/HistoryExportPanel.vue'

type AdminTab = 'director' | 'roster' | 'prizes' | 'history'

const store = useDrawStore()
const isCheckingSession = ref(true)
const isAuthenticated = ref(false)
const activeTab = ref<AdminTab>('director')

const { remoteSnapshot, sendCommand, notifyStoreMutated } = useStageChannel({
  onStoreMutated: () => {
    store.$hydrate()
  },
})

function handleDestructiveStoreReset() {
  notifyStoreMutated()
  sendCommand({ type: 'RESET_STAGE' })
}

async function checkSession() {
  isCheckingSession.value = true
  try {
    const res = await $fetch<{ authenticated: boolean }>('/api/auth/session')
    isAuthenticated.value = res.authenticated
  } catch {
    isAuthenticated.value = false
  } finally {
    isCheckingSession.value = false
  }
}

async function logout() {
  await $fetch('/api/auth/logout', { method: 'POST' }).catch(() => {})
  isAuthenticated.value = false
}

onMounted(() => {
  checkSession()
  sendCommand({ type: 'REQUEST_SNAPSHOT' })
})
</script>

<template>
  <div class="min-h-screen bg-stone-950 text-white">
    <div
      v-if="isCheckingSession"
      role="status"
      class="min-h-screen flex items-center justify-center text-amber-200 font-bold"
    >
      Đang kiểm tra phiên quản trị...
    </div>

    <PinLoginCard
      v-else-if="!isAuthenticated"
      @authenticated="isAuthenticated = true"
    />

    <div v-else class="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      <!-- Top Admin Bar -->
      <header class="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-white/10">
        <div class="flex items-center gap-3">
          <div class="bg-white px-3 py-1.5 rounded-xl border border-amber-300/70">
            <img src="/logo.webp" alt="Logo Công ty An Cường" class="h-8 w-auto object-contain" />
          </div>
          <div>
            <h1 class="text-lg font-black tracking-tight text-white">
              AN CƯỜNG • TRUNG TÂM ĐIỀU HÀNH BỐC THĂM TẤT NIÊN
            </h1>
            <p class="text-xs text-white/60">
              Dữ liệu chạy 100% Offline sau khi đồng bộ • Đồng bộ tức thời với màn hình LED (/)
            </p>
          </div>
        </div>

        <div class="flex items-center gap-3">
          <a
            href="/"
            target="_blank"
            class="px-4 py-2 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 border border-amber-300/50 text-amber-200 text-xs font-bold uppercase tracking-wider"
          >
            Mở Sân Khấu LED (/) ↗
          </a>
          <button
            type="button"
            class="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white/80 cursor-pointer"
            @click="logout"
          >
            Đăng xuất
          </button>
        </div>
      </header>

      <!-- Navigation Tabs -->
      <nav aria-label="Danh mục quản trị" class="flex flex-wrap gap-2">
        <button
          type="button"
          class="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold uppercase tracking-wider transition cursor-pointer"
          :class="
            activeTab === 'director'
              ? 'bg-amber-300 text-stone-950 shadow'
              : 'bg-stone-900 text-white/70 hover:text-white border border-white/10'
          "
          @click="activeTab = 'director'"
        >
          1. Bàn Đạo Diễn Live
        </button>

        <button
          type="button"
          class="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold uppercase tracking-wider transition cursor-pointer"
          :class="
            activeTab === 'roster'
              ? 'bg-amber-300 text-stone-950 shadow'
              : 'bg-stone-900 text-white/70 hover:text-white border border-white/10'
          "
          @click="activeTab = 'roster'"
        >
          2. Nhân Sự & Google Sheet ({{ store.participants.length }})
        </button>

        <button
          type="button"
          class="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold uppercase tracking-wider transition cursor-pointer"
          :class="
            activeTab === 'prizes'
              ? 'bg-amber-300 text-stone-950 shadow'
              : 'bg-stone-900 text-white/70 hover:text-white border border-white/10'
          "
          @click="activeTab = 'prizes'"
        >
          3. Cơ Cấu Giải Thưởng ({{ store.totalPrizesCount }})
        </button>

        <button
          type="button"
          class="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold uppercase tracking-wider transition cursor-pointer"
          :class="
            activeTab === 'history'
              ? 'bg-amber-300 text-stone-950 shadow'
              : 'bg-stone-900 text-white/70 hover:text-white border border-white/10'
          "
          @click="activeTab = 'history'"
        >
          4. Kết Quả & Xuất Excel ({{ store.totalWonCount }})
        </button>
      </nav>

      <!-- Tab Panels -->
      <LiveDirectorPanel
        v-if="activeTab === 'director'"
        :snapshot="remoteSnapshot"
        @command="sendCommand"
      />
      <SheetSyncPanel
        v-else-if="activeTab === 'roster'"
        @mutated="notifyStoreMutated"
        @reset-stage="handleDestructiveStoreReset"
      />
      <PrizeConfigPanel
        v-else-if="activeTab === 'prizes'"
        @mutated="notifyStoreMutated"
        @reset-stage="handleDestructiveStoreReset"
      />
      <HistoryExportPanel
        v-else
        @mutated="notifyStoreMutated"
        @reset-stage="handleDestructiveStoreReset"
      />
    </div>
  </div>
</template>
