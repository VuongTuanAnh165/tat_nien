import { createError, getRequestIP, readBody, setCookie } from 'h3'
import {
  ADMIN_COOKIE_NAME,
  checkLoginRateLimit,
  clearLoginFailures,
  recordFailedLogin,
  resolveSessionSecret,
  verifyPinAndIssueToken,
} from '~~/server/utils/sessionAuth'

export default defineEventHandler(async (event) => {
  const ip = getRequestIP(event, { xForwardedFor: true }) ?? 'unknown'
  const limit = checkLoginRateLimit(ip)
  if (!limit.allowed) {
    throw createError({
      statusCode: 429,
      statusMessage: `Nhập sai quá nhiều lần. Vui lòng thử lại sau ${limit.retryAfterSec} giây.`,
    })
  }

  const config = useRuntimeConfig(event)
  const secret = resolveSessionSecret(String(config.sessionSecret ?? ''))
  if (!secret) {
    throw createError({
      statusCode: 500,
      statusMessage: 'Chưa cấu hình biến môi trường bảo mật NUXT_SESSION_SECRET trên Server/Vercel.',
    })
  }

  const body = await readBody<{ pin?: string }>(event)
  const token = verifyPinAndIssueToken(
    String(body?.pin ?? ''),
    String(config.adminPin),
    secret,
  )

  if (!token) {
    recordFailedLogin(ip)
    throw createError({
      statusCode: 401,
      statusMessage: 'Mã PIN quản trị không chính xác.',
    })
  }

  clearLoginFailures(ip)
  setCookie(event, ADMIN_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 24 * 60 * 60,
  })

  return { authenticated: true }
})
