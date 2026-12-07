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
 * Past Golden, a crop keeps going: each of these tend counts stacks one golden
 * sheaf on the lot. Display only, read from the tends the realm already counts.
 */
export const SHEAF_AT = [50, 100, 200, 400, 800]

export function sheaves(tends: number): number {
  return SHEAF_AT.filter((n) => tends >= n).length
}

/** The next tend count that changes how the lot looks, or null at the very top. */
export function nextGoal(tends: number): number | null {
  for (const n of [...STAGE_NEXT.filter(Number.isFinite), ...SHEAF_AT]) if (tends < n) return n
  return null
}

/** Stage name, plus sheaves once Golden: "Golden · 2 sheaves". */
export function cropName(tends: number): string {
  const s = sheaves(tends)
  return STAGE_NAMES[growthStage(tends)] + (s ? ` · ${s} ${s === 1 ? 'sheaf' : 'sheaves'}` : '')
}

/** How the lot ranks by tends in its world: 1 is the best-tended. */
export function tendRank(p: Plot, plots: Plot[]): number {
  return 1 + plots.filter((q) => q.tends > p.tends).length
}

/** A plot not tended for a day wilts (looks only; it has no effect on the rules). */
export function isWilted(p: Plot, height: number, r: Rules): boolean {
  return p.tends > 0 && height - p.lastTend > r.periodBlocks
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
