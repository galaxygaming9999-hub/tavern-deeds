import { GnoWallet, MsgCall, MsgSend, decodeTxMessages } from '@gnolang/gno-js-client'
import { TransactionEndpoint, Tx } from '@gnolang/tm2-js-client'
import { BUSY, broadcastCommit, hashTxBytes, isNetworkError, provider, readLog, rpcRefused } from './chain'
import { config } from './config'
import { isSealed, openFromBrowser, sealForBrowser } from './keystore'

// The game wallet is a key kept in this browser, encrypted with a lock that
// never leaves it (see keystore.ts). It signs every action directly, so there
// is no wallet pop-up per tap. Every action is still an ordinary on-chain
// transaction from this address.

const KEY_STORAGE = 'tavern-deeds:game-key:' + config.chainId

export type TxStatus = 'signing' | 'pending' | 'confirmed' | 'failed'

export type TrackedTx = {
  id: number
  label: string // what the player did, e.g. "Tend (4, 7)"
  method: string
  hash?: string
  status: TxStatus
  sentAt: number // ms
  doneAt?: number
  height?: number
  gasUsed?: number
  error?: string
  plot?: { x: number; y: number; world?: number }
}

function toHex(b: Uint8Array): string {
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
}
function fromHex(h: string): Uint8Array {
  const out = new Uint8Array(h.length / 2)
  for (let i = 0; i < out.length; i++) out[i] = parseInt(h.slice(i * 2, i * 2 + 2), 16)
  return out
}

/** Whether a game wallet is saved in this browser (it may still need opening). */
export function hasStoredKey(): boolean {
  return localStorage.getItem(KEY_STORAGE) !== null
}

/** The saved key, decrypted. A key saved before encryption is sealed on the way out. Throws KeyLockedError if it can't be opened. */
export async function storedKey(): Promise<string | null> {
  const v = localStorage.getItem(KEY_STORAGE)
  if (!v) return null
  if (isSealed(v)) return openFromBrowser(v)
  if (isValidKeyHex(v)) {
    await saveKey(v)
    return v.trim().toLowerCase()
  }
  return null
}

/** 'browser' when the saved key is encrypted with this browser's lock; 'plain' where the browser can't do that. */
export function keyProtection(): 'browser' | 'plain' | null {
  const v = localStorage.getItem(KEY_STORAGE)
  return v ? (isSealed(v) ? 'browser' : 'plain') : null
}

export function newKeyHex(): string {
  const k = new Uint8Array(32)
  crypto.getRandomValues(k)
  return toHex(k)
}

export function isValidKeyHex(h: string): boolean {
  return /^[0-9a-fA-F]{64}$/.test(h.trim())
}

export async function loadWallet(keyHex: string): Promise<GnoWallet> {
  const w = await GnoWallet.fromPrivateKey(fromHex(keyHex.trim()))
  w.connect(await provider())
  return w
}

export async function saveKey(keyHex: string) {
  const hex = keyHex.trim().toLowerCase()
  // Fall back to the old plain storage only where this browser can't encrypt (no IndexedDB).
  localStorage.setItem(KEY_STORAGE, (await sealForBrowser(hex)) ?? hex)
}

export function forgetKey() {
  localStorage.removeItem(KEY_STORAGE)
}

// Starting gas budgets per action. Measured on a local chain, then given
// headroom. The engine raises a budget whenever the chain reports more gas
// used than this, so taps never need a simulation round-trip.
// Tend is the fast tap, so it never waits for a simulation. The chain charges
// the whole gas fee offered, not the gas used, so its budget follows what
// recent tends really used (the largest of the last few, plus headroom) and
// comes back down after a busy spell. Since v7 the first tend in a block also
// settles every lot's tax: on Onyx with 62 lots a plain tend uses about 10M and
// a settling one 20-45M; on mainnet, with a small village, about 11M.
// Other actions are simulated first, which also turns a doomed move (lot
// already taken, deposit too small) into a clear message with no fee spent;
// these figures are only the fallback if simulation is unavailable.
const GAS: Record<string, number> = {
  Tend: 30_000_000,
  Buy: 30_000_000,
  SetPrice: 20_000_000,
  TopUp: 20_000_000,
  Withdraw: 20_000_000,
  Abandon: 20_000_000,
  Decorate: 20_000_000,
  Claim: 30_000_000,
  Poke: 30_000_000,
  send: 200_000,
}
const NO_SIMULATE = new Set(['Tend', 'send'])
const SIM_GAS = 100_000_000
const HEADROOM = 1.5
// how many recent confirmations each budget is based on
const RECENT = 12
// the smallest budget learning may set; below it a settling tend would run out
const MIN_GAS = 8_000_000
// Kept per chain: testnet and mainnet villages differ in size, so their gas does too.
const GAS_STORAGE = 'tavern-deeds:gas-used:' + config.chainId

