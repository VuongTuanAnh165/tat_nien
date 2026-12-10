import { getCookie } from 'h3'
import { ADMIN_COOKIE_NAME, resolveSessionSecret, verifySessionToken } from '~~/server/utils/sessionAuth'

export default defineEventHandler((event) => {
  const config = useRuntimeConfig(event)
  const secret = resolveSessionSecret(String(config.sessionSecret ?? ''))
  const token = getCookie(event, ADMIN_COOKIE_NAME)
  const authenticated = verifySessionToken(token, secret)
  return { authenticated }
})
