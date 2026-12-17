import { GnoJSONRPCProvider } from '@gnolang/gno-js-client'
import { config } from './config'
import { simReads } from './sim'
import { LEGACY } from './legacy'

// Shapes returned by the realm's api/state and api/player routes (api.gno).
export type Plot = {
  x: number
  y: number
  owner: string
  price: number
  deposit: number
  paidFor: number
  taxPaid: number
  unclaimed: number
  acquired: number
  sales: number
  tends: number
  lastTend: number
  emoji: string
  label: string
  /** v5+: its shares of the dividend pool at the last payout. */
  shares?: number
  /** v6: tends over the last period, and the counts behind it (care fades over a day). */
  recentTends?: number
  tendDay?: number
  tendCur?: number
  tendPrev?: number
  /** v7: block of the last tend that counted toward care. */
  lastCare?: number
}

export type Rules = {
  size: number
  minPrice: number
  maxPrice: number
  taxBps: number
  periodBlocks: number
  minDepositPeriods: number
  /** v5: shares a lot tended within the last period holds, and a wilted one. */
  tendedShares?: number
  wiltedShares?: number
  /** v6: every lot holds baseShares plus one per tend in the last period, up to maxShares at fullCareTends. */
  baseShares?: number
  maxShares?: number
  fullCareTends?: number
  /** v7: a tend counts toward care only this many blocks after the last counted one. */
  careGapBlocks?: number
  palette: string[]
}

export type BoardState = {
  height: number
  world: number // 1-based
  worlds: number // how many are open
  holders: number // different addresses holding lots in this world
  maxHolders: number
  owned: number
  accPerPlot: number
  totalTax: number
  totalFees: number
  totalVolume: number
  totalSales: number
  totalTends: number
  txCount: number
  rules: Rules
  plots: Plot[]
  activity: string[]
}

export type PlayerState = {
  address: string
  seat: number // world where this address holds lots, 0 if none
  home: number // its seat, or where a newcomer is placed
  pending: number
  earned: number
  tends: number
  /** Dividends still waiting in older versions of the village, claimed there. */
  oldPending?: { realm: string; amount: number }[]
}

let providerPromise: Promise<GnoJSONRPCProvider> | null = null

export function provider(): Promise<GnoJSONRPCProvider> {
  if (!providerPromise) {
    providerPromise = GnoJSONRPCProvider.create(config.rpc).catch((e) => {
      providerPromise = null
      throw e
    })
  }
  return providerPromise
}

/** The realm's Render output at a path, through the same polite RPC as everything else. */
async function render(path: string, realm = config.realm): Promise<string> {
  const r = await rpc<{ response: { ResponseBase: { Error: unknown; Data: string | null; Log: string } } }>('abci_query', {
    path: 'vm/qrender',
    data: toBase64(realm + ':' + path),
  })
  const rb = r.response.ResponseBase
  if (rb.Error) {
    // the chain has no package at this path (not deployed here, or not enabled yet)
    if (/InvalidPkgPath|InvalidFile/.test(JSON.stringify(rb.Error) + (rb.Log ?? ''))) throw new Error('no such package')
    throw new Error(readLog(rb.Log) || 'The realm could not be read.')
  }
  return fromBase64(rb.Data ?? '')
}

export async function readState(world: number): Promise<BoardState> {
  if (config.demo) return simReads.state(world)
  const b = JSON.parse(await render('api/state/' + world)) as BoardState
  return withHistory(b)
}

const carriesHistory = () => !config.demo && config.realm === LEGACY.into

/** World 1 of v4 is the v2 village moved in: count v2's history as its own. */
function withHistory(b: BoardState): BoardState {
  if (!carriesHistory() || b.world !== LEGACY.world) return b
  return {
    ...b,
    txCount: b.txCount + LEGACY.txCount,
    totalTax: b.totalTax + LEGACY.totalTax,
    totalFees: b.totalFees + LEGACY.totalFees,
    totalVolume: b.totalVolume + LEGACY.totalVolume,
    totalSales: b.totalSales + LEGACY.totalSales,
    totalTends: b.totalTends - LEGACY.importedTends + LEGACY.totalTends,
    activity: [...b.activity, ...LEGACY.activity],
  }
}

export type WorldsState = { maxHolders: number; open: number; worlds: { world: number; holders: number; owned: number }[] }

export async function readWorlds(): Promise<WorldsState> {
  if (config.demo) return simReads.worlds()
  return JSON.parse(await render('api/worlds')) as WorldsState
}

/**
 * Older versions of the village the app still reads, newest first, for each
 * realm it can point at. From v6 on the app reads the live realm alone: its
 * lifetime record is on chain, and coins left in old versions stay out of the
 * game, so they cannot flow back into the live village through it.
 */
