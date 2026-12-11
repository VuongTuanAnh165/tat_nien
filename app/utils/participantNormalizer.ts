import type { Participant } from '~~/shared/types/draw'

const NAME_HEADERS = new Set(['hoten', 'hovaten', 'ten', 'tennhanvien', 'fullname', 'name'])
const DEPT_HEADERS = new Set(['bophan', 'phongban', 'ban', 'donvi', 'department', 'dept'])
const STATUS_HEADERS = new Set(['trangthai', 'status', 'dieukien', 'state'])

function isLockedStatus(rawStatus: string): boolean {
  const norm = stripDiacriticsAndSymbols(rawStatus)
  if (!norm || norm === 'dudieukien') return false
  return norm.includes('tamkhoa') || norm === 'khoa' || norm === 'locked' || norm === 'disabled'
}

function stripDiacriticsAndSymbols(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
}

function sanitizeText(raw: string, maxLen = 120): string {
  return raw
    .normalize('NFC')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen)
}

function fnv1aHex(input: string): string {
  let hash = 0x811c9dc5
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}

function detectDelimiter(headerLine: string): ',' | '\t' | ';' {
  if (headerLine.includes('\t')) return '\t'
  if (!headerLine.includes(',') && headerLine.includes(';')) return ';'
  return ','
}

function parseDelimitedRows(rawText: string): string[][] {
  const cleaned = rawText.replace(/^\uFEFF/, '')
  const firstNonEmptyLine = cleaned
    .split(/\r?\n/)
    .find(line => line.trim().length > 0) ?? ''
  const delimiter = detectDelimiter(firstNonEmptyLine)

  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i]!
    if (inQuotes) {
      if (ch === '"') {
        if (cleaned[i + 1] === '"') {
          field += '"'
          i++
        } else {
          inQuotes = false
        }
      } else {
        field += ch
      }
    } else if (ch === '"' && field.trim().length === 0) {
      field = ''
      inQuotes = true
    } else if (ch === delimiter) {
      row.push(field)
      field = ''
    } else if (ch === '\r') {
      if (cleaned[i + 1] === '\n') i++
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else if (ch === '\n') {
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else {
      field += ch
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field)
    rows.push(row)
  }

  return rows
}

export function parseParticipantsCsv(csvText: string): {
  participants: Participant[]
  duplicateWarnings: string[]
  departments: string[]
} {
  const rows = parseDelimitedRows(csvText)
  const headerRowIndex = rows.findIndex(r => r.some(cell => sanitizeText(cell).length > 0))
  if (headerRowIndex === -1) {
    throw new Error('Dữ liệu trống: Không tìm thấy dòng tiêu đề cột (HoTen, BoPhan).')
  }

  const headerCells = rows[headerRowIndex]!.map(stripDiacriticsAndSymbols)
  const nameCol = headerCells.findIndex(h => NAME_HEADERS.has(h))
  const deptCol = headerCells.findIndex(h => DEPT_HEADERS.has(h))
  const statusCol = headerCells.findIndex(h => STATUS_HEADERS.has(h))

  if (nameCol === -1 || deptCol === -1) {
    throw new Error('Không tìm thấy cột bắt buộc "HoTen" (Họ tên) và "BoPhan" (Bộ phận).')
  }

  const participants: Participant[] = []
  const seenKeys = new Map<string, number>()
  const duplicateWarnings: string[] = []
  const deptSet = new Set<string>()

  for (let r = headerRowIndex + 1; r < rows.length; r++) {
    const cells = rows[r]!
    const fullName = sanitizeText(cells[nameCol] ?? '')
    const department = sanitizeText(cells[deptCol] ?? '') || 'Chưa phân bộ phận'
    const rawStatus = statusCol !== -1 ? sanitizeText(cells[statusCol] ?? '') : ''

    if (!fullName) continue

    const dedupKey = `${fullName.toLowerCase()}::${department.toLowerCase()}`
    const occurrence = (seenKeys.get(dedupKey) ?? 0) + 1
    seenKeys.set(dedupKey, occurrence)

    if (occurrence === 2) {
      duplicateWarnings.push(`Trùng họ tên & bộ phận: "${fullName}" (${department})`)
    }

    const id = `emp-${fnv1aHex(`${dedupKey}#${occurrence}`)}-${occurrence}`

    participants.push({
      id,
      fullName,
      department,
      enabled: !isLockedStatus(rawStatus),
    })
    deptSet.add(department)
  }

  if (participants.length === 0) {
    throw new Error('Danh sách không có nhân sự hợp lệ nào sau dòng tiêu đề.')
  }

  return {
    participants,
    duplicateWarnings,
    departments: Array.from(deptSet),
  }
}
