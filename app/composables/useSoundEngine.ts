import { inject, onBeforeUnmount } from 'vue'
import type { DrawStatus } from '~~/shared/types/draw'

type SoundKey = 'spin-loop' | 'win-fanfare'

export const STAGE_SOUND_KEY = 'stageSound'

/** Scenes reach the stage's sound engine without prop plumbing; null in tests and outside the stage. */
export function useStageSound(): ReturnType<typeof useSoundEngine> | null {
  return inject<ReturnType<typeof useSoundEngine> | null>(STAGE_SOUND_KEY, null)
}

// Bright pentatonic steps: successive plucks/landings rise without ever sounding wrong together
const PLUCK_NOTES = [392, 440, 523.25, 587.33, 659.25, 783.99]
const BELL_NOTES = [523.25, 587.33, 659.25, 783.99, 880, 1046.5]

export function useSoundEngine(
  isMutedGetter: () => boolean = () => false,
  volumeGetter: () => number = () => 1.25,
) {
  let ctx: AudioContext | null = null
  let compressor: DynamicsCompressorNode | null = null
  let masterGain: GainNode | null = null
  let reverbIn: ConvolverNode | null = null
  let noiseBuffer: AudioBuffer | null = null
  const pluckBuffers = new Map<number, AudioBuffer>()
  let sparkleTimer: ReturnType<typeof setInterval> | null = null
  let windNodes: { src: AudioBufferSourceNode; lfo: OscillatorNode; gain: GainNode; drones: OscillatorNode[] } | null = null
  const customBuffers = new Map<SoundKey, AudioBuffer>()
  const activeCustomSources = new Map<SoundKey, { src: AudioBufferSourceNode; gain: GainNode }>()
  let customPreloaded = false

  function getResolvedVolume(): number {
    if (isMutedGetter()) return 0
    return Math.max(0, Math.min(1.5, volumeGetter()))
  }

  // Synthetic hall impulse response: decaying stereo noise gives every sound the room of a banquet hall
  function buildImpulse(audioCtx: AudioContext, seconds: number): AudioBuffer {
    const len = Math.floor(audioCtx.sampleRate * seconds)
    const ir = audioCtx.createBuffer(2, len, audioCtx.sampleRate)
    for (let ch = 0; ch < 2; ch++) {
      const data = ir.getChannelData(ch)
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6)
    }
    return ir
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

      reverbIn = ctx.createConvolver()
      reverbIn.buffer = buildImpulse(ctx, 2.4)
      const wet = ctx.createGain()
      wet.gain.value = 0.32
      reverbIn.connect(wet)
      wet.connect(compressor)

      const len = ctx.sampleRate * 2
      noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate)
      const data = noiseBuffer.getChannelData(0)
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1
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

  /** Dry to the mix plus a send into the hall reverb. */
  function route(node: AudioNode, outputNode: AudioNode, send: number) {
    node.connect(outputNode)
    if (reverbIn && ctx && send > 0) {
      const s = ctx.createGain()
      s.gain.value = send
      node.connect(s)
      s.connect(reverbIn)
    }
  }

  function preloadOptionalMp3s(audioCtx: AudioContext) {
    const candidates: Array<[SoundKey, string]> = [
      // WAV, not MP3: MP3 encoder padding would put a gap at every loop seam
      ['spin-loop', '/sounds/spin-loop.wav'],
      ['win-fanfare', '/sounds/win-fanfare.mp3'],
    ]
    for (const [key, url] of candidates) {
      fetch(url, { method: 'GET' })
        .then(res => (res.ok && res.headers.get('content-type')?.includes('audio') ? res.arrayBuffer() : null))
        .then(buf => (buf ? audioCtx.decodeAudioData(buf) : null))
        .then((decoded) => {
          if (!decoded) return
          customBuffers.set(key, decoded)
          // The first Space press both starts loading and starts the spin: let the music take over once ready
          if (key === 'spin-loop' && wantedLevel > 0) {
            stopSpinBed()
            playCustomBuffer('spin-loop', true, wantedLevel)
          }
        })
        .catch(() => {
          // Optional override absent -> synthesized sound plays seamlessly
        })
    }
  }

  function playCustomBuffer(key: SoundKey, loop = false, level = 0.9): boolean {
    if (isMutedGetter()) return false
    const graph = ensureAudioGraph()
    const buf = customBuffers.get(key)
    if (!graph || !buf) return false

    stopCustomBuffer(key)
    const now = graph.audioCtx.currentTime
    const src = graph.audioCtx.createBufferSource()
    const gain = graph.audioCtx.createGain()
    src.buffer = buf
    src.loop = loop
    // Loops ease in over 80 ms so the first bar never clicks
    gain.gain.setValueAtTime(loop ? 0.0001 : level, now)
    if (loop) gain.gain.exponentialRampToValueAtTime(level, now + 0.08)
    src.connect(gain)
    gain.connect(graph.outputNode)
    src.start()
    activeCustomSources.set(key, { src, gain })
    return true
  }

  /** Glide a playing custom sound toward a level (time constant tc); false when it is not playing. */
  function glideCustom(key: SoundKey, level: number, tc: number, delaySec = 0): boolean {
    const active = activeCustomSources.get(key)
    if (!active) return false
    const param = active.gain.gain
    const now = active.src.context.currentTime
    param.cancelScheduledValues(now)
    param.setValueAtTime(param.value, now)
    param.setTargetAtTime(level, now + delaySec, tc)
    return true
  }

  function stopCustomBuffer(key: SoundKey, fadeSec = 0) {
    const active = activeCustomSources.get(key)
    if (!active) return
    try {
      // Five time constants inside the fade, so the stop itself is inaudible
      if (fadeSec > 0 && glideCustom(key, 0.0001, fadeSec / 5)) active.src.stop(active.src.context.currentTime + fadeSec)
      else active.src.stop()
    } catch {}
    activeCustomSources.delete(key)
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
    send = 0.15,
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
    route(gain, outputNode, send)
    osc.start(start)
    osc.stop(start + durationSec + 0.025)
  }

  function playNoiseBurst(
    durationSec: number,
    filterType: BiquadFilterType,
    filterFreq: number,
    volume: number,
    delaySec = 0,
    send = 0.1,
  ) {
    if (isMutedGetter()) return
    const graph = ensureAudioGraph()
    if (!graph || !noiseBuffer) return

    const { audioCtx, outputNode } = graph
    const start = audioCtx.currentTime + delaySec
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
    route(gain, outputNode, send)
    src.start(start, Math.random() * Math.max(0, 1.9 - durationSec), durationSec + 0.05)
  }

  /** Struck bell: inharmonic partials, each decaying faster than the last. */
  function playBell(freq: number, durationSec: number, volume = 0.3, delaySec = 0, send = 0.45) {
    const partials: Array<[number, number, number]> = [[1, 1, 1], [2.76, 0.45, 0.6], [5.4, 0.22, 0.38], [8.93, 0.1, 0.24]]
    for (const [ratio, amp, decay] of partials) {
      playTone(freq * ratio, durationSec * decay, 'sine', volume * amp, delaySec, undefined, send)
    }
  }

  /** Karplus–Strong plucked string: a real-sounding "pick" for a name leaving the sphere. */
  function pluckBuffer(audioCtx: AudioContext, freq: number): AudioBuffer {
    const cached = pluckBuffers.get(freq)
    if (cached) return cached
    const sr = audioCtx.sampleRate
    const len = Math.floor(sr * 1.6)
    const buf = audioCtx.createBuffer(1, len, sr)
    const out = buf.getChannelData(0)
    const period = Math.max(2, Math.round(sr / freq))
    for (let i = 0; i < period; i++) out[i] = Math.random() * 2 - 1
    for (let i = period; i < len; i++) out[i] = 0.4985 * (out[i - period]! + out[i - period + 1]!)
    pluckBuffers.set(freq, buf)
    return buf
  }

  function playPluck(index = 0) {
    if (isMutedGetter()) return
    const graph = ensureAudioGraph()
    if (!graph) return
    const { audioCtx, outputNode } = graph
    const freq = PLUCK_NOTES[index % PLUCK_NOTES.length]!
    for (const [f, vol] of [[freq, 0.55], [freq * 2, 0.18]] as const) {
      const src = audioCtx.createBufferSource()
      src.buffer = pluckBuffer(audioCtx, f)
      const gain = audioCtx.createGain()
      gain.gain.value = vol
      src.connect(gain)
      route(gain, outputNode, 0.35)
      src.start()
    }
    playBell(freq * 2, 0.5, 0.08)
  }

  /** Air rushing past, panned along the flight from the sphere to the slot. */
  function playWhoosh(panFrom = 0, panTo = 0, durationSec = 0.7) {
    if (isMutedGetter()) return
    const graph = ensureAudioGraph()
    if (!graph || !noiseBuffer) return
    const { audioCtx, outputNode } = graph
    const now = audioCtx.currentTime
    const end = now + durationSec
    const src = audioCtx.createBufferSource()
    src.buffer = noiseBuffer
    const filter = audioCtx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.Q.value = 1.4
    filter.frequency.setValueAtTime(450, now)
    filter.frequency.exponentialRampToValueAtTime(2600, now + durationSec * 0.6)
    filter.frequency.exponentialRampToValueAtTime(900, end)
    const gain = audioCtx.createGain()
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.exponentialRampToValueAtTime(0.32, now + durationSec * 0.55)
    gain.gain.exponentialRampToValueAtTime(0.0001, end)
    let last: AudioNode = gain
    if (typeof audioCtx.createStereoPanner === 'function') {
      const pan = audioCtx.createStereoPanner()
      pan.pan.setValueAtTime(Math.max(-1, Math.min(1, panFrom)), now)
      pan.pan.linearRampToValueAtTime(Math.max(-1, Math.min(1, panTo)), end)
      gain.connect(pan)
      last = pan
    }
    src.connect(filter)
    filter.connect(gain)
    route(last, outputNode, 0.25)
    src.start(now, Math.random() * Math.max(0, 1.8 - durationSec), durationSec + 0.1)
  }

  /** A name lands in its slot: bell rising with the slot number plus a soft body thump. */
  function playLand(index = 0) {
    if (isMutedGetter()) return
    const note = BELL_NOTES[index % BELL_NOTES.length]!
    playBell(note, 1.6, 0.32)
    playTone(150, 0.16, 'sine', 0.35, 0, 70, 0.05)
    playNoiseBurst(0.6, 'highpass', 6500, 0.06, 0.02, 0.4)
  }

  function playImpact(volume = 0.6, delaySec = 0) {
    playTone(96, 0.9, 'sine', volume, delaySec, 36, 0.3)
    playNoiseBurst(0.09, 'lowpass', 700, volume * 0.5, delaySec)
    playNoiseBurst(1.6, 'highpass', 5200, volume * 0.22, delaySec, 0.5)
  }

  function playHeartbeat() {
    if (isMutedGetter()) return
    playTone(62, 0.22, 'sine', 0.55, 0, 40, 0.05)
    playTone(58, 0.2, 'sine', 0.38, 0.17, 38, 0.05)
  }

  function startSpinBed() {
    const graph = ensureAudioGraph()
    if (!graph || !noiseBuffer) return
    const { audioCtx, outputNode } = graph
    const now = audioCtx.currentTime
    const src = audioCtx.createBufferSource()
    src.buffer = noiseBuffer
    src.loop = true
    const filter = audioCtx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = 800
    filter.Q.value = 0.8
    const lfo = audioCtx.createOscillator()
    lfo.frequency.value = 0.35
    const lfoGain = audioCtx.createGain()
    lfoGain.gain.value = 380
    lfo.connect(lfoGain)
    lfoGain.connect(filter.frequency)
    const gain = audioCtx.createGain()
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.exponentialRampToValueAtTime(0.13, now + 0.6)
    src.connect(filter)
    filter.connect(gain)
    route(gain, outputNode, 0.3)
    // Low suspense drone (two detuned sines beat slowly) instead of a club beat
    const droneGain = audioCtx.createGain()
    droneGain.gain.value = 0.16
    droneGain.connect(gain)
    const drones = [110, 110.6, 164.8].map((f) => {
      const o = audioCtx.createOscillator()
      o.type = 'sine'
      o.frequency.value = f
      o.connect(droneGain)
      o.start(now)
      return o
    })
    src.start(now)
    lfo.start(now)
    windNodes = { src, lfo, gain, drones }
    let step = 0
    sparkleTimer = setInterval(() => {
      if (isMutedGetter()) return
      playBell(BELL_NOTES[(step * 2) % BELL_NOTES.length]! * 2, 0.7, 0.05, 0, 0.6)
      step++
    }, 420)
  }

  function stopSpinBed() {
    if (sparkleTimer) {
      clearInterval(sparkleTimer)
      sparkleTimer = null
    }
    if (!windNodes || !ctx) return
    const now = ctx.currentTime
    windNodes.gain.gain.setTargetAtTime(0.0001, now, 0.12)
    try {
      windNodes.src.stop(now + 0.6)
      windNodes.lfo.stop(now + 0.6)
      for (const o of windNodes.drones) o.stop(now + 0.6)
    } catch {}
    windNodes = null
  }

  function playTick(velocityRatio = 0.6) {
    if (isMutedGetter()) return
    const clamped = Math.max(0, Math.min(1, velocityRatio))
    // Wooden peg click; the last slow clicks get a low thump so the stop beats like a heart
    playNoiseBurst(0.014, 'bandpass', 2400 + clamped * 900, 0.22, 0, 0.05)
    playTone(700 + clamped * 500, 0.04, 'triangle', 0.2, 0, undefined, 0.05)
    if (clamped < 0.22) playTone(64, 0.2, 'sine', 0.42, 0, 42, 0.05)
  }

  // The loop file is mastered hot (about -11 dB RMS): these keep it under the compressor and under the effects
  const MUSIC_LEVEL = 0.7 // sphere spinning
  const MUSIC_BED = 0.45 // top-5 finalists on stage, MC talking
  const MUSIC_DUCKED = 0.25 // braking, plucks, elimination sweeps
  let wantedLevel = 0 // > 0 while a draw wants the music, so a file still loading can join in

  function playSpinLoop() {
    stopSpinLoop(0)
    if (isMutedGetter()) return
    wantedLevel = MUSIC_LEVEL
    if (playCustomBuffer('spin-loop', true, MUSIC_LEVEL)) return
    startSpinBed()
  }

  /** Braking and sweeps: the music steps back so ticks, plucks and landings carry the moment. */
  function duckSpinLoop() {
    wantedLevel = 0
    if (!glideCustom('spin-loop', MUSIC_DUCKED, 0.2)) stopSpinBed()
  }

  /** Between top-5 eliminations the music comes back as a bed; it starts if it is not playing yet. */
  function bedSpinLoop(delaySec = 0) {
    if (isMutedGetter()) return
    wantedLevel = MUSIC_BED
    if (!glideCustom('spin-loop', MUSIC_BED, 0.4, delaySec)) playCustomBuffer('spin-loop', true, MUSIC_BED)
  }

  function stopSpinLoop(fadeSec = 1.2) {
    wantedLevel = 0
    stopCustomBuffer('spin-loop', fadeSec)
    stopSpinBed()
  }

  function playCardLock(index = 0) {
    playLand(index)
  }

  function playCardPop(index = 0) {
    playLand(index)
  }

  function playDepartmentLock() {
    if (isMutedGetter()) return
    playImpact(0.55)
    for (const [f, d] of [[392, 0], [493.88, 0.06], [587.33, 0.12], [783.99, 0.18]] as const) playBell(f, 2.2, 0.2, d)
  }

  function playWinFanfare(tier: 'batch' | 'single' | 'finale' = 'single') {
    stopSpinLoop()
    if (isMutedGetter()) return
    if (playCustomBuffer('win-fanfare', false)) return

    const chord = [523.25, 659.25, 783.99, 1046.5]
    if (tier === 'batch') {
      playImpact(0.4)
      chord.forEach((f, i) => playBell(f, 2.4, 0.18, i * 0.05))
      return
    }
    playImpact(tier === 'finale' ? 0.75 : 0.6)
    // Rising arpeggio of bells over a warm pad, then a high shimmer
    chord.forEach((f, i) => playBell(f, 3, 0.22, i * 0.09))
    for (const f of [261.63, 329.63, 392]) playTone(f, 2.8, 'triangle', 0.08, 0.05, undefined, 0.6)
    for (let i = 0; i < 8; i++) playBell(1567.98 + i * 130, 0.6, 0.05, 0.4 + i * 0.07, 0.7)
    if (tier === 'finale') {
      playImpact(0.6, 0.9)
      chord.forEach((f, i) => playBell(f * 2, 3, 0.14, 0.95 + i * 0.08))
    }
  }

  function playTestSound() {
    unlockAudio()
    if (isMutedGetter()) return
    playPluck(0)
    playLand(2)
  }

  function playSpotlightChime() {
    unlockAudio()
    if (isMutedGetter()) return
    playBell(1046.5, 1.4, 0.26)
    playBell(1567.98, 1.2, 0.16, 0.1)
  }

  function playEliminationStep(isFinalDuel = false) {
    if (isMutedGetter()) return
    if (isFinalDuel) {
      playHeartbeat()
    } else {
      playNoiseBurst(0.014, 'bandpass', 2600, 0.18, 0, 0.05)
      playTone(880, 0.06, 'triangle', 0.16, 0, undefined, 0.1)
    }
  }

  function playEliminationDrop() {
    if (isMutedGetter()) return
    playTone(110, 0.7, 'sine', 0.6, 0, 42, 0.3)
    playTone(330, 0.6, 'triangle', 0.16, 0.03, 160, 0.4)
    playNoiseBurst(0.25, 'lowpass', 420, 0.3)
  }

  function stopAllSounds() {
    stopSpinLoop(0)
    stopCustomBuffer('win-fanfare')
  }

  function syncOutputGain() {
    if (!ctx || !masterGain) return
    if (!isMutedGetter() && ctx.state === 'suspended') {
      ctx.resume().catch(() => {})
    }
    masterGain.gain.setTargetAtTime(getResolvedVolume(), ctx.currentTime, 0.02)
  }

  function resumeForStatus(status: DrawStatus): boolean {
    syncOutputGain()
    if (isMutedGetter()) return false

    if (status === 'SPINNING' || status === 'SPINNING_PERSON') {
      playSpinLoop()
      return true
    }
    if (status === 'TOP5_READY' || status === 'TOP5_ELIMINATING') {
      bedSpinLoop()
      return true
    }
    if (status === 'DECELERATING' || status === 'DECELERATING_PERSON') {
      wantedLevel = MUSIC_DUCKED
      if (!glideCustom('spin-loop', MUSIC_DUCKED, 0.2)) {
        playCustomBuffer('spin-loop', true, MUSIC_DUCKED)
      }
      return true
    }
    return false
  }

  onBeforeUnmount(() => {
    stopAllSounds()
  })

  return {
    unlockAudio,
    playSpinLoop,
    duckSpinLoop,
    bedSpinLoop,
    stopSpinLoop,
    playTick,
    playCardLock,
    playCardPop,
    playPluck,
    playWhoosh,
    playLand,
    playHeartbeat,
    playDepartmentLock,
    playWinFanfare,
    playTestSound,
    playSpotlightChime,
    playEliminationStep,
    playEliminationDrop,
    syncOutputGain,
    resumeForStatus,
    stopAllSounds,
  }
}