export const OLD_REALMS: Record<string, string[]> = {
  'gno.land/r/g19hrk47hvfctv67ra7k0sruaxgdv3qyk0zlze0h/village/tavern/v5': ['gno.land/r/g19hrk47hvfctv67ra7k0sruaxgdv3qyk0zlze0h/village/tavern/v4', 'gno.land/r/g19hrk47hvfctv67ra7k0sruaxgdv3qyk0zlze0h/village/tavern/v2'],
  'gno.land/r/g19hrk47hvfctv67ra7k0sruaxgdv3qyk0zlze0h/village/tavern/v4': ['gno.land/r/g19hrk47hvfctv67ra7k0sruaxgdv3qyk0zlze0h/village/tavern/v2'],
}

export async function readPlayer(addr: string): Promise<PlayerState> {
  if (config.demo) return simReads.player(addr)
  let p = JSON.parse(await render('api/player/' + addr)) as PlayerState
  const oldPending: { realm: string; amount: number }[] = []
  for (const realm of OLD_REALMS[config.realm] ?? []) {
    try {
      const old = JSON.parse(await render('api/player/' + addr, realm)) as PlayerState
      if (old.pending > 0) oldPending.push({ realm, amount: old.pending })
      // v4 kept v2's record off chain; the app added it back. v5 holds it all.
      if (carriesHistory() && realm === LEGACY.from) {
        p = { ...p, earned: p.earned + old.earned, tends: p.tends - (LEGACY.importedTendsBy[addr] ?? 0) + old.tends }
      }
    } catch {
      // an old realm that cannot be read just shows no old dividends
    }
  }
  return { ...p, oldPending }
}

/** One address's lifetime earnings and tends, from the realm alone (for leaderboards). */
export async function readLifetime(addr: string): Promise<{ earned: number; tends: number }> {
  const p = config.demo ? simReads.player(addr) : (JSON.parse(await render('api/player/' + addr)) as PlayerState)
  return { earned: p.earned, tends: p.tends }
}

export async function readBalance(addr: string): Promise<number> {
  if (config.demo) return simReads.balance(addr)
  const r = await rpc<{ response: { ResponseBase: { Data: string | null } } }>('abci_query', { path: 'bank/balances/' + addr, data: '' })
  // e.g. "93008000ugnot"; empty for an account the chain has not seen yet
  const m = /(\d+)ugnot/.exec(fromBase64(r.response.ResponseBase.Data ?? ''))
  return m ? Number(m[1]) : 0
}

function toBase64(text: string): string {
  return btoa(String.fromCharCode(...new TextEncoder().encode(text)))
}

function fromBase64(b64: string): string {
  return new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)))
}

// ---- raw RPC, for block watching (the benchmark ticker) ----

// The public Onyx RPC sits behind Cloudflare, which shuts out an address that
// asks too often (429, for about nine minutes); the browser then sees only
// "Failed to fetch". Every read goes through rpc(): after a refusal all
// reads pause and back off (5 s, doubling to a minute) instead of pushing on.
let pausedUntil = 0
let backoff = 0

export const BUSY = `The ${config.networkName} RPC is not answering right now (busy or rate-limited). The game will keep retrying.`

/** Milliseconds until reads resume after the RPC refused us; 0 when all is well. */
export function rpcPausedFor(): number {
  return Math.max(0, pausedUntil - Date.now())
}

/** Note a refusal from the RPC (or from the network on the way to it). */
export function rpcRefused() {
  backoff = Math.min(backoff ? backoff * 2 : 5_000, 60_000)
  pausedUntil = Date.now() + backoff
}

/** True when an error means "could not reach the RPC", not "the chain said no". */
export function isNetworkError(e: unknown): boolean {
  const m = e instanceof Error ? e.message : String(e)
  return m === BUSY || /failed to fetch|networkerror|load failed|network request failed|status code 429|too many requests/i.test(m)
}

async function rpc<T>(method: string, params: Record<string, unknown>): Promise<T> {
  if (Date.now() < pausedUntil) throw new Error(BUSY)
  let res: Response
  try {
    res = await fetch(config.rpc, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: Date.now(), method, params }),
      // a node that takes the connection but never answers must not hang the game
      signal: AbortSignal.timeout(15_000),
    })
  } catch {
    rpcRefused()
    throw new Error(BUSY)
  }
  if (res.status === 429 || res.status >= 500) {
    rpcRefused()
    throw new Error(BUSY)
  }
  backoff = 0
  const body = await res.json()
  if (body.error) throw new Error(body.error.message ?? 'RPC error')
  return body.result as T
}

/** What the chain said about a transaction once its block was committed. */
export type Committed = {
  /** refused before reaching a block (bad sequence, too little for the fee): nothing ran */
  checkError: string | null
  height: number
  gasUsed: number
  /** the move ran in the block but failed (out of gas, refused by the realm) */
  error: string | null
  rawError?: string
}

