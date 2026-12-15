import type { StageMode } from '~~/shared/types/draw'

// Auto-pilot: one press starts the draw, the stage stops and reveals by itself within the round's durationSec.
// shortcut: the tails below are stopwatch-free estimates of the animations after "stop" (±2s); time a real run and tune them if the total drifts.
const REVEAL_TAIL_SEC = 6 // coast ≤2s + 3.2s brake + glow + name rising into the title
const TOP5_TAIL_SEC = 40 // pick 5 (~11s) + ready hold + 4 sweeps with gaps + crown
export const DEPT_HOLD_MS = 2_500
export const TOP5_READY_HOLD_MS = 2_000
export const TOP5_ELIMINATION_GAP_MS = 3_500
const MIN_SPIN_SEC = 3

export function defaultDurationSec(mode: StageMode): number {
  if (mode === 'top5-finale') return 90
  if (mode === 'two-stage') return 60
  return 40
}

/** Seconds the sphere spins before the stage stops it by itself. `names` = names plucked in this spin (batch). */
export function autoSpinSec(mode: StageMode, durationSec: number, names = 1): number {
  let spin: number
  if (mode === 'batch') spin = durationSec - (3.65 + 1.45 * names)
  else if (mode === 'top5-finale') spin = durationSec - TOP5_TAIL_SEC
  // Two equal halves (department, then person) around the hold on the locked department
  else if (mode === 'two-stage') spin = (durationSec - DEPT_HOLD_MS / 1000) / 2 - REVEAL_TAIL_SEC
  else spin = durationSec - REVEAL_TAIL_SEC
  return Math.max(MIN_SPIN_SEC, spin)
}
