import { onBeforeUnmount, onMounted, ref } from 'vue'
import type { DrawStatus, Participant, RemoteCommand } from '~~/shared/types/draw'

export interface StageLiveSnapshot {
  status: DrawStatus
  currentRoundId: string
  activeCandidates: Participant[]
  top5Finalists: Participant[]
  top5EliminatedIds: string[]
  lockedDepartment: string | null
  redrawingCardIndex: number | null
  isSphereFullView: boolean
  spotlightParticipantId: string | null
  lastError: string | null
  updatedAt: number
}

type ChannelPacket =
  | { kind: 'COMMAND'; command: RemoteCommand }
  | { kind: 'STORE_MUTATED' }
  | { kind: 'STAGE_SNAPSHOT'; snapshot: StageLiveSnapshot }

const CHANNEL_NAME = 'ancuong-yep-stage-channel'

export function useStageChannel(options?: {
  onCommand?: (cmd: RemoteCommand) => void
  onStoreMutated?: () => void
  onStageSnapshot?: (snapshot: StageLiveSnapshot) => void
}) {
  const remoteSnapshot = ref<StageLiveSnapshot | null>(null)
  let channel: BroadcastChannel | null = null

  function postPacket(packet: ChannelPacket) {
    if (!channel) return
    try {
      channel.postMessage(JSON.parse(JSON.stringify(packet)))
    } catch {
      // Ignore structured clone failures if channel is closing
    }
  }

  function sendCommand(command: RemoteCommand) {
    postPacket({ kind: 'COMMAND', command })
  }

  function notifyStoreMutated() {
    postPacket({ kind: 'STORE_MUTATED' })
  }

  function broadcastStageSnapshot(snapshot: StageLiveSnapshot) {
    postPacket({ kind: 'STAGE_SNAPSHOT', snapshot })
  }

  onMounted(() => {
    if (typeof globalThis.BroadcastChannel === 'undefined') return
    channel = new BroadcastChannel(CHANNEL_NAME)
    channel.onmessage = (ev: MessageEvent<ChannelPacket>) => {
      const data = ev.data
      if (!data || typeof data !== 'object') return

      if (data.kind === 'COMMAND') {
        options?.onCommand?.(data.command)
      } else if (data.kind === 'STORE_MUTATED') {
        options?.onStoreMutated?.()
      } else if (data.kind === 'STAGE_SNAPSHOT') {
        remoteSnapshot.value = data.snapshot
        options?.onStageSnapshot?.(data.snapshot)
      }
    }
  })

  onBeforeUnmount(() => {
    channel?.close()
    channel = null
  })

  return {
    remoteSnapshot,
    sendCommand,
    notifyStoreMutated,
    broadcastStageSnapshot,
  }
}
