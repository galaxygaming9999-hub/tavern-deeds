import type { Plot, Rules } from './chain'
import { config, UGNOT } from './config'

// These mirror the realm's rules (engine.gno) for display only. The realm
// decides everything; the app never trusts its own maths for money.

export function fmtGnot(ugnot: number, maxDecimals = 3): string {
  const neg = ugnot < 0
  const v = Math.abs(ugnot) / UGNOT
  let s = v.toFixed(maxDecimals).replace(/\.?0+$/, '')
  if (s === '0' && v > 0) s = '<' + (1 / 10 ** maxDecimals).toFixed(maxDecimals)
  return (neg ? '-' : '') + s + ' GNOT'
}

export function periodTax(price: number, r: Rules): number {
  return Math.floor((price * r.taxBps) / 10_000)
}

export function minDeposit(price: number, r: Rules): number {
  return periodTax(price, r) * r.minDepositPeriods
}

export function taxPct(r: Rules): string {
  return (r.taxBps / 100).toString() + '%'
}

/** Blocks the plot's deposit still covers at its price. */
export function blocksLeft(p: Plot, r: Rules): number {
  const pt = periodTax(p.price, r)
  return pt > 0 ? Math.floor((p.deposit * r.periodBlocks) / pt) : 0
}

export function blocksToTime(blocks: number): string {
  const s = blocks * config.blockSeconds
  if (s < 90) return `${Math.round(s)}s`
  if (s < 5400) return `${Math.round(s / 60)} min`
  if (s < 172800) return `${Math.round(s / 3600)} h`
  return `${Math.round(s / 86400)} days`
}

/** Same rule as HatIndex in svg.gno: sum of the address characters, mod 5. */
export function hatIndex(addr: string): number {
  let sum = 0
  for (let i = 0; i < addr.length; i++) sum += addr.charCodeAt(i)
  return sum % 5
}

export const HATS = ['#d6453d', '#5fa83a', '#3d6fd6', '#8a4fd6', '#2fb3a6']
export const HAT_NAMES = ['Crimson', 'Moss', 'Cobalt', 'Violet', 'Teal']

/** Crop growth from tends: 0 bare soil, 1 sprout, 2 shrub, 3 flowering, 4 golden. */
export function growthStage(tends: number): number {
  if (tends <= 0) return 0
  if (tends < 3) return 1
  if (tends < 10) return 2
  if (tends < 30) return 3
  return 4
}

export const STAGE_NAMES = ['Bare soil', 'Sprout', 'Shrub', 'In bloom', 'Golden']
export const STAGE_NEXT = [1, 3, 10, 30, Infinity]

/**
 * Harvest levels never end. Level 1 is Golden, at 30 tends; each level after
 * costs 10 more tends than the one before: 30, 70, 120, 180, 250, 330, …
 * Read from the tends the realm counts. The money side of tending is the
 * realm's: each tend in the last day adds to a lot's dividend share (careOf).
 */
export function levelAt(level: number): number {
  const k = level - 1
  return 30 + 30 * k + 5 * k * (k + 1)
}

/** The harvest level a tend count has reached: 0 below Golden. */
export function harvestLevel(tends: number): number {
  let l = 0
  while (tends >= levelAt(l + 1)) l++
  return l
}

const TITLES = ['', 'Farmhand', 'Grower', 'Gardener', 'Harvester', 'Orchard keeper', 'Master grower', 'Harvest lord', 'Keeper of the fields']

/** The title a harvest level carries; past the list, the last title with a number. */
export function levelTitle(level: number): string {
  if (level < TITLES.length) return TITLES[level]
  return `${TITLES[TITLES.length - 1]} ${level - TITLES.length + 2}`
}

/** Golden sheaves stacked on the lot: one per level past the first, up to five. */
export function sheaves(tends: number): number {
  return Math.min(5, Math.max(0, harvestLevel(tends) - 1))
}

/** The next tend count that brings a new stage or level. There always is one. */
export function nextGoal(tends: number): number {
  for (const n of STAGE_NEXT.filter(Number.isFinite)) if (tends < n) return n
  return levelAt(harvestLevel(tends) + 1)
}

/** Where the current stage or level started, for a progress bar. */
export function goalFrom(tends: number): number {
  const l = harvestLevel(tends)
  if (l > 0) return levelAt(l)
  return [0, ...STAGE_NEXT.filter(Number.isFinite)].filter((n) => n <= tends).pop() ?? 0
}

/** Stage name, plus the level once Golden: "Golden · Lv 3 Gardener". */
export function cropName(tends: number): string {
  const l = harvestLevel(tends)
  return STAGE_NAMES[growthStage(tends)] + (l > 0 ? ` · Lv ${l} ${levelTitle(l)}` : '')
}

