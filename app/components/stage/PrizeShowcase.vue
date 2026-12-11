<script setup lang="ts">
import { computed } from 'vue'
import { useDrawStore } from '~/stores/useDrawStore'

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
  <div class="absolute inset-0">
    <!-- Spotlight search: sphere takes the centre, name banner sits below it -->
    <Transition name="fade">
      <div v-if="spotlightPerson" class="absolute inset-x-0 bottom-[5vh] flex flex-col items-center text-center px-[6vw]">
        <p class="label-caps">Tìm thấy trên quả cầu</p>
        <p class="font-extrabold gold-gradient-text vi-display-safe text-balance-safe" style="font-size: var(--fs-display)">
          {{ spotlightPerson.fullName }}
        </p>
        <p class="font-semibold text-[var(--ink-2)]" style="font-size: var(--fs-body)">
          {{ spotlightPerson.department }}
        </p>
      </div>
    </Transition>

    <!-- Full-sphere welcome mode: only a quiet prize caption -->
    <div v-if="!spotlightPerson && store.isSphereFullView" class="absolute inset-x-0 top-[11vh] flex justify-center">
      <p class="font-bold text-white/90 text-center" style="font-size: var(--fs-body)">
        <span class="label-caps mr-[1vw]">{{ store.currentRound.tierLabel }}</span>{{ store.currentRound.prizeName }}
      </p>
    </div>

    <!-- Standard idle: prize column on the left, sphere free on the right -->
    <section
      v-if="!spotlightPerson && !store.isSphereFullView"
      class="absolute left-[4vw] top-[11vh] bottom-[5vh] w-[44vw] flex flex-col justify-center gap-[3vh]"
    >
      <div>
        <p class="label-caps">{{ store.currentRound.tierLabel }}</p>
        <h1 class="font-extrabold gold-gradient-text vi-display-safe text-balance-safe drop-shadow-[0_0.6vh_2.4vh_rgba(0,0,0,0.6)]" style="font-size: var(--fs-display)">
          {{ store.currentRound.prizeName }}
        </h1>
      </div>

      <div class="flex items-center gap-[2.4vw]">
        <div class="relative shrink-0">
          <div class="prize-frame w-[30vh] h-[30vh] p-[2vh] animate-float-slow">
            <img :src="store.currentRound.imageUrl" :alt="store.currentRound.prizeName" />
          </div>
          <span
            class="absolute -top-[1.6vh] -right-[1.6vh] px-[1.2vh] py-[0.4vh] rounded-full bg-gradient-to-b from-amber-200 to-amber-400 text-stone-950 font-extrabold shadow-lg whitespace-nowrap"
            style="font-size: var(--fs-label)"
          >
            ×{{ store.currentRound.quantity }} giải
          </span>
        </div>

        <dl v-if="!store.isRoundCompleted" class="flex flex-col gap-[2vh] min-w-0">
          <div>
            <dt class="label-caps">Trị giá</dt>
            <dd class="font-extrabold text-amber-200 tabular-nums" style="font-size: var(--fs-title)">{{ formattedValue }}đ</dd>
          </div>
          <div>
            <dt class="label-caps">Còn lại</dt>
            <dd class="font-extrabold text-white tabular-nums" style="font-size: var(--fs-title)">
              {{ store.remainingSlotsInRound }}/{{ store.currentRound.quantity }} giải
            </dd>
          </div>
          <div>
            <dt class="label-caps">Đang chờ vận may</dt>
            <dd class="font-bold text-white/85 tabular-nums" style="font-size: var(--fs-body)">
              {{ store.publicParticipants.length }} ứng viên
            </dd>
          </div>
        </dl>

        <div v-else class="flex flex-col gap-[1.6vh] min-w-0">
          <p class="label-caps">Đã trao giải</p>
          <div v-for="rec in roundWinners" :key="rec.id" class="min-w-0 leading-tight">
            <p class="font-extrabold text-white text-balance-safe" style="font-size: var(--fs-body)">{{ rec.participant.fullName }}</p>
            <p class="font-medium text-white/60 text-balance-safe" style="font-size: var(--fs-label)">{{ rec.participant.department }}</p>
          </div>
        </div>
      </div>

      <div
        v-if="store.participants.length === 0"
        role="status"
        class="px-[1.4vw] py-[1.4vh] rounded-2xl bg-black/60 border border-amber-300/50 text-amber-100"
        style="font-size: var(--fs-label)"
      >
        <p class="font-bold">Chưa nạp danh sách nhân sự tham gia bốc thăm</p>
        <p class="text-amber-200/85">
          Mở trang <a href="/admin" target="_blank" class="underline font-bold text-amber-300 pointer-events-auto">/admin</a> (Ctrl + Shift + A) để đồng bộ Google Sheet.
        </p>
      </div>
    </section>
  </div>
</template>
