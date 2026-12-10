import { describe, expect, it } from 'vitest'
import type { DrawRecord } from '~~/shared/types/draw'
import { buildHistoryCsvWithBom } from '~/utils/exportHistoryCsv'

describe('buildHistoryCsvWithBom', () => {
  it('prepends UTF-8 BOM for Excel Vietnamese support and neutralizes CSV formula injection', () => {
    const records: DrawRecord[] = [
      {
        id: 'rec-1',
        roundId: 'round-9',
        tierLabel: 'GIẢI NHẤT ĐẶC BIỆT',
        prizeName: 'Máy giặt cao cấp',
        participant: {
          id: 'emp-1',
          fullName: '=CMD|\' /C calc\'!A0',
          department: 'Phòng Kinh doanh, Nhóm 1',
          enabled: true,
        },
        status: 'won',
        timestamp: Date.UTC(2026, 11, 20, 13, 30, 0),
      },
    ]

    const csv = buildHistoryCsvWithBom(records)
    expect(csv.startsWith('\uFEFF')).toBe(true)
    expect(csv).toContain('STT,Hạng giải,Phần quà,Họ và tên,Bộ phận,Trạng thái,Thời gian')
    // Formula injection leading '=' must be neutralized with leading apostrophe inside quotes
    expect(csv).toContain('"\'=CMD|\' /C calc\'!A0"')
    expect(csv).toContain('"Phòng Kinh doanh, Nhóm 1"')
    expect(csv).toContain('Đã nhận giải')
  })
})