/** Gas recent confirmations of each action really used, from earlier visits. */
function recentGas(): Record<string, number[]> {
  try {
    const raw = JSON.parse(localStorage.getItem(GAS_STORAGE) ?? '{}') as Record<string, unknown>
    const out: Record<string, number[]> = {}
    for (const [k, v] of Object.entries(raw))
      if (Array.isArray(v)) out[k] = v.filter((n): n is number => typeof n === 'number' && n > 0 && n <= SIM_GAS).slice(-RECENT)
    return out
  } catch {
    return {}
  }
}

/** The budget for an action: headroom over the most it used lately, or the default before any use. */
function budgetFrom(method: string, used: number[] | undefined): number {
  if (!used?.length) return GAS[method] ?? 20_000_000
  return Math.min(SIM_GAS, Math.max(MIN_GAS, Math.ceil(Math.max(...used) * HEADROOM)))
}

/** Gas the chain says a transaction needed, from an out-of-gas error. */
function gasFromError(raw: string): number | null {
  const m = /gas used \((\d+)\) exceeds/i.exec(raw) ?? /out of gas.*?(\d{5,})/i.exec(raw)
  return m ? Number(m[1]) : null
}

function fee(gas: number) {
  const ugnot = Math.ceil(gas / config.gasPriceDenominator)
  return { gas_wanted: BigInt(gas), gas_fee: `${ugnot}ugnot` }
}

// Storage deposit cap per call (100 ugnot per byte on Onyx). Generous enough
// for a new plot record; unused deposit is not taken.
const MAX_DEPOSIT = '2000000ugnot'

// At most this many moves wait on the RPC for their block at once; more
// would hold open enough connections to stall the game's other reads.
const MAX_COMMITS = 3

export class TxEngine {
  private seq: bigint | null = null
  private commits = 0
  private accNum: bigint | null = null
  private chain: Promise<unknown> = Promise.resolve()
  private nextId = 1
  readonly wallet: GnoWallet
  readonly address: string
  onChange: (tx: TrackedTx) => void = () => {}

  constructor(wallet: GnoWallet, address: string) {
    this.wallet = wallet
    this.address = address
  }

  private async syncAccount() {
    const p = await provider()
    const acc = await p.getAccount(this.address)
    this.accNum = BigInt(acc.BaseAccount.account_number)
    this.seq = BigInt(acc.BaseAccount.sequence)
  }

  private used: Record<string, number[]> = recentGas()
  private gas: Record<string, number> = Object.fromEntries(
    Object.keys(GAS).map((k) => [k, budgetFrom(k, this.used[k])]),
  )

  /** Set an action's budget from what its recent confirmations really used. */
  learn(method: string, used: number) {
    this.used[method] = [...(this.used[method] ?? []), used].slice(-RECENT)
    this.gas[method] = budgetFrom(method, this.used[method])
    try {
      localStorage.setItem(GAS_STORAGE, JSON.stringify(this.used))
    } catch {
      // storage full or blocked: the budget still holds for this visit
    }
  }

  learnFromError(method: string, raw: string): boolean {
    const used = gasFromError(raw)
    if (!used) return false
    // The reported figure is only where it ran out, not what it needed: at least double the budget, so one retry is enough.
    this.raise(method, Math.max((this.gas[method] ?? 0) * 2, Math.ceil(used * 2)))
    return true
  }

  /** Raise a budget after running out of gas; the next confirmations bring it back down. */
  private raise(method: string, gas: number) {
    this.gas[method] = Math.min(gas, SIM_GAS)
  }

  /** Report a move sent with broadcastCommit once its block answers. */
  private async awaitCommit(tx: TrackedTx, method: string, bytes: Uint8Array) {
    const b64 = btoa(String.fromCharCode(...bytes))
    try {
      const r = await broadcastCommit(b64)
      if (r.checkError) {
        // refused before any block: nothing ran, and later moves signed after it are out of sequence
        this.resync()
        this.onChange({ ...tx, status: 'failed', error: explain(new Error(r.checkError)), doneAt: Date.now() })
        return
      }
      if (r.gasUsed) this.learn(method, r.gasUsed)
      if (r.rawError) this.learnFromError(method, r.rawError)
      this.onChange({
        ...tx,
        status: r.error ? 'failed' : 'confirmed',
        error: r.error ?? undefined,
        height: r.height,
        gasUsed: r.gasUsed,
        doneAt: Date.now(),
      })
    } catch {
      // No answer: the move may or may not have arrived. Send the same bytes
      // the usual way (the chain keeps one copy) and let the block watcher
      // confirm it, as it does every move.
      try {
        await this.wallet.sendTransaction(Tx.decode(bytes), TransactionEndpoint.BROADCAST_TX_SYNC)
      } catch {
        // already there, or unreachable: the watcher settles it either way
      }
    }
  }

  /** Forget the cached sequence, e.g. after a rejected transaction. */
  resync() {
    this.seq = null
  }

  call(
    method: string,
    args: string[],
    opts: { label: string; send?: number; plot?: { x: number; y: number; world?: number }; realm?: string },
  ): TrackedTx {
    const msg = MsgCall.encode({
      caller: this.address,
      send: opts.send ? `${opts.send}ugnot` : '',
      max_deposit: MAX_DEPOSIT,
      pkg_path: opts.realm ?? config.realm,
      func: method,
      args,
    }).finish()
    return this.submit(method, opts.label, '/vm.m_call', msg, opts.plot)
  }

