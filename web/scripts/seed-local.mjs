// Fill a local gnodev village with activity, for screenshots and demo prep.
// Usage: node scripts/seed-local.mjs <hexKey1> <hexKey2> [rpc] [realm]
// Local development only: never pass a key that holds real funds.
import { GnoJSONRPCProvider, GnoWallet, MsgCall, decodeTxMessages } from '@gnolang/gno-js-client'
import { TransactionEndpoint } from '@gnolang/tm2-js-client'
import { Buffer } from 'buffer'

globalThis.Buffer ??= Buffer

const [k1, k2, rpc = 'http://127.0.0.1:26657', realm = 'gno.land/r/g19hrk47hvfctv67ra7k0sruaxgdv3qyk0zlze0h/village/tavern/v3'] = process.argv.slice(2)
if (!k1 || !k2) {
  console.error('usage: node scripts/seed-local.mjs <hexKey1> <hexKey2> [rpc] [realm]')
  process.exit(1)
}
const GNOT = 1_000_000
const provider = await GnoJSONRPCProvider.create(rpc)

async function player(hex) {
  const w = await GnoWallet.fromPrivateKey(Uint8Array.from(Buffer.from(hex, 'hex')))
  w.connect(provider)
  const address = await w.getAddress()
  const acc = await provider.getAccount(address)
  return { w, address, accNum: BigInt(acc.BaseAccount.account_number), seq: BigInt(acc.BaseAccount.sequence) }
}

async function call(p, func, args, send = 0, gas = 40_000_000) {
  const value = MsgCall.encode({ caller: p.address, send: send ? `${send}ugnot` : '', max_deposit: '5000000ugnot', pkg_path: realm, func, args }).finish()
  const tx = { messages: [{ type_url: '/vm.m_call', value }], fee: { gas_wanted: BigInt(gas), gas_fee: `${Math.ceil(gas / 1000)}ugnot` }, memo: 'seed', signatures: [] }
  const signed = await p.w.signTransaction(tx, decodeTxMessages, { accountNumber: p.accNum.toString(), sequence: p.seq.toString() })
  await p.w.sendTransaction(signed, TransactionEndpoint.BROADCAST_TX_COMMIT)
  p.seq++
  process.stdout.write('.')
}

const a = await player(k1)
const b = await player(k2)
const claim = (p, x, y, price, days = 4) => call(p, 'Buy', ['1', String(x), String(y), String(price * GNOT), String(GNOT)], GNOT + Math.ceil(price * GNOT * 0.02 * days))
const tend = async (p, x, y, n) => { for (let i = 0; i < n; i++) await call(p, 'Tend', ['1', String(x), String(y)], 0, 10_000_000) }

// player A: a cluster near the tavern, well tended
await claim(a, 2, 11, 5); await tend(a, 2, 11, 32)
await claim(a, 3, 11, 4); await tend(a, 3, 11, 12)
await claim(a, 5, 10, 6); await tend(a, 5, 10, 4)
await call(a, 'Decorate', ['1', '2', '11', '🍄', 'Mushroom Patch'])
// player B: lots across the lane, one bought from A
await claim(b, 6, 11, 3); await tend(b, 6, 11, 2)
await claim(b, 7, 9, 8)
await claim(b, 1, 8, 2); await tend(b, 1, 8, 10)
await call(b, 'Decorate', ['1', '1', '8', '🌻', 'Sunny Corner'])
await call(b, 'Buy', ['1', '5', '10', String(9 * GNOT), String(6 * GNOT)], 6 * GNOT + Math.ceil(9 * GNOT * 0.02 * 3))
await tend(b, 5, 10, 1)
console.log('\nseeded:', a.address, b.address)
