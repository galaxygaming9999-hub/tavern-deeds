// sim.ts: the demo chain. With ?demo in the address, the game plays against
// this in-browser copy of the realm instead of Onyx, so anyone can try it with
// no wallet and no testnet GNOT.
//
// The rules are a line-for-line port of deeds/engine.gno and the state reads
// return exactly what deeds/api.gno serves, so the game code above it does not
// know the difference. Blocks are produced on a timer, transactions wait in a
// mempool for the next one, and a few simulated neighbours keep the village
// busy. Nothing here touches a real network.

import type { BlockHead, BlockInfo, BoardState, PlayerState, WorldsState } from './chain'
import type { TrackedTx } from './wallet'

// ---- rules: the same constants as engine.gno ----

const SIZE = 12
const NUM = SIZE * SIZE
const MIN_PRICE = 1_000_000
const MAX_PRICE = 100_000_000_000
const TAX_BPS = 200
const PERIOD = 23_400
const MIN_DEPOSIT_PERIODS = 1
const BASE_SHARES = 100 // every lot; one more per tend in the last period
const FULL_CARE_TENDS = 100 // up to this many: 2× at full care
const CARE_GAP = 20 // v7: a tend counts toward care only this many blocks after the last counted one
const MAX_SHARES = BASE_SHARES + FULL_CARE_TENDS
const MAX_LABEL = 24
const MAX_HOLDERS = 50
const MAX_ACTIVITY = 20
const DEFAULT_EMOJI = '🏠'
const PALETTE = [
  '🏠', '🍺', '🍷', '🧀', '🍄', '🐉', '🗡', '🛡',
  '🏰', '🌲', '🔥', '💎', '🎲', '🎻', '👑', '🐸',
  '🦉', '🌙', '⭐', '🍀', '🪙', '🌻', '🐺', '🧙',
]

const BLOCK_MS = 2000
const START_HEIGHT = 1_672_400
export const DEMO_START_BALANCE = 25_000_000

type Plot = {
  owner: string
  price: number
  deposit: number
  lastHeight: number
  taxRem: number // tax accrued below one ugnot, in 1/PERIOD ugnot
  divSnapshot: number
  paidFor: number
  taxPaid: number
  acquired: number
  sales: number
  emoji: string
  label: string
  tends: number
  lastTend: number
  shares: number // of the dividend pool at the last payout
  careSnap: number
  tendDay: number
  tendCur: number
  tendPrev: number
  lastCare: number // block of the last tend that counted toward care
}

type World = {
  plots: (Plot | null)[]
  owned: number
  acc: number // dividend per lot, for its BASE_SHARES
  accCare: number // dividend per care share (a lot's shares above BASE_SHARES)
  shares: number
  dust: number
  earned: Record<string, number>
  totalTax: number
  totalFees: number
  totalVolume: number
  totalSales: number
  totalTends: number
  txCount: number
  activity: string[]
  holders: number
  lotsOf: Record<string, number>
  settledAt: number // tax settled and paid out up to this block
}

type State = {
  worlds: World[]
  seats: Record<string, number>
  balances: Record<string, number>
  tendsBy: Record<string, number>
  bank: Record<string, number> // coins in each account, outside the realm
  height: number
}

type Transfer = { to: string; amount: number }

/** Tends over the last period: this period's, plus the part of the last one still within it. */
function recentTends(p: Plot, h: number): number {
  const day = Math.floor(h / PERIOD)
  let cur = 0
  let prev = 0
  if (p.tendDay === day) {
    cur = p.tendCur
    prev = p.tendPrev
  } else if (p.tendDay === day - 1) prev = p.tendCur
  else return 0
  return cur + idiv(prev * (PERIOD - (h % PERIOD)), PERIOD)
}

function countTend(p: Plot, h: number) {
  const day = Math.floor(h / PERIOD)
  if (p.tendDay === day - 1) {
    p.tendPrev = p.tendCur
    p.tendCur = 0
  } else if (p.tendDay !== day) {
    p.tendPrev = 0
    p.tendCur = 0
  }
  p.tendDay = day
  p.tendCur++
}

function newWorld(): World {
  return {
    plots: Array(NUM).fill(null),
    settledAt: 0,
    owned: 0,
    acc: 0,
    accCare: 0,
    shares: 0,
    dust: 0,
    earned: {},
    totalTax: 0,
    totalFees: 0,
    totalVolume: 0,
    totalSales: 0,
    totalTends: 0,
    txCount: 0,
    activity: [],
    holders: 0,
    lotsOf: {},
  }
}

// Integer division that truncates toward zero, as Go's does.
const idiv = (a: number, b: number) => Math.trunc(a / b)