  send(to: string, ugnot: number, label: string): TrackedTx {
    const msg = MsgSend.encode({
      from_address: this.address,
      to_address: to,
      amount: `${ugnot}ugnot`,
    }).finish()
    return this.submit('send', label, '/bank.MsgSend', msg)
  }

  private submit(
    method: string,
    label: string,
    typeUrl: string,
    value: Uint8Array,
    plot?: { x: number; y: number; world?: number },
  ): TrackedTx {
    const tx: TrackedTx = { id: this.nextId++, label, method, status: 'signing', sentAt: Date.now(), plot }
    this.onChange(tx)
    // Sign one at a time so each transaction gets the next sequence number;
    // broadcasting does not wait for blocks, so taps stay fast.
    let seq = 0n
    const sign = (gas: number) => {
      const raw: Tx = {
        messages: [{ type_url: typeUrl, value }],
        fee: fee(gas),
        memo: 'tavern-deeds',
        signatures: [],
      }
      return this.wallet.signTransaction(raw, decodeTxMessages, {
        accountNumber: this.accNum!.toString(),
        sequence: seq.toString(),
      })
    }
    const attempt = async () => {
      if (this.seq === null || this.accNum === null) await this.syncAccount()
      seq = this.seq!
      let gas = this.gas[method] ?? 20_000_000
      if (!NO_SIMULATE.has(method)) {
        let used: number | null = null
        try {
          used = Number(await this.wallet.estimateGas(await sign(SIM_GAS)))
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e)
          // the realm refused the move: report it, spend nothing
          if (!/sequence|signature|unauthorized/i.test(msg)) throw e
        }
        if (used && used > 0) gas = Math.ceil(used * 1.3) + 200_000
      }
      const signed = await sign(gas)
      const bytes = Tx.encode(signed).finish()
      const hash = await hashTxBytes(bytes)
      broadcasting = true
      if (this.commits < MAX_COMMITS) {
        // Send and let the RPC answer when the block holding it is committed,
        // without waiting here: the next tap signs at once, and this one shows
        // as confirmed the moment its block exists, not on the next look.
        this.commits++
        this.seq = seq + 1n
        tx.hash = hash
        tx.status = 'pending'
        tx.sentAt = Date.now()
        void this.awaitCommit(tx, method, bytes).finally(() => this.commits--)
        return
      }
      // A network error here may hide a broadcast that did arrive, so resend
      // the very same bytes: the chain either takes it or says it already has it.
      for (let i = 0; ; i++) {
        try {
          await this.wallet.sendTransaction(signed, TransactionEndpoint.BROADCAST_TX_SYNC)
          break
        } catch (e) {
          if (/already exists|in cache/i.test(e instanceof Error ? e.message : String(e))) break
          if (!isNetworkError(e) || i >= 3) throw e
          rpcRefused()
          await sleep(1500 * 2 ** i)
        }
      }
      this.seq = seq + 1n
      tx.hash = hash
      tx.status = 'pending'
      tx.sentAt = Date.now()
    }
    let broadcasting = false
    this.chain = this.chain.then(async () => {
      try {
        for (let i = 0; ; i++) {
          broadcasting = false
          try {
            await attempt()
            break
          } catch (e) {
            // could not reach the RPC before broadcasting (account, simulation): safe to wait and retry
            if (!broadcasting && isNetworkError(e) && i < 2) {
              rpcRefused()
              await sleep(2000 * 2 ** i)
              continue
            }
            // ran out of gas before reaching the mempool: raise the budget, retry once
            if (i > 0 || !this.learnFromError(method, e instanceof Error ? e.message : String(e))) throw e
          }
        }
      } catch (e) {
        this.resync()
        tx.status = 'failed'
        tx.doneAt = Date.now()
        tx.error = explain(e)
      }
      this.onChange({ ...tx })
    })
    return tx
  }
}

/** What the game needs from a wallet: the real TxEngine, or the demo's SimEngine. */
export type Engine = {
  readonly address: string
  onChange: (tx: TrackedTx) => void
  call: TxEngine['call']
  send: TxEngine['send']
  learn: (method: string, used: number) => void
  learnFromError: (method: string, raw: string) => boolean
  resync: () => void
  topUp?: (ugnot?: number) => void
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms))
}

export function explain(e: unknown): string {
  const raw = e instanceof Error ? e.message : String(e)
  if (isNetworkError(e)) return BUSY.replace('The game will keep retrying.', 'Try again in a minute.')
  if (/insufficient funds|insufficient coins/i.test(raw)) return 'Not enough GNOT in your game wallet.'
  if (/unknown address|account.*not.*(found|exist)/i.test(raw))
    return 'Your game wallet is empty. Fund it first.'
  if (/sequence/i.test(raw)) return 'Out of step with the chain; try again.'
  return readLog(raw)
}
