import type { H3Event } from 'h3'
import { createError, getCookie } from 'h3'
import { ADMIN_COOKIE_NAME, resolveSessionSecret, verifySessionToken } from './sessionAuth'

export function requireAdminAuth(event: H3Event): void {
  const config = useRuntimeConfig(event)
  const secret = resolveSessionSecret(String(config.sessionSecret ?? ''))
  const token = getCookie(event, ADMIN_COOKIE_NAME)
  if (!verifySessionToken(token, secret)) {
    throw createError({
      statusCode: 401,
      statusMessage: 'Phiên quản trị hết hạn hoặc chưa đăng nhập mã PIN.',
    })
  }
}
