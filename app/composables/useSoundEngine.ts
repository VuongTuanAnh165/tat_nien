import { onBeforeUnmount } from 'vue'

type SoundKey = 'spin-loop' | 'drumroll' | 'win-fanfare'

export function useSoundEngine(isMutedGetter: () => boolean = () => false) {
  let ctx: AudioContext | null = null
  let spinLoopTimer: ReturnType<typeof setInterval> | null = null
  let drumrollTimer: ReturnType<typeof setInterval> | null = null
  let spinStep = 0
  const customBuffers = new Map<SoundKey, AudioBuffer>()
  const activeCustomSources = new Map<SoundKey, AudioBufferSourceNode>()
  let customPreloaded = false

  function ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null
    if (!ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      if (!AudioCtx) return null
      ctx = new AudioCtx()
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {})
    }
    if (!customPreloaded) {
      customPreloaded = true
      preloadOptionalMp3s(ctx)
    }
    return ctx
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
    const audioCtx = ensureContext()
    const buf = customBuffers.get(key)
    if (!audioCtx || !buf) return false

    stopCustomBuffer(key)
    const src = audioCtx.createBufferSource()
    const gain = audioCtx.createGain()
    src.buffer = buf
    src.loop = loop
    gain.gain.value = 0.75
    src.connect(gain)
    gain.connect(audioCtx.destination)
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
    ensureContext()
  }

  function playTone(
    freq: number,
    durationSec: number,
    type: OscillatorType = 'triangle',
    volume = 0.22,
    delaySec = 0,
  ) {
    if (isMutedGetter()) return
    const audioCtx = ensureContext()
    if (!audioCtx) return

    const start = audioCtx.currentTime + delaySec
    const osc = audioCtx.createOscillator()
    const gain = audioCtx.createGain()

    osc.type = type
    osc.frequency.setValueAtTime(freq, start)

    gain.gain.setValueAtTime(0.0001, start)
    gain.gain.exponentialRampToValueAtTime(Math.max(0.001, volume), start + 0.012)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + durationSec)

    osc.connect(gain)
    gain.connect(audioCtx.destination)
    osc.start(start)
    osc.stop(start + durationSec + 0.02)
  }

  function playTick(velocityRatio = 0.6) {
    if (isMutedGetter()) return
    const clamped = Math.max(0, Math.min(1, velocityRatio))
    const freq = 520 + clamped * 440
    playTone(freq, 0.042, 'triangle', 0.16 + clamped * 0.08)
  }

  function playSpinLoop() {
    stopSpinLoop()
    if (isMutedGetter()) return
    if (playCustomBuffer('spin-loop', true)) return

    const pattern = [196, 246.94, 293.66, 392, 293.66, 246.94]
    spinStep = 0
    spinLoopTimer = setInterval(() => {
      if (isMutedGetter()) return
      const note = pattern[spinStep % pattern.length]!
      playTone(note, 0.11, 'triangle', 0.12)
      if (spinStep % 2 === 0) {
        playTone(note * 2, 0.05, 'sine', 0.06)
      }
      spinStep++
    }, 115)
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
    // Low punch impact + bright crystal lock
    playTone(130.81, 0.18, 'sine', 0.32)
    playTone(note, 0.35, 'triangle', 0.25, 0.015)
    playTone(note * 1.5, 0.28, 'sine', 0.14, 0.03)
  }

  function playDepartmentLock() {
    if (isMutedGetter()) return
    // Dramatic brass power chord (C3 - G3 - C4 - E4 - G4)
    playTone(130.81, 0.75, 'sawtooth', 0.18)
    playTone(196.0, 0.75, 'triangle', 0.22, 0.02)
    playTone(261.63, 0.8, 'triangle', 0.24, 0.04)
    playTone(329.63, 0.85, 'sine', 0.22, 0.06)
    playTone(392.0, 0.95, 'sine', 0.22, 0.08)
  }

  function playDrumroll() {
    stopDrumroll()
    if (isMutedGetter()) return
    if (playCustomBuffer('drumroll', true)) return

    let step = 0
    drumrollTimer = setInterval(() => {
      if (isMutedGetter()) return
      const audioCtx = ensureContext()
      if (!audioCtx) return

      const progress = Math.min(1, step / 65)
      // Snare noise burst + rising tension tone
      const bufferSize = Math.floor(audioCtx.sampleRate * 0.038)
      const noiseBuffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate)
      const output = noiseBuffer.getChannelData(0)
      for (let i = 0; i < bufferSize; i++) {
        output[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize)
      }

      const whiteNoise = audioCtx.createBufferSource()
      whiteNoise.buffer = noiseBuffer

      const filter = audioCtx.createBiquadFilter()
      filter.type = 'bandpass'
      filter.frequency.value = 900 + progress * 1400

      const gain = audioCtx.createGain()
      gain.gain.value = 0.09 + progress * 0.16

      whiteNoise.connect(filter)
      filter.connect(gain)
      gain.connect(audioCtx.destination)
      whiteNoise.start()

      playTone(150 + progress * 220, 0.055, 'triangle', 0.08 + progress * 0.08)
      step++
    }, 65)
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
      const notes = [523.25, 659.25, 783.99, 1046.5]
      notes.forEach((n, idx) => playTone(n, 0.45, 'triangle', 0.22, idx * 0.075))
      return
    }

    if (tier === 'single') {
      const melody: Array<[number, number, number]> = [
        [392.0, 0, 0.16],
        [523.25, 0.13, 0.16],
        [659.25, 0.26, 0.18],
        [783.99, 0.4, 0.65],
        [1046.5, 0.42, 0.75],
      ]
      for (const [freq, delay, dur] of melody) {
        playTone(freq, dur, 'triangle', 0.24, delay)
        playTone(freq * 0.5, dur, 'sine', 0.15, delay)
      }
      return
    }

    // Grand Finale royal fanfare
    const finale: Array<[number, number, number]> = [
      [261.63, 0, 0.18],
      [329.63, 0.14, 0.18],
      [392.0, 0.28, 0.18],
      [523.25, 0.42, 0.32],
      [392.0, 0.72, 0.16],
      [523.25, 0.88, 1.15],
      [659.25, 0.88, 1.15],
      [783.99, 0.88, 1.2],
      [1046.5, 0.9, 1.35],
    ]
    for (const [freq, delay, dur] of finale) {
      playTone(freq, dur, 'triangle', 0.24, delay)
      playTone(freq * 0.5, dur, 'sawtooth', 0.08, delay)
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
    stopAllSounds,
  }
}
