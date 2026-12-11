<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useDrawStore } from '~/stores/useDrawStore'
import { searchParticipantsAccentInsensitive } from '~/utils/fibonacciSphere'

const props = defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  close: []
  spotlight: [participantId: string]
}>()

const store = useDrawStore()
const query = ref('')
const inputRef = ref<HTMLInputElement | null>(null)
const selectedIndex = ref(0)

const matches = computed(() =>
  searchParticipantsAccentInsensitive(store.publicParticipants, query.value, 8),
)

watch(
  () => props.open,
  async (isOpen) => {
    if (isOpen) {
      query.value = ''
      selectedIndex.value = 0
      await nextTick()
      inputRef.value?.focus()
    }
  },
)

watch(matches, () => {
  selectedIndex.value = 0
})

function pickMatch(id: string) {
  emit('spotlight', id)
  emit('close')
}

function handleKeyDown(ev: KeyboardEvent) {
  if (ev.key === 'Escape') {
    ev.preventDefault()
    emit('close')
    return
  }
  if (ev.key === 'ArrowDown') {
    ev.preventDefault()
    if (matches.value.length > 0) {
      selectedIndex.value = (selectedIndex.value + 1) % matches.value.length
    }
    return
  }
  if (ev.key === 'ArrowUp') {
    ev.preventDefault()
    if (matches.value.length > 0) {
      selectedIndex.value = (selectedIndex.value - 1 + matches.value.length) % matches.value.length
    }
    return
  }
  if (ev.key === 'Enter') {
    ev.preventDefault()
    const chosen = matches.value[selectedIndex.value] ?? matches.value[0]
    if (chosen) pickMatch(chosen.id)
  }
}
</script>

<template>
  <div
    v-if="open"
    role="dialog"
    aria-label="Soi tên nhân viên trên quả cầu 3D"
    class="fixed inset-x-0 bottom-14 z-40 flex flex-col items-center px-4 pointer-events-auto"
  >
    <div class="w-full max-w-xl rounded-2xl bg-stone-950/95 border-2 border-amber-300/70 gold-border-glow shadow-2xl overflow-hidden">
      <!-- Results List Above Input -->
      <div
        v-if="matches.length > 0"
        class="max-h-60 overflow-y-auto divide-y divide-white/10 border-b border-white/10"
      >
        <button
          v-for="(person, idx) in matches"
          :key="person.id"
          type="button"
          class="w-full px-4 py-2.5 text-left flex items-center justify-between gap-3 transition cursor-pointer"
          :class="
            idx === selectedIndex
              ? 'bg-amber-400/20 text-amber-100'
              : 'hover:bg-white/5 text-white'
          "
          @click="pickMatch(person.id)"
        >
          <span class="font-bold text-sm sm:text-base">{{ person.fullName }}</span>
          <span class="text-xs px-2.5 py-0.5 rounded-md bg-amber-400/15 border border-amber-300/30 text-amber-200 font-semibold">
            {{ person.department }}
          </span>
        </button>
      </div>

      <!-- Minimal Bottom Search Bar -->
      <div class="flex items-center gap-3 px-4 py-3">
        <span class="text-amber-300 font-black text-sm tracking-wider uppercase shrink-0">
          Soi tên:
        </span>
        <input
          ref="inputRef"
          v-model="query"
          type="search"
          aria-label="Nhập tên nhân viên không dấu để soi trên quả cầu 3D"
          placeholder="Gõ tên không dấu (VD: quynh mai) + Enter..."
          class="flex-1 bg-transparent text-white placeholder-white/40 text-sm sm:text-base font-semibold focus:outline-none"
          @keydown="handleKeyDown"
        />
        <button
          type="button"
          class="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold text-white/80 cursor-pointer"
          @click="emit('close')"
        >
          Esc
        </button>
      </div>
    </div>
  </div>
</template>
