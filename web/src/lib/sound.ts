// sound.ts: small synthesized sound effects. No audio files: every sound is a
// few oscillators and a noise burst shaped with Web Audio, in the spirit of
// the game's pixel art. Muting is remembered per browser.

const MUTE_KEY = 'tavern-deeds:muted'

let ctx: AudioContext | null = null
let master: GainNode | null = null
let muted = typeof localStorage !== 'undefined' && localStorage.getItem(MUTE_KEY) === '1'
const listeners = new Set<(m: boolean) => void>()

function audio(): AudioContext | null {
  if (muted || typeof window === 'undefined' || !('AudioContext' in window)) return null
  if (!ctx) {
    ctx = new AudioContext()
    master = ctx.createGain()
    master.gain.value = 0.32
    master.connect(ctx.destination)
  }
  // browsers start audio suspended until the player interacts; every sound
  // here follows a click or key press, so resuming here is allowed
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

export function isMuted() {
  return muted
}

export function setMuted(m: boolean) {
  muted = m
  localStorage.setItem(MUTE_KEY, m ? '1' : '0')
  if (m) {
    stopMusic()
    if (ctx) void ctx.suspend()
  } else startMusic()
  for (const l of listeners) l(m)
}

export function onMuteChange(fn: (m: boolean) => void) {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

type Wave = OscillatorType

/** One note: a pitch (optionally sliding), with a quick attack and decay. */
function tone(c: AudioContext, at: number, freq: number, dur: number, vol: number, wave: Wave = 'square', slideTo?: number) {
  const o = c.createOscillator()
  const g = c.createGain()
  o.type = wave
  o.frequency.setValueAtTime(freq, at)
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, at + dur)
  g.gain.setValueAtTime(0.0001, at)
  g.gain.exponentialRampToValueAtTime(vol, at + 0.008)
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur)
  o.connect(g).connect(master!)
  o.start(at)
  o.stop(at + dur + 0.02)
}

/** A short burst of filtered noise: splashes, thuds, rustles. */
function noise(c: AudioContext, at: number, dur: number, vol: number, freq: number, q = 1, type: BiquadFilterType = 'bandpass') {
  const len = Math.ceil(c.sampleRate * dur)
  const buf = c.createBuffer(1, len, c.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1
  const src = c.createBufferSource()
  src.buffer = buf
  const f = c.createBiquadFilter()
  f.type = type
  f.frequency.value = freq
  f.Q.value = q
  const g = c.createGain()
  g.gain.setValueAtTime(vol, at)
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur)
  src.connect(f).connect(g).connect(master!)
  src.start(at)
}

// C major pentatonic, two octaves: everything stays in one key, so overlapping
// sounds from a burst of taps never clash.
const SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760]

export const sfx = {
  /** A tap on Tend: a drop of water on soil. */
  tend() {
    const c = audio()
    if (!c) return
    const t = c.currentTime
    const f = 900 + Math.random() * 300 // a little variety across a burst
    tone(c, t, f, 0.09, 0.22, 'sine', f * 0.45)
    noise(c, t, 0.06, 0.12, 2400, 2)
  },

  /** A tend confirmed on chain: a soft tick, higher the more the crop has grown. */
  tendConfirmed(stage: number) {
    const c = audio()
    if (!c) return
    tone(c, c.currentTime, SCALE[Math.min(SCALE.length - 1, 2 + stage)], 0.07, 0.07, 'triangle')
  },

  /** A move sent: a quick whoosh as the coin flies to the ticker. */
  sent() {
    const c = audio()
    if (!c) return
    noise(c, c.currentTime, 0.14, 0.05, 1800, 0.8, 'highpass')
  },

  /** A lot claimed or bought: a rising arpeggio and a thump of the flag going in. */
  claimed() {
    const c = audio()
    if (!c) return
    const t = c.currentTime
    noise(c, t, 0.12, 0.25, 160, 1.2, 'lowpass')
    ;[0, 2, 4, 5].forEach((n, i) => tone(c, t + 0.05 + i * 0.075, SCALE[n], 0.22, 0.13, 'square'))
    tone(c, t + 0.35, SCALE[7], 0.4, 0.08, 'triangle')
  },

  /** Any other move confirmed (price, deposit, sign, abandon): a two-note nod. */
  confirmed() {
    const c = audio()
    if (!c) return
    const t = c.currentTime
    tone(c, t, SCALE[2], 0.09, 0.09, 'triangle')
    tone(c, t + 0.07, SCALE[4], 0.12, 0.09, 'triangle')
  },

  /** Dividends collected: coins spilling into a purse. */
  coins() {
    const c = audio()
    if (!c) return
    const t = c.currentTime
    for (let i = 0; i < 7; i++) {
      const at = t + i * 0.055 + Math.random() * 0.02
      tone(c, at, SCALE[5 + (i % 4)] * (1 + Math.random() * 0.01), 0.12, 0.08, 'square')
      noise(c, at, 0.03, 0.05, 6000, 3)
    }
  },

  /** A move the chain refused: a low, short buzz. */
  failed() {
    const c = audio()
    if (!c) return
    const t = c.currentTime
    tone(c, t, 220, 0.12, 0.12, 'sawtooth', 150)
    tone(c, t + 0.1, 165, 0.18, 0.1, 'sawtooth', 110)
  },

  /** Your lot was bought out or foreclosed: a falling phrase. */
  lost() {
    const c = audio()
    if (!c) return
    const t = c.currentTime
    ;[7, 5, 3, 1].forEach((n, i) => tone(c, t + i * 0.11, SCALE[n] / 2, 0.24, 0.11, 'triangle'))
  },

  /** Your crop reached a new stage: a sparkle. */
  grew() {
    const c = audio()
    if (!c) return
    const t = c.currentTime
    ;[4, 6, 8, 9].forEach((n, i) => tone(c, t + i * 0.05, SCALE[n], 0.16, 0.06, 'sine'))
  },
}

