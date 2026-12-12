#!/usr/bin/env node
// Checks the live Tavern Deeds realm from the outside, trusting nothing but the
// chain: plain Node 18+, no dependencies, no code shared with the web app.
//
//   node tools/verify-village.mjs [realm path] [rpc url]
//   node tools/verify-village.mjs --mainnet          the same realm on Gno.land mainnet
//
// It reads the realm's own JSON pages and its coin balance over RPC, then checks:
//   1. Solvency: the realm holds at least every deposit plus every dividend it
//      says it owes. (Tax that has accrued but not been settled yet sits in
//      both deposits and the balance, so the realm may hold a little more.)
//   2. Seats: no world has more than 50 holders, each holder sits in exactly
//      one world, and the realm's counts match the lots it lists.
//   3. Lots: every lot is on the board, priced within the rules, with no
//      negative deposit and no two lots on one square.
//   4. Migration: every lot that has not changed hands since it moved in from
//      the previous version still has the owner in its import record.
//   5. Shares (v5+): the world's dividend shares add up over its lots, and every
//      lot holds a share the rules allow (v6: base to double; v5: 2 or 1).
// Exit code 0 when every check passes, 1 otherwise.

import { createHash } from 'node:crypto'
import { readFileSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const MAINNET = process.argv.includes('--mainnet')
const args = process.argv.slice(2).filter((a) => a !== '--mainnet')
const REALM = args[0] ?? 'gno.land/r/g19hrk47hvfctv67ra7k0sruaxgdv3qyk0zlze0h/village/tavern/v7'
const RPC = args[1] ?? (MAINNET ? 'https://rpc.gno.land' : 'https://rpc.onyx.testnets.gno.land')
// The import record each version was filled from: v7 from v6 (migration/v6), v6 from v5 (migration/v5),
// v5 from v4 (migration/v4), v4 from v2 (migration/). The mainnet village started empty: no record.
const FROM = MAINNET ? 'none' : ({ v7: 'v6', v6: 'v5', v5: 'v4' }[REALM.split('/').pop()] ?? '')
const MIGRATION = join(dirname(fileURLToPath(import.meta.url)), '..', 'migration', FROM)
const IMPORT = join(MIGRATION, 'import-lots.txt')
const SNAPSHOT_HEIGHT = existsSync(join(MIGRATION, 'snapshot.json'))
  ? JSON.parse(readFileSync(join(MIGRATION, 'snapshot.json'), 'utf8')).height
  : 1_678_014

// ---- RPC ----

async function abci(path, data) {
  const body = { jsonrpc: '2.0', id: 1, method: 'abci_query', params: { path, data: Buffer.from(data).toString('base64') } }
  for (let i = 0; ; i++) {
    const res = await fetch(RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
    if (res.status === 429 && i < 4) {
      await new Promise((r) => setTimeout(r, 3000 * (i + 1)))
      continue
    }
    const j = await res.json()
    const rb = j.result.response.ResponseBase
    if (rb.Error) throw new Error(`${path} ${data}: ${rb.Log.split('\n')[0]}`)
    return Buffer.from(rb.Data ?? '', 'base64').toString('utf8')
  }
}
const render = async (p) => JSON.parse(await abci('vm/qrender', `${REALM}:${p}`))

// ---- the realm's own address: bech32("g", sha256("pkgPath:" + path)[:20]) ----

const CHARSET = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l'
function polymod(values) {
  const G = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3]
  let chk = 1
  for (const v of values) {
    const top = chk >>> 25
    chk = ((chk & 0x1ffffff) << 5) ^ v
    for (let i = 0; i < 5; i++) if ((top >>> i) & 1) chk ^= G[i]
  }
  return chk
}
function bech32(hrp, bytes) {
  const data = []
  let acc = 0
  let bits = 0
  for (const b of bytes) {
    acc = (acc << 8) | b
    bits += 8
    while (bits >= 5) {
      bits -= 5
      data.push((acc >>> bits) & 31)
    }
  }
  if (bits) data.push((acc << (5 - bits)) & 31)
  const exp = [...hrp].map((c) => c.charCodeAt(0) >> 5).concat([0], [...hrp].map((c) => c.charCodeAt(0) & 31))
  const mod = polymod([...exp, ...data, 0, 0, 0, 0, 0, 0]) ^ 1
  const check = [0, 1, 2, 3, 4, 5].map((i) => (mod >>> (5 * (5 - i))) & 31)
  return hrp + '1' + [...data, ...check].map((d) => CHARSET[d]).join('')
}
const realmAddr = bech32('g', createHash('sha256').update('pkgPath:' + REALM).digest().subarray(0, 20))

// ---- checks ----

const results = []
const check = (name, ok, detail) => results.push({ name, ok, detail })
const gnot = (u) => (u / 1e6).toFixed(6) + ' GNOT'

const worldsInfo = await render('api/worlds')
const worlds = []
for (let w = 1; w <= worldsInfo.open; w++) worlds.push(await render(`api/state/${w}`))
const height = Math.max(...worlds.map((w) => w.height))
console.log(`Realm   ${REALM}`)
console.log(`Address ${realmAddr}`)
console.log(`Height  ${height.toLocaleString()} · ${worlds.length} world(s)\n`)

// 1. solvency
const bal = await abci('bank/balances/' + realmAddr, '')
const held = Number((/(\d+)ugnot/.exec(bal) ?? [0, 0])[1])
const owners = new Set(worlds.flatMap((w) => w.plots.map((p) => p.owner)))
const known = new Set(owners)
for (const w of worlds) for (const a of w.activity ?? []) for (const m of String(a).matchAll(/g1[0-9a-z]{38}/g)) known.add(m[0])
if (existsSync(IMPORT)) for (const row of readFileSync(IMPORT, 'utf8').split(';')) if (row.split(',')[2]) known.add(row.split(',')[2])
let deposits = 0
for (const w of worlds) for (const p of w.plots) deposits += p.deposit
let pending = 0
const pendingBy = new Map()
for (const a of known) {
  const pl = await render('api/player/' + a)
  pendingBy.set(a, pl.pending)
  pending += pl.pending
}
const owed = deposits + pending
check(
  'Solvent',
  held >= owed,
  `holds ${gnot(held)}; owes at least ${gnot(owed)} (${gnot(deposits)} deposits + ${gnot(pending)} dividends to ${known.size} addresses); surplus ${gnot(held - owed)} is tax accrued but not yet settled`,
)

// 2. seats and counts
const seatOf = new Map()
let seatsOk = true
const seatNotes = []
for (const w of worlds) {
  const holders = new Set(w.plots.map((p) => p.owner))
  if (holders.size > w.maxHolders) seatsOk = false
  if (holders.size !== w.holders || w.plots.length !== w.owned) {
    seatsOk = false
    seatNotes.push(`world ${w.world}: says ${w.holders} holders / ${w.owned} lots, lists ${holders.size} / ${w.plots.length}`)
  }
  for (const h of holders) {
    if (seatOf.has(h) && seatOf.get(h) !== w.world) {
      seatsOk = false
      seatNotes.push(`${h} holds lots in worlds ${seatOf.get(h)} and ${w.world}`)
    }
    seatOf.set(h, w.world)
  }
  seatNotes.push(`world ${w.world}: ${holders.size}/${w.maxHolders} holders, ${w.plots.length} lots`)
}
check('Seats', seatsOk, seatNotes.join('; '))

// 3. lots
const lotIssues = []
let lotCount = 0
for (const w of worlds) {
  const seen = new Set()
  const r = w.rules
  for (const p of w.plots) {
    lotCount++
    const at = `world ${w.world} (${p.x},${p.y})`
    if (p.x < 0 || p.y < 0 || p.x >= r.size || p.y >= r.size) lotIssues.push(`${at} off the board`)
    if (seen.has(`${p.x},${p.y}`)) lotIssues.push(`${at} listed twice`)
    seen.add(`${p.x},${p.y}`)
    if (p.price < r.minPrice || p.price > r.maxPrice) lotIssues.push(`${at} price ${p.price} outside the rules`)
    if (p.deposit < 0) lotIssues.push(`${at} negative deposit`)
    if (p.unclaimed < 0 || p.unclaimed > (pendingBy.get(p.owner) ?? 0)) lotIssues.push(`${at} unclaimed dividends do not add up`)
  }
}
check('Lots', lotIssues.length === 0, lotIssues.length ? lotIssues.join('; ') : `${lotCount} lots all on the board, within price rules, deposits ≥ 0`)

// 4. migration
if (existsSync(IMPORT)) {
  const rows = readFileSync(IMPORT, 'utf8')
    .split(';')
    .filter((r) => r.split(',')[2])
    .map((r) => r.split(','))
  const w1 = worlds[0]
  let kept = 0
  const moved = []
  for (const [x, y, owner] of rows) {
    const p = w1.plots.find((q) => q.x === Number(x) && q.y === Number(y))
    if (!p || p.acquired >= SNAPSHOT_HEIGHT) continue // changed hands since: nothing to compare
    if (p.owner === owner) kept++
    else moved.push(`(${x},${y}) owner ${p.owner} but the import says ${owner}`)
  }
  check('Migration', moved.length === 0, moved.length ? moved.join('; ') : `${kept} of ${rows.length} imported lots still with their previous owner, all matching the import record (the rest changed hands since)`)
}

// 5. shares (v6: base to double by care; v5: tended lots 2 shares, wilted 1)
const R0 = worlds[0]?.rules
if (R0?.fullCareTends || R0?.tendedShares) {
  const issues = []
  const allowed = (r, s) => (r.fullCareTends ? s >= r.baseShares && s <= r.maxShares : s === r.tendedShares || s === r.wiltedShares)
  for (const w of worlds) {
    let sum = 0
    for (const p of w.plots) {
      sum += p.shares
      if (!allowed(w.rules, p.shares)) issues.push(`world ${w.world} (${p.x},${p.y}) holds ${p.shares} shares`)
    }
    if (sum !== w.shares) issues.push(`world ${w.world}: counts ${w.shares} shares, its lots hold ${sum}`)
  }
  const plots = worlds.flatMap((w) => w.plots)
  const detail = R0.fullCareTends
    ? `${((n) => `${n} ${n === 1 ? 'lot' : 'lots'}`)(plots.filter((p) => (p.recentTends ?? 0) > 0).length)} tended in the last day, ${plots.filter((p) => p.shares > R0.baseShares).length} holding care shares since the last payout; every lot within ${R0.baseShares}..${R0.maxShares} shares; totals add up`
    : `${plots.filter((p) => p.shares === R0.tendedShares).length} tended lots hold ${R0.tendedShares} shares, the rest ${R0.wiltedShares}; totals add up`
  check('Shares', issues.length === 0, issues.length ? issues.join('; ') : detail)
}

// ---- report ----
for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name.padEnd(9)} ${r.detail}`)
const failed = results.filter((r) => !r.ok).length
console.log(failed ? `\n${failed} check(s) failed.` : `\nAll ${results.length} checks pass.`)
process.exit(failed ? 1 : 0)
