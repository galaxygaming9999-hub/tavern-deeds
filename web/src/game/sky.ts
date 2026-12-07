// Time of day and season for the village, from the player's own clock and
// calendar. Looks only: nothing here touches the rules.
//
// Override for filming or testing: ?time=night|dawn|day|dusk and
// ?season=winter|spring|summer|autumn.

export type Season = 'winter' | 'spring' | 'summer' | 'autumn'

export type Ambience = {
  /** 0 at night, 1 in full daylight. */
  light: number
  /** 0..1, strongest at dawn and dusk: the warm glow near the horizon. */
  golden: number
  season: Season
}

const TIMES: Record<string, number> = { night: 1, dawn: 6.5, day: 13, dusk: 18.5 }
const SEASONS: Season[] = ['winter', 'spring', 'summer', 'autumn']

function smooth(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** Daylight for an hour of the day (0..24): dark 20:30–5:30, full 8:00–17:30. */
export function lightAt(hour: number): number {
  return smooth(5.5, 8, hour) * (1 - smooth(17.5, 20.5, hour))
}

export function seasonOf(month: number): Season {
  // northern-hemisphere months: Dec–Feb winter, Mar–May spring, …
  return SEASONS[Math.floor(((month + 1) % 12) / 3)]
}

let override: { hour?: number; season?: Season } | null = null
function readOverride() {
  if (override) return override
  override = {}
  if (typeof location === 'undefined') return override
  const q = new URLSearchParams(location.search)
  const t = q.get('time')
  if (t && t in TIMES) override.hour = TIMES[t]
  const s = q.get('season') as Season | null
  if (s && SEASONS.includes(s)) override.season = s
  return override
}

export function ambienceAt(d: Date): Ambience {
  const o = readOverride()
  const hour = o.hour ?? d.getHours() + d.getMinutes() / 60
  const light = lightAt(hour)
  const golden = Math.max(0, 1 - Math.abs(hour - 7) / 1.6, 1 - Math.abs(hour - 19) / 1.6)
  return { light, golden, season: o.season ?? seasonOf(d.getMonth()) }
}

// ---- colours ----

type RGB = [number, number, number]
const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
const css = (c: RGB) => `rgb(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])})`

const NIGHT: RGB[] = ['#0b0f22', '#141a33', '#1b2142'].map(hex)
const DAY: RGB[] = ['#5aa6e8', '#8cc4ef', '#bfe0f5'].map(hex)
const GOLD: RGB[] = ['#3a3466', '#c77a5c', '#f2b36b'].map(hex)

/** The three sky gradient stops (top, middle, horizon) for an ambience. */
export function skyStops(a: Ambience): string[] {
  return [0, 1, 2].map((i) => css(mix(mix(NIGHT[i], DAY[i], a.light), GOLD[i], a.golden * 0.55)))
}

/** The tint laid over the whole scene: deep blue at night, warm at dawn and dusk, clear by day. */
export function shade(a: Ambience): string {
  const night = 0.34 * (1 - a.light)
  if (a.golden > 0.05 && a.light > 0.05) return `rgba(255,150,80,${(0.1 * a.golden).toFixed(3)})`
  return `rgba(16,20,52,${night.toFixed(3)})`
}

/** Season tint over the scene: a cold wash in winter, a warm one in autumn. */
export function seasonWash(s: Season): string | null {
  if (s === 'winter') return 'rgba(215,232,255,0.13)'
  if (s === 'autumn') return 'rgba(255,170,70,0.08)'
  if (s === 'spring') return 'rgba(255,210,235,0.05)'
  return null
}

// ---- weather, drawn in screen space ----

export type Flake = { x: number; y: number; vx: number; vy: number; r: number; p: number; c: string }

const COLORS: Record<Season, string[]> = {
  winter: ['#ffffff', '#e8f1ff'],
  spring: ['#ffc7de', '#ffe3ee', '#fff6fb'],
  summer: ['#fff27a', '#d9ff7a'],
  autumn: ['#e8893a', '#c9562e', '#f2b84b'],
}

export function makeFlakes(s: Season, n: number): Flake[] {
  const out: Flake[] = []
  for (let i = 0; i < n; i++) {
    const cs = COLORS[s]
    out.push({
      x: Math.random(),
      y: Math.random(),
      vx: s === 'summer' ? 0 : s === 'autumn' ? 0.02 + Math.random() * 0.03 : (Math.random() - 0.5) * 0.02,
      vy: s === 'summer' ? 0 : s === 'winter' ? 0.03 + Math.random() * 0.04 : 0.025 + Math.random() * 0.03,
      r: s === 'winter' ? (Math.random() < 0.3 ? 3 : 2) : s === 'summer' ? 2 : 3,
      p: Math.random() * Math.PI * 2,
      c: cs[Math.floor(Math.random() * cs.length)],
    })
  }
  return out
}

/** How many weather flakes a season shows; summer shows fireflies only after dark. */
export function flakeCount(a: Ambience): number {
  if (a.season === 'summer') return Math.round(40 * (1 - a.light))
  return a.season === 'winter' ? 90 : a.season === 'autumn' ? 36 : 30
}

export function stepFlakes(fl: Flake[], s: Season, dt: number, t: number) {
  for (const f of fl) {
    if (s === 'summer') {
      // fireflies drift in small loops
      f.x += Math.cos(t * 0.6 + f.p) * 0.004 * dt
      f.y += Math.sin(t * 0.8 + f.p) * 0.004 * dt
    } else {
      f.x += (f.vx + Math.sin(t * 1.4 + f.p) * 0.012) * dt
      f.y += f.vy * dt
    }
    if (f.y > 1.02) f.y -= 1.04
    if (f.x > 1.02) f.x -= 1.04
    if (f.x < -0.02) f.x += 1.04
  }
}