export function fmtG(ugnot: number): string {
  const neg = ugnot < 0 ? '-' : ''
  const u = Math.abs(ugnot)
  const whole = Math.floor(u / 1_000_000)
  const frac = u % 1_000_000
  if (frac === 0) return `${neg}${whole} GNOT`
  return `${neg}${whole}.${String(frac).padStart(6, '0').replace(/0+$/, '')} GNOT`
}

function short(a: string): string {
  return a.length <= 12 ? a : a.slice(0, 7) + '…' + a.slice(-4)
}

const periodTax = (price: number) => idiv(price * TAX_BPS, 10_000)
const minDeposit = (price: number) => periodTax(price) * MIN_DEPOSIT_PERIODS

/** Tax owed and the sub-ugnot remainder carried to the next settlement (engine.gno owedTax). */
function owedTax(p: Plot, h: number): [number, number] {
  const blocks = h - p.lastHeight
  if (blocks <= 0) return [0, p.taxRem]
  const pt = periodTax(p.price)
  if (pt <= 0) return [0, p.taxRem]
  if (idiv(blocks, PERIOD) >= idiv(p.deposit, pt) + 1) return [p.deposit, 0]
  const part = pt * (blocks % PERIOD) + p.taxRem
  const tax = pt * idiv(blocks, PERIOD) + idiv(part, PERIOD)
  if (tax >= p.deposit) return [p.deposit, 0]
  return [tax, part % PERIOD]
}

class RealmError extends Error {}
const fail = (msg: string): never => {
  throw new RealmError(msg)
}

/** The realm's rules, run against one State. A port of engine.gno and deeds.gno. */
class Realm {
  s: State
  wd: World
  constructor(s: State) {
    this.s = s
    this.wd = s.worlds[0]
  }

  // ---- worlds ----
  openWorld(): number {
    const i = this.s.worlds.findIndex((w) => w.holders < MAX_HOLDERS)
    return i >= 0 ? i : this.s.worlds.length
  }
  seatOf(a: string): number {
    return this.s.seats[a] ?? -1
  }
  homeWorld(a: string): number {
    const s = this.seatOf(a)
    return s >= 0 ? s : this.openWorld()
  }
  enter(w: number) {
    if (w < 0 || w > this.s.worlds.length) fail(`there is no world ${w + 1}`)
    if (w === this.s.worlds.length) {
      if (this.openWorld() !== w) fail(`world ${this.openWorld() + 1} has free seats: play there first`)
      this.s.worlds.push(newWorld())
    }
    this.wd = this.s.worlds[w]
  }
  view(w: number): boolean {
    if (w < 0 || w >= this.s.worlds.length) return false
    this.wd = this.s.worlds[w]
    return true
  }
  mustView(world: number) {
    if (!this.view(world - 1)) fail(`there is no world ${world}`)
  }
  gainLot(a: string) {
    const n = this.wd.lotsOf[a] ?? 0
    this.wd.lotsOf[a] = n + 1
    if (n === 0) {
      this.wd.holders++
      this.s.seats[a] = this.s.worlds.indexOf(this.wd)
    }
  }
  loseLot(a: string) {
    const n = this.wd.lotsOf[a] ?? 0
    if (n <= 1) {
      delete this.wd.lotsOf[a]
      this.wd.holders--
      delete this.s.seats[a]
      return
    }
    this.wd.lotsOf[a] = n - 1
  }

