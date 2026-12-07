// Snapshot a village realm into the argument for the next version's Import.
//
//   node scripts/snapshot.mjs [out-dir]          (SOURCE=<realm path> to pick the realm)
//
// Defaults to v4, written to migration/v4. (v4 was itself filled from v2 with
// the same format; that snapshot is kept in migration/.)
//
// Writes <out-dir>/import-lots.txt (the Import argument, plain ASCII) and
// <out-dir>/snapshot.json (the raw state, for the record), and prints the
// ugnot to send with Import. The API already reports each deposit net of the
// tax owed so far, so deposits are what the old realm would hold if settled
// now. Lots whose deposit has run out are skipped: it would foreclose them.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const RPC = process.env.RPC ?? 'https://rpc.onyx.testnets.gno.land'
const V2 = process.env.SOURCE ?? 'gno.land/r/g19hrk47hvfctv67ra7k0sruaxgdv3qyk0zlze0h/village/tavern/v4'
const out = resolve(process.argv[2] ?? join(here, '..', '..', 'migration', 'v4'))

// The palette lives in the realm; read it from there so the indices match.
const engine = readFileSync(join(here, '..', '..', 'deeds', 'engine.gno'), 'utf8')
const palette = [...engine.match(/var Palette = \[\]string\{([\s\S]*?)\}/)[1].matchAll(/"([^"]+)"/g)].map(m => m[1])
if (palette.length !== 24) throw new Error(`expected 24 palette emoji, found ${palette.length}`)

async function render(path, realm = V2) {
  const res = await fetch(RPC, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'abci_query', params: { path: 'vm/qrender', data: Buffer.from(`${realm}:${path}`).toString('base64') } }),
  })
  const r = (await res.json()).result.response.ResponseBase
  if (!r.Data) throw new Error(`${path}: ${r.Error ? JSON.stringify(r.Error) : r.Log}`)
  return JSON.parse(Buffer.from(r.Data, 'base64').toString('utf8'))
}

const worlds = await render('api/worlds')
const states = []
for (const w of worlds.worlds) states.push(await render(`api/state/${w.world}`))
const owners = new Set(states.flatMap(s => s.plots.filter(p => p.owner).map(p => p.owner)))
if (states.length > 1) throw new Error(`the old realm has ${states.length} worlds; Import fills one world only`)
if (owners.size > 50) throw new Error(`${owners.size} holders: more than one world seats`)

const label = s => (s ?? '').replace(/[^A-Za-z0-9 \-.!?']/g, '').slice(0, 24).trim()
const lines = []
let total = 0
let skipped = 0
for (const p of states[0].plots) {
  if (!p.owner) continue
  const deposit = Number(p.deposit)
  if (!(deposit > 0)) { skipped++; continue }
  const e = palette.indexOf(p.emoji)
  if (e < 0) throw new Error(`(${p.x},${p.y}) has emoji ${p.emoji}, not in the palette`)
  lines.push([p.x, p.y, p.owner, p.price, deposit, p.paidFor, p.taxPaid, p.acquired, p.sales, p.tends, p.lastTend, e, label(p.label)].join(','))
  total += deposit
}
const data = lines.join(';')
if (!/^[\x20-\x7e]*$/.test(data)) throw new Error('import data is not plain ASCII')

mkdirSync(out, { recursive: true })
writeFileSync(join(out, 'import-lots.txt'), data)
writeFileSync(join(out, 'snapshot.json'), JSON.stringify({ realm: V2, height: states[0].height, worlds, state: states[0] }, null, 2))
// ---- history ----
// Lifetime counters and each player's earnings and tends do not move with the
// lots. ImportHistory carries them into the new realm, so it reports the whole
// village's record on chain. The old realm (v4) itself took in v2's lots, so
// the record is v4's plus v2's, as the app showed them before this move.
const OLDER = process.env.OLDER ?? 'gno.land/r/g19hrk47hvfctv67ra7k0sruaxgdv3qyk0zlze0h/village/tavern/v2'
const OLDER_IMPORT = join(here, '..', '..', 'migration', 'import-lots.txt') // what v4 took in from v2
const INDEXER = process.env.INDEXER ?? 'https://indexer.onyx.testnets.gno.land/graphql/query'

const tendsIn = (rows) => {
  const by = {}
  let total = 0
  for (const r of rows) {
    const f = r.split(',')
    if (!f[2]) continue
    by[f[2]] = (by[f[2]] ?? 0) + Number(f[9])
    total += Number(f[9])
  }
  return { by, total }
}
const nowIn = tendsIn(lines) // tends Import will already count in the new realm
const olderIn = tendsIn(readFileSync(OLDER_IMPORT, 'utf8').split(';')) // tends v4 counted from v2

// Every address that ever called either old realm, from the chain's indexer,
// plus every lot holder in either snapshot.
async function callers(pkg) {
  const query = `{ getTransactions(where:{success:{eq:true}, messages:{value:{MsgCall:{pkg_path:{eq:"${pkg}"}}}}}) { messages { value { ... on MsgCall { caller pkg_path } } } } }`
  const j = await (await fetch(INDEXER, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query }) })).json()
  if (j.errors) throw new Error('indexer: ' + JSON.stringify(j.errors))
  return j.data.getTransactions.flatMap((t) => t.messages.map((m) => m.value)).filter((m) => m.pkg_path === pkg).map((m) => m.caller)
}
const people = new Set([...(await callers(V2)), ...(await callers(OLDER)), ...Object.keys(nowIn.by), ...Object.keys(olderIn.by)])

const a = states[0]
const b = await render('api/state/1', OLDER)
const head = [
  a.txCount + b.txCount,
  a.totalTax + b.totalTax,
  a.totalFees + b.totalFees,
  a.totalVolume + b.totalVolume,
  a.totalSales + b.totalSales,
  a.totalTends - olderIn.total + b.totalTends - nowIn.total,
]
if (head.some((n) => !(n >= 0))) throw new Error('history header has a negative number: ' + head.join(','))
const rows = []
for (const addr of [...people].sort()) {
  const pa = await render('api/player/' + addr)
  const pb = await render('api/player/' + addr, OLDER)
  const earned = pa.earned + pb.earned
  const lifetime = pa.tends - (olderIn.by[addr] ?? 0) + pb.tends
  const tends = lifetime - (nowIn.by[addr] ?? 0)
  if (tends < 0) throw new Error(`${addr}: lifetime tends ${lifetime} below the ${nowIn.by[addr]} on its imported lots`)
  if (earned > 0 || tends > 0) rows.push([addr, earned, tends].join(','))
}
const history = [head.join(','), ...rows].join(';')
writeFileSync(join(out, 'import-history.txt'), history)
console.log(`history: ${head[0]} transactions, ${head[5] + nowIn.total} tends, ${rows.length} players with earnings or tends`)
console.log(`wrote ${join(out, 'import-history.txt')} (${history.length} bytes)`)
console.log(`${V2} at block ${states[0].height}: ${lines.length} lots, ${new Set(lines.map(l => l.split(',')[2])).size} holders${skipped ? `, ${skipped} out of deposit skipped` : ''}`)
console.log(`deposits: ${total} ugnot (${(total / 1e6).toFixed(6)} GNOT)`)
console.log(`send with Import: ${total}ugnot`)
console.log(`wrote ${join(out, 'import-lots.txt')} (${data.length} bytes)`)