// ---- background music: a small tavern waltz ----
//
// A 3/4 tune in C major, played by a plucked lute over an oom-pah-pah
// accompaniment, a soft bass and a quiet pad, with crickets now and then.
// Everything is scheduled a little ahead on the audio clock, so it stays in
// time even when the game is busy. It loops about once a minute: two eight-bar
// phrases, a rest for the melody, then the first phrase again.

const MUSIC_KEY = 'tavern-deeds:music'
let musicWanted = typeof localStorage === 'undefined' || localStorage.getItem(MUSIC_KEY) !== '0'
let musicGain: GainNode | null = null
let musicTimer: ReturnType<typeof setInterval> | null = null
let nextBar = 0
let barIndex = 0
let nextCricket = 0
const musicListeners = new Set<(on: boolean) => void>()

const BPM = 92
const BEAT = 60 / BPM
const BAR = BEAT * 3
const midi = (n: number) => 440 * 2 ** ((n - 69) / 12)

// chord tones (low root, then three notes for the pah-pahs and the pad)
const CHORDS: Record<string, number[]> = {
  C: [48, 60, 64, 67],
  Am: [45, 57, 60, 64],
  F: [41, 57, 60, 65],
  G: [43, 55, 59, 62],
  Em: [40, 55, 59, 64],
}
// one chord per bar; 'F/G' is F for two beats, then G
const PROGRESSION = ['C', 'Am', 'F', 'G', 'C', 'Em', 'F/G', 'C']

type Note = [number | null, number] // midi (null = rest), length in beats
const PHRASE_A: Note[][] = [
  [[76, 2], [79, 1]],
  [[81, 1.5], [79, 0.5], [76, 1]],
  [[77, 2], [76, 0.5], [74, 0.5]],
  [[74, 3]],
  [[72, 1], [76, 1], [79, 1]],
  [[83, 2], [79, 1]],
  [[81, 1], [77, 1], [74, 1]],
  [[72, 3]],
]
const PHRASE_B: Note[][] = [
  [[79, 1], [76, 0.5], [79, 0.5], [84, 1]],
  [[81, 2], [76, 1]],
  [[77, 1], [81, 1], [84, 1]],
  [[83, 2], [79, 1]],
  [[84, 1.5], [83, 0.5], [81, 1]],
  [[79, 2], [76, 1]],
  [[77, 1], [74, 1], [71, 1]],
  [[72, 2], [null, 1]],
]
// the loop: A, B, accompaniment alone, A again
const SECTIONS: (Note[][] | null)[] = [PHRASE_A, PHRASE_B, null, PHRASE_A]

/** A plucked string: bright at the start, mellowing as it dies away. */
function pluck(c: AudioContext, at: number, freq: number, dur: number, vol: number) {
  const g = c.createGain()
  const f = c.createBiquadFilter()
  f.type = 'lowpass'
  f.frequency.setValueAtTime(freq * 6, at)
  f.frequency.exponentialRampToValueAtTime(freq * 1.5, at + Math.min(dur, 0.6))
  g.gain.setValueAtTime(0.0001, at)
  g.gain.exponentialRampToValueAtTime(vol, at + 0.006)
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur)
  for (const [type, detune, mix] of [['triangle', 0, 1], ['square', 7, 0.25]] as const) {
    const o = c.createOscillator()
    o.type = type
    o.frequency.value = freq
    o.detune.value = detune
    const m = c.createGain()
    m.gain.value = mix
    o.connect(m).connect(f)
    o.start(at)
    o.stop(at + dur + 0.05)
  }
  f.connect(g).connect(musicGain!)
}

function bass(c: AudioContext, at: number, freq: number, dur: number) {
  const o = c.createOscillator()
  const g = c.createGain()
  o.type = 'sine'
  o.frequency.value = freq
  g.gain.setValueAtTime(0.0001, at)
  g.gain.exponentialRampToValueAtTime(0.22, at + 0.02)
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur)
  o.connect(g).connect(musicGain!)
  o.start(at)
  o.stop(at + dur + 0.05)
}

