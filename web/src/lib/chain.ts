import { GnoJSONRPCProvider } from '@gnolang/gno-js-client'
import { config } from './config'
import { simReads } from './sim'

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
}

export type Rules = {
  size: number
  minPrice: number
  maxPrice: number
  taxBps: number
  periodBlocks: number
  minDepositPeriods: number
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

export async function readState(world: number): Promise<BoardState> {
  if (config.demo) return simReads.state(world)
  const p = await provider()
  return JSON.parse(await p.getRenderOutput(config.realm, 'api/state/' + world)) as BoardState
}

export type WorldsState = { maxHolders: number; open: number; worlds: { world: number; holders: number; owned: number }[] }

export async function readWorlds(): Promise<WorldsState> {
  if (config.demo) return simReads.worlds()
  const p = await provider()
  return JSON.parse(await p.getRenderOutput(config.realm, 'api/worlds')) as WorldsState
}

export async function readPlayer(addr: string): Promise<PlayerState> {
  if (config.demo) return simReads.player(addr)
  const p = await provider()
  return JSON.parse(await p.getRenderOutput(config.realm, 'api/player/' + addr)) as PlayerState
}

export async function readBalance(addr: string): Promise<number> {
  if (config.demo) return simReads.balance(addr)
  const p = await provider()
  try {
    return await p.getBalance(addr, 'ugnot')
  } catch {
    return 0 // account not created yet
  }
}

// ---- raw RPC, for block watching (the benchmark ticker) ----

async function rpc<T>(method: string, params: Record<string, unknown>): Promise<T> {
  const res = await fetch(config.rpc, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: Date.now(), method, params }),
  })
  const body = await res.json()
  if (body.error) throw new Error(body.error.message ?? 'RPC error')
  return body.result as T
}

export async function latestHeight(): Promise<number> {
  if (config.demo) return simReads.height()
  const s = await rpc<{ sync_info: { latest_block_height: string } }>('status', {})
  return Number(s.sync_info.latest_block_height)
}

export type BlockInfo = {
  height: number
  time: number // ms since epoch
  txHashes: string[] // uppercase hex sha256 of each raw tx
  results: { error: string | null; gasUsed: number }[]
}

export async function blockInfo(height: number): Promise<BlockInfo> {
  if (config.demo) return simReads.block(height)
  const b = await rpc<{
    block: { header: { time: string }; data: { txs: string[] | null } }
  }>('block', { height: String(height) })
  const txs = b.block.data.txs ?? []
  const txHashes = await Promise.all(txs.map(hashTx))
  let results: BlockInfo['results'] = []
  if (txs.length > 0) {
    const r = await rpc<{
      results: { deliver_tx: { ResponseBase: { Error: unknown; Log: string }; GasUsed: string }[] | null }
    }>('block_results', { height: String(height) })
    results = (r.results.deliver_tx ?? []).map((d) => ({
      error: d.ResponseBase.Error ? readLog(d.ResponseBase.Log) : null,
      gasUsed: Number(d.GasUsed),
    }))
  }
  return { height, time: Date.parse(b.block.header.time), txHashes, results }
}

async function hashTx(b64: string): Promise<string> {
  const raw = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', raw))
  return Array.from(digest, (x) => x.toString(16).padStart(2, '0')).join('').toUpperCase()
}

// Realm panics arrive inside a long VM log. Pull out the readable message.
export function readLog(log: string): string {
  const m = /panic: ([^\n]+)/.exec(log) ?? /msg:\s*"?([^"\n]+)/.exec(log)
  const msg = (m ? m[1] : log.split('\n')[0]).trim()
  return msg.length > 160 ? msg.slice(0, 157) + '…' : msg
}
