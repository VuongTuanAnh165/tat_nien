<script setup lang="ts">
import { ref } from 'vue'

const emit = defineEmits<{
  authenticated: []
}>()

const pin = ref('')
const isLoading = ref(false)
const errorMessage = ref('')

async function submitPin() {
  if (!pin.value.trim()) {
    errorMessage.value = 'Vui lòng nhập mã PIN quản trị.'
    return
  }
  isLoading.value = true
  errorMessage.value = ''

  try {
    await $fetch('/api/auth/login', {
      method: 'POST',
      body: { pin: pin.value },
    })
    pin.value = ''
    emit('authenticated')
  } catch (err: unknown) {
    const statusMsg = (err as { data?: { statusMessage?: string } })?.data?.statusMessage
    errorMessage.value = statusMsg || 'Mã PIN không đúng hoặc kết nối thất bại.'
  } finally {
    isLoading.value = false
  }
}
</script>

<template>
  <div class="min-h-screen w-full flex items-center justify-center px-4 stage-backdrop">
    <form
      class="w-full max-w-md p-8 rounded-3xl bg-stone-950/90 border border-amber-300/35 shadow-2xl space-y-6"
      @submit.prevent="submitPin"
    >
      <div class="flex flex-col items-center text-center space-y-3">
        <div class="bg-white px-4 py-2 rounded-xl border border-amber-300/80">
          <img src="/logo.webp" alt="Logo Công ty An Cường" class="h-10 w-auto object-contain" />
        </div>
        <h1 class="text-2xl font-black text-white tracking-tight">
          Bàn Điều Hành Sự Kiện
        </h1>
        <p class="text-sm text-white/65">
          Nhập mã PIN kỹ thuật viên để quản lý danh sách nhân sự, giải thưởng và điều khiển sân khấu LED.
        </p>
      </div>

      <div class="space-y-2">
        <label for="admin-pin" class="block text-xs font-bold uppercase tracking-wider text-amber-200">
          Mã PIN Quản Trị
        </label>
        <input
          id="admin-pin"
          v-model="pin"
          type="password"
          inputmode="numeric"
          autocomplete="current-password"
          placeholder="••••"
          class="w-full px-4 py-3.5 rounded-xl bg-black/60 border border-white/20 focus:border-amber-300 focus:outline-none text-center text-2xl tracking-[0.4em] font-black text-amber-200"
        />
      </div>

      <p
        v-if="errorMessage"
        role="alert"
        class="p-3 rounded-xl bg-red-950/80 border border-red-400/50 text-red-200 text-sm font-medium text-center"
      >
        {{ errorMessage }}
      </p>

      <button
        type="submit"
        :disabled="isLoading"
        class="w-full py-3.5 rounded-xl bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-500 text-stone-950 font-black text-base uppercase tracking-wider shadow-lg hover:brightness-105 disabled:opacity-50 transition cursor-pointer"
      >
        {{ isLoading ? 'Đang xác thực...' : 'Đăng Nhập Bàn Điều Hành' }}
      </button>
    </form>
  </div>
</template>