/** A soft held chord under everything, swelling in and out over the bar. */
function pad(c: AudioContext, at: number, notes: number[], dur: number) {
  const g = c.createGain()
  const f = c.createBiquadFilter()
  f.type = 'lowpass'
  f.frequency.value = 900
  g.gain.setValueAtTime(0.0001, at)
  g.gain.linearRampToValueAtTime(0.035, at + dur * 0.4)
  g.gain.linearRampToValueAtTime(0.0001, at + dur)
  for (const n of notes) {
    for (const d of [-6, 6]) {
      const o = c.createOscillator()
      o.type = 'triangle'
      o.frequency.value = midi(n)
      o.detune.value = d
      o.connect(f)
      o.start(at)
      o.stop(at + dur + 0.05)
    }
  }
  f.connect(g).connect(musicGain!)
}

/** A cricket: a few fast chirps, high and very quiet. */
function cricket(c: AudioContext, at: number) {
  const f = 4300 + Math.random() * 600
  for (let i = 0; i < 3; i++) tone2(c, at + i * 0.07, f, 0.035, 0.012)
}
function tone2(c: AudioContext, at: number, freq: number, dur: number, vol: number) {
  const o = c.createOscillator()
  const g = c.createGain()
  o.type = 'sine'
  o.frequency.value = freq
  g.gain.setValueAtTime(0.0001, at)
  g.gain.exponentialRampToValueAtTime(vol, at + 0.005)
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur)
  o.connect(g).connect(musicGain!)
  o.start(at)
  o.stop(at + dur + 0.02)
}

function scheduleBar(c: AudioContext, at: number, n: number) {
  const bar = n % 8
  const section = SECTIONS[Math.floor(n / 8) % SECTIONS.length]
  const name = PROGRESSION[bar]
  const [first, second] = name.split('/')
  const ch = CHORDS[first]
  const ch3 = CHORDS[second ?? first]
  // oom
  bass(c, at, midi(ch[0]), BEAT * 1.6)
  // pah, pah
  for (const [beat, chord] of [[1, ch], [2, ch3]] as const) {
    chord.slice(1).forEach((m, k) => pluck(c, at + beat * BEAT + k * 0.012, midi(m), BEAT * 0.9, 0.035))
  }
  if (second) bass(c, at + 2 * BEAT, midi(ch3[0]), BEAT * 0.9)
  pad(c, at, ch.slice(1), BAR)
  // the tune, with a little human looseness in the timing
  if (section) {
    let t = at
    for (const [m, beats] of section[bar]) {
      if (m !== null) pluck(c, t + Math.random() * 0.012, midi(m), Math.max(0.35, beats * BEAT * 1.1), 0.075)
      t += beats * BEAT
    }
  }
}

function musicTick() {
  if (!ctx || !musicGain || ctx.state !== 'running') return
  const now = ctx.currentTime
  if (nextBar < now) nextBar = now + 0.1 // fell behind (tab was hidden): start the next bar fresh
  while (nextBar < now + 0.8) {
    scheduleBar(ctx, nextBar, barIndex++)
    nextBar += BAR
  }
  if (now > nextCricket) {
    if (nextCricket > 0) cricket(ctx, now + 0.05)
    nextCricket = now + 5 + Math.random() * 9
  }
}

export function isMusicOn() {
  return musicWanted
}

export function onMusicChange(fn: (on: boolean) => void) {
  musicListeners.add(fn)
  return () => {
    musicListeners.delete(fn)
  }
}

/** Start the music if the player wants it. Call from a click or key press. */
export function startMusic() {
  if (!musicWanted || musicTimer) return
  const c = audio()
  if (!c) return
  if (!musicGain) {
    musicGain = c.createGain()
    musicGain.connect(master!)
  }
  // fade in, so it never starts with a jolt
  musicGain.gain.cancelScheduledValues(c.currentTime)
  musicGain.gain.setValueAtTime(0.0001, c.currentTime)
  musicGain.gain.exponentialRampToValueAtTime(0.55, c.currentTime + 2.5)
  nextBar = c.currentTime + 0.15
  barIndex = 0
  musicTimer = setInterval(musicTick, 200)
  musicTick()
}

function stopMusic() {
  if (musicTimer) clearInterval(musicTimer)
  musicTimer = null
  if (ctx && musicGain) {
    const t = ctx.currentTime
    musicGain.gain.cancelScheduledValues(t)
    musicGain.gain.setValueAtTime(musicGain.gain.value, t)
    musicGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.6)
  }
}

export function setMusic(on: boolean) {
  musicWanted = on
  localStorage.setItem(MUSIC_KEY, on ? '1' : '0')
  if (on) startMusic()
  else stopMusic()
  for (const l of musicListeners) l(on)
}
