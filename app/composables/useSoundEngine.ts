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
  let windNodes: { src: AudioBufferSourceNode; lfo: OscillatorNode; gain: GainNode } | null = null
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

  function playBrass(freq: number, durationSec: number, volume = 0.3, delaySec = 0) {
    if (isMutedGetter()) return
    const graph = ensureAudioGraph()
    if (!graph) return
    const { audioCtx, outputNode } = graph
    const start = audioCtx.currentTime + delaySec
    const end = start + durationSec
    const filter = audioCtx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.Q.setValueAtTime(1.2, start)
    filter.frequency.setValueAtTime(700, start)
    filter.frequency.exponentialRampToValueAtTime(3200, start + 0.09)
    filter.frequency.exponentialRampToValueAtTime(1300, end)
    const gain = audioCtx.createGain()
    gain.gain.setValueAtTime(0.0001, start)
    gain.gain.exponentialRampToValueAtTime(Math.max(0.001, volume), start + 0.03)
    gain.gain.setValueAtTime(volume * 0.8, Math.max(start + 0.04, end - 0.12))
    gain.gain.exponentialRampToValueAtTime(0.0001, end)
    filter.connect(gain)
    gain.connect(outputNode)
    // Two slightly detuned saws read as a brass section rather than a beep
    for (const detune of [-7, 7]) {
      const osc = audioCtx.createOscillator()
      osc.type = 'sawtooth'
      osc.frequency.setValueAtTime(freq, start)
      osc.detune.setValueAtTime(detune, start)
      osc.connect(filter)
      osc.start(start)
      osc.stop(end + 0.05)
    }
  }

  function playImpact(volume = 0.6, delaySec = 0) {
    playTone(110, 0.55, 'sine', volume, delaySec, 38)
    playNoiseBurst(0.08, 'lowpass', 600, volume * 0.6, delaySec)
    playNoiseBurst(1.4, 'highpass', 4500, volume * 0.35, delaySec)
  }

  function startWind() {
    const graph = ensureAudioGraph()
    if (!graph) return
    const { audioCtx, outputNode } = graph
    const len = Math.floor(audioCtx.sampleRate * 2)
    const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate)
    const data = buf.getChannelData(0)
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1
    const src = audioCtx.createBufferSource()
    src.buffer = buf
    src.loop = true
    const filter = audioCtx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = 900
    filter.Q.value = 0.9
    const lfo = audioCtx.createOscillator()
    lfo.frequency.value = 0.45
    const lfoGain = audioCtx.createGain()
    lfoGain.gain.value = 450
    lfo.connect(lfoGain)
    lfoGain.connect(filter.frequency)
    const gain = audioCtx.createGain()
    const now = audioCtx.currentTime
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.exponentialRampToValueAtTime(0.16, now + 0.4)
    src.connect(filter)
    filter.connect(gain)
    gain.connect(outputNode)
    src.start(now)
    lfo.start(now)
    windNodes = { src, lfo, gain }
  }

  function stopWind() {
    if (!windNodes || !ctx) return
    const now = ctx.currentTime
    windNodes.gain.gain.setTargetAtTime(0.0001, now, 0.08)
    try {
      windNodes.src.stop(now + 0.4)
      windNodes.lfo.stop(now + 0.4)
    } catch {}
    windNodes = null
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

    startWind()
    const bass = [55, 55, 65.41, 73.42]
    spinStep = 0
    spinLoopTimer = setInterval(() => {
      if (isMutedGetter()) return
      playNoiseBurst(0.03, 'highpass', 7000, spinStep % 2 === 0 ? 0.13 : 0.08)
      if (spinStep % 4 === 0) playTone(120, 0.18, 'sine', 0.5, 0, 45)
      if (spinStep % 8 === 0) playTone(bass[(spinStep / 8) % bass.length]!, 0.3, 'triangle', 0.3)
      spinStep++
    }, 125)
  }

  function stopSpinLoop() {
    stopCustomBuffer('spin-loop')
    stopWind()
    if (spinLoopTimer) {
      clearInterval(spinLoopTimer)
      spinLoopTimer = null
    }
  }

  function playCardLock(index = 0) {
    playCardPop(index)
  }

  function playCardPop(index = 0) {
    if (isMutedGetter()) return
    const chimeNotes = [523.25, 659.25, 783.99, 1046.5]
    const note = chimeNotes[index % chimeNotes.length]!
    playNoiseBurst(0.05, 'bandpass', 1200, 0.4)
    playTone(180, 0.18, 'sine', 0.5, 0, 60)
    playTone(note, 0.5, 'triangle', 0.4, 0.02)
    playTone(note * 2, 0.4, 'sine', 0.18, 0.04)
  }

  function playDepartmentLock() {
    if (isMutedGetter()) return
    playImpact(0.6)
    for (const f of [196, 261.63, 329.63, 392]) playBrass(f, 1.1, 0.2, 0.02)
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
      playImpact(0.45)
      for (const f of [261.63, 329.63, 392]) playBrass(f, 0.7, 0.18)
      playBrass(523.25, 0.8, 0.2, 0.12)
      return
    }

    if (tier === 'single') {
      playImpact(0.6)
      const lead: Array<[number, number]> = [[392, 0], [523.25, 0.12], [659.25, 0.24]]
      for (const [f, d] of lead) playBrass(f, 0.18, 0.24, d)
      for (const f of [523.25, 659.25, 783.99, 1046.5]) playBrass(f, 1.2, 0.16, 0.38)
      playTone(2093, 1.2, 'sine', 0.08, 0.4)
      return
    }

    playImpact(0.7)
    playImpact(0.7, 0.86)
    const lead: Array<[number, number, number]> = [
      [261.63, 0, 0.18], [329.63, 0.13, 0.18], [392, 0.26, 0.18], [523.25, 0.39, 0.3], [392, 0.7, 0.15],
    ]
    for (const [f, d, dur] of lead) playBrass(f, dur, 0.26, d)
    for (const f of [261.63, 329.63, 392, 523.25, 659.25]) playBrass(f, 1.8, 0.15, 0.86)
    playTone(1046.5, 1.8, 'sine', 0.12, 0.9)
    playTone(1318.5, 1.6, 'sine', 0.08, 0.95)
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

  function playEliminationDrop() {
    if (isMutedGetter()) return
    playTone(90, 0.4, 'sine', 0.6, 0, 42)
    playTone(330, 0.35, 'triangle', 0.22, 0.02, 160)
    playNoiseBurst(0.2, 'lowpass', 400, 0.35)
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
    playCardPop,
    playDepartmentLock,
    playDrumroll,
    stopDrumroll,
    playWinFanfare,
    playTestSound,
    playSpotlightChime,
    playEliminationStep,
    playEliminationDrop,
    stopAllSounds,
  }
}
