export interface Participant {
  id: string
  fullName: string
  department: string
  enabled: boolean
}

export type StageMode = 'batch' | 'single' | 'two-stage' | 'top5-finale'

export type StageTheme = 'crimson' | 'sapphire'

export type DrawStatus =
  | 'IDLE'
  | 'SPINNING'
  | 'DECELERATING'
  | 'DEPT_LOCKED'
  | 'SPINNING_PERSON'
  | 'DECELERATING_PERSON'
  | 'TOP5_READY'
  | 'TOP5_ELIMINATING'
  | 'REVEALED'

export interface PrizeRound {
  id: string
  order: number
  tierLabel: string
  prizeName: string
  quantity: number
  unitValue: number
  imageUrl: string
  mode: StageMode
  /** Press-to-reveal time of one draw on the stage (auto-stop) */
  durationSec: number
  presetWinnerIds?: string[]
}

export interface DrawRecord {
  id: string
  roundId: string
  tierLabel: string
  prizeName: string
  participant: Participant
  status: 'won' | 'absent'
  timestamp: number
}

export type RemoteCommand =
  | { type: 'SPACE' }
  | { type: 'CONFIRM' }
  | { type: 'REJECT_ALL_OR_CURRENT' }
  | { type: 'REJECT_CARD'; cardIndex: number }
  | { type: 'SELECT_ROUND'; roundId: string }
  | { type: 'SET_THEME'; theme: StageTheme }
  | { type: 'TOGGLE_MUTE' }
  | { type: 'SET_VOLUME'; volume: number }
  | { type: 'TEST_SOUND' }
  | { type: 'REQUEST_SNAPSHOT' }
  | { type: 'RESET_STAGE' }
  | { type: 'TOGGLE_FULL_SPHERE' }
  | { type: 'SPOTLIGHT_PARTICIPANT'; participantId: string | null }
  | { type: 'TOGGLE_TOP5_FINALE'; enabled: boolean }
