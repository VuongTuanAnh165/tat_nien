import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { useDrawStore } from '~/stores/useDrawStore'
import StageHeader from '~/components/stage/StageHeader.vue'
import PrizeShowcase from '~/components/stage/PrizeShowcase.vue'
import LiveDirectorPanel from '~/components/admin/LiveDirectorPanel.vue'

describe('Stage LED presentation components', () => {
  it('renders An Cuong branding, active prize round, and escapes HTML payloads safely', () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const store = useDrawStore()

    store.setParticipants([
      {
        id: 'emp-xss',
        fullName: '<img src=x onerror=alert(1)>Nguyễn Văn An',
        department: '<b>Phòng Kỹ thuật</b>',
        enabled: true,
      },
    ])

    const header = mount(StageHeader, { global: { plugins: [pinia] } })
    expect(header.text()).toContain('AN CƯỜNG')
    expect(header.find('img[src="/logo.webp"]').exists()).toBe(true)

    const showcase = mount(PrizeShowcase, { global: { plugins: [pinia] } })
    expect(showcase.text()).toContain('Bộ cốc bình thuỷ tinh')
    expect(showcase.text()).toContain('1 ứng viên')
    // Ensure no raw unescaped script/img injection exists
    expect(showcase.find('img[onerror]').exists()).toBe(false)
  })

  it('renders remote snapshot round and lastError alert inside LiveDirectorPanel', () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    useDrawStore()

    const director = mount(LiveDirectorPanel, {
      props: {
        snapshot: {
          status: 'REVEALED',
          currentRoundId: 'round-9-nhat-washer',
          activeCandidates: [
            { id: 'emp-1', fullName: 'Đỗ Quỳnh Mai', department: 'Kế toán', enabled: true },
          ],
          lockedDepartment: 'Kế toán',
          redrawingCardIndex: null,
          lastError: 'Không còn ứng viên dự phòng nào để quay bù thẻ này.',
          updatedAt: Date.now(),
        },
      },
      global: { plugins: [pinia] },
    })

    expect(director.text()).toContain('Máy giặt cao cấp')
    expect(director.text()).toContain('Không còn ứng viên dự phòng nào để quay bù thẻ này.')
  })
})
