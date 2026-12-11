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

  it('keeps participant IDs stable when a new row is inserted at the top of Google Sheet', () => {
    const initial = parseParticipantsCsv('HoTen,BoPhan\nĐỗ Quỳnh Mai,Kế toán')
    const afterInsertAtTop = parseParticipantsCsv(
      'HoTen,BoPhan\nNgười Mới Thêm,HCNS\nĐỗ Quỳnh Mai,Kế toán',
    )

    const maiBefore = initial.participants[0]!
    const maiAfter = afterInsertAtTop.participants.find(p => p.fullName === 'Đỗ Quỳnh Mai')!
    expect(maiAfter.id).toBe(maiBefore.id)
  })

  it('handles leading blank lines before TSV header, space before quoted CSV field, and mixed NFD/NFC Unicode', () => {
    const nfdDept = 'Phòng Kinh doanh'.normalize('NFD')
    const nfcDept = 'Phòng Kinh doanh'.normalize('NFC')

    const csvWithSpacesAndNfd = [
      '',
      '   ',
      'HoTen,BoPhan',
      `Hà Thị Nhung, "${nfdDept}, Nhóm 1"`,
      `Hà Thị Nhung,"${nfcDept}, Nhóm 1"`,
    ].join('\n')

    const parsed = parseParticipantsCsv(csvWithSpacesAndNfd)
    expect(parsed.participants).toHaveLength(2)
    expect(parsed.departments).toEqual(['Phòng Kinh doanh, Nhóm 1'])
    expect(parsed.duplicateWarnings).toHaveLength(1)

    const tsvWithBlankStart = '\n\nHoTen\tBoPhan\nLê Văn Ước\tChất lượng 1'
    expect(parseParticipantsCsv(tsvWithBlankStart).participants[0]?.department).toBe('Chất lượng 1')
  })

  it('parses optional "Trạng thái" column: empty or "Đủ điều kiện" => enabled, "Đã tạm khoá/khóa" => disabled', () => {
    const csv = [
      'HoTen,BoPhan,Trạng thái',
      'Nguyễn Tất Lành,Chất lượng 1,Đã tạm khoá',
      'Lê Văn Ước,Chất lượng 1,Đủ điều kiện',
      'Nhữ Văn Chúc,QC,',
      'Phạm Văn Cự,Chất lượng 1,  đã tạm khóa  ',
      'Đỗ Quỳnh Mai,Kế toán,   ',
    ].join('\n')

    const parsed = parseParticipantsCsv(csv)
    expect(parsed.participants).toHaveLength(5)
    expect(parsed.participants[0]?.enabled).toBe(false)
    expect(parsed.participants[1]?.enabled).toBe(true)
    expect(parsed.participants[2]?.enabled).toBe(true)
    expect(parsed.participants[3]?.enabled).toBe(false)
    expect(parsed.participants[4]?.enabled).toBe(true)
  })
})
