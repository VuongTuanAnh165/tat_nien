import type { DrawRecord } from '~~/shared/types/draw'

function escapeCsvCell(raw: string): string {
  const safeFormula = /^[=+\-@]/.test(raw) ? `'${raw}` : raw
  const escaped = safeFormula.replace(/"/g, '""')
  return `"${escaped}"`
}

export function buildHistoryCsvWithBom(records: readonly DrawRecord[]): string {
  const header = 'STT,Hạng giải,Phần quà,Họ và tên,Bộ phận,Trạng thái,Thời gian'
  const lines = records.map((rec, idx) => {
    const statusLabel = rec.status === 'won' ? 'Đã nhận giải' : 'Vắng mặt'
    const timeStr = new Date(rec.timestamp).toLocaleString('vi-VN')
    return [
      String(idx + 1),
      escapeCsvCell(rec.tierLabel),
      escapeCsvCell(rec.prizeName),
      escapeCsvCell(rec.participant.fullName),
      escapeCsvCell(rec.participant.department),
      escapeCsvCell(statusLabel),
      escapeCsvCell(timeStr),
    ].join(',')
  })

  return `\uFEFF${[header, ...lines].join('\r\n')}`
}

export function downloadHistoryCsv(records: readonly DrawRecord[], filename = 'ket-qua-boc-tham-an-cuong.csv') {
  if (typeof window === 'undefined') return
  const content = buildHistoryCsvWithBom(records)
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}
