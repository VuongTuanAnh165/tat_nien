import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

export const ADMIN_COOKIE_NAME = 'yep_admin_session'
const SESSION_TTL_MS = 24 * 60 * 60 * 1000
const RATE_WINDOW_MS = 60 * 1000
const MAX_FAILED_ATTEMPTS = 8

const failedAttemptsByIp = new Map<string, number[]>()
let devEphemeralSecret: string | null = null

export function resolveSessionSecret(
  configuredSecret: string | undefined,
  nodeEnv = process.env.NODE_ENV,
): string {
  const trimmed = (configuredSecret ?? '').trim()
  if (trimmed.length > 0) return trimmed
  if (nodeEnv === 'production') return ''
  if (!devEphemeralSecret) {
    devEphemeralSecret = randomBytes(32).toString('hex')
  }
  return devEphemeralSecret
}

function safeCompareStrings(a: string, b: string): boolean {
  const hashA = createHmac('sha256', 'pin-compare').update(a).digest()
  const hashB = createHmac('sha256', 'pin-compare').update(b).digest()
  return timingSafeEqual(hashA, hashB) && a.length === b.length
}

function signPayload(payload: string, secret: string): string {
  return createHmac('sha256', secret).update(payload).digest('hex')
}

export function verifyPinAndIssueToken(
  inputPin: string,
  expectedPin: string,
  secret: string,
  nowMs = Date.now(),
): string | null {
  if (!inputPin || !expectedPin || !secret) return null
  if (!safeCompareStrings(inputPin.trim(), expectedPin.trim())) {
    return null
  }
  const payload = `admin.${nowMs}`
  const sig = signPayload(payload, secret)
  return `${payload}.${sig}`
}

export function verifySessionToken(
  token: string | undefined,
  secret: string,
  nowMs = Date.now(),
): boolean {
  if (!token || !secret) return false
  const parts = token.split('.')
  if (parts.length !== 3 || parts[0] !== 'admin') return false

  const issuedAt = Number(parts[1])
  const providedSig = parts[2]!
  if (!Number.isFinite(issuedAt) || providedSig.length !== 64) return false
  if (nowMs - issuedAt > SESSION_TTL_MS || issuedAt > nowMs + 60_000) return false

  const expectedSig = signPayload(`admin.${parts[1]}`, secret)
  const bufA = Buffer.from(providedSig, 'utf8')
  const bufB = Buffer.from(expectedSig, 'utf8')
  if (bufA.length !== bufB.length) return false

  return timingSafeEqual(bufA, bufB)
}

export function checkLoginRateLimit(
  ip: string,
  nowMs = Date.now(),
): { allowed: boolean; retryAfterSec: number } {
  const recent = (failedAttemptsByIp.get(ip) ?? []).filter(ts => nowMs - ts < RATE_WINDOW_MS)
  if (recent.length === 0) {
    failedAttemptsByIp.delete(ip)
  } else {
    failedAttemptsByIp.set(ip, recent)
  }

  if (recent.length >= MAX_FAILED_ATTEMPTS) {
    const oldest = recent[0]!
    const retryAfterSec = Math.max(1, Math.ceil((RATE_WINDOW_MS - (nowMs - oldest)) / 1000))
    return { allowed: false, retryAfterSec }
  }
  return { allowed: true, retryAfterSec: 0 }
}

export function recordFailedLogin(ip: string, nowMs = Date.now()): void {
  const recent = (failedAttemptsByIp.get(ip) ?? []).filter(ts => nowMs - ts < RATE_WINDOW_MS)
  recent.push(nowMs)
  failedAttemptsByIp.set(ip, recent)
}

export function clearLoginFailures(ip: string): void {
  failedAttemptsByIp.delete(ip)
}
