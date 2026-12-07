// Snapshot the old v2 village into the argument for realm v4's Import.
//
//   node scripts/snapshot-v2.mjs [out-dir]
//
// Writes <out-dir>/import-lots.txt (the Import argument, plain ASCII) and
// <out-dir>/snapshot.json (the raw v2 state, for the record), and prints the
// ugnot to send with Import. v2's API already reports each deposit net of the
// tax owed so far, so deposits are what v2 would hold if settled now. Lots
// whose deposit has run out are skipped: v2 would foreclose them.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const RPC = process.env.RPC ?? 'https://rpc.onyx.testnets.gno.land'
const V2 = process.env.V2 ?? 'gno.land/r/g19hrk47hvfctv67ra7k0sruaxgdv3qyk0zlze0h/village/tavern/v2'
const out = resolve(process.argv[2] ?? join(here, '..', '..', 'migration'))

// The palette lives in the realm; read it from there so the indices match.
const engine = readFileSync(join(here, '..', '..', 'deeds', 'engine.gno'), 'utf8')
const palette = [...engine.match(/var Palette = \[\]string\{([\s\S]*?)\}/)[1].matchAll(/"([^"]+)"/g)].map(m => m[1])
if (palette.length !== 24) throw new Error(`expected 24 palette emoji, found ${palette.length}`)

async function render(path) {
  const res = await fetch(RPC, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'abci_query', params: { path: 'vm/qrender', data: Buffer.from(`${V2}:${path}`).toString('base64') } }),
  })
  const r = (await res.json()).result.response.ResponseBase
  if (!r.Data) throw new Error(`${path}: ${r.Error ? JSON.stringify(r.Error) : r.Log}`)
  return JSON.parse(Buffer.from(r.Data, 'base64').toString('utf8'))
}

const worlds = await render('api/worlds')
const states = []
for (const w of worlds.worlds) states.push(await render(`api/state/${w.world}`))
const owners = new Set(states.flatMap(s => s.plots.filter(p => p.owner).map(p => p.owner)))
if (states.length > 1) throw new Error(`v2 has ${states.length} worlds; v4 imports into one world only`)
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
console.log(`v2 at block ${states[0].height}: ${lines.length} lots, ${new Set(lines.map(l => l.split(',')[2])).size} holders${skipped ? `, ${skipped} out of deposit skipped` : ''}`)
console.log(`deposits: ${total} ugnot (${(total / 1e6).toFixed(6)} GNOT)`)
console.log(`send with Import: ${total}ugnot`)
console.log(`wrote ${join(out, 'import-lots.txt')} (${data.length} bytes)`)