/** How the lot ranks by tends in its world: 1 is the best-tended. */
export function tendRank(p: Plot, plots: Plot[]): number {
  return 1 + plots.filter((q) => q.tends > p.tends).length
}

/** A plot not tended for a day wilts. */
export function isWilted(p: Plot, height: number, r: Rules): boolean {
  return p.tends > 0 && height - p.lastTend > r.periodBlocks
}

/** Tends over the last period at a height, as the realm counts them (v6 recentTends). */
export function recentTends(p: Plot, height: number, r: Rules): number {
  if (p.tendDay === undefined) return p.recentTends ?? 0
  const P = r.periodBlocks
  const day = Math.floor(height / P)
  let cur = 0
  let prev = 0
  if (p.tendDay === day) {
    cur = p.tendCur ?? 0
    prev = p.tendPrev ?? 0
  } else if (p.tendDay === day - 1) prev = p.tendCur ?? 0
  else return 0
  return cur + Math.floor((prev * (P - (height % P))) / P)
}

export type Care = {
  /** tends counted toward the share (v5: 1 when tended) */
  recent: number
  /** tends for the full share */
  full: number
  /** the lot's dividend share as a multiple of an untended lot's: 1 to 2 */
  mult: number
  /** v7: blocks until the next tend counts toward care (0: it counts now) */
  wait: number
}

/**
 * A lot's care and dividend share. v6: one more share per tend in the last
 * day, up to 2× at fullCareTends; v5: 2× when tended within a day. Null
 * before v5, where every lot earns the same.
 */
export function careOf(p: Plot, height: number, r: Rules): Care | null {
  if (r.fullCareTends && r.baseShares) {
    const recent = recentTends(p, height, r)
    const full = r.fullCareTends
    const gap = r.careGapBlocks ?? 0
    const wait = gap && p.lastCare ? Math.max(0, p.lastCare + gap - height) : 0
    return { recent, full, mult: (r.baseShares + Math.min(recent, full)) / r.baseShares, wait }
  }
  if (r.tendedShares && r.wiltedShares && r.tendedShares !== r.wiltedShares) {
    const t = p.lastTend > 0 && height - p.lastTend <= r.periodBlocks
    return { recent: t ? 1 : 0, full: 1, mult: t ? r.tendedShares / r.wiltedShares : 1, wait: 0 }
  }
  return null
}

/** "1.37×" */
export function fmtMult(m: number): string {
  return `${m.toFixed(2)}×`
}

/**
 * Whether a lot has any care counting toward its share. Older realms split
 * dividends equally, so it is always true there.
 */
export function isTended(p: Plot, height: number, r: Rules): boolean {
  const c = careOf(p, height, r)
  return !c || c.recent > 0
}

/** Blocks until a tended lot drops to the wilted share; 0 when already there. */
export function blocksTillWilt(p: Plot, height: number, r: Rules): number {
  return p.lastTend > 0 ? Math.max(0, p.lastTend + r.periodBlocks - height) : 0
}

/** True when the realm pays tended lots more (v5, v6 and the demo). */
export function sharesRule(r: Rules): boolean {
  return !!r.fullCareTends || (!!r.tendedShares && r.tendedShares !== r.wiltedShares)
}

/** One line on a lot's share, for its holder. */
export function careLine(c: Care): string {
  if (c.full === 1) return c.recent ? '🌱 Tended: full dividend share' : '🥀 Wilted: half the dividend share. One tend restores it.'
  if (c.recent >= c.full) return `🌱 Full care: ${fmtMult(c.mult)} dividend share. Care fades over a day, so keep tending.`
  if (c.recent === 0) return `🥀 Untended: ${fmtMult(c.mult)} share. Each tend adds 1%, up to 2× at ${c.full} tends in a day.`
  if (c.wait > 0) return `🌿 ${fmtMult(c.mult)} share from ${c.recent} tends. The next tend counts for care in about ${Math.ceil((c.wait * config.blockSeconds) / 10) * 10} s; tapping sooner still grows your crop.`
  return `🌿 ${fmtMult(c.mult)} dividend share from ${c.recent} tends in the last day. ${c.full - c.recent} more for 2×.`
}

export function shortAddr(a: string): string {
  return a.length > 14 ? a.slice(0, 7) + '…' + a.slice(-4) : a
}

export function parseGnot(input: string): number | null {
  const t = input.trim().replace(/gnot$/i, '').trim()
  if (!/^\d+(\.\d{0,6})?$/.test(t)) return null
  const [w, f = ''] = t.split('.')
  return Number(w) * UGNOT + Number((f + '000000').slice(0, 6))
}
