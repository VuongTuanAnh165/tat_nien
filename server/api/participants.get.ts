import { createError } from 'h3'
import { fetchGoogleSheetParticipants } from '~~/server/utils/googleSheetCsv'
import { requireAdminAuth } from '~~/server/utils/requireAdmin'

export default defineEventHandler(async (event) => {
  requireAdminAuth(event)
  const config = useRuntimeConfig(event)

  try {
    const data = await fetchGoogleSheetParticipants(
      String(config.googleSheetId),
      String(config.googleSheetGid || '0'),
    )
    return {
      syncedAt: Date.now(),
      ...data,
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Lỗi không xác định khi đồng bộ Google Sheet.'
    throw createError({
      statusCode: 502,
      statusMessage: message,
    })
  }
})
