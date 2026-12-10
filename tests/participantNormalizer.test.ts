import { describe, expect, it } from 'vitest'
import { parseParticipantsCsv } from '~/utils/participantNormalizer'

describe('parseParticipantsCsv', () => {
  it('parses An Cuong HoTen/BoPhan CSV, collapses whitespace, ignores empty rows, and extracts departments', () => {
    const csv = [
      '\uFEFFHoTen,BoPhan',
      '"  Nguyễn   Văn Khoản ",  BLĐ  ',
      'Đỗ Quỳnh Mai,Kế toán',
      ' , ',
      '"Phạm Mạnh Tuyến","Phòng Kinh doanh, Nhóm 1"',
      'Nhữ Văn Chúc,QC ',
      'Nguyễn Thị Lan Anh,QC',
    ].join('\r\n')

    const result = parseParticipantsCsv(csv)
    expect(result.participants).toHaveLength(5)
    expect(result.participants[0]).toEqual({
      id: expect.stringMatching(/^emp-/),
      fullName: 'Nguyễn Văn Khoản',
      department: 'BLĐ',
      enabled: true,
    })
    expect(result.participants[2]?.department).toBe('Phòng Kinh doanh, Nhóm 1')
    // "QC " and "QC" must collapse to single "QC" department
    expect(result.departments).toEqual([
      'BLĐ',
      'Kế toán',
      'Phòng Kinh doanh, Nhóm 1',
      'QC',
    ])
    expect(result.duplicateWarnings).toEqual([])
  })

  it('supports Vietnamese accented headers, tab-separated paste from Excel, and flags exact duplicate (HoTen + BoPhan)', () => {
    const tsv = [
      'STT\tHọ và tên\tBộ phận',
      '1\tHà Văn Chiến\tKỹ thuật',
      '2\tHà  Văn  Chiến \t Kỹ thuật ',
      '3\tHà Văn Chiến\tKho vận',
    ].join('\n')

    const result = parseParticipantsCsv(tsv)
    expect(result.participants).toHaveLength(3)
    // Unique IDs even for duplicate names
    expect(new Set(result.participants.map(p => p.id)).size).toBe(3)
    // Only exact same (name + department) triggers duplicate warning
    expect(result.duplicateWarnings).toHaveLength(1)
    expect(result.duplicateWarnings[0]).toContain('Hà Văn Chiến')
    expect(result.duplicateWarnings[0]).toContain('Kỹ thuật')
  })

  it('throws clear Vietnamese error when required columns are missing or no valid participants exist', () => {
    expect(() => parseParticipantsCsv('Foo,Bar\n1,2')).toThrow(/cột/)
    expect(() => parseParticipantsCsv('HoTen,BoPhan\n   ,   ')).toThrow(/nhân sự/)
  })
})
