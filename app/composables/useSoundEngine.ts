import { onBeforeUnmount } from 'vue'

type SoundKey = 'spin-loop' | 'drumroll' | 'win-fanfare'

export function useSoundEngine(
  isMutedGetter: () => boolean = () => false,
  volumeGetter: () => number = () => 1.25,
) {
  let ctx: AudioContext | null = null
  let compressor: DynamicsCompressorNode | null = null
  let masterGain: GainNode | null = null
  let spinLoopTimer: ReturnType<typeof setInterval> | null = null
  let drumrollTimer: ReturnType<typeof setInterval> | null = null
  let spinStep = 0
  const customBuffers = new Map<SoundKey, AudioBuffer>()
  const activeCustomSources = new Map<SoundKey, AudioBufferSourceNode>()
  let customPreloaded = false

  function getResolvedVolume(): number {
    if (isMutedGetter()) return 0
    return Math.max(0, Math.min(1.5, volumeGetter()))
  }

  function ensureAudioGraph(): { audioCtx: AudioContext; outputNode: AudioNode } | null {
    if (typeof window === 'undefined') return null
    if (!ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      if (!AudioCtx) return null
      ctx = new AudioCtx()

      // Broadcast limiter/compressor prevents clipping while keeping stage audio loud & punchy
      compressor = ctx.createDynamicsCompressor()
      compressor.threshold.setValueAtTime(-14, ctx.currentTime)
      compressor.knee.setValueAtTime(18, ctx.currentTime)
      compressor.ratio.setValueAtTime(6, ctx.currentTime)
      compressor.attack.setValueAtTime(0.003, ctx.currentTime)
      compressor.release.setValueAtTime(0.18, ctx.currentTime)

      masterGain = ctx.createGain()
      masterGain.gain.setValueAtTime(getResolvedVolume(), ctx.currentTime)

      compressor.connect(masterGain)
      masterGain.connect(ctx.destination)
    }

    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {})
    }
    if (masterGain) {
      masterGain.gain.setTargetAtTime(getResolvedVolume(), ctx.currentTime, 0.02)
    }
    if (!customPreloaded) {
      customPreloaded = true
      preloadOptionalMp3s(ctx)
    }
    return { audioCtx: ctx, outputNode: compressor ?? ctx.destination }
  }

  function preloadOptionalMp3s(audioCtx: AudioContext) {
    const candidates: Array<[SoundKey, string]> = [
      ['spin-loop', '/sounds/spin-loop.mp3'],
      ['drumroll', '/sounds/drumroll.mp3'],
      ['win-fanfare', '/sounds/win-fanfare.mp3'],
    ]
    for (const [key, url] of candidates) {
      fetch(url, { method: 'GET' })
        .then(res => (res.ok && res.headers.get('content-type')?.includes('audio') ? res.arrayBuffer() : null))
        .then(buf => (buf ? audioCtx.decodeAudioData(buf) : null))
        .then((decoded) => {
          if (decoded) customBuffers.set(key, decoded)
        })
        .catch(() => {
          // Optional override absent -> synthesized sound plays seamlessly
        })
    }
  }

  function playCustomBuffer(key: SoundKey, loop = false): boolean {
    if (isMutedGetter()) return false
    const graph = ensureAudioGraph()
    const buf = customBuffers.get(key)
    if (!graph || !buf) return false

    stopCustomBuffer(key)
    const src = graph.audioCtx.createBufferSource()
    const gain = graph.audioCtx.createGain()
    src.buffer = buf
    src.loop = loop
    gain.gain.value = 0.9
    src.connect(gain)
    gain.connect(graph.outputNode)
    src.start()
    activeCustomSources.set(key, src)
    return true
  }

  function stopCustomBuffer(key: SoundKey) {
    const existing = activeCustomSources.get(key)
    if (existing) {
      try {
        existing.stop()
      } catch {}
      activeCustomSources.delete(key)
    }
  }

  function unlockAudio() {
    ensureAudioGraph()
  }

  function playTone(
    freq: number,
    durationSec: number,
    type: OscillatorType = 'triangle',
    volume = 0.36,
    delaySec = 0,
    endFreq?: number,
  ) {
    if (isMutedGetter()) return
    const graph = ensureAudioGraph()
    if (!graph) return

    const { audioCtx, outputNode } = graph
    const start = audioCtx.currentTime + delaySec
    const osc = audioCtx.createOscillator()
    const gain = audioCtx.createGain()

    osc.type = type
    osc.frequency.setValueAtTime(freq, start)
    if (endFreq && endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), start + durationSec)
    }

    gain.gain.setValueAtTime(0.0001, start)
    gain.gain.exponentialRampToValueAtTime(Math.max(0.001, volume), start + 0.01)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + durationSec)

    osc.connect(gain)
    gain.connect(outputNode)
    osc.start(start)
    osc.stop(start + durationSec + 0.025)
  }

  function playNoiseBurst(
    durationSec: number,
    filterType: BiquadFilterType,
    filterFreq: number,
    volume: number,
    delaySec = 0,
  ) {
    if (isMutedGetter()) return
    const graph = ensureAudioGraph()
    if (!graph) return

    const { audioCtx, outputNode } = graph
    const start = audioCtx.currentTime + delaySec
    const bufferSize = Math.max(128, Math.floor(audioCtx.sampleRate * durationSec))
    const noiseBuffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate)
    const output = noiseBuffer.getChannelData(0)
    for (let i = 0; i < bufferSize; i++) {
      output[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufferSize, 1.4)
    }

    const src = audioCtx.createBufferSource()
    src.buffer = noiseBuffer

    const filter = audioCtx.createBiquadFilter()
    filter.type = filterType
    filter.frequency.setValueAtTime(filterFreq, start)

    const gain = audioCtx.createGain()
    gain.gain.setValueAtTime(Math.max(0.001, volume), start)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + durationSec)

    src.connect(filter)
    filter.connect(gain)
    gain.connect(outputNode)
    src.start(start)
  }

  function playTick(velocityRatio = 0.6) {
    if (isMutedGetter()) return
    const clamped = Math.max(0, Math.min(1, velocityRatio))
    // Crisp game-show peg click + pitched body; final slow clicks hit slightly heavier
    const isSlowFinal = clamped < 0.35
    const bodyFreq = isSlowFinal ? 460 + clamped * 320 : 620 + clamped * 460
    playNoiseBurst(0.016, 'bandpass', 2200 + clamped * 900, isSlowFinal ? 0.42 : 0.28)
    playTone(bodyFreq, isSlowFinal ? 0.065 : 0.042, 'triangle', isSlowFinal ? 0.42 : 0.3)
  }

  function playSpinLoop() {
    stopSpinLoop()
    if (isMutedGetter()) return
    if (playCustomBuffer('spin-loop', true)) return

    const pattern = [196, 246.94, 293.66, 392, 493.88, 392, 293.66, 246.94]
    spinStep = 0
    spinLoopTimer = setInterval(() => {
      if (isMutedGetter()) return
      const note = pattern[spinStep % pattern.length]!
      playTone(note, 0.105, 'triangle', 0.24)
      if (spinStep % 2 === 0) {
        playTone(note * 0.5, 0.09, 'sine', 0.22)
      }
      if (spinStep % 4 === 0) {
        playNoiseBurst(0.025, 'highpass', 3200, 0.14)
      }
      spinStep++
    }, 105)
  }

  function stopSpinLoop() {
    stopCustomBuffer('spin-loop')
    if (spinLoopTimer) {
      clearInterval(spinLoopTimer)
      spinLoopTimer = null
    }
  }

  function playCardLock(index = 0) {
    if (isMutedGetter()) return
    const chimeNotes = [523.25, 659.25, 783.99, 1046.5]
    const note = chimeNotes[index % chimeNotes.length]!
    // Sub-bass impact drop + bright crystal lock chime
    playTone(125, 0.22, 'sine', 0.58, 0, 58)
    playNoiseBurst(0.03, 'bandpass', 1800, 0.28)
    playTone(note, 0.44, 'triangle', 0.42, 0.015)
    playTone(note * 1.5, 0.36, 'sine', 0.25, 0.03)
  }

  function playDepartmentLock() {
    if (isMutedGetter()) return
    // Stadium brass impact + sub-bass boom (C3 - G3 - C4 - E4 - G4 - C5)
    playTone(98, 0.45, 'sine', 0.58, 0, 55)
    playTone(130.81, 0.85, 'sawtooth', 0.24, 0.01)
    playTone(196.0, 0.85, 'triangle', 0.36, 0.02)
    playTone(261.63, 0.9, 'triangle', 0.38, 0.04)
    playTone(329.63, 0.95, 'sine', 0.36, 0.06)
    playTone(392.0, 1.05, 'sine', 0.36, 0.08)
    playTone(523.25, 1.1, 'triangle', 0.28, 0.1)
  }

  function playDrumroll() {
    stopDrumroll()
    if (isMutedGetter()) return
    if (playCustomBuffer('drumroll', true)) return

    let step = 0
    drumrollTimer = setInterval(() => {
      if (isMutedGetter()) return
      const progress = Math.min(1, step / 62)
      // Tight snare roll + rising heartbeat sub-bass
      playNoiseBurst(0.045, 'bandpass', 950 + progress * 1600, 0.22 + progress * 0.28)
      playTone(145 + progress * 250, 0.06, 'triangle', 0.18 + progress * 0.16)
      if (step % 4 === 0) {
        playTone(72 + progress * 35, 0.11, 'sine', 0.32 + progress * 0.16)
      }
      step++
    }, 62)
  }

  function stopDrumroll() {
    stopCustomBuffer('drumroll')
    if (drumrollTimer) {
      clearInterval(drumrollTimer)
      drumrollTimer = null
    }
  }

  function playWinFanfare(tier: 'batch' | 'single' | 'finale' = 'single') {
    stopSpinLoop()
    stopDrumroll()
    if (isMutedGetter()) return
    if (playCustomBuffer('win-fanfare', false)) return

    if (tier === 'batch') {
      playTone(110, 0.35, 'sine', 0.5, 0, 60)
      const notes = [523.25, 659.25, 783.99, 1046.5]
      notes.forEach((n, idx) => {
        playTone(n, 0.58, 'triangle', 0.36, idx * 0.075)
        playTone(n * 0.5, 0.58, 'sine', 0.22, idx * 0.075)
      })
      return
    }

    if (tier === 'single') {
      playTone(100, 0.42, 'sine', 0.55, 0, 55)
      const melody: Array<[number, number, number]> = [
        [392.0, 0, 0.18],
        [523.25, 0.12, 0.18],
        [659.25, 0.24, 0.2],
        [783.99, 0.38, 0.85],
        [1046.5, 0.4, 0.95],
      ]
      for (const [freq, delay, dur] of melody) {
        playTone(freq, dur, 'triangle', 0.38, delay)
        playTone(freq * 0.5, dur, 'sine', 0.26, delay)
        playTone(freq * 1.5, dur * 0.8, 'sine', 0.14, delay + 0.02)
      }
      return
    }

    // Grand Finale royal fanfare with celebratory sub-boom & rich brass harmony
    playTone(92, 0.65, 'sine', 0.64, 0, 48)
    playTone(92, 0.7, 'sine', 0.58, 0.86, 48)
    const finale: Array<[number, number, number]> = [
      [261.63, 0, 0.19],
      [329.63, 0.13, 0.19],
      [392.0, 0.26, 0.19],
      [523.25, 0.39, 0.34],
      [392.0, 0.7, 0.17],
      [523.25, 0.86, 1.45],
      [659.25, 0.86, 1.45],
      [783.99, 0.86, 1.5],
      [1046.5, 0.88, 1.65],
      [1318.5, 0.92, 1.45],
    ]
    for (const [freq, delay, dur] of finale) {
      playTone(freq, dur, 'triangle', 0.38, delay)
      playTone(freq * 0.5, dur, 'sawtooth', 0.14, delay)
    }
  }

  function playTestSound() {
    unlockAudio()
    if (isMutedGetter()) return
    playCardLock(0)
    playTone(659.25, 0.42, 'triangle', 0.36, 0.12)
    playTone(783.99, 0.52, 'triangle', 0.38, 0.24)
  }

  function playSpotlightChime() {
    unlockAudio()
    if (isMutedGetter()) return
    playTone(783.99, 0.28, 'sine', 0.34, 0)
    playTone(1046.5, 0.45, 'triangle', 0.36, 0.08)
    playTone(1567.98, 0.55, 'sine', 0.22, 0.15)
  }

  function playEliminationStep(isFinalDuel = false) {
    if (isMutedGetter()) return
    if (isFinalDuel) {
      playTone(392, 0.22, 'triangle', 0.38)
      playNoiseBurst(0.035, 'bandpass', 1600, 0.28)
    } else {
      playTone(660, 0.08, 'triangle', 0.28)
      playNoiseBurst(0.018, 'bandpass', 2400, 0.16)
    }
  }

  function stopAllSounds() {
    stopSpinLoop()
    stopDrumroll()
    stopCustomBuffer('win-fanfare')
  }

  onBeforeUnmount(() => {
    stopAllSounds()
  })

  return {
    unlockAudio,
    playSpinLoop,
    stopSpinLoop,
    playTick,
    playCardLock,
    playDepartmentLock,
    playDrumroll,
    stopDrumroll,
    playWinFanfare,
    playTestSound,
    playSpotlightChime,
    playEliminationStep,
    stopAllSounds,
  }
}
