import { computed, ref } from 'vue'
import { defineStore, getActivePinia } from 'pinia'
import type {
  DrawRecord,
  DrawStatus,
  Participant,
  PrizeRound,
  StageTheme,
} from '~~/shared/types/draw'
import { DEFAULT_PRIZE_ROUNDS } from '~/constants/defaultPrizes'
import { defaultDurationSec } from '~/utils/autoDraw'
import {
  cryptoRandomInt,
  pickTop5Showdown,
  pickTwoStageWinnerWithPresets,
  pickWinners,
  pickWinnersWithPresets,
} from '~/utils/cryptoRandom'

export const MIN_SPIN_DURATION_MS = 1_000

function cloneDefaultRounds(): PrizeRound[] {
  return DEFAULT_PRIZE_ROUNDS.map(r => ({ ...r }))
}

export const useDrawStore = defineStore(
  'ancuong-yep-draw',
  () => {
    // Persisted core state
    const participants = ref<Participant[]>([])
    const duplicateWarnings = ref<string[]>([])
    const lastSyncedAt = ref<number | null>(null)
    const rounds = ref<PrizeRound[]>(cloneDefaultRounds())
    const currentRoundId = ref<string>(DEFAULT_PRIZE_ROUNDS[0]!.id)
    const history = ref<DrawRecord[]>([])
    const theme = ref<StageTheme>('crimson')
    const isMuted = ref<boolean>(false)
    const soundVolume = ref<number>(1.25)

    // Transient stage animation state (resets cleanly to IDLE on F5)
    const status = ref<DrawStatus>('IDLE')
    const activeCandidates = ref<Participant[]>([])
    const top5Finalists = ref<Participant[]>([])
    const top5EliminatedIds = ref<string[]>([])
    const lockedDepartment = ref<string | null>(null)
    const lockedDepartmentPeers = ref<Participant[]>([])
    const departmentsPool = ref<string[]>([])
    const spinStartedAt = ref<number>(0)
    const redrawingCardIndex = ref<number | null>(null)
    const isSphereFullView = ref<boolean>(false)
    const spotlightParticipantId = ref<string | null>(null)
    const lastError = ref<string | null>(null)

    const sortedRounds = computed(() =>
      [...rounds.value].sort((a, b) => a.order - b.order),
    )

    const currentRound = computed<PrizeRound>(() => {
      const found = rounds.value.find(r => r.id === currentRoundId.value)
      return found ?? sortedRounds.value[0] ?? cloneDefaultRounds()[0]!
    })

    const excludedParticipantIds = computed(() => {
      const set = new Set<string>()
      for (const rec of history.value) {
        set.add(rec.participant.id)
      }
      return set
    })

    // Public roster includes locked (enabled: false) staff for stage count & decoy reels; random picks strictly use eligibleParticipants.
    const publicParticipants = computed(() =>
      participants.value.filter(
        p => !excludedParticipantIds.value.has(p.id),
      ),
    )

    const eligibleParticipants = computed(() =>
      participants.value.filter(
        p => p.enabled && !excludedParticipantIds.value.has(p.id),
      ),
    )

    const publicDepartmentsPool = computed(() =>
      Array.from(new Set(publicParticipants.value.map(p => p.department))),
    )

    const publicLockedDepartmentPeers = computed(() => {
      if (!lockedDepartment.value) return []
      return publicParticipants.value.filter(p => p.department === lockedDepartment.value)
    })

    const wonCountByRound = computed(() => {
      const counts = new Map<string, number>()
      for (const rec of history.value) {
        if (rec.status === 'won') {
          counts.set(rec.roundId, (counts.get(rec.roundId) ?? 0) + 1)
        }
      }
      return counts
    })

    const wonInCurrentRound = computed(
      () => wonCountByRound.value.get(currentRound.value.id) ?? 0,
    )

    const remainingSlotsInRound = computed(() =>
      Math.max(0, currentRound.value.quantity - wonInCurrentRound.value),
    )

    const isRoundCompleted = computed(() => remainingSlotsInRound.value === 0)

    const totalPrizesCount = computed(() =>
      rounds.value.reduce((acc, r) => acc + r.quantity, 0),
    )

    const totalWonCount = computed(() =>
      history.value.filter(r => r.status === 'won').length,
    )

    const departmentsSummary = computed(() => {
      const map = new Map<
        string,
        { name: string; total: number; eligible: number; enabledCount: number }
      >()
      const excluded = excludedParticipantIds.value

      for (const p of participants.value) {
        const entry = map.get(p.department) ?? {
          name: p.department,
          total: 0,
          eligible: 0,
          enabledCount: 0,
        }
        entry.total++
        if (p.enabled) {
          entry.enabledCount++
          if (!excluded.has(p.id)) {
            entry.eligible++
          }
        }
        map.set(p.department, entry)
      }

      return Array.from(map.values()).map(d => ({
        name: d.name,
        total: d.total,
        eligible: d.eligible,
        enabled: d.enabledCount > 0,
      }))
    })

    function flushPersistSync() {
      const pinia = getActivePinia() as unknown as {
        _s?: Map<string, { $persist?: () => void }>
      } | null
      pinia?._s?.get('ancuong-yep-draw')?.$persist?.()
    }

    function clearTransientSpinState() {
      status.value = 'IDLE'
      activeCandidates.value = []
      top5Finalists.value = []
      top5EliminatedIds.value = []
      lockedDepartment.value = null
      lockedDepartmentPeers.value = []
      departmentsPool.value = []
      spinStartedAt.value = 0
      redrawingCardIndex.value = null
      lastError.value = null
    }

    function setParticipants(
      list: Participant[],
      warnings: string[] = [],
      syncedAt = Date.now(),
    ) {
      participants.value = list.map(p => ({ ...p }))
      duplicateWarnings.value = [...warnings]
      lastSyncedAt.value = syncedAt
      clearTransientSpinState()
      flushPersistSync()
    }

    function toggleDepartmentEligibility(department: string, enabled: boolean) {
      participants.value = participants.value.map(p =>
        p.department === department ? { ...p, enabled } : p,
      )
      flushPersistSync()
    }

    function toggleParticipantEligibility(participantId: string, enabled: boolean) {
      participants.value = participants.value.map(p =>
        p.id === participantId ? { ...p, enabled } : p,
      )
      flushPersistSync()
    }

    function selectRound(roundId: string): boolean {
      if (
        status.value !== 'IDLE'
        && status.value !== 'REVEALED'
      ) {
        return false
      }
      if (!rounds.value.some(r => r.id === roundId)) return false
      clearTransientSpinState()
      currentRoundId.value = roundId
      flushPersistSync()
      return true
    }

    function stepRound(direction: -1 | 1): boolean {
      if (status.value !== 'IDLE') return false
      const list = sortedRounds.value
      const idx = list.findIndex(r => r.id === currentRound.value.id)
      const next = list[idx + direction]
      if (!next) return false
      return selectRound(next.id)
    }

    function reservedIdsForOtherRounds(excludeRoundId: string): Set<string> {
      const reserved = new Set<string>()
      for (const r of rounds.value) {
        if (r.id === excludeRoundId) continue
        const wonCount = wonCountByRound.value.get(r.id) ?? 0
        if (wonCount >= r.quantity) continue
        for (const id of r.presetWinnerIds ?? []) {
          if (!excludedParticipantIds.value.has(id)) {
            reserved.add(id)
          }
        }
      }
      return reserved
    }

    function startSpin(nowMs = Date.now()): boolean {
      lastError.value = null
      if (status.value !== 'IDLE') return false

      const round = currentRound.value
      const slots = remainingSlotsInRound.value
      if (slots <= 0) {
        lastError.value = 'Hạng mục giải này đã trao đủ số lượng. Hãy chuyển sang lượt giải tiếp theo.'
        return false
      }

      const pool = eligibleParticipants.value
      const presetIds = round.presetWinnerIds ?? []
      const reserved = reservedIdsForOtherRounds(round.id)

      try {
        if (round.mode === 'batch') {
          activeCandidates.value = pickWinnersWithPresets(pool, slots, presetIds, reserved)
          top5Finalists.value = []
          top5EliminatedIds.value = []
          lockedDepartment.value = null
          lockedDepartmentPeers.value = []
          departmentsPool.value = []
        } else if (round.mode === 'single') {
          activeCandidates.value = pickWinnersWithPresets(pool, 1, presetIds, reserved)
          top5Finalists.value = []
          top5EliminatedIds.value = []
          lockedDepartment.value = null
          lockedDepartmentPeers.value = []
          departmentsPool.value = []
        } else if (round.mode === 'top5-finale') {
          const picked = pickTop5Showdown(pool, presetIds, reserved)
          activeCandidates.value = [picked.winner]
          top5Finalists.value = picked.finalists
          top5EliminatedIds.value = []
          lockedDepartment.value = null
          lockedDepartmentPeers.value = []
          departmentsPool.value = []
        } else {
          const picked = pickTwoStageWinnerWithPresets(pool, presetIds, reserved)
          activeCandidates.value = [picked.winner]
          top5Finalists.value = []
          top5EliminatedIds.value = []
          lockedDepartment.value = picked.department
          lockedDepartmentPeers.value = picked.departmentPeers
          departmentsPool.value = picked.departmentsPool
        }
      } catch (err) {
        lastError.value = err instanceof Error ? err.message : 'Không thể bắt đầu quay.'
        return false
      }

      spotlightParticipantId.value = null
      redrawingCardIndex.value = null
      spinStartedAt.value = nowMs
      status.value = 'SPINNING'
      flushPersistSync()
      return true
    }

    function requestStop(nowMs = Date.now()): boolean {
      if (nowMs - spinStartedAt.value < MIN_SPIN_DURATION_MS) {
        return false
      }
      if (status.value === 'SPINNING') {
        status.value = 'DECELERATING'
        return true
      }
      if (status.value === 'SPINNING_PERSON') {
        status.value = 'DECELERATING_PERSON'
        return true
      }
      return false
    }

    function completeDeceleration() {
      if (status.value === 'DECELERATING') {
        if (currentRound.value.mode === 'two-stage') {
          status.value = 'DEPT_LOCKED'
        } else if (currentRound.value.mode === 'top5-finale') {
          status.value = 'TOP5_READY'
        } else {
          redrawingCardIndex.value = null
          status.value = 'REVEALED'
        }
        flushPersistSync()
      } else if (status.value === 'DECELERATING_PERSON') {
        status.value = 'REVEALED'
        flushPersistSync()
      }
    }

    function startTop5Elimination(nowMs = Date.now()): boolean {
      if (status.value !== 'TOP5_READY') return false
      spinStartedAt.value = nowMs
      status.value = 'TOP5_ELIMINATING'
      flushPersistSync()
      return true
    }

    function completeTop5Elimination() {
      if (status.value !== 'TOP5_ELIMINATING') return
      status.value = 'REVEALED'
      flushPersistSync()
    }

    function advanceTwoStageToPersonSpin(nowMs = Date.now()): boolean {
      if (status.value !== 'DEPT_LOCKED') return false
      spinStartedAt.value = nowMs
      status.value = 'SPINNING_PERSON'
      flushPersistSync()
      return true
    }

    function handleSpaceAction(nowMs = Date.now()): DrawStatus {
      if (status.value === 'IDLE') {
        startSpin(nowMs)
      } else if (status.value === 'SPINNING' || status.value === 'SPINNING_PERSON') {
        requestStop(nowMs)
      } else if (status.value === 'DEPT_LOCKED') {
        advanceTwoStageToPersonSpin(nowMs)
      } else if (status.value === 'TOP5_READY') {
        startTop5Elimination(nowMs)
      }
      return status.value
    }

    function createRecord(
      participant: Participant,
      recordStatus: 'won' | 'absent',
      nowMs: number,
      seqOffset = 0,
    ): DrawRecord {
      const round = currentRound.value
      return {
        id: `rec-${nowMs + seqOffset}-${participant.id}`,
        roundId: round.id,
        tierLabel: round.tierLabel,
        prizeName: round.prizeName,
        participant: { ...participant },
        status: recordStatus,
        timestamp: nowMs + seqOffset,
      }
    }

    function confirmCurrentWinners(nowMs = Date.now()): DrawRecord[] {
      if (status.value !== 'REVEALED' || activeCandidates.value.length === 0) {
        return []
      }
      const created = activeCandidates.value.map((person, idx) =>
        createRecord(person, 'won', nowMs, idx),
      )
      history.value = [...history.value, ...created]
      clearTransientSpinState()
      flushPersistSync()
      return created
    }

    function rejectAndRedrawCurrent(nowMs = Date.now()): boolean {
      if (status.value !== 'REVEALED' || activeCandidates.value.length === 0) {
        return false
      }
      const absentRecords = activeCandidates.value.map((person, idx) =>
        createRecord(person, 'absent', nowMs, idx),
      )
      history.value = [...history.value, ...absentRecords]

      // Smart recovery for Top 5 Finale: pick next winner among remaining finalists still on stage
      if (currentRound.value.mode === 'top5-finale' && top5Finalists.value.length > 0) {
        const absentIds = new Set([
          ...top5EliminatedIds.value,
          ...activeCandidates.value.map(p => p.id),
        ])
        top5EliminatedIds.value = Array.from(absentIds)
        const remaining = top5Finalists.value.filter(
          p => !absentIds.has(p.id) && p.enabled && !excludedParticipantIds.value.has(p.id),
        )
        if (remaining.length > 0) {
          const nextWinner = remaining[cryptoRandomInt(remaining.length)]!
          activeCandidates.value = [nextWinner]
          spinStartedAt.value = nowMs
          status.value = 'TOP5_ELIMINATING'
          flushPersistSync()
          return true
        }
      }

      clearTransientSpinState()
      flushPersistSync()
      return startSpin(nowMs)
    }

    function rejectSingleBatchCard(cardIndex: number, nowMs = Date.now()): boolean {
      if (
        status.value !== 'REVEALED'
        || currentRound.value.mode !== 'batch'
        || cardIndex < 0
        || cardIndex >= activeCandidates.value.length
      ) {
        return false
      }

      const target = activeCandidates.value[cardIndex]!
      const activeSiblingIds = new Set(
        activeCandidates.value
          .filter((_, idx) => idx !== cardIndex)
          .map(p => p.id),
      )

      const candidatePool = eligibleParticipants.value.filter(
        p => p.id !== target.id && !activeSiblingIds.has(p.id),
      )

      if (candidatePool.length === 0) {
        lastError.value = 'Không còn ứng viên dự phòng nào để quay bù thẻ này.'
        return false
      }

      const reserved = reservedIdsForOtherRounds(currentRound.value.id)
      const nonReservedCandidates = candidatePool.filter(p => !reserved.has(p.id))
      const pickPool = nonReservedCandidates.length > 0 ? nonReservedCandidates : candidatePool
      const [replacement] = pickWinners(pickPool, 1)
      history.value = [...history.value, createRecord(target, 'absent', nowMs)]

      const nextActive = [...activeCandidates.value]
      nextActive[cardIndex] = replacement!
      activeCandidates.value = nextActive
      redrawingCardIndex.value = cardIndex
      spinStartedAt.value = nowMs
      status.value = 'SPINNING'
      lastError.value = null
      flushPersistSync()
      return true
    }

    function undoHistoryRecord(recordId: string): boolean {
      const beforeLen = history.value.length
      history.value = history.value.filter(r => r.id !== recordId)
      flushPersistSync()
      return history.value.length < beforeLen
    }

    function setTheme(nextTheme: StageTheme) {
      theme.value = nextTheme
      flushPersistSync()
    }

    function toggleMute() {
      isMuted.value = !isMuted.value
      flushPersistSync()
    }

    function setSphereFullView(val: boolean) {
      isSphereFullView.value = val
    }

    function toggleSphereFullView() {
      isSphereFullView.value = !isSphereFullView.value
    }

    function setSpotlightParticipant(participantId: string | null) {
      spotlightParticipantId.value = participantId
    }

    function toggleGrandPrizeTop5Mode(enabled: boolean) {
      const targetMode = enabled ? 'top5-finale' : 'two-stage'
      const lastOrder = sortedRounds.value[sortedRounds.value.length - 1]?.order ?? 9
      rounds.value = rounds.value.map(r =>
        r.id === 'round-9-nhat-washer' || r.order === lastOrder
          ? { ...r, mode: targetMode }
          : r,
      )
      flushPersistSync()
    }

    function setSoundVolume(nextVolume: number) {
      const clamped = Math.max(0, Math.min(1.5, Number(nextVolume) || 0))
      soundVolume.value = Math.round(clamped * 100) / 100
      flushPersistSync()
    }

    function updateRounds(nextRounds: PrizeRound[]) {
      rounds.value = nextRounds.map((r, idx) => {
        const qty = Math.max(1, Math.trunc(Number(r.quantity) || 1))
        const uniquePresets = Array.from(new Set(r.presetWinnerIds ?? [])).slice(0, qty)
        const sec = Math.trunc(Number(r.durationSec))
        return {
          ...r,
          order: idx + 1,
          quantity: qty,
          durationSec: sec > 0 ? Math.min(600, Math.max(10, sec)) : defaultDurationSec(r.mode),
          presetWinnerIds: uniquePresets,
        }
      })
      if (!rounds.value.some(r => r.id === currentRoundId.value) && rounds.value[0]) {
        currentRoundId.value = rounds.value[0].id
      }
      flushPersistSync()
    }

    function reconcileHydratedSpinState() {
      // Migrate legacy /images/prizes/prize-*.png paths and upgrade Round 9 if not yet won
      const defaultById = new Map(DEFAULT_PRIZE_ROUNDS.map(r => [r.id, r]))
      let migratedRounds = false
      rounds.value = rounds.value.map((r) => {
        let updated = r
        if (/^\/images\/prizes\/prize-\d+\.png$/i.test(r.imageUrl)) {
          migratedRounds = true
          const def = defaultById.get(r.id)
          updated = {
            ...updated,
            imageUrl: def ? def.imageUrl : r.imageUrl.replace(/\.png$/i, '.webp'),
          }
        }
        // Saved before auto-pilot existed: take the new defaults once (second prize leaves two-stage for single)
        if (typeof r.durationSec !== 'number') {
          migratedRounds = true
          const def = defaultById.get(r.id)
          const mode = def?.mode === 'single' && r.mode === 'two-stage' ? 'single' : updated.mode
          updated = { ...updated, mode, durationSec: def?.durationSec ?? defaultDurationSec(mode) }
        }
        return updated
      })
      if (migratedRounds) {
        flushPersistSync()
      }

      if (status.value === 'TOP5_ELIMINATING') {
        if (top5Finalists.value.length > 0 && activeCandidates.value.length > 0) {
          status.value = 'TOP5_READY'
          spinStartedAt.value = 0
        } else {
          clearTransientSpinState()
        }
      } else if (status.value === 'TOP5_READY' && top5Finalists.value.length === 0) {
        clearTransientSpinState()
      } else if (status.value === 'SPINNING_PERSON' || status.value === 'DECELERATING_PERSON') {
        if (lockedDepartment.value && activeCandidates.value.length > 0) {
          status.value = 'DEPT_LOCKED'
          spinStartedAt.value = 0
        } else {
          clearTransientSpinState()
        }
      } else if (status.value === 'SPINNING' || status.value === 'DECELERATING') {
        if (redrawingCardIndex.value !== null && activeCandidates.value.length > 0) {
          redrawingCardIndex.value = null
          status.value = 'REVEALED'
          spinStartedAt.value = 0
        } else {
          clearTransientSpinState()
        }
      } else if (
        (status.value === 'REVEALED' || status.value === 'DEPT_LOCKED')
        && activeCandidates.value.length === 0
      ) {
        clearTransientSpinState()
      }
    }

    function resetRoundsToDefault() {
      rounds.value = cloneDefaultRounds()
      currentRoundId.value = DEFAULT_PRIZE_ROUNDS[0]!.id
      clearTransientSpinState()
      flushPersistSync()
    }

    function resetDrawHistory() {
      history.value = []
      currentRoundId.value = sortedRounds.value[0]?.id ?? DEFAULT_PRIZE_ROUNDS[0]!.id
      clearTransientSpinState()
      flushPersistSync()
    }

    return {
      participants,
      duplicateWarnings,
      lastSyncedAt,
      rounds,
      sortedRounds,
      currentRoundId,
      currentRound,
      history,
      theme,
      isMuted,
      soundVolume,
      status,
      activeCandidates,
      top5Finalists,
      top5EliminatedIds,
      lockedDepartment,
      lockedDepartmentPeers,
      departmentsPool,
      spinStartedAt,
      redrawingCardIndex,
      isSphereFullView,
      spotlightParticipantId,
      lastError,
      excludedParticipantIds,
      publicParticipants,
      eligibleParticipants,
      publicDepartmentsPool,
      publicLockedDepartmentPeers,
      wonCountByRound,
      wonInCurrentRound,
      remainingSlotsInRound,
      isRoundCompleted,
      totalPrizesCount,
      totalWonCount,
      departmentsSummary,
      clearTransientSpinState,
      setParticipants,
      toggleDepartmentEligibility,
      toggleParticipantEligibility,
      selectRound,
      stepRound,
      startSpin,
      requestStop,
      completeDeceleration,
      startTop5Elimination,
      completeTop5Elimination,
      advanceTwoStageToPersonSpin,
      handleSpaceAction,
      confirmCurrentWinners,
      rejectAndRedrawCurrent,
      rejectSingleBatchCard,
      undoHistoryRecord,
      setTheme,
      toggleMute,
      setSphereFullView,
      toggleSphereFullView,
      setSpotlightParticipant,
      toggleGrandPrizeTop5Mode,
      setSoundVolume,
      updateRounds,
      reconcileHydratedSpinState,
      resetRoundsToDefault,
      resetDrawHistory,
    }
  },
  {
    persist: {
      pick: [
        'participants',
        'duplicateWarnings',
        'lastSyncedAt',
        'rounds',
        'currentRoundId',
        'history',
        'theme',
        'isMuted',
        'soundVolume',
        'status',
        'activeCandidates',
        'top5Finalists',
        'top5EliminatedIds',
        'lockedDepartment',
        'lockedDepartmentPeers',
        'departmentsPool',
        'redrawingCardIndex',
      ],
      afterHydrate: (ctx) => {
        const store = ctx.store as unknown as { reconcileHydratedSpinState?: () => void }
        store.reconcileHydratedSpinState?.()
      },
    },
  },
)
