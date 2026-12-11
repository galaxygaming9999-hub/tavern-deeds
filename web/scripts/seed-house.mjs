// Seed "house lots" in the live village so it isn't empty while players are away.
// The house is a separate wallet, funded by the deployer. Every house lot is
// priced at the 1 GNOT minimum and labelled "House lot - buy me", so anyone can
// buy one out at once, and nobody mistakes it for a player.
//
// Usage (from web/):
//   node scripts/seed-house.mjs init            make the house key (kept outside the repo)
//   node scripts/seed-house.mjs plan [count]    show the lots it would take and the cost
//   node scripts/seed-house.mjs run  [count]    claim and label them
//
// The key file lives at ../../house/house-key.txt, next to the repo, never in it.
import { GnoJSONRPCProvider, GnoWallet, MsgCall, decodeTxMessages } from '@gnolang/gno-js-client'
import { TransactionEndpoint } from '@gnolang/tm2-js-client'
import { Buffer } from 'buffer'
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

globalThis.Buffer ??= Buffer

const RPC = 'https://rpc.onyx.testnets.gno.land:443'
const REALM = 'gno.land/r/g19hrk47hvfctv67ra7k0sruaxgdv3qyk0zlze0h/village/tavern/v7'
const KEY_FILE = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'house', 'house-key.txt')
const GNOT = 1_000_000
const PRICE = 1 * GNOT // the minimum: cheapest for anyone to buy out
const DAYS = 45 // deposit lasts past judging
const EMOJI = '🏠'
const LABEL = 'House lot - buy me'
const DEPOSIT = Math.ceil((PRICE * 200 * DAYS) / 10_000)
const SEND = GNOT + DEPOSIT // land fee + deposit

const [mode = 'plan', countArg = '24'] = process.argv.slice(2)
const COUNT = Number(countArg)

if (mode === 'init') {
  if (existsSync(KEY_FILE)) {
    console.log('house key already exists:', KEY_FILE)
  } else {
    mkdirSync(dirname(KEY_FILE), { recursive: true })
    writeFileSync(KEY_FILE, randomBytes(32).toString('hex') + '\n', { mode: 0o600 })
    console.log('made the house key:', KEY_FILE)
  }
}

if (!existsSync(KEY_FILE)) {
  console.error('no house key: run "node scripts/seed-house.mjs init" first')
  process.exit(1)
}
const provider = await GnoJSONRPCProvider.create(RPC)
const wallet = await GnoWallet.fromPrivateKey(Uint8Array.from(Buffer.from(readFileSync(KEY_FILE, 'utf8').trim(), 'hex')))
wallet.connect(provider)
const address = await wallet.getAddress()
console.log('house wallet:', address)

const retry = async (f, n = 5) => {
  for (let i = 0; ; i++) {
    try {
      return await f()
    } catch (e) {
      if (i >= n) throw e
      await new Promise((r) => setTimeout(r, 2000 * 2 ** i))
    }
  }
}
const abci = (path, data) =>
  retry(async () => {
    const r = await fetch(RPC, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      signal: AbortSignal.timeout(30_000),
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'abci_query', params: { path, data: Buffer.from(data).toString('base64') } }),
    })
    const rb = (await r.json()).result.response.ResponseBase
    if (rb.Error) throw new Error(JSON.stringify(rb.Error))
    return Buffer.from(rb.Data ?? '', 'base64').toString()
  })
const balance = async () => Number(/(\d+)ugnot/.exec(await abci('bank/balances/' + address, ''))?.[1] ?? 0)
const state = async () => JSON.parse(await abci('vm/qrender', `${REALM}:api/state`))

