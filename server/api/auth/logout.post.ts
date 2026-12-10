import { deleteCookie } from 'h3'
import { ADMIN_COOKIE_NAME } from '~~/server/utils/sessionAuth'

export default defineEventHandler((event) => {
  deleteCookie(event, ADMIN_COOKIE_NAME, { path: '/' })
  return { authenticated: false }
})
