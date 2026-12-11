<script setup lang="ts">
import { computed, ref } from 'vue'
import type { RemoteCommand, StageTheme } from '~~/shared/types/draw'
import type { StageLiveSnapshot } from '~/composables/useStageChannel'
import { useDrawStore } from '~/stores/useDrawStore'
import { searchParticipantsAccentInsensitive } from '~/utils/fibonacciSphere'

const props = defineProps<{
  snapshot: StageLiveSnapshot | null
}>()

const emit = defineEmits<{
  command: [cmd: RemoteCommand]
}>()

const store = useDrawStore()
const spotlightQuery = ref('')

const liveStatus = computed(() => props.snapshot?.status ?? store.status)
const liveCandidates = computed(() => props.snapshot?.activeCandidates ?? store.activeCandidates)
const liveTop5 = computed(() => props.snapshot?.top5Finalists ?? store.top5Finalists)
const liveTop5Eliminated = computed(() => new Set(props.snapshot?.top5EliminatedIds ?? store.top5EliminatedIds))
const liveLockedDept = computed(() => props.snapshot?.lockedDepartment ?? store.lockedDepartment)
const liveFullSphere = computed(() => props.snapshot?.isSphereFullView ?? store.isSphereFullView)
const liveSpotlightId = computed(() => props.snapshot?.spotlightParticipantId ?? store.spotlightParticipantId)
const liveError = computed(() => props.snapshot?.lastError ?? store.lastError)

const liveRound = computed(() => {
  const id = props.snapshot?.currentRoundId ?? store.currentRoundId
  return store.rounds.find(r => r.id === id) ?? store.currentRound
})

const liveRemainingSlots = computed(() => {
  const won = store.wonCountByRound.get(liveRound.value.id) ?? 0
  return Math.max(0, liveRound.value.quantity - won)
})

const isGrandPrizeTop5Enabled = computed(() => {
  const lastOrder = store.sortedRounds[store.sortedRounds.length - 1]?.order ?? 9
  const grand = store.rounds.find(r => r.id === 'round-9-nhat-washer' || r.order === lastOrder)
  return grand?.mode === 'top5-finale'
})

const spotlightMatches = computed(() =>
  searchParticipantsAccentInsensitive(store.publicParticipants, spotlightQuery.value, 6),
)

const statusLabelMap: Record<string, string> = {
  IDLE: 'Đang chờ quay (Quả cầu 3D & Bệ quà)',
  SPINNING: 'Quả cầu 3D đang quay tốc độ cao...',
  DECELERATING: 'Đang giảm tốc chốt kết quả...',
  DEPT_LOCKED: 'Đã lọc sáng Bộ phận trên cầu • Chờ quay Cá nhân',
  SPINNING_PERSON: 'Đang quay thành viên Bộ phận...',
  DECELERATING_PERSON: 'Trống dồn • Đang khóa hồng tâm chủ nhân...',
  TOP5_READY: 'Đã chọn Top 5 Chung Kết • Chờ bấm loại trừ',
  TOP5_ELIMINATING: 'Đang chạy đèn loại dần Top 5...',
  REVEALED: 'Đã mở kết quả • Chờ Xác nhận hoặc Quay bù',
}

const spaceActionLabel = computed(() => {
  switch (liveStatus.value) {
    case 'IDLE':
      return 'BẮT ĐẦU QUAY (SPACE)'
    case 'SPINNING':
      return liveRound.value.mode === 'two-stage' ? 'KHÓA BỘ PHẬN (SPACE)' : 'CHỐT DỪNG QUAY (SPACE)'
    case 'DEPT_LOCKED':
      return 'QUAY TÌM CHỦ NHÂN (SPACE)'
    case 'SPINNING_PERSON':
      return 'CHỐT CHỦ NHÂN (SPACE)'
    case 'TOP5_READY':
      return 'BẮT ĐẦU LOẠI TRỪ TOP 5 (SPACE)'
    default:
      return 'ĐANG XỬ LÝ HIỆU ỨNG...'
  }
})

function switchTheme(theme: StageTheme) {
  store.setTheme(theme)
  emit('command', { type: 'SET_THEME', theme })
}

