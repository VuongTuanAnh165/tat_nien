import { describe, expect, it, vi } from 'vitest'
import { useSoundEngine } from '~/composables/useSoundEngine'

function installFakeWebAudio() {
  const startedSources: Array<{ stopped: boolean }> = []
  let masterGainValue = 1

  const fakeParam = {
    value: 1,
    setValueAtTime: vi.fn((v: number) => {
      fakeParam.value = v
    }),
    setTargetAtTime: vi.fn((v: number) => {
      fakeParam.value = v
    }),
    exponentialRampToValueAtTime: vi.fn(),
    cancelScheduledValues: vi.fn(),
  }

  const masterParam = {
    value: 1,
    setValueAtTime: vi.fn((v: number) => {
      masterGainValue = v
      masterParam.value = v
    }),
    setTargetAtTime: vi.fn((v: number) => {
      masterGainValue = v
      masterParam.value = v
    }),
  }

  let gainCount = 0
  const fakeCtx = {
    state: 'running',
    currentTime: 0,
    sampleRate: 44100,
    destination: {},
    resume: vi.fn().mockResolvedValue(undefined),
    createDynamicsCompressor: () => ({
      threshold: { setValueAtTime: vi.fn() },
      knee: { setValueAtTime: vi.fn() },
      ratio: { setValueAtTime: vi.fn() },
      attack: { setValueAtTime: vi.fn() },
      release: { setValueAtTime: vi.fn() },
      connect: vi.fn(),
    }),
    createConvolver: () => ({ buffer: null, connect: vi.fn() }),
    createGain: () => {
      gainCount++
      // 1st gain is masterGain, 2nd is reverb wet gain, subsequent are per-source gains
      return {
        gain: gainCount === 1 ? masterParam : { ...fakeParam },
        connect: vi.fn(),
      }
    },
    createBuffer: (_ch: number, len: number) => ({
      getChannelData: () => new Float32Array(len),
    }),
    createBufferSource: () => {
      const tracker = { stopped: false }
      startedSources.push(tracker)
      return {
        buffer: null,
        loop: false,
        context: { currentTime: 0 },
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(() => {
          tracker.stopped = true
        }),
      }
    },
    createBiquadFilter: () => ({
      type: 'bandpass',
      frequency: { value: 800, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
      Q: { value: 1 },
      connect: vi.fn(),
    }),
    createOscillator: () => ({
      type: 'sine',
      frequency: { value: 110, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
      connect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
    }),
    decodeAudioData: vi.fn().mockResolvedValue({ duration: 10 }),
  }

  vi.stubGlobal('AudioContext', function () {
    return fakeCtx
  })
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) =>
      Promise.resolve({
        ok: url.endsWith('.wav'),
        headers: { get: () => (url.endsWith('.wav') ? 'audio/wav' : 'text/html') },
        arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)),
      }),
    ),
  )

  return {
    startedSources,
    getMasterGain: () => masterGainValue,
  }
}

describe('useSoundEngine mute/unmute & spin-loop recovery', () => {
  it('syncs master gain immediately and resumes spin-loop.wav when unmuted mid-draw', async () => {
    const { getMasterGain } = installFakeWebAudio()
    let muted = false
    let volume = 1.0

    const sound = useSoundEngine(
      () => muted,
      () => volume,
    )

    // Unlock audio and wait for spin-loop.wav preload decode
    sound.unlockAudio()
    await new Promise(resolve => setTimeout(resolve, 10))

    // Start spinning
    sound.playSpinLoop()
    expect(getMasterGain()).toBe(1.0)

    // Mute mid-spin
    muted = true
    sound.stopAllSounds()
    sound.syncOutputGain()
    expect(getMasterGain()).toBe(0)

    // Unmute mid-spin -> must restore masterGain and resume spin-loop for active SPINNING status
    muted = false
    volume = 1.25
    sound.resumeForStatus('SPINNING')
    expect(getMasterGain()).toBe(1.25)

    // Also resumes ducked bed if unmuted during DECELERATING
    muted = true
    sound.stopAllSounds()
    muted = false
    expect(sound.resumeForStatus('TOP5_READY')).toBe(true)

    vi.unstubAllGlobals()
  })
})
