import type { H3Event } from 'h3'
import { createError, getCookie } from 'h3'
import { ADMIN_COOKIE_NAME, verifySessionToken } from './sessionAuth'

export function requireAdminAuth(event: H3Event): void {
  const config = useRuntimeConfig(event)
  const token = getCookie(event, ADMIN_COOKIE_NAME)
  if (!verifySessionToken(token, String(config.sessionSecret))) {
    throw createError({
      statusCode: 401,
      statusMessage: 'Phiên quản trị hết hạn hoặc chưa đăng nhập mã PIN.',
    })
  }
}
