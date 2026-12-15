import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { autoSpinSec } from '~/utils/autoDraw'
import { useDrawStore } from '~/stores/useDrawStore'

describe('auto-pilot timing', () => {
  it('leaves room after the auto-stop for the reveal, never below a short spin', () => {
    expect(autoSpinSec('single', 60)).toBe(54)
    expect(autoSpinSec('single', 40)).toBe(34)
    expect(autoSpinSec('batch', 40, 4)).toBeCloseTo(30.55)
    expect(autoSpinSec('top5-finale', 90)).toBe(50)
    expect(autoSpinSec('two-stage', 60)).toBeCloseTo(22.75)
    expect(autoSpinSec('single', 1)).toBe(3)
  })

  beforeEach(() => setActivePinia(createPinia()))

  it('migrates rounds saved before durations existed: second prize becomes single, defaults filled', () => {
    const store = useDrawStore()
    store.rounds = store.rounds.map((r) => {
      const { durationSec: _drop, ...old } = r
      return { ...old, mode: r.id.includes('nhi') ? 'two-stage' : r.mode } as typeof r
    })
    store.reconcileHydratedSpinState()
    const byId = new Map(store.rounds.map(r => [r.id, r]))
    expect(byId.get('round-8-nhi-dispenser')).toMatchObject({ mode: 'single', durationSec: 60 })
    expect(byId.get('round-9-nhat-washer')).toMatchObject({ mode: 'top5-finale', durationSec: 90 })
    expect(byId.get('round-1-kk-glass')?.durationSec).toBe(40)

    // Once migrated, an admin choice of two-stage sticks
    store.updateRounds(store.rounds.map(r => r.id === 'round-8-nhi-dispenser' ? { ...r, mode: 'two-stage' } : r))
    store.reconcileHydratedSpinState()
    expect(store.rounds.find(r => r.id === 'round-8-nhi-dispenser')?.mode).toBe('two-stage')
  })
})