const s = await state()
const size = s.rules.size
const live = new Set(s.plots.filter((p) => p.deposit > 0).map((p) => `${p.x},${p.y}`))
const mine = new Set(s.plots.filter((p) => p.owner === address).map((p) => `${p.x},${p.y}`))
// Prefer squares that were held until their deposits ran out (the village keeps its shape),
// then the rest by distance from the middle.
const dry = s.plots.filter((p) => p.deposit <= 0).map((p) => `${p.x},${p.y}`)
const rest = []
for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) rest.push(`${x},${y}`)
const mid = (size - 1) / 2
rest.sort((a, b) => {
  const d = (k) => { const [x, y] = k.split(',').map(Number); return Math.hypot(x - mid, y - mid) }
  return d(a) - d(b)
})
const targets = [...new Set([...dry, ...rest])].filter((k) => !live.has(k) && !mine.has(k)).slice(0, Math.max(0, COUNT - mine.size))

const bal = await balance()
const perLot = SEND + 0.35 * GNOT + 0.1 * GNOT // + storage deposit and gas, roughly
console.log(`height ${s.height}: ${live.size} lots with deposit, ${dry.length} dry, house holds ${mine.size}`)
console.log(`each house lot: price ${PRICE / GNOT} GNOT, deposit ${DEPOSIT / GNOT} GNOT (${DAYS} days), sends ${SEND / GNOT} GNOT`)
console.log(`would take ${targets.length}: ${targets.map((k) => `(${k})`).join(' ')}`)
console.log(`needs about ${((targets.length * perLot) / GNOT).toFixed(1)} GNOT; house holds ${(bal / GNOT).toFixed(3)} GNOT`)
if (mode !== 'run') process.exit(0)

const acc = await retry(() => provider.getAccount(address))
const accNum = BigInt(acc.BaseAccount.account_number)
let seq = BigInt(acc.BaseAccount.sequence)

async function call(func, args, send = 0) {
  const value = MsgCall.encode({
    caller: address, send: send ? `${send}ugnot` : '', max_deposit: '2000000ugnot', pkg_path: REALM, func, args,
  }).finish()
  const sign = (gas) =>
    wallet.signTransaction(
      { messages: [{ type_url: '/vm.m_call', value }], fee: { gas_wanted: BigInt(gas), gas_fee: `${Math.ceil(gas / 1000)}ugnot` }, memo: 'tavern-deeds house', signatures: [] },
      decodeTxMessages,
      { accountNumber: accNum.toString(), sequence: seq.toString() },
    )
  const used = Number(await retry(async () => wallet.estimateGas(await sign(100_000_000)), 2))
  const gas = Math.ceil(used * 1.3) + 200_000
  const signed = await sign(gas)
  await retry(async () => {
    try {
      await wallet.sendTransaction(signed, TransactionEndpoint.BROADCAST_TX_COMMIT)
    } catch (e) {
      if (!/already exists|in cache/i.test(String(e?.message ?? e))) throw e
    }
  }, 3)
  seq++
  return used
}

// a house lot whose label didn't land (a slow node can drop the second call): label it now
for (const p of s.plots.filter((p) => p.owner === address && (p.label !== LABEL || p.emoji !== EMOJI))) {
  try {
    await call('Decorate', [String(s.world), String(p.x), String(p.y), EMOJI, LABEL])
    console.log(`(${p.x},${p.y}) labelled`)
  } catch (e) {
    console.log(`(${p.x},${p.y}) label skipped: ${String(e?.message ?? e).split('\n')[0].slice(0, 160)}`)
    seq = BigInt((await retry(() => provider.getAccount(address))).BaseAccount.sequence)
  }
}

let done = 0
for (const k of targets) {
  const [x, y] = k.split(',')
  if ((await balance()) < perLot) {
    console.log('stopping: the house is low on GNOT')
    break
  }
  try {
    const g1 = await call('Buy', [String(s.world), x, y, String(PRICE), String(GNOT)], SEND)
    const g2 = await call('Decorate', [String(s.world), x, y, EMOJI, LABEL])
    done++
    console.log(`(${k}) claimed and labelled  gas ${g1} + ${g2}`)
  } catch (e) {
    console.log(`(${k}) skipped: ${String(e?.message ?? e).split('\n')[0].slice(0, 160)}`)
    const a = await retry(() => provider.getAccount(address))
    seq = BigInt(a.BaseAccount.sequence)
  }
}
console.log(`done: ${done} house lots; house holds ${((await balance()) / GNOT).toFixed(3)} GNOT`)
