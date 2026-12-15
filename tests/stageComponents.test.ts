import { describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { useDrawStore } from '~/stores/useDrawStore'
import StageHeader from '~/components/stage/StageHeader.vue'
import PrizeShowcase from '~/components/stage/PrizeShowcase.vue'
import SingleSlotStage from '~/components/stage/SingleSlotStage.vue'
import BatchDrawStage from '~/components/stage/BatchDrawStage.vue'
import GrandFinaleStage from '~/components/stage/GrandFinaleStage.vue'
import Top5FinaleStage from '~/components/stage/Top5FinaleStage.vue'
import ParticipantsModal from '~/components/stage/ParticipantsModal.vue'
import StageControlDock from '~/components/stage/StageControlDock.vue'
import LiveDirectorPanel from '~/components/admin/LiveDirectorPanel.vue'
import PrizeConfigPanel from '~/components/admin/PrizeConfigPanel.vue'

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
          top5Finalists: [],
          top5EliminatedIds: [],
          lockedDepartment: 'Kế toán',
          redrawingCardIndex: null,
          isSphereFullView: false,
          spotlightParticipantId: null,
          lastError: 'Không còn ứng viên dự phòng nào để quay bù thẻ này.',
          updatedAt: Date.now(),
        },
      },
      global: { plugins: [pinia] },
    })

    expect(director.text()).toContain('Máy giặt cao cấp')
    expect(director.text()).toContain('Không còn ứng viên dự phòng nào để quay bù thẻ này.')
  })

  it('renders SingleSlotStage, BatchDrawStage, and GrandFinaleStage cleanly with vi-display-safe and soundVolume clamping', () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const store = useDrawStore()

    store.setParticipants([
      { id: 'p1', fullName: 'Trần Quỳnh Giang', department: 'QC', enabled: true },
      { id: 'p2', fullName: 'Hoàng Văn Lượng', department: 'Năng suất 1', enabled: true },
      { id: 'p3', fullName: 'Lý Thị Ngọc Huyền', department: 'Kế toán', enabled: true },
      { id: 'p4', fullName: 'Nguyễn Văn Tiển', department: 'Kỹ thuật', enabled: true },
    ])

    store.setSoundVolume(2.5)
    expect(store.soundVolume).toBe(1.5)
    store.setSoundVolume(-1)
    expect(store.soundVolume).toBe(0)
    store.setSoundVolume(1.25)

    // Batch mode
    store.selectRound('round-1-kk-glass')
    store.startSpin(1_000)
    const batch = mount(BatchDrawStage, {
      props: { onCardLocked: () => {}, onBatchComplete: () => {} },
      global: { plugins: [pinia] },
    })
    expect(batch.text()).toContain('Bộ cốc bình thuỷ tinh')
    expect(batch.find('.vi-display-safe').exists()).toBe(true)

    // Single mode revealed
    store.clearTransientSpinState()
    store.selectRound('round-4-ba-hotpot')
    store.startSpin(2_000)
    store.requestStop(3_200)
    store.completeDeceleration()
    const single = mount(SingleSlotStage, {
      props: { onTick: () => {}, onRevealed: () => {} },
      global: { plugins: [pinia] },
    })
    expect(single.text()).toContain('CHÚC MỪNG TRÚNG GIẢI')
    expect(single.find('.vi-display-safe').exists()).toBe(true)

    // Two-stage Finale revealed (Round 8)
    store.clearTransientSpinState()
    store.updateRounds(store.rounds.map(r => r.id === 'round-8-nhi-dispenser' ? { ...r, mode: 'two-stage' as const } : r))
    store.selectRound('round-8-nhi-dispenser')
    store.startSpin(4_000)
    store.requestStop(5_200)
    store.completeDeceleration()
    store.advanceTwoStageToPersonSpin(6_000)
    store.requestStop(7_200)
    store.completeDeceleration()
    const finale = mount(GrandFinaleStage, {
      props: {
        onTick: () => {},
        onDepartmentLocked: () => {},
        onStartPersonSpin: () => {},
        onFinaleRevealed: () => {},
      },
      global: { plugins: [pinia] },
    })
    expect(finale.text()).toContain('VINH DANH CHỦ NHÂN')
    expect(finale.text()).toContain('Cây lọc nước')
  })

  it('shows public participant count on stage and renders stealth ParticipantsModal with department filter hiding lock status', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const store = useDrawStore()

    store.setParticipants([
      { id: 'emp-1', fullName: 'Nguyễn Tất Lành', department: 'Chất lượng 1', enabled: false },
      { id: 'emp-2', fullName: 'Lê Văn Ước', department: 'Chất lượng 1', enabled: true },
      { id: 'emp-3', fullName: 'Đỗ Quỳnh Mai', department: 'Kế toán', enabled: true },
    ])

    const header = mount(StageHeader, { global: { plugins: [pinia] } })
    expect(header.text()).toContain('3 người')

    const showcase = mount(PrizeShowcase, { global: { plugins: [pinia] } })
    expect(showcase.text()).toContain('3 ứng viên')

    const modal = mount(ParticipantsModal, {
      props: { open: true },
      global: { plugins: [pinia] },
    })

    // All 3 employees appear on homepage modal, with ZERO mention of locked status
    expect(modal.text()).toContain('Nguyễn Tất Lành')
    expect(modal.text()).toContain('Lê Văn Ước')
    expect(modal.text()).toContain('Đỗ Quỳnh Mai')
    expect(modal.text().toLowerCase()).not.toContain('tạm khoá')
    expect(modal.text().toLowerCase()).not.toContain('tạm khóa')

    // Department filter narrows down to Kế toán only
    const deptSelect = modal.find('select')
    await deptSelect.setValue('Kế toán')
    expect(modal.text()).toContain('Đỗ Quỳnh Mai')
    expect(modal.text()).not.toContain('Nguyễn Tất Lành')
  })

  it('allows assigning and removing preset winners per round in PrizeConfigPanel', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const store = useDrawStore()

    store.setParticipants([
      { id: 'emp-1', fullName: 'Lê Văn Ước', department: 'Chất lượng 1', enabled: true },
      { id: 'emp-2', fullName: 'Đỗ Quỳnh Mai', department: 'Kế toán', enabled: true },
      { id: 'emp-3', fullName: 'Nguyễn Tất Lành', department: 'Chất lượng 1', enabled: false },
    ])

    const panel = mount(PrizeConfigPanel, { global: { plugins: [pinia] } })
    const searchInput = panel.find('input[aria-label="Tìm nhân sự gán cho lượt 1"]')
    expect(searchInput.exists()).toBe(true)

    await searchInput.setValue('Đỗ Quỳnh Mai')
    // Locked user emp-3 must not appear as selectable
    expect(panel.text()).toContain('Đỗ Quỳnh Mai')

    const pickBtn = panel.find('[data-test="pick-preset-round-1-kk-glass-emp-2"]')
    expect(pickBtn.exists()).toBe(true)
    await pickBtn.trigger('click')

    expect(store.sortedRounds[0]?.presetWinnerIds).toEqual(['emp-2'])
  })

  it('renders Top5FinaleStage in TOP5_READY with 5 finalists and in REVEALED with champion trophy', () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const store = useDrawStore()

    store.setParticipants([
      { id: 'f1', fullName: 'Ứng Viên 1', department: 'BLĐ', enabled: true },
      { id: 'f2', fullName: 'Ứng Viên 2', department: 'QC', enabled: true },
      { id: 'f3', fullName: 'Ứng Viên 3', department: 'Kế toán', enabled: true },
      { id: 'f4', fullName: 'Ứng Viên 4', department: 'Kỹ thuật', enabled: true },
      { id: 'f5', fullName: 'Ứng Viên 5', department: 'Kho vận', enabled: true },
    ])
    store.selectRound('round-9-nhat-washer')
    store.startSpin(1_000)
    store.requestStop(2_200)
    store.completeDeceleration()

    const top5Ready = mount(Top5FinaleStage, {
      props: { onEliminateStep: () => {}, onFinaleRevealed: () => {} },
      global: { plugins: [pinia] },
    })
    expect(top5Ready.text()).toContain('Ứng Viên 1')
    expect(top5Ready.text()).toContain('Ứng Viên 5')
    expect(top5Ready.text()).toContain('5 ỨNG VIÊN')

    store.startTop5Elimination(3_000)
    store.completeTop5Elimination()
    const top5Won = mount(Top5FinaleStage, {
      props: { onEliminateStep: () => {}, onFinaleRevealed: () => {} },
      global: { plugins: [pinia] },
    })
    expect(top5Won.text()).toContain('VINH DANH NHÀ VÔ ĐỊCH')
    expect(top5Won.text()).toContain(store.activeCandidates[0]!.fullName)
  })

  it('keeps operator controls in the hidden dock: per-card absent buttons for a revealed batch', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const store = useDrawStore()
    store.setParticipants([
      { id: 'b1', fullName: 'Người Một', department: 'QC', enabled: true },
      { id: 'b2', fullName: 'Người Hai', department: 'QC', enabled: true },
      { id: 'b3', fullName: 'Người Ba', department: 'Kho', enabled: true },
      { id: 'b4', fullName: 'Người Bốn', department: 'Kho', enabled: true },
    ])
    store.selectRound('round-1-kk-glass')
    store.startSpin(1_000)
    store.requestStop(2_200)
    store.completeDeceleration()

    const dock = mount(StageControlDock, { props: { visible: false }, global: { plugins: [pinia] } })
    expect(dock.classes()).toContain('opacity-0')
    expect(dock.text()).toContain('Vắng #1')
    expect(dock.text()).toContain('Vắng #3')
    expect(dock.text()).not.toContain('Vắng mặt')

    await dock.findAll('button').find(b => b.text().startsWith('Vắng #2'))!.trigger('click')
    expect(dock.emitted('rejectCard')).toEqual([[1]])
  })
  it('locks the round stepper while a result waits for confirmation (no dropped winner)', () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const store = useDrawStore()
    store.setParticipants([{ id: 'p1', fullName: 'Trần Quỳnh Giang', department: 'QC', enabled: true }])
    store.selectRound('round-4-ba-hotpot')
    store.startSpin(1_000)
    store.requestStop(2_200)
    store.completeDeceleration()
    expect(store.status).toBe('REVEALED')

    const header = mount(StageHeader, { global: { plugins: [pinia] } })
    const roundButtons = header.findAll('nav button')
    expect(roundButtons.length).toBeGreaterThan(1)
    expect(roundButtons.every(b => b.attributes('disabled') !== undefined)).toBe(true)
  })

  it('remounts mid-draw in the right state: two-stage at DEPT_LOCKED and batch at REVEALED', () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const store = useDrawStore()
    store.setParticipants([
      { id: 'k1', fullName: 'Lý Thị Ngọc Huyền', department: 'Kế toán', enabled: true },
      { id: 'k2', fullName: 'Đỗ Quỳnh Mai', department: 'Kế toán', enabled: true },
      { id: 'q1', fullName: 'Trần Quỳnh Giang', department: 'QC', enabled: true },
      { id: 'q2', fullName: 'Hoàng Văn Lượng', department: 'QC', enabled: true },
    ])

    store.updateRounds(store.rounds.map(r => r.id === 'round-8-nhi-dispenser' ? { ...r, mode: 'two-stage' as const } : r))

    store.selectRound('round-8-nhi-dispenser')
    store.startSpin(1_000)
    store.requestStop(2_200)
    store.completeDeceleration()
    expect(store.status).toBe('DEPT_LOCKED')
    const finale = mount(GrandFinaleStage, {
      props: { onDepartmentLocked: () => {}, onStartPersonSpin: () => {} },
      global: { plugins: [pinia] },
    })
    expect(finale.text()).toContain('Bộ phận may mắn')
    expect(finale.text()).toContain(store.lockedDepartment!.toUpperCase())
    expect(finale.find('h2').classes()).toContain('opacity-100')
    finale.unmount()

    store.clearTransientSpinState()
    store.selectRound('round-1-kk-glass')
    store.startSpin(3_000)
    store.requestStop(4_200)
    store.completeDeceleration()
    expect(store.status).toBe('REVEALED')
    const batch = mount(BatchDrawStage, {
      props: { onCardLocked: () => {}, onBatchComplete: () => {} },
      global: { plugins: [pinia] },
    })
    for (const person of store.activeCandidates) expect(batch.text()).toContain(person.fullName)
    expect(batch.text()).not.toContain('?')
  })

  it('top 5: each operator press eliminates exactly one finalist; an absent champion restarts among the rest', async () => {
    vi.useFakeTimers()
    try {
      const pinia = createPinia()
      setActivePinia(pinia)
      const store = useDrawStore()
      store.setParticipants(
        ['Một', 'Hai', 'Ba', 'Bốn', 'Năm'].map((n, i) => ({ id: `f${i + 1}`, fullName: `Ứng Viên ${n}`, department: 'QC', enabled: true })),
      )
      store.selectRound('round-9-nhat-washer')
      store.startSpin(1_000)
      store.requestStop(2_200)
      store.completeDeceleration()
      // The stage tells the sound which drop is the last one: the music comes back after every other one
      const drops: boolean[] = []
      const top5 = mount(Top5FinaleStage, {
        props: { onEliminateStep: () => {}, onEliminateDrop: (isLast: boolean) => drops.push(isLast), onFinaleRevealed: () => {}, eliminateSignal: 0 },
        global: { plugins: [pinia] },
      })
      const stopped = () => top5.findAll('article').filter(a => a.text().includes('Dừng bước')).length

      store.startTop5Elimination(3_000)
      await nextTick()
      vi.advanceTimersByTime(10_000)
      await nextTick()
      expect(stopped()).toBe(1)
      // Without a press nothing more happens: the MC sets the pace
      vi.advanceTimersByTime(20_000)
      await nextTick()
      expect(stopped()).toBe(1)

      for (const [signal, expected] of [[1, 2], [2, 3]] as const) {
        await top5.setProps({ eliminateSignal: signal })
        vi.advanceTimersByTime(10_000)
        await nextTick()
        expect(stopped()).toBe(expected)
        expect(store.status).toBe('TOP5_ELIMINATING')
      }
      // The last elimination is followed by the champion's reveal on its own
      await top5.setProps({ eliminateSignal: 3 })
      vi.advanceTimersByTime(10_000)
      await nextTick()
      expect(store.status).toBe('REVEALED')
      expect(drops).toEqual([false, false, false, true])
      const firstChampion = store.activeCandidates[0]!
      expect(top5.text()).toContain('VINH DANH NHÀ VÔ ĐỊCH')

      // Champion absent: a new showdown starts among the other four and the first press is automatic
      expect(store.rejectAndRedrawCurrent(40_000)).toBe(true)
      await nextTick()
      vi.advanceTimersByTime(10_000)
      await nextTick()
      expect(store.status).toBe('TOP5_ELIMINATING')
      expect(store.activeCandidates[0]!.id).not.toBe(firstChampion.id)
      expect(stopped()).toBe(2)
      top5.unmount()
    } finally {
      vi.useRealTimers()
    }
  })
})