/**
 * Send signed transaction bytes and wait until their block is committed. The
 * node answers the moment the block exists (or at once if it refuses the
 * transaction), so a move shows as confirmed without polling for blocks.
 * Throws only when the RPC could not be reached or did not answer in time:
 * then the caller cannot tell whether the transaction arrived.
 */
export async function broadcastCommit(txBase64: string): Promise<Committed> {
  const res = await fetch(config.rpc, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: Date.now(), method: 'broadcast_tx_commit', params: { tx: txBase64 } }),
    signal: AbortSignal.timeout(30_000),
  })
  if (res.status === 429 || res.status >= 500) throw new Error(BUSY)
  const body = await res.json()
  if (body.error) throw new Error(String(body.error.data ?? body.error.message ?? 'RPC error'))
  const r = body.result as {
    check_tx: { ResponseBase: { Error: unknown; Log: string } }
    deliver_tx: { ResponseBase: { Error: unknown; Log: string }; GasUsed: string }
    height: string
  }
  if (r.check_tx.ResponseBase.Error)
    return { checkError: r.check_tx.ResponseBase.Log || 'refused', height: 0, gasUsed: 0, error: null }
  const d = r.deliver_tx
  return {
    checkError: null,
    height: Number(r.height),
    gasUsed: Number(d.GasUsed),
    error: d.ResponseBase.Error ? readLog(d.ResponseBase.Log) : null,
    rawError: d.ResponseBase.Error ? d.ResponseBase.Log : undefined,
  }
}

export type BlockHead = { height: number; time: number; numTxs: number }

/** The newest (up to) 20 block headers, oldest first, in one request. */
export async function recentBlocks(): Promise<BlockHead[]> {
  if (config.demo) return simReads.recent()
  const r = await rpc<{ block_metas: { header: { height: string; time: string; num_txs: string } }[] }>('blockchain', {
    minHeight: '0',
    maxHeight: '0',
  })
  return r.block_metas
    .map((m) => ({ height: Number(m.header.height), time: Date.parse(m.header.time), numTxs: Number(m.header.num_txs) }))
    .sort((a, b) => a.height - b.height)
}

export type BlockInfo = {
  height: number
  time: number // ms since epoch
  txHashes: string[] // uppercase hex sha256 of each raw tx
  results: { error: string | null; rawError?: string; gasUsed: number }[]
}

export async function blockInfo(height: number, hasTxs = false): Promise<BlockInfo> {
  if (config.demo) return simReads.block(height)
  type Results = {
    results: { deliver_tx: { ResponseBase: { Error: unknown; Log: string }; GasUsed: string }[] | null }
  }
  // When the header already says the block holds transactions, ask for the
  // block and its results at once: one round trip instead of two.
  const early = hasTxs ? rpc<Results>('block_results', { height: String(height) }) : null
  early?.catch(() => {})
  const b = await rpc<{
    block: { header: { time: string }; data: { txs: string[] | null } }
  }>('block', { height: String(height) })
  const txs = b.block.data.txs ?? []
  const txHashes = await Promise.all(txs.map(hashTx))
  let results: BlockInfo['results'] = []
  if (txs.length > 0) {
    const r = await (early ?? rpc<Results>('block_results', { height: String(height) }))
    results = (r.results.deliver_tx ?? []).map((d) => ({
      error: d.ResponseBase.Error ? readLog(d.ResponseBase.Log) : null,
      rawError: d.ResponseBase.Error ? d.ResponseBase.Log : undefined,
      gasUsed: Number(d.GasUsed),
    }))
  }
  return { height, time: Date.parse(b.block.header.time), txHashes, results }
}

async function hashTx(b64: string): Promise<string> {
  return hashTxBytes(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)))
}

/** A transaction's hash as the chain reports it: uppercase hex SHA-256 of its bytes. */
export async function hashTxBytes(raw: Uint8Array): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(raw)))
  return Array.from(digest, (x) => x.toString(16).padStart(2, '0')).join('').toUpperCase()
}

// Realm panics arrive inside a long VM log. Pull out the readable message.
export function readLog(log: string): string {
  const plain = plainError(log)
  if (plain) return plain
  const m = /panic: ([^\n]+)/.exec(log) ?? /msg:\s*"?([^"\n]+)/.exec(log)
  const msg = (m ? m[1] : log.split('\n')[0]).trim()
  return msg.length > 160 ? msg.slice(0, 157) + '…' : msg
}

/** Chain errors a player cannot act on as written, said the way they can. */
function plainError(log: string): string | null {
  if (/out of gas|gas used \(\d+\) exceeds/i.test(log))
    return 'It ran out of gas, so the chain dropped it. The game has raised its gas budget: tap again.'
  if (/insufficient (funds|coins)/i.test(log)) return 'Not enough GNOT in your game wallet to pay for gas.'
  if (/sequence/i.test(log)) return 'Two moves went out of step; the game has resynced. Tap again.'
  return null
}
