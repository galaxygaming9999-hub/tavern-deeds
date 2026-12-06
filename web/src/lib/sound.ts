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
  if (m && ctx) void ctx.suspend()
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