function selectStageRound(roundId: string) {
  store.selectRound(roundId)
  emit('command', { type: 'SELECT_ROUND', roundId })
}

function toggleStageMute() {
  store.toggleMute()
  emit('command', { type: 'TOGGLE_MUTE' })
}

function updateVolume(ev: Event) {
  const val = Number((ev.target as HTMLInputElement).value)
  store.setSoundVolume(val)
  emit('command', { type: 'SET_VOLUME', volume: val })
}

function testStageSpeaker() {
  emit('command', { type: 'TEST_SOUND' })
}

function toggleFullSphere() {
  store.toggleSphereFullView()
  emit('command', { type: 'TOGGLE_FULL_SPHERE' })
}

function toggleTop5SafetySwitch() {
  const next = !isGrandPrizeTop5Enabled.value
  store.toggleGrandPrizeTop5Mode(next)
  emit('command', { type: 'TOGGLE_TOP5_FINALE', enabled: next })
}

function sendRemoteSpotlight(participantId: string | null) {
  spotlightQuery.value = ''
  emit('command', { type: 'SPOTLIGHT_PARTICIPANT', participantId })
}
</script>

<template>
  <section class="space-y-6">
    <!-- Top Live Telemetry & Quick Controls -->
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div class="lg:col-span-7 p-6 rounded-2xl bg-stone-900/90 border border-amber-300/30 space-y-5">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span class="text-xs font-bold uppercase tracking-widest text-amber-300">
              Trạng thái Màn Hình LED Sân Khấu (/)
            </span>
            <h2 class="text-xl font-black text-white mt-0.5">
              {{ statusLabelMap[liveStatus] ?? liveStatus }}
            </h2>
          </div>

          <a
            href="/"
            target="_blank"
            class="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold uppercase tracking-wider text-amber-200 transition"
          >
            Mở Màn Hình Chiếu LED ↗
          </a>
        </div>

        <!-- Active Round Info -->
        <div class="p-4 rounded-xl bg-black/50 border border-white/10 flex items-center gap-4">
          <div class="w-14 h-14 rounded-xl bg-white p-1.5 flex items-center justify-center shrink-0">
            <img :src="liveRound.imageUrl" :alt="liveRound.prizeName" class="max-h-full max-w-full object-contain" />
          </div>
          <div class="flex-1 min-w-0">
            <p class="text-xs font-bold uppercase tracking-wider text-amber-300">
              {{ liveRound.tierLabel }}
            </p>
            <p class="text-lg font-black text-white truncate">
              {{ liveRound.prizeName }}
            </p>
            <p class="text-xs text-white/65">
              Còn lại: <strong>{{ liveRemainingSlots }}/{{ liveRound.quantity }}</strong> •
              Ứng viên hợp lệ: <strong class="text-emerald-300">{{ store.eligibleParticipants.length }} người</strong>
            </p>
          </div>
        </div>

        <p
          v-if="liveError"
          role="alert"
          class="p-3.5 rounded-xl bg-red-950/85 border border-red-400/50 text-red-200 text-sm font-bold"
        >
          {{ liveError }}
        </p>

        <!-- Live Top 5 Showdown Preview on Laptop -->
        <div
          v-if="(liveStatus === 'TOP5_READY' || liveStatus === 'TOP5_ELIMINATING') && liveTop5.length > 0"
          class="p-4 rounded-xl bg-amber-950/35 border border-amber-300/35 space-y-2"
        >
          <p class="text-xs font-bold uppercase tracking-wider text-amber-300">
            5 Ứng Viên Chung Kết Đang Trên Sân Khấu ({{ liveTop5.length }} người)
          </p>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div
              v-for="(f, idx) in liveTop5"
              :key="f.id"
              class="p-2.5 rounded-lg border flex items-center justify-between gap-2"
              :class="
                liveTop5Eliminated.has(f.id)
                  ? 'bg-black/30 border-white/10 opacity-45 line-through'
                  : 'bg-black/60 border-amber-300/30'
              "
            >
              <span class="font-bold text-sm text-white truncate">#{{ idx + 1 }} {{ f.fullName }}</span>
              <span class="text-xs text-amber-200/80 shrink-0">{{ f.department }}</span>
            </div>
          </div>
        </div>

        <!-- Live Candidates Preview on Laptop Screen -->
        <div v-else-if="liveLockedDept || liveCandidates.length > 0" class="p-4 rounded-xl bg-amber-950/35 border border-amber-300/30 space-y-2">
          <p v-if="liveLockedDept" class="text-xs font-bold uppercase tracking-wider text-amber-300">
            Bộ phận đang khóa: {{ liveLockedDept }}
          </p>
          <div v-if="liveCandidates.length > 0" class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div
              v-for="(c, idx) in liveCandidates"
              :key="c.id"
              class="p-2.5 rounded-lg bg-black/55 border border-white/10 flex items-center justify-between gap-2"
            >
              <div class="min-w-0">
                <p class="font-bold text-sm text-white truncate">
                  #{{ idx + 1 }} {{ c.fullName }}
                </p>
                <p class="text-xs text-amber-200/80 truncate">
                  {{ c.department }}
                </p>
              </div>
              <button
                v-if="liveStatus === 'REVEALED' && liveRound.mode === 'batch'"
                type="button"
                class="px-2.5 py-1 rounded bg-red-500/25 hover:bg-red-500/45 border border-red-400/40 text-xs font-bold text-red-200 shrink-0 cursor-pointer"
                @click="emit('command', { type: 'REJECT_CARD', cardIndex: idx })"
              >
                Vắng • Quay bù
              </button>
            </div>
          </div>
        </div>

        <!-- Primary Broadcast Trigger Buttons -->
        <div class="flex flex-wrap gap-3 pt-1">
          <button
            type="button"
            :disabled="liveStatus === 'DECELERATING' || liveStatus === 'DECELERATING_PERSON' || liveStatus === 'TOP5_ELIMINATING' || liveStatus === 'REVEALED'"
            class="flex-1 min-w-[210px] py-4 px-6 rounded-xl bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-500 text-stone-950 font-black text-base tracking-wider uppercase shadow-lg hover:brightness-105 disabled:opacity-35 transition cursor-pointer"
            @click="emit('command', { type: 'SPACE' })"
          >
            {{ spaceActionLabel }}
          </button>

          <button
            type="button"
            :disabled="liveStatus !== 'REVEALED'"
            class="py-4 px-6 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-stone-950 font-black text-base tracking-wide uppercase disabled:opacity-30 transition cursor-pointer"
            @click="emit('command', { type: 'CONFIRM' })"
          >
            Xác Nhận Trúng (Enter)
          </button>

          <button
            type="button"
            :disabled="liveStatus !== 'REVEALED'"
            class="py-4 px-5 rounded-xl bg-red-600/85 hover:bg-red-500 text-white font-bold text-sm uppercase disabled:opacity-30 transition cursor-pointer"
            @click="emit('command', { type: 'REJECT_ALL_OR_CURRENT' })"
          >
            Vắng Mặt • Quay Lại (R)
          </button>
        </div>

        <!-- Remote Spotlight Search on 3D Sphere from Laptop (Invisible input on LED) -->
        <div class="p-4 rounded-xl bg-black/45 border border-white/10 space-y-2.5">
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-bold uppercase tracking-wider text-amber-200">
              Soi Tên Nhân Viên Lên Quả Cầu 3D Từ Xa
            </span>
            <button
              v-if="liveSpotlightId"
              type="button"
              class="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold text-white cursor-pointer"
              @click="sendRemoteSpotlight(null)"
            >
              Tắt soi tên
            </button>
          </div>
          <input
            v-model="spotlightQuery"
            type="search"
            :disabled="liveStatus !== 'IDLE'"
            aria-label="Soi tên nhân viên lên quả cầu LED từ xa"
            placeholder="Gõ tên không dấu (chỉ dùng khi sân khấu đang chờ IDLE)..."
            class="w-full px-3.5 py-2 rounded-lg bg-stone-950 border border-white/15 text-sm text-white placeholder-white/40 focus:border-amber-300 focus:outline-none disabled:opacity-40"
          />
          <div v-if="spotlightMatches.length > 0" class="divide-y divide-white/10 rounded-lg border border-amber-300/35 bg-stone-950 max-h-40 overflow-y-auto">
            <button
              v-for="p in spotlightMatches"
              :key="p.id"
              type="button"
              class="w-full px-3 py-2 text-left text-xs hover:bg-amber-400/15 flex items-center justify-between gap-2 cursor-pointer"
              @click="sendRemoteSpotlight(p.id)"
            >
              <span class="font-bold text-white">{{ p.fullName }}</span>
              <span class="text-amber-200/80">{{ p.department }} • Soi lên LED ↗</span>
            </button>
          </div>
        </div>
      </div>

      <!-- Right: Stage Appearance, Sphere Mode & Audio Settings -->
      <div class="lg:col-span-5 p-6 rounded-2xl bg-stone-900/90 border border-white/15 space-y-4">
        <h3 class="text-base font-black uppercase tracking-wider text-amber-200">
          Ánh Sáng LED, Quả Cầu 3D & Âm Thanh
        </h3>

        <div class="space-y-2">
          <span class="text-xs font-semibold text-white/70 block">Tông màu chủ đạo màn hình LED</span>
          <div class="grid grid-cols-2 gap-3">
            <button
              type="button"
              class="p-3 rounded-xl border text-left transition cursor-pointer"
              :class="
                store.theme === 'crimson'
                  ? 'bg-red-950/80 border-amber-300 text-white'
                  : 'bg-black/40 border-white/15 text-white/65 hover:text-white'
              "
              @click="switchTheme('crimson')"
            >
              <span class="block font-bold text-sm">Đỏ Đô Hoàng Gia</span>
              <span class="text-xs text-amber-200/80">Ấm cúng • Không khí Tết</span>
            </button>

            <button
              type="button"
              class="p-3 rounded-xl border text-left transition cursor-pointer"
              :class="
                store.theme === 'sapphire'
                  ? 'bg-blue-950/80 border-amber-300 text-white'
                  : 'bg-black/40 border-white/15 text-white/65 hover:text-white'
              "
              @click="switchTheme('sapphire')"
            >
              <span class="block font-bold text-sm">Xanh Sapphire</span>
              <span class="text-xs text-emerald-200/80">Thương hiệu An Cường</span>
            </button>
          </div>
        </div>

        <!-- Welcome Full Sphere Toggle & Top 5 Safety Switch -->
        <div class="p-3.5 rounded-xl bg-black/45 border border-white/10 space-y-3">
          <div class="flex items-center justify-between gap-2">
            <div>
              <p class="font-bold text-sm text-white">
                Đón Khách: Bung Full Cầu 3D (Phím V)
              </p>
              <p class="text-xs text-white/60">
                Thu gọn bệ quà để 328 tên phủ toàn bộ màn LED
              </p>
            </div>
            <button
              type="button"
              class="px-3.5 py-2 rounded-lg font-bold text-xs uppercase cursor-pointer shrink-0 transition"
              :class="
                liveFullSphere
                  ? 'bg-amber-400 text-stone-950'
                  : 'bg-white/10 text-white/80 border border-white/15'
              "
              @click="toggleFullSphere"
            >
              {{ liveFullSphere ? 'Đang Full Cầu' : 'Bình thường' }}
            </button>
          </div>

          <div class="flex items-center justify-between gap-2 pt-2.5 border-t border-white/10">
            <div>
              <p class="font-bold text-sm text-white">
                Đấu Trường Top 5 Giải Nhất
              </p>
              <p class="text-xs text-white/60">
                Tắt nhanh nếu tiệc trễ giờ để quay 2 tầng gọn hơn
              </p>
            </div>
            <button
              type="button"
              class="px-3.5 py-2 rounded-lg font-bold text-xs uppercase cursor-pointer shrink-0 transition"
              :class="
                isGrandPrizeTop5Enabled
                  ? 'bg-emerald-500/25 border border-emerald-400 text-emerald-200'
                  : 'bg-white/10 border border-white/15 text-white/70'
              "
              @click="toggleTop5SafetySwitch"
            >
              {{ isGrandPrizeTop5Enabled ? 'Đang Bật Top 5' : 'Quay 2 Tầng' }}
            </button>
          </div>
        </div>

        <div class="pt-1 space-y-3 p-3.5 rounded-xl bg-black/45 border border-white/10">
          <div class="flex items-center justify-between gap-2">
            <div>
              <p class="font-bold text-sm text-white">
                Âm thanh hiệu ứng sân khấu
              </p>
              <p class="text-xs text-white/60">
                Nhạc vòng quay, tiếng lạch cạch, trống dồn & kèn chiến thắng
              </p>
            </div>
            <button
              type="button"
              class="px-4 py-2 rounded-lg font-bold text-xs uppercase tracking-wider transition cursor-pointer shrink-0"
              :class="
                store.isMuted
                  ? 'bg-red-500/30 border border-red-400 text-red-200'
                  : 'bg-emerald-500/25 border border-emerald-400 text-emerald-200'
              "
              @click="toggleStageMute"
            >
              {{ store.isMuted ? 'Đang Tắt Tiếng' : 'Đang Bật Tiếng' }}
            </button>
          </div>

          <div class="flex items-center gap-3 pt-1 border-t border-white/10">
            <label for="stage-volume" class="text-xs font-bold text-amber-200 whitespace-nowrap">
              Độ to: {{ Math.round(store.soundVolume * 100) }}%
            </label>
            <input
              id="stage-volume"
              type="range"
              min="0.2"
              max="1.5"
              step="0.05"
              :value="store.soundVolume"
              class="flex-1 accent-amber-400 cursor-pointer"
              @input="updateVolume"
            />
            <button
              type="button"
              class="px-3 py-1.5 rounded-lg bg-amber-400/20 hover:bg-amber-400/30 border border-amber-300/50 text-amber-200 text-xs font-bold uppercase cursor-pointer shrink-0"
              @click="testStageSpeaker"
            >
              Test Loa
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Bottom: 9-Round Selector Strip -->
    <div class="p-6 rounded-2xl bg-stone-900/90 border border-white/15 space-y-4">
      <div class="flex items-center justify-between">
        <h3 class="text-base font-black uppercase tracking-wider text-amber-200">
          Chọn Nhanh Lượt Giải Trên Sân Khấu (9 Lượt • 16 Phần Quà)
        </h3>
        <span class="text-xs text-white/60">Chỉ chuyển giải khi sân khấu đang dừng</span>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        <button
          v-for="round in store.sortedRounds"
          :key="round.id"
          type="button"
          :disabled="liveStatus !== 'IDLE' && liveStatus !== 'REVEALED'"
          class="p-3.5 rounded-xl border text-left flex items-center gap-3 transition cursor-pointer disabled:opacity-45"
          :class="
            round.id === liveRound.id
              ? 'bg-amber-400/15 border-amber-300 shadow-[0_0_20px_rgba(245,208,97,0.2)]'
              : (store.wonCountByRound.get(round.id) ?? 0) >= round.quantity
                ? 'bg-emerald-950/35 border-emerald-500/35'
                : 'bg-black/40 border-white/10 hover:border-white/30'
          "
          @click="selectStageRound(round.id)"
        >
          <div class="w-11 h-11 rounded-lg bg-white p-1 flex items-center justify-center shrink-0">
            <img :src="round.imageUrl" :alt="round.prizeName" class="max-h-full max-w-full object-contain" />
          </div>
          <div class="min-w-0 flex-1">
            <p class="text-[11px] font-bold uppercase tracking-wider text-amber-300 truncate">
              Lượt {{ round.order }} • {{ round.tierLabel }}
            </p>
            <p class="font-extrabold text-sm text-white truncate">
              {{ round.prizeName }}
            </p>
            <p class="text-xs text-white/65">
              Đã trao: <strong>{{ store.wonCountByRound.get(round.id) ?? 0 }}/{{ round.quantity }}</strong>
            </p>
          </div>
        </button>
      </div>
    </div>
  </section>
</template>
