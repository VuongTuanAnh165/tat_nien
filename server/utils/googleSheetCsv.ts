import { parseParticipantsCsv } from '~~/app/utils/participantNormalizer'

export async function fetchGoogleSheetParticipants(sheetId: string, gid = '0') {
  const cleanId = sheetId.trim()
  if (!cleanId || !/^[a-zA-Z0-9_-]{15,80}$/.test(cleanId)) {
    throw new Error('Cấu hình GOOGLE_SHEET_ID không hợp lệ.')
  }
  const cleanGid = /^[0-9]{1,15}$/.test(gid.trim()) ? gid.trim() : '0'
  const exportUrl = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(cleanId)}/export?format=csv&gid=${encodeURIComponent(cleanGid)}`

  const response = await fetch(exportUrl, {
    headers: { Accept: 'text/csv,text/plain;q=0.9' },
    signal: AbortSignal.timeout(8000),
  })

  if (!response.ok) {
    throw new Error(`Không thể tải Google Sheet (HTTP ${response.status}). Hãy kiểm tra quyền chia sẻ "Anyone with the link can view".`)
  }

  const contentType = response.headers.get('content-type') ?? ''
  if (contentType.includes('text/html')) {
    throw new Error('Google Sheet đang ở chế độ riêng tư (trả về trang đăng nhập). Vui lòng bật chia sẻ xem qua liên kết hoặc dùng tính năng Nhập CSV Offline.')
  }

  const csvText = await response.text()
  return parseParticipantsCsv(csvText)
}
