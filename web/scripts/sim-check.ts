// Runs scenarios from deeds/engine_test.gno and worlds_test.gno against the
// demo chain's port of the rules (src/lib/sim.ts), so the demo plays by the
// realm's rules. Run: npx tsx scripts/sim-check.ts
import { __test as T } from '../src/lib/sim'

const G = 1_000_000
const [alice, bob, carol] = ['g1alice', 'g1bob', 'g1carol'].map((s) => s.padEnd(40, 'q'))
let failed = 0
function check(name: string, ok: boolean, detail = '') {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' ' + detail}`)
  if (!ok) failed++
}
function expectErr(fn: () => unknown, part: string): boolean {
  try {
    fn()
    return false
  } catch (e) {
    return String(e).includes(part)
  }
}

{ // TestClaimFeeGoesToHolders
  const r = T.realm()
  r.buy(alice, 0, 0, 5 * G, 2 * G, 2 * G, 100)
  r.buy(bob, 1, 0, 5 * G, 2 * G, 2 * G, 100)
  check('claim fee goes to holders', r.pendingFor(alice) === 2 * T.MIN_PRICE && r.pendingFor(bob) === 0)
}
{ // TestBuyout
  const r = T.realm()
  r.buy(alice, 2, 2, 5 * G, T.MIN_PRICE + G, T.MIN_PRICE + G, 100)
  const h = 100 + T.PERIOD / 2
  const out = r.buy(bob, 2, 2, 8 * G, 5 * G + G, 5 * G + G, h)
  const want = 5 * G + G - T.periodTax(5 * G) / 2
  const p = r.wd.plots[2 * T.SIZE + 2]!
  check('buyout pays the seller price + deposit left', out.length === 1 && out[0].to === alice && out[0].amount === want, JSON.stringify(out))
  check('buyout plot state', p.owner === bob && p.price === 8 * G && p.deposit === G && p.sales === 1)
  check('seller earnings include profit', (r.wd.earned[alice] ?? 0) >= 4 * G)
}
{ // TestTaxIsSharedByHolders
  const r = T.realm()
  r.buy(alice, 0, 0, 10 * G, T.MIN_PRICE + 5 * G, T.MIN_PRICE + 5 * G, 0)
  r.buy(bob, 1, 0, 10 * G, T.MIN_PRICE + 5 * G, T.MIN_PRICE + 5 * G, 0)
  const before = r.pendingFor(alice) + r.pendingFor(bob)
  r.settleAll(T.PERIOD)
  const tax = 2 * T.periodTax(10 * G)
  check('tax collected over one period', r.wd.totalTax === tax, `${r.wd.totalTax} vs ${tax}`)
  check('tax shared with holders', r.pendingFor(alice) + r.pendingFor(bob) - before === tax)
  check('tax split equally', r.pendingFor(alice) === r.pendingFor(bob) + 2 * T.MIN_PRICE)
}
{ // TestForeclosure
  const r = T.realm()
  const price = 5 * G
  r.buy(alice, 5, 5, price, T.MIN_PRICE + T.minDeposit(price), T.MIN_PRICE + T.minDeposit(price), 0)
  r.buy(bob, 6, 5, price, T.MIN_PRICE + 10 * T.minDeposit(price), T.MIN_PRICE + 10 * T.minDeposit(price), 0)
  r.settleAll(2 * T.PERIOD)
  check('empty deposit forecloses', r.wd.plots[5 * T.SIZE + 5] === null && r.wd.plots[5 * T.SIZE + 6] !== null && r.wd.owned === 1)
}
{ // TestClaimDividends
  const r = T.realm()
  r.buy(alice, 0, 0, 5 * G, 2 * G, 2 * G, 0)
  r.buy(bob, 1, 1, 5 * G, 2 * G, 2 * G, 0)
  const out = r.claim(alice, 10)
  check('claim pays dividends', out.length === 1 && out[0].amount >= 2 * T.MIN_PRICE && r.pendingFor(alice) === 0)
  check('nothing to claim errors', expectErr(() => r.claim(carol, 10), 'nothing to claim'))
}
{ // TestErrors (a few)
  const r = T.realm()
  r.buy(alice, 0, 0, 5 * G, 2 * G, 2 * G, 0)
  check('own plot', expectErr(() => r.buy(alice, 0, 0, 6 * G, 9 * G, 9 * G, 1), 'you already own this plot'))
  check('short deposit', expectErr(() => r.buy(bob, 0, 0, 6 * G, 5 * G, 5 * G, 1), 'send at least'))
  check('off the board', expectErr(() => r.buy(bob, 12, 0, 6 * G, 9 * G, 9 * G, 1), 'off the board'))
  check('price range', expectErr(() => r.buy(bob, 1, 0, 1, 9 * G, 9 * G, 1), 'price must be between'))
  check('not yours', expectErr(() => r.setPrice(bob, 0, 0, 2 * G, 1), 'you do not own'))
}
{ // TestWorldCap
  const r = T.realm()
  const pl = (i: number) => ('g1p' + i).padEnd(40, 'q')
  for (let i = 0; i < T.MAX_HOLDERS; i++) r.buy(pl(i), i % T.SIZE, Math.floor(i / T.SIZE), 5 * G, 2 * G, 2 * G, 10)
  check('world fills to 50', r.wd.holders === T.MAX_HOLDERS && r.openWorld() === 1)
  r.buy(pl(0), 0, 11, 5 * G, 2 * G, 2 * G, 10)
  check('second lot keeps one seat', r.wd.holders === T.MAX_HOLDERS)
  check('newcomer pointed to world 2', expectErr(() => r.buy(alice, 5, 11, 5 * G, 2 * G, 2 * G, 10), 'newcomers play in world 2'))
  check('world 3 cannot open early', expectErr(() => r.enter(2), 'world'))
  r.enter(1)
  r.buy(alice, 3, 3, 5 * G, 2 * G, 2 * G, 10)
  check('newcomer seated in world 2', r.seatOf(alice) === 1 && r.s.worlds.length === 2)
  r.enter(0)
  check('one world at a time', expectErr(() => r.buy(alice, 9, 9, 5 * G, 2 * G, 2 * G, 10), 'one world at a time'))
}
// v7: tends count toward care only CARE_GAP blocks apart, so the scenarios space them
const GAP = 20
const careTends = (r: ReturnType<typeof T.realm>, who: string, x: number, y: number, n: number, h: number) => {
  for (let i = 0; i < n; i++) r.tend(who, x, y, h + i * GAP)
  return h + (n - 1) * GAP
}
const earnings = (aliceTends: number, bobTends: number) => {
  const r = T.realm()
  r.buy(alice, 0, 0, 5 * G, 2 * G, 2 * G, 10)
  r.buy(bob, 1, 0, 5 * G, 2 * G, 2 * G, 10)
  let h = 20
  if (aliceTends) h = careTends(r, alice, 0, 0, aliceTends, 20)
  if (bobTends) h = Math.max(h, careTends(r, bob, 1, 0, bobTends, 20))
  r.settleAll(h)
  const a0 = r.pendingFor(alice), b0 = r.pendingFor(bob)
  r.buy(carol, 2, 0, 5 * G, 2 * G, 2 * G, h)
  return [r.pendingFor(alice) - a0, r.pendingFor(bob) - b0, r] as const
}
const near = (a: number, b: number) => Math.abs(a - b) <= 300
{ // TestFullCareEarnsDouble (shares_test.gno)
  const [a, b] = earnings(100, 0)
  check('full care earns twice an untended lot', near(a, 2 * b) && b >= 333_000, `${a} vs ${b}`)
}
{ // TestShareSlidesWithTends
  const [a, b, r] = earnings(50, 0)
  check('50 tends earn 1.5 times', near(2 * a, 3 * b), `${a} vs ${b}`)
  check('50 tends hold 150 shares', r.wd.plots[0]!.shares === 150)
}
{ // TestCareBeyondFullEarnsNothingExtra
  const [a, b] = earnings(100, 250)
  check('tends past full care earn nothing extra', near(a, b), `${a} vs ${b}`)
}
{ // TestCareFadesOverADay
  const r = T.realm()
  r.buy(alice, 0, 0, 5 * G, 2 * G, 2 * G, 10)
  careTends(r, alice, 0, 0, 100, 100)
  const p = r.wd.plots[0]!
  const P = T.PERIOD
  const want: [number, number][] = [[100, 200], [P - 1, 200], [P, 200], [P + P / 2, 150], [2 * P - 1, 100], [2 * P, 100]]
  check('care fades over a day', want.every(([h, s]) => r.sharesAt(p, h) === s), want.map(([h]) => r.sharesAt(p, h)).join(','))
  careTends(r, alice, 0, 0, 30, P + P / 2)
  check('new tends add to what is left', r.sharesAt(p, P + P / 2) === 180)
}
{ // TestNewHolderStartsUntended
  const r = T.realm()
  r.buy(alice, 0, 0, 5 * G, 2 * G, 2 * G, 10)
  for (let i = 0; i < 80; i++) r.tend(alice, 0, 0, 11)
  r.buy(bob, 0, 0, 6 * G, 7 * G, 7 * G, 12)
  const p = r.wd.plots[0]!
  check('a new holder starts untended', p.shares === 100 && p.tends === 0 && p.tendCur === 0)
  const sum = r.wd.plots.reduce((n, q) => n + (q ? q.shares : 0), 0)
  check('world shares add up', sum === r.wd.shares)
}

{ // TestBurstCountsOnce
  const r = T.realm()
  r.buy(alice, 0, 0, 5 * G, 2 * G, 2 * G, 10)
  for (let i = 0; i < 100; i++) r.tend(alice, 0, 0, 50)
  r.tend(alice, 0, 0, 50 + GAP - 1)
  const p = r.wd.plots[0]!
  check('a burst counts once for care', p.tends === 101 && r.sharesAt(p, 60) === 101, `${p.tends} ${r.sharesAt(p, 60)}`)
  r.tend(alice, 0, 0, 50 + GAP)
  check('a tend a gap later counts', r.sharesAt(p, 80) === 102)
}
{ // TestTendSettlesFirst
  const r = T.realm()
  r.buy(alice, 0, 0, 50 * G, 20 * G, 20 * G, 10)
  r.buy(bob, 1, 0, 50 * G, 20 * G, 20 * G, 10)
  r.settleAll(10)
  const a0 = r.pendingFor(alice), b0 = r.pendingFor(bob)
  r.tend(alice, 0, 0, 10 + T.PERIOD / 2)
  const a1 = r.pendingFor(alice) - a0, b1 = r.pendingFor(bob) - b0
  check('a tend settles the quiet stretch at the old shares', a1 >= 100_000 && near(a1, b1), `${a1} vs ${b1}`)
}

console.log(failed ? `\n${failed} failed` : '\nall passed')
process.exit(failed ? 1 : 0)
