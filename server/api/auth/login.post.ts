import { createError, getRequestIP, readBody, setCookie } from 'h3'
import {
  ADMIN_COOKIE_NAME,
  checkLoginRateLimit,
  clearLoginFailures,
  recordFailedLogin,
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

  const body = await readBody<{ pin?: string }>(event)
  const config = useRuntimeConfig(event)
  const token = verifyPinAndIssueToken(
    String(body?.pin ?? ''),
    String(config.adminPin),
    String(config.sessionSecret),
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
