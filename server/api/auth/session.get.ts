import { getCookie } from 'h3'
import { ADMIN_COOKIE_NAME, verifySessionToken } from '~~/server/utils/sessionAuth'

export default defineEventHandler((event) => {
  const config = useRuntimeConfig(event)
  const token = getCookie(event, ADMIN_COOKIE_NAME)
  const authenticated = verifySessionToken(token, String(config.sessionSecret))
  return { authenticated }
})