  // ---- helpers ----
  index(x: number, y: number): number {
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= SIZE || y >= SIZE)
      fail(`plot (${x},${y}) is off the board`)
    return y * SIZE + x
  }
  checkPrice(p: number) {
    if (!(p >= MIN_PRICE && p <= MAX_PRICE)) fail(`price must be between ${fmtG(MIN_PRICE)} and ${fmtG(MAX_PRICE)}`)
  }
  logf(line: string) {
    this.wd.activity = [line, ...this.wd.activity].slice(0, MAX_ACTIVITY)
  }
  // BASE_SHARES plus one per tend in the last period, up to FULL_CARE_TENDS
  // (engine.gno sharesAt and recentTends).
  sharesAt(p: Plot, h: number): number {
    return BASE_SHARES + Math.min(recentTends(p, h), FULL_CARE_TENDS)
  }
  unclaimed(w: World, p: Plot): number {
    return w.acc - p.divSnapshot + (w.accCare - p.careSnap) * (p.shares - BASE_SHARES)
  }
  refreshShares(h: number) {
    for (const p of this.wd.plots) {
      if (!p) continue
      const s = this.sharesAt(p, h)
      if (s !== p.shares) {
        this.creditDividends(p)
        this.wd.shares += s - p.shares
        p.shares = s
      }
    }
  }
  distribute(amount: number, h: number) {
    this.refreshShares(h)
    const total = amount + this.wd.dust
    const w = this.wd
    if (w.owned === 0) {
      w.dust = total
      return
    }
    // two exact pools, as engine.gno distribute
    const care = w.shares - BASE_SHARES * w.owned
    const base = care > 0 ? idiv(total * (BASE_SHARES * w.owned), w.shares) : total
    const per = idiv(base, w.owned)
    w.acc += per
    let rest = total - per * w.owned
    if (care > 0) {
      const pc = idiv(rest, care)
      w.accCare += pc
      rest -= pc * care
    }
    w.dust = rest
  }
  placePlot(i: number, p: Plot, h: number) {
    p.shares = this.sharesAt(p, h)
    p.divSnapshot = this.wd.acc
    p.careSnap = this.wd.accCare
    this.wd.plots[i] = p
    this.wd.owned++
    this.wd.shares += p.shares
  }
  removePlot(i: number) {
    const p = this.wd.plots[i]!
    this.creditDividends(p)
    this.wd.shares -= p.shares
    this.wd.plots[i] = null
    this.wd.owned--
  }
  creditDividends(p: Plot) {
    const pending = this.unclaimed(this.wd, p)
    if (pending > 0) {
      this.s.balances[p.owner] = (this.s.balances[p.owner] ?? 0) + pending
      this.wd.earned[p.owner] = (this.wd.earned[p.owner] ?? 0) + pending
    }
    p.divSnapshot = this.wd.acc
    p.careSnap = this.wd.accCare
  }
  settleAll(h: number) {
    let collected = 0
    this.wd.plots.forEach((p, i) => {
      if (!p) return
      const [tax, rem] = owedTax(p, h)
      p.taxRem = rem
      p.deposit -= tax
      p.taxPaid += tax
      if (h > p.lastHeight) p.lastHeight = h
      collected += tax
      if (p.deposit <= 0) {
        this.logf(`🔨 (${i % SIZE},${Math.floor(i / SIZE)}) foreclosed from ${short(p.owner)}: deposit ran out`)
        this.loseLot(p.owner)
        this.removePlot(i)
      }
    })
    this.wd.totalTax += collected
    this.distribute(collected, h)
    if (h > (this.wd.settledAt ?? 0)) this.wd.settledAt = h
  }
  ownedPlot(caller: string, i: number): Plot {
    const p = this.wd.plots[i]
    if (!p) return fail('this plot has no owner')
    if (p.owner !== caller) fail('you do not own this plot')
    return p
  }

  // ---- actions (engine.gno) ----
  buy(caller: string, x: number, y: number, newPrice: number, maxCost: number, sent: number, h: number): Transfer[] {
    const i = this.index(x, y)
    this.checkPrice(newPrice)
    this.settleAll(h)
    const p = this.wd.plots[i]
    let cost = MIN_PRICE
    if (p) {
      if (p.owner === caller) fail('you already own this plot: use SetPrice to change its price')
      cost = p.price
    }
    if (cost > maxCost) fail(`the price is now ${fmtG(cost)}, above your limit of ${fmtG(maxCost)}`)
    const s = this.seatOf(caller)
    if (s >= 0 && this.s.worlds[s] !== this.wd) fail(`your lots are in world ${s + 1}: you hold lots in one world at a time`)
    if ((this.wd.lotsOf[caller] ?? 0) === 0 && this.wd.holders >= MAX_HOLDERS) {
      const sellerLeaves = !!p && (this.wd.lotsOf[p.owner] ?? 0) === 1
      if (!sellerLeaves) fail(`this world is full (${MAX_HOLDERS} holders): newcomers play in world ${this.openWorld() + 1}`)
    }
    const need = cost + minDeposit(newPrice)
    if (sent < need) fail(`send at least ${fmtG(need)} (cost ${fmtG(cost)} + deposit ${fmtG(minDeposit(newPrice))})`)
    const out: Transfer[] = []
    let sales = 0
    if (!p) {
      this.distribute(cost, h)
      this.wd.totalFees += cost
      this.logf(`🌱 ${short(caller)} claimed (${x},${y}) and priced it at ${fmtG(newPrice)}`)
    } else {
      out.push({ to: p.owner, amount: cost + p.deposit })
      const profit = cost - p.paidFor
      if (profit > 0) this.wd.earned[p.owner] = (this.wd.earned[p.owner] ?? 0) + profit
      sales = p.sales + 1
      this.wd.totalSales++
      this.loseLot(p.owner)
      this.removePlot(i)
      this.logf(`💰 ${short(caller)} bought (${x},${y}) from ${short(p.owner)} for ${fmtG(cost)}`)
    }
    this.wd.totalVolume += cost
    this.gainLot(caller)
    this.placePlot(i, {
      owner: caller, price: newPrice, deposit: sent - cost, lastHeight: h, taxRem: 0, divSnapshot: 0,
      paidFor: cost, taxPaid: 0, acquired: h, sales, emoji: DEFAULT_EMOJI, label: '', tends: 0, lastTend: 0, shares: 0, careSnap: 0, tendDay: 0, tendCur: 0, tendPrev: 0, lastCare: 0,
    }, h)
    return out
  }
  setPrice(caller: string, x: number, y: number, newPrice: number, h: number) {
    const i = this.index(x, y)
    this.checkPrice(newPrice)
    this.settleAll(h)
    const p = this.ownedPlot(caller, i)
    const old = p.price
    p.price = newPrice
    this.logf(`🏷 ${short(caller)} repriced (${x},${y}): ${fmtG(old)} → ${fmtG(newPrice)}`)
  }
  topUp(caller: string, x: number, y: number, sent: number, h: number) {
    const i = this.index(x, y)
    if (sent <= 0) fail('send some ugnot to add to the deposit')
    this.settleAll(h)
    this.ownedPlot(caller, i).deposit += sent
  }
  withdraw(caller: string, x: number, y: number, amount: number, h: number): Transfer[] {
    const i = this.index(x, y)
    this.settleAll(h)
    const p = this.ownedPlot(caller, i)
    if (amount <= 0 || amount >= p.deposit)
      fail(`amount must be above 0 and below your deposit of ${fmtG(p.deposit)} (use Abandon to take it all and give up the plot)`)
    p.deposit -= amount
    return [{ to: caller, amount }]
  }
  abandon(caller: string, x: number, y: number, h: number): Transfer[] {
    const i = this.index(x, y)
    this.settleAll(h)
    const p = this.ownedPlot(caller, i)
    const refund = p.deposit
    this.loseLot(caller)
    this.removePlot(i)
    this.logf(`🚪 ${short(caller)} abandoned (${x},${y})`)
    return refund > 0 ? [{ to: caller, amount: refund }] : []
  }
  decorate(caller: string, x: number, y: number, emoji: string, label: string, h: number) {
    const i = this.index(x, y)
    if (!PALETTE.includes(emoji)) fail('emoji must be one of: ' + PALETTE.join(' '))
    this.settleAll(h)
    const p = this.ownedPlot(caller, i)
    p.emoji = emoji
    p.label = label.replace(/[^a-zA-Z0-9 \-.!?']/g, '').slice(0, MAX_LABEL).trim()
  }
  tend(caller: string, x: number, y: number, h: number) {
    const i = this.index(x, y)
    this.ownedPlot(caller, i)
    // v7: the first tend in a block pays out the tax so far at the shares held while it built up
    if ((this.wd.settledAt ?? 0) < h) this.settleAll(h)
    const p = this.ownedPlot(caller, i)
    p.tends++
    p.lastTend = h
    if (!p.lastCare || h - p.lastCare >= CARE_GAP) {
      countTend(p, h)
      p.lastCare = h
    }
    this.wd.totalTends++
    this.s.tendsBy[caller] = (this.s.tendsBy[caller] ?? 0) + 1
  }
  claim(caller: string, h: number): Transfer[] {
    const s = this.seatOf(caller)
    if (s >= 0) {
      this.wd = this.s.worlds[s]
      this.settleAll(h)
      for (const p of this.wd.plots) if (p && p.owner === caller) this.creditDividends(p)
    }
    const amt = this.s.balances[caller] ?? 0
    if (amt <= 0) fail('nothing to claim yet')
    this.s.balances[caller] = 0
    return [{ to: caller, amount: amt }]
  }
  pendingFor(a: string): number {
    let total = this.s.balances[a] ?? 0
    const s = this.seatOf(a)
    if (s < 0) return total
    const w = this.s.worlds[s]
    for (const p of w.plots) if (p && p.owner === a) total += this.unclaimed(w, p)
    return total
  }

  /** One public call, as deeds.gno runs it. `send` has already left the caller's bank. */
  call(caller: string, method: string, args: string[], send: number, h: number): Transfer[] {
    const n = (k: number) => {
      const v = Number(args[k])
      if (!Number.isInteger(v)) fail(`invalid argument ${k + 1}`)
      return v
    }
    const noSend = () => {
      if (send > 0) fail('this action takes no coins')
    }
    let out: Transfer[] = []
    switch (method) {
      case 'Buy':
        this.enter(n(0) - 1)
        out = this.buy(caller, n(1), n(2), n(3), n(4), send, h)
        break
      case 'SetPrice':
        this.mustView(n(0))
        noSend()
        this.setPrice(caller, n(1), n(2), n(3), h)
        break
      case 'TopUp':
        this.mustView(n(0))
        this.topUp(caller, n(1), n(2), send, h)
        break
      case 'Withdraw':
        this.mustView(n(0))
        noSend()
        out = this.withdraw(caller, n(1), n(2), n(3), h)
        break
      case 'Abandon':
        this.mustView(n(0))
        noSend()
        out = this.abandon(caller, n(1), n(2), h)
        break
      case 'Decorate':
        this.mustView(n(0))
        noSend()
        this.decorate(caller, n(1), n(2), args[3] ?? '', args[4] ?? '', h)
        break
      case 'Tend':
        this.mustView(n(0))
        noSend()
        this.tend(caller, n(1), n(2), h)
        break
      case 'Claim':
        noSend()
        out = this.claim(caller, h)
        break
      case 'Poke':
        this.mustView(n(0))
        noSend()
        this.settleAll(h)
        break
      default:
        fail(`unknown function ${method}`)
    }
    if (method !== 'Claim') this.wd.txCount++
    else {
      const s = this.seatOf(caller)
      if (s >= 0) this.s.worlds[s].txCount++
    }
    return out
  }

  // ---- reads (api.gno) ----
  state(world: number): BoardState | null {
    if (!this.view(world - 1)) return null
    const h = this.s.height
    const w = this.wd
    const plots: BoardState['plots'] = []
    w.plots.forEach((p, i) => {
      if (!p) return
      const [owed] = owedTax(p, h)
      plots.push({
        x: i % SIZE, y: Math.floor(i / SIZE), owner: p.owner, price: p.price, deposit: p.deposit - owed,
        paidFor: p.paidFor, taxPaid: p.taxPaid + owed, unclaimed: this.unclaimed(w, p), shares: p.shares, acquired: p.acquired,
        sales: p.sales, tends: p.tends, lastTend: p.lastTend, emoji: p.emoji, label: p.label,
        recentTends: recentTends(p, h), tendDay: p.tendDay, tendCur: p.tendCur, tendPrev: p.tendPrev, lastCare: p.lastCare,
      })
    })
    return {
      height: h, world, worlds: this.s.worlds.length, holders: w.holders, maxHolders: MAX_HOLDERS, owned: w.owned,
      accPerPlot: w.acc, totalTax: w.totalTax, totalFees: w.totalFees, totalVolume: w.totalVolume,
      totalSales: w.totalSales, totalTends: w.totalTends, txCount: w.txCount,
      rules: { size: SIZE, minPrice: MIN_PRICE, maxPrice: MAX_PRICE, taxBps: TAX_BPS, periodBlocks: PERIOD, minDepositPeriods: MIN_DEPOSIT_PERIODS, baseShares: BASE_SHARES, maxShares: MAX_SHARES, fullCareTends: FULL_CARE_TENDS, careGapBlocks: CARE_GAP, palette: PALETTE },
      plots, activity: [...w.activity],
    }
  }
  worlds(): WorldsState {
    return {
      maxHolders: MAX_HOLDERS,
      open: this.openWorld() + 1,
      worlds: this.s.worlds.map((w, i) => ({ world: i + 1, holders: w.holders, owned: w.owned })),
    }
  }
  player(a: string): PlayerState {
    let earned = 0
    for (const w of this.s.worlds) earned += w.earned[a] ?? 0
    return {
      address: a, seat: this.seatOf(a) + 1, home: this.homeWorld(a) + 1, pending: this.pendingFor(a), earned,
      tends: this.s.tendsBy[a] ?? 0,
    }
  }
}

// ---- the simulated chain ----

type PendingTx = { hash: string; from: string; method: string; args: string[]; send: number; to?: string }

// Gas the real realm uses for each call on Onyx, roughly, so the ticker and
// fees look like the real thing.
const GAS: Record<string, number> = {
  Tend: 6_100_000, Buy: 14_800_000, SetPrice: 9_600_000, TopUp: 9_300_000, Withdraw: 9_700_000,
  Abandon: 10_200_000, Decorate: 9_500_000, Claim: 10_400_000, Poke: 11_800_000, send: 120_000,
}
const gasFor = (m: string) => Math.round((GAS[m] ?? 9_000_000) * (0.97 + Math.random() * 0.06))
const feeFor = (gas: number) => Math.ceil(gas / 1000)

const BECH = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l'

// A small seeded random generator, so the opening village is the same every visit.
function mulberry32(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function fakeAddress(rnd: () => number): string {
  let s = 'g1'
  for (let i = 0; i < 38; i++) s += BECH[Math.floor(rnd() * BECH.length)]
  return s
}

function randHash(): string {
  const b = new Uint8Array(32)
  crypto.getRandomValues(b)
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('').toUpperCase()
}

const LABELS = [
  'Mushroom Patch', 'Sunny Corner', 'Old Oak Plot', 'The Ale Cellar', 'Moonlit Rows', 'Cheese Cave',
  'Dragon Watch', 'Lucky Clover', 'Fiddler Field', 'Owl Hollow', 'Wizard Garden', 'Frog Pond',
  'Gold Furrow', 'Star Meadow', 'Wolf Den', 'Hearth Lot', 'Crown Acre', 'Lantern Rows',
]

class SimChain {
  state: State
  blocks = new Map<number, BlockInfo>()
  mempool: PendingTx[] = []
  bots: string[] = []
  private rnd = Math.random
  private lastBotBuyOf = new Map<string, number>()

  constructor() {
    this.state = { worlds: [newWorld()], seats: {}, balances: {}, tendsBy: {}, bank: {}, height: START_HEIGHT - 60_000 }
    this.seed()
    this.state.height = START_HEIGHT
    this.blocks.set(START_HEIGHT, { height: START_HEIGHT, time: Date.now(), txHashes: [], results: [] })
    setInterval(() => this.produce(), BLOCK_MS)
  }

  get height() {
    return this.state.height
  }

  /** The opening village: neighbours who have been playing for a few days. */
  private seed() {
    const r = mulberry32(20261217)
    for (let i = 0; i < 24; i++) this.bots.push(fakeAddress(r))
    for (const b of this.bots) this.state.bank[b] = 5_000_000_000
    const realm = new Realm(this.state)
    type Ev = { h: number; run: () => void }
    const evs: Ev[] = []
    const lots = Array.from({ length: NUM }, (_, i) => i).sort(() => r() - 0.5)
    let li = 0
    this.bots.forEach((b, bi) => {
      const count = 1 + Math.floor(r() * 3)
      for (let k = 0; k < count && li < 46; k++) {
        const i = lots[li++]
        const x = i % SIZE, y = Math.floor(i / SIZE)
        const price = (2 + Math.floor(r() * 14)) * 1_000_000
        const wilts = bi % 9 === 4 && k === 0
        // a wilted crop was last tended more than a tax period ago
        const h = wilts ? START_HEIGHT - 58_000 + Math.floor(r() * 8_000) : START_HEIGHT - 58_000 + Math.floor(r() * 50_000)
        const tends = wilts ? 4 + Math.floor(r() * 6) : [0, 1, 2, 4, 7, 12, 18, 26, 34, 41][Math.floor(r() * 10)]
        evs.push({ h, run: () => realm.call(b, 'Buy', ['1', String(x), String(y), String(price), String(MAX_PRICE)], 0, h) })
        if (r() < 0.6) {
          const e = PALETTE[Math.floor(r() * PALETTE.length)]
          const l = LABELS[Math.floor(r() * LABELS.length)]
          evs.push({ h: h + 5, run: () => realm.call(b, 'Decorate', ['1', String(x), String(y), e, l], 0, h + 5) })
        }
        for (let t = 0; t < tends; t++) {
          const th = wilts ? h + 10 + t * 40 : START_HEIGHT - Math.floor(((tends - t) / tends) * Math.min(START_HEIGHT - h - 20, 20_000))
          evs.push({ h: th, run: () => realm.call(b, 'Tend', ['1', String(x), String(y)], 0, th) })
        }
      }
    })
    // a few buyouts, so lots have a sale history
    for (let k = 0; k < 6; k++) {
      const h = START_HEIGHT - 6_000 + k * 700
      const buyer = this.bots[(k * 7 + 3) % this.bots.length]
      evs.push({
        h,
        run: () => {
          const w = this.state.worlds[0]
          const i = w.plots.findIndex((p, j) => p && p.owner !== buyer && j % 5 === k % 5)
          if (i < 0) return
          const p = w.plots[i]!
          realm.call(buyer, 'Buy', ['1', String(i % SIZE), String(Math.floor(i / SIZE)), String(p.price * 2), String(p.price)], 0, h)
        },
      })
    }
    evs.sort((a, b) => a.h - b.h)
    for (const ev of evs) {
      // coins for seeded moves come straight from the neighbours' banks
      const before = this.state.height
      this.state.height = ev.h
      try {
        this.seedRun(realm, ev)
      } catch {
        /* a seeded move that no longer fits (lot taken, etc.) is skipped */
      }
      this.state.height = Math.max(before, ev.h)
    }
  }

  private seedRun(realm: Realm, ev: { h: number; run: () => void }) {
    // seeded Buys need coins sent: wrap call so Buy sends cost + a few weeks of deposit
    const orig = realm.call.bind(realm)
    realm.call = (caller, method, args, _send, h) => {
      let send = 0
      if (method === 'Buy') {
        const w = this.state.worlds[0]
        const i = Number(args[2]) * SIZE + Number(args[1])
        const cost = w.plots[i]?.price ?? MIN_PRICE
        send = cost + periodTax(Number(args[3])) * (18 + ((Number(args[1]) * 7 + Number(args[2]) * 3) % 20))
        this.state.bank[caller] -= send
      }
      const out = orig(caller, method, args, send, h)
      for (const t of out) this.state.bank[t.to] = (this.state.bank[t.to] ?? 0) + t.amount
      return out
    }
    try {
      ev.run()
    } finally {
      realm.call = orig
    }
  }

  fund(addr: string, ugnot: number) {
    this.state.bank[addr] = (this.state.bank[addr] ?? 0) + ugnot
  }

  /** Run a call against a copy of the state: the error it would hit, or null. */
  dryRun(from: string, method: string, args: string[], send: number): string | null {
    const copy = structuredClone(this.state)
    copy.height = this.state.height + 1
    const gas = gasFor(method)
    if ((copy.bank[from] ?? 0) < send + feeFor(gas)) return 'Not enough GNOT in your demo wallet.'
    try {
      new Realm(copy).call(from, method, args, send, copy.height)
      return null
    } catch (e) {
      return e instanceof Error ? e.message : String(e)
    }
  }

  submit(tx: PendingTx) {
    this.mempool.push(tx)
  }

  private execute(tx: PendingTx, h: number): { error: string | null; gasUsed: number } {
    const gasUsed = gasFor(tx.method)
    const fee = feeFor(gasUsed)
    const bank = this.state.bank
    if ((bank[tx.from] ?? 0) < fee + tx.send) return { error: 'insufficient funds', gasUsed: 0 }
    bank[tx.from] -= fee
    if (tx.method === 'send') {
      bank[tx.from] -= tx.send
      bank[tx.to!] = (bank[tx.to!] ?? 0) + tx.send
      return { error: null, gasUsed }
    }
    // run on a copy, keep it only if the call succeeds, as a failed tx changes nothing
    const copy = structuredClone(this.state)
    copy.bank[tx.from] -= tx.send
    try {
      const out = new Realm(copy).call(tx.from, tx.method, tx.args, tx.send, h)
      for (const t of out) copy.bank[t.to] = (copy.bank[t.to] ?? 0) + t.amount
      this.state = copy
      return { error: null, gasUsed }
    } catch (e) {
      return { error: e instanceof Error ? e.message : String(e), gasUsed }
    }
  }

  private produce() {
    this.neighbours()
    const h = this.state.height + 1
    this.state.height = h
    const txs = this.mempool.splice(0, this.mempool.length)
    const results = txs.map((t) => this.execute(t, h))
    this.blocks.set(h, { height: h, time: Date.now(), txHashes: txs.map((t) => t.hash), results })
    this.blocks.delete(h - 300)
  }

  /** The simulated neighbours: they tend, claim, reprice and now and then buy someone out. */
  private neighbours() {
    const r = this.rnd
    const w = this.state.worlds[0]
    const h = this.state.height
    const owned = w.plots.map((p, i) => ({ p, i })).filter((e): e is { p: Plot; i: number } => !!e.p)
    const botLots = owned.filter((e) => this.bots.includes(e.p.owner))
    const xy = (i: number) => [String(i % SIZE), String(Math.floor(i / SIZE))]
    const push = (from: string, method: string, args: string[], send = 0) =>
      this.submit({ hash: randHash(), from, method, args, send })

    if (botLots.length && r() < 0.5) {
      const e = botLots[Math.floor(r() * botLots.length)]
      push(e.p.owner, 'Tend', ['1', ...xy(e.i)])
    }
    if (r() < 0.06 && w.owned < 70) {
      const empty = w.plots.map((p, i) => (p ? -1 : i)).filter((i) => i >= 0)
      const bot = this.bots[Math.floor(r() * this.bots.length)]
      if (empty.length && (w.lotsOf[bot] ?? 0) < 3) {
        const i = empty[Math.floor(r() * empty.length)]
        const price = (2 + Math.floor(r() * 10)) * 1_000_000
        push(bot, 'Buy', ['1', ...xy(i), String(price), String(MIN_PRICE)], MIN_PRICE + periodTax(price) * 20)
      }
    }
    if (botLots.length && r() < 0.03) {
      const e = botLots[Math.floor(r() * botLots.length)]
      const price = Math.max(MIN_PRICE, Math.round((e.p.price * (0.8 + r() * 0.6)) / 100_000) * 100_000)
      push(e.p.owner, 'SetPrice', ['1', ...xy(e.i), String(price)])
    }
    // Harberger in action: a bargain gets bought, sooner the cheaper it is.
    // A newcomer's lot is safe for its first couple of minutes.
    if (r() < 0.02) {
      const cheap = owned.filter((e) => e.p.price <= 4_000_000 && h - e.p.acquired > 60 && h - (this.lastBotBuyOf.get(e.p.owner) ?? 0) > 150)
      if (cheap.length) {
        const e = cheap[Math.floor(r() * cheap.length)]
        const bot = this.bots.filter((b) => b !== e.p.owner && (w.lotsOf[b] ?? 0) < 4)[Math.floor(r() * 10)]
        if (bot) {
          const price = e.p.price * 2 + 1_000_000
          this.lastBotBuyOf.set(e.p.owner, h)
          push(bot, 'Buy', ['1', ...xy(e.i), String(price), String(e.p.price)], e.p.price + periodTax(price) * 20)
        }
      }
    }
  }

  // reads
  realm() {
    return new Realm(this.state)
  }
}

let chain: SimChain | null = null
export function sim(): SimChain {
  if (!chain) chain = new SimChain()
  return chain
}

export const simReads = {
  state: (world: number): BoardState => {
    const s = sim().realm().state(world)
    if (!s) throw new Error('no such world')
    return s
  },
  worlds: (): WorldsState => sim().realm().worlds(),
  player: (a: string): PlayerState => sim().realm().player(a),
  balance: (a: string): number => sim().state.bank[a] ?? 0,
  height: (): number => sim().height,
  block: (h: number): BlockInfo => {
    const b = sim().blocks.get(h)
    if (!b) throw new Error('block not found')
    return b
  },
  recent: (): BlockHead[] => {
    const top = sim().height
    const out: BlockHead[] = []
    for (let h = Math.max(1, top - 19); h <= top; h++) {
      const b = sim().blocks.get(h)
      if (b) out.push({ height: h, time: b.time, numTxs: b.txHashes.length })
    }
    return out
  },
}

// ---- the demo wallet: the same surface as TxEngine, signing nothing ----

const NO_DRY_RUN = new Set(['Tend', 'send'])

export class SimEngine {
  readonly address: string
  onChange: (tx: TrackedTx) => void = () => {}
  private nextId = 1

  constructor() {
    this.address = fakeAddress(Math.random)
    sim().fund(this.address, DEMO_START_BALANCE)
  }

  learn() {}
  learnFromError() {
    return false
  }
  resync() {}

  call(method: string, args: string[], opts: { label: string; send?: number; plot?: { x: number; y: number; world?: number } }): TrackedTx {
    return this.submit(method, args, opts.send ?? 0, opts.label, opts.plot)
  }

  send(to: string, ugnot: number, label: string): TrackedTx {
    return this.submit('send', [], ugnot, label, undefined, to)
  }

  /** Top the demo wallet back up. Pretend coins, so no limit. */
  topUp(ugnot = DEMO_START_BALANCE) {
    sim().fund(this.address, ugnot)
  }

  private submit(method: string, args: string[], send: number, label: string, plot?: TrackedTx['plot'], to?: string): TrackedTx {
    const tx: TrackedTx = { id: this.nextId++, label, method, status: 'signing', sentAt: Date.now(), plot }
    this.onChange({ ...tx })
    // a short pause stands in for signing and the simulation round trip
    setTimeout(() => {
      const err = NO_DRY_RUN.has(method) ? null : sim().dryRun(this.address, method, args, send)
      if (err) {
        tx.status = 'failed'
        tx.error = err
        tx.doneAt = Date.now()
      } else {
        tx.hash = randHash()
        tx.status = 'pending'
        tx.sentAt = Date.now()
        sim().submit({ hash: tx.hash, from: this.address, method, args, send, to })
      }
      this.onChange({ ...tx })
    }, 140)
    return tx
  }
}

/** For scripts/sim-check.ts, which runs the realm's own test scenarios against this port. */
export const __test = {
  realm: () => new Realm({ worlds: [newWorld()], seats: {}, balances: {}, tendsBy: {}, bank: {}, height: 0 }),
  periodTax,
  minDeposit,
  PERIOD,
  MIN_PRICE,
  MAX_HOLDERS,
  SIZE,
}
