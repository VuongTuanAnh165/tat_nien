import { describe, expect, it } from 'vitest'
import {
  checkLoginRateLimit,
  clearLoginFailures,
  recordFailedLogin,
  resolveSessionSecret,
  verifyPinAndIssueToken,
  verifySessionToken,
} from '~~/server/utils/sessionAuth'

describe('sessionAuth HMAC & PIN protection', () => {
  const secret = 'test-hmac-secret-2026-ancuong'
  const expectedPin = '2026'

  it('issues valid signed token on exact PIN match and rejects wrong PINs safely', () => {
    expect(verifyPinAndIssueToken('9999', expectedPin, secret)).toBeNull()
    expect(verifyPinAndIssueToken('20260', expectedPin, secret)).toBeNull()
    expect(verifyPinAndIssueToken('', expectedPin, secret)).toBeNull()

    const token = verifyPinAndIssueToken('2026', expectedPin, secret, 1_700_000_000_000)
    expect(token).toBeTruthy()
    expect(verifySessionToken(token!, secret, 1_700_000_050_000)).toBe(true)
  })

  it('rejects tampered tokens, wrong secrets, and tokens older than 24 hours', () => {
    const issuedAt = 1_700_000_000_000
    const token = verifyPinAndIssueToken('2026', expectedPin, secret, issuedAt)!

    // Tampered signature
    const tampered = `${token.slice(0, -2)}ff`
    expect(verifySessionToken(tampered, secret, issuedAt + 1000)).toBe(false)

    // Wrong secret
    expect(verifySessionToken(token, 'other-secret', issuedAt + 1000)).toBe(false)

    // Expired (> 24h = 86_400_000 ms)
    expect(verifySessionToken(token, secret, issuedAt + 86_400_001)).toBe(false)
    expect(verifySessionToken(undefined, secret, issuedAt)).toBe(false)
  })

  it('blocks brute-force PIN attempts after 8 failures within 60 seconds and resets on clear', () => {
    const ip = '192.168.1.55'
    const baseNow = 1_700_000_000_000
    clearLoginFailures(ip)

    for (let i = 0; i < 8; i++) {
      expect(checkLoginRateLimit(ip, baseNow + i * 100).allowed).toBe(true)
      recordFailedLogin(ip, baseNow + i * 100)
    }

    const blocked = checkLoginRateLimit(ip, baseNow + 2000)
    expect(blocked.allowed).toBe(false)
    expect(blocked.retryAfterSec).toBeGreaterThan(0)

    // Unblocks after 60s window passes
    expect(checkLoginRateLimit(ip, baseNow + 65_000).allowed).toBe(true)
  })

  it('fails closed in production when NUXT_SESSION_SECRET is missing and uses ephemeral secret only in non-production', () => {
    expect(resolveSessionSecret('', 'production')).toBe('')
    const devSecret1 = resolveSessionSecret('', 'development')
    const devSecret2 = resolveSessionSecret('', 'development')
    expect(devSecret1.length).toBeGreaterThanOrEqual(32)
    expect(devSecret1).toBe(devSecret2)
    expect(resolveSessionSecret('explicit-prod-secret', 'production')).toBe('explicit-prod-secret')
  })
})
