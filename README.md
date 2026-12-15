# 🍺 Tavern Deeds

[![Tests](https://github.com/galaxygaming9999-hub/tavern-deeds/actions/workflows/test.yml/badge.svg)](https://github.com/galaxygaming9999-hub/tavern-deeds/actions/workflows/test.yml)

**Name your price. Pay tax on it. Anyone can buy you out.**

Tavern Deeds is a gnome village on Gno.land where land is held under a *Harberger tax*. There are 144 lots. You walk your gnome to a lot, claim it and name your own price. You pay a small tax on that price, and you must sell to anyone who pays it. Every coin of tax goes to the people holding lots, and care pays: each tend in the last day adds 1% to a lot's dividend share, up to double at 100 tends a minute or more apart.

Every move is a real Gno.land transaction: claiming, buying, tending your crop, collecting dividends. A live ticker shows each one land in a block, with its height, gas and confirm time. Tap fast and you are benchmarking the chain.

> Built for the Gnome Tavern hackathon. Live on **Gno.land mainnet** (real GNOT) and on the Onyx testnet (test GNOT). It is a game, not an investment.

- **Mainnet deployment link:** https://gno.land/r/g19hrk47hvfctv67ra7k0sruaxgdv3qyk0zlze0h/village/tavern/v7
- **Mainnet realm path:** `gno.land/r/g19hrk47hvfctv67ra7k0sruaxgdv3qyk0zlze0h/village/tavern/v7` (with [harberger](https://gno.land/p/g19hrk47hvfctv67ra7k0sruaxgdv3qyk0zlze0h/harberger/v1) and the [Signboard](https://gno.land/r/g19hrk47hvfctv67ra7k0sruaxgdv3qyk0zlze0h/village/signboard), also on mainnet)
- **Play on mainnet:** https://tavern-deeds.vercel.app/?net=mainnet (every move spends real GNOT)
- **Play on the testnet:** https://tavern-deeds.vercel.app (also on GitHub Pages: https://galaxygaming9999-hub.github.io/tavern-deeds/)
- **Try it with no wallet:** https://tavern-deeds.vercel.app/?demo (a simulated chain in your browser, with pretend GNOT)
- **Realm on gnoweb:** https://onyx.testnets.gno.land/r/g19hrk47hvfctv67ra7k0sruaxgdv3qyk0zlze0h/village/tavern/v7 (Onyx testnet). The whole village moved in from [v6](https://onyx.testnets.gno.land/r/g19hrk47hvfctv67ra7k0sruaxgdv3qyk0zlze0h/village/tavern/v6), lots and lifetime record, which carries the record of every version before it, back to the first deploy, [v2](https://onyx.testnets.gno.land/r/g19hrk47hvfctv67ra7k0sruaxgdv3qyk0zlze0h/village/tavern/v2); see [Upgrades](#upgrades) for why there are versions and what changed.
- **harberger package on gnoweb:** https://onyx.testnets.gno.land/p/g19hrk47hvfctv67ra7k0sruaxgdv3qyk0zlze0h/harberger/v1
- **Signboard (a second realm on the same package):** https://onyx.testnets.gno.land/r/g19hrk47hvfctv67ra7k0sruaxgdv3qyk0zlze0h/village/signboard
- **Demo video:** https://youtu.be/EBnKvVP4TJc
- **DoraHacks entry (Gnome Tavern Hackathon):** https://dorahacks.io/build/53830

## Try it in 30 seconds

1. Open **https://tavern-deeds.vercel.app/?demo**. No wallet, no sign-up: a simulated chain runs in your browser with pretend GNOT.
2. Tap **Find an empty lot**, then **Claim**. On a phone, steer with the stick in the corner.
3. Tap **Tend** a few times and watch each tap land in a block in the ticker. Then buy a neighbour's lot at their price.

To check the real village without playing, open the [realm on gnoweb](https://onyx.testnets.gno.land/r/g19hrk47hvfctv67ra7k0sruaxgdv3qyk0zlze0h/village/tavern/v7), or run the verifier, which trusts nothing but the chain:

```sh
node tools/verify-village.mjs            # Onyx testnet
node tools/verify-village.mjs --mainnet  # Gno.land mainnet
```

## Played on chain

Real players on the Onyx testnet, across every version of the village (v2, v4, v5, v6 and the live v7), read from the live realm on 8 December 2026. It holds the whole record on chain: its `api/state/1` reports these lifetime counts.

| | |
|---|---|
| Transactions | 5,194 (439 in v2, 291 in v4, 13 in v5, 4,451 in v6; v7 just opened) |
| Tends | 5,062 |
| Buyouts at the holder's price | 28 |
| Coins moved | 222 GNOT in claims and buyouts; 76.3 GNOT of tax and claim fees shared with holders (3.7 GNOT of that tax from v2's leftover deposits, see Honest limits) |
| Now | 6 holders, 33 of 144 lots held in world 1 (24 of them house lots; peak: 16 holders and 62 lots) |

`tools/verify-village.mjs` reads the live realm and its coin balance over RPC and checks it independently of the web app. Plain Node 18+, no dependencies:

```
PASS  Solvent   holds 13.546131 GNOT; owes at least 13.512204 GNOT (13.512204 GNOT deposits + 0.000000 GNOT dividends to 12 addresses); surplus 0.033927 GNOT is tax accrued but not yet settled
PASS  Seats     world 1: 12/50 holders, 44 lots
PASS  Lots      44 lots all on the board, within price rules, deposits ≥ 0
PASS  Migration 44 of 44 imported lots still with their previous owner, all matching the import record (the rest changed hands since)
PASS  Shares    1 lot tended in the last day, 0 holding care shares since the last payout; every lot within 100..200 shares; totals add up

All 5 checks pass.
```

The small surplus is tax that has accrued but not been settled yet. It exits with code 1 if any check fails.

## Three ways to play

**The village (web app).** An isometric voxel world you walk around with WASD, the arrow keys, or by clicking. On a phone, a thumb stick in the corner steers your gnome. The sky follows your clock (dawn, day, dusk, night, with lamps that light up after dark) and the weather follows the season: snow, blossom, fireflies or falling leaves. The notice board ranks the village's tenders, earners, longest holders and priciest lots, and the game tells you on arrival what happened while you were away: a lot bought from you, a deposit running low, a crop wilted. Stand on a lot and the action bar tells you what Space or E will do there. A guide on first launch explains every rule with small animated scenes.

**The demo.** Add `?demo` to the address and the same game runs against a simulated chain in your browser: a demo wallet with pretend GNOT, blocks every two seconds and a village of simulated neighbours who tend, claim, reprice and now and then buy a bargain lot. The rules are a line-for-line port of `engine.gno` (`web/src/lib/sim.ts`), and `npx tsx scripts/sim-check.ts` in `web/` runs the realm's own test scenarios against it. Nothing is signed or sent, and nothing is saved.

**gnoweb.** The realm draws its own board as an isometric picture with `Render()`. Plot pages, the rules and transaction links all work in any gnoweb, with no app at all.

Both read and write the same realm. The rules live only on chain.

## How it plays

1. **Claim** an empty lot for 1 GNOT. The fee is split among everyone already holding a lot.
2. **Name your price.** Change it any time.
3. **Pay tax** of 2% of your price every 23,400 blocks (about a day on Onyx), from a deposit you send with your purchase and can top up.
4. **Anyone can buy you out** at your price. You get the full price plus your unused deposit back at once.
5. **All tax goes to holders,** split by care: every lot holds 100 shares, plus one more for each tend in the last day, up to 200 (double) at 100 tends. A tend counts toward care only a minute or more after the last one that counted. Care fades over a day. Collect yours at the tavern.
6. **Run out of deposit and you are foreclosed**: the lot goes back to empty.
7. **Tend your lot.** Each tap is one transaction that costs only gas. Your crop grows from bare soil to sprout, shrub, bloom and gold, and wilts if nobody tends it for a day. Past gold, harvest levels never end: each costs 10 tends more than the last (30, 70, 120, 180, …) and brings a title. Every tend in the last day also adds 1% to your lot's dividend share, up to double at 100 tends; past that, tends only raise your level. Only tends a minute or more apart count toward the share (20 blocks, about 74 s), so a burst of taps grows your crop but cannot buy a double share: full care takes at least two hours of tending. Care fades smoothly over a day, so a full share needs steady tending. It is the fast, visible action that makes the chain's speed something you can feel.

Price high and you pay more tax. Price low and someone takes your lot. The tax keeps land moving to whoever values it most, and it pays the people who play.

## The game wallet

The web app gives each player a key that lives in their browser and signs moves directly, so there is no wallet pop-up on every tap. It is an ordinary Gno.land address:

- **Fund it** from Adena (one approval per transfer) or, on the testnet, the faucet. Mainnet has no faucet: send real GNOT from any Gno wallet.
- **Cash out** everything to any address.
- **Back up or restore** the key from the wallet panel.

Each network keeps its own game wallet. On mainnet keep in it only what you'd spend on a game. Clearing browser data deletes the key.

### How fast tapping works

- Transactions are signed one after another with a locally tracked sequence number and broadcast without waiting for a block, so a burst of taps lands in the next one or two blocks.
- A block watcher reads every block over RPC, matches transaction hashes (SHA-256 of the raw transaction) and reports each one's height, gas used and confirm time.
- Tend uses a fixed gas budget (60M, 0.06 GNOT a tap), so a tap never waits for a simulation. A plain tend uses about 10M on Onyx; since v7 the first tend in a block also settles every lot's tax, which takes 20-45M with 62 lots, and the budget covers that. The action bar shows each tap's state in words: sending, in block #n, or the chain's reason for refusing it. The budget rises on its own if the chain reports more gas used, and the game remembers it across visits.
- Every other action is simulated first. That sets an exact gas budget, and a move the rules would refuse (lot already taken, deposit too small) fails with a clear message and no fee.

Measured on a local chain: a 12-tap burst confirmed 12 of 12, several in the same block, in 1.0 to 1.4 seconds each.

## Why a Harberger tax?

A Harberger tax (from Glen Weyl and Eric Posner's *Radical Markets*) fixes two problems with ordinary ownership:

- **Nobody can sit on land forever.** Holding costs money, and every lot is always for sale.
- **Nobody can lie about value.** Price it low to save tax and you risk being bought out. Price it high and you pay for it.

In Tavern Deeds, the tax is also the yield. Holding a lot is like being in a liquidity pool: you earn a share of everything the village pays in.

## Contract

Realm path: `gno.land/r/g19hrk47hvfctv67ra7k0sruaxgdv3qyk0zlze0h/village/tavern/v7`

| Function | Coins to send | What it does |
|---|---|---|
| `Buy(world, x, y, newPrice, maxCost)` | cost + deposit | Claim an empty lot (cost 1 GNOT) or buy an owned one (cost = its price). Anything above the cost becomes your deposit, which must cover at least one period of tax at `newPrice`. `maxCost` is the most you will pay: if the owner raises the price first, the buy fails. (v3; v2's `Buy` has no `maxCost`.) |
| `SetPrice(world, x, y, newPrice)` | none | Change your lot's price. |
| `TopUp(world, x, y)` | any | Add to your lot's deposit. |
| `Withdraw(world, x, y, amount)` | none | Take part of your deposit back. |
| `Abandon(world, x, y)` | none | Give up the lot and get the rest of your deposit back. |
| `Decorate(world, x, y, emoji, label)` | none | Pick an emoji from the palette and a short name. |
| `Tend(world, x, y)` | none | Water your crop. Counts toward its stage and level, and adds one share of the dividend pool for a day, up to 100. |
| `Claim()` | none | Withdraw your dividends from every world you have held lots in. |
| `Poke(world)` | none | Collect tax from every lot in that world now and foreclose empty deposits. Anyone can call it. |
| `Pending(addr)` | (read) | Your claimable dividends. |
| `HomeWorld(addr)` | (read) | The world you hold lots in, or 0. |
| `Worlds()` | (read) | How many worlds exist. |
| `PlotOwner(world, x, y)` | (read) | Owner and price of a lot, for other realms to use. |

Prices are in `ugnot` (1 GNOT = 1,000,000 ugnot). Coordinates go from 0 to 11. Worlds are numbered from 1.

### Worlds

A world is one village of 144 lots with its own tax pool, and it seats 50 lot holders. You hold lots in one world at a time. When every world is full, the next newcomer's claim opens a new world. Anyone can visit any world. The game seats you in the first world with room, and the arrows at the top switch worlds.

The realm also serves machine-readable state for the web app through `Render`: `:api/state/<world>` (one world's board, rules and activity as JSON), `:api/worlds` (seats per world) and `:api/player/<address>`.

### How the money works

- The realm only ever holds coins it owes someone: deposits, credited dividends, uncredited dividends and a few ugnot of rounding dust. A test runs 300 mixed actions and checks this after every step.
- Tax is settled lazily. Every money action first charges all lots their tax up to the current block. That keeps the accounting exact without a keeper bot.
- Dividends use running counters, so paying everyone takes two additions. Each lot holds 100 base shares plus a care share for each tend over the last period (up to 100). The realm counts tends in this period and the last, and weighs the last by how much of it is still within a day, so care fades smoothly. A payout is split by shares into two exact pools: the base shares, paid per lot, and the care shares, paid per care share. Before every payout the realm brings each lot's shares up to date, crediting it at its old shares first, so nothing is created or lost; what is left below one ugnot a share waits for the next payout. A new holder starts with no care: it belongs to the holder, not the land.
- Payouts to a seller happen in the same transaction as the buy. Dividends are pulled with `Claim`.
- The first tend in a block settles the tax owed so far and pays it out at the shares every lot held while it built up, so tending just before a payout cannot take a double share of a quiet stretch. Later tends in the same block skip the settle, so tapping stays cheap.

### Safety choices

- Only direct calls from a user wallet are accepted, so another realm cannot spend a user's sent coins on their behalf.
- Only `ugnot` is accepted. Actions that take no coins reject any coins sent.
- Emoji come from a fixed palette and names are stripped to letters, digits and simple punctuation, so nobody can inject markdown or links into the board.
- Prices are capped at 100,000 GNOT and tax math guards against overflow.
- There is no admin and no owner key. Nobody can change the rules or take the pool.

## The harberger package

The money rules also ship as a package any realm can import: [`harberger/`](harberger/), module `gno.land/p/g19hrk47hvfctv67ra7k0sruaxgdv3qyk0zlze0h/harberger/v1`, [live on Onyx](https://onyx.testnets.gno.land/p/g19hrk47hvfctv67ra7k0sruaxgdv3qyk0zlze0h/harberger/v1). It runs a market of N lots: claim, buy at the holder's price, set price, top up, withdraw, abandon, claim dividends, lazy tax settlement and foreclosure. It moves no coins itself: each action returns the payouts for the realm to make. An `OnChange` hook reports every change of holder, and `Owes` gives the market's total liabilities, so a realm can check it is solvent. Use it for land, billboards, names, seats or anything scarce. See its [README](harberger/README.md).

### A second realm on the same package: the Signboard

[`signboard/`](signboard/) is six hanging signs over the tavern door, [live on Onyx](https://onyx.testnets.gno.land/r/g19hrk47hvfctv67ra7k0sruaxgdv3qyk0zlze0h/village/signboard). Buy a sign at its price, write a line on it, pay 5% of your price a period, and sell to anyone who pays it. The tax is shared by the sign holders. It imports the deployed `harberger/v1` unchanged, with cheaper rules (0.1 GNOT to take an empty sign), and adds only the messages and its page: about 200 lines, none of them money rules. A line belongs to the holder who wrote it, so it comes down when the sign changes hands. Its gnoweb page paints the signs, links every action, and shows a live solvency line from `Owes()` against the realm's balance.

A parity test in the realm (`deeds/parity_test.gno`) runs 400 actions through both the package and the live realm's engine and checks they agree on every lot, payout and balance after each step. The live realm adds the care rule on top of the package's rules, as a second pool beside the package's per-lot one; with no tends that pool is empty and the two agree exactly, which is what the parity test checks.

## Tests and numbers

| | |
|---|---|
| Realm tests | 34 Gno tests for about 1,900 lines of realm code (drawing code aside), run by [CI](.github/workflows/test.yml) on every push against gno v1.8.1, the release the Onyx testnet runs |
| Care shares | 100 tends in a day earn twice an untended lot; 50 earn 1.5 times; tends past 100 earn nothing extra; care fades smoothly over a day; a new holder starts with none; imported lots keep their care; a 300-step churn with varied tending checks the shares and the books after every step |
| Signboard tests | 2 Gno tests: a wallet flow with real coins (take, rewrite, refused write, buyout, max-cost refusal, claim) checking solvency and the rendered page, and message cleaning |
| Package tests | 13 tests for the harberger package, plus the parity test against the realm's engine (400 actions, about 300 of them successful moves) |
| Solvency | `TestSolvencyUnderChurn` runs 300 mixed actions and checks after every step that the realm holds exactly what it owes |
| Worlds | Filling a world to 50 holders, sending the 51st player to world 2, one world per holder, foreclosure freeing a seat |
| Demo rules | 29 checks run the realm's own test scenarios, the care rule included, against the demo chain's TypeScript port, also in CI |
| Deploy | 174,521 bytes of storage and 142M gas on Onyx (about 18.5 GNOT), at block 1,669,586 |
| Gas per move | Tend about 10M on Onyx, or 20-45M when it is the first in a block and settles every lot's tax; claim about 13M |
| Live check | `node tools/verify-village.mjs`: solvency, seats, lots and migration against the live chain |
| Page cost | Drawing the full 144-lot village for gnoweb takes 672M gas, under a quarter of a gnoweb page's budget of about 3B |
| Speed | A 12-tap burst of tends confirmed 12 of 12 in 1.0 to 1.4 seconds each on a local chain |

## Project layout

```
tools/verify-village.mjs  checks the live realm against the chain: solvency, seats, lots, migration, shares
migration/              the import records: v2 into v4 (migration/), v4 into v5 (migration/v4/), v5 into v6 (migration/v5/), v6 into v7 (migration/v6/)
signboard/              the Signboard, a second realm built on the harberger package
harberger/              the harberger package: the money rules, for any realm to import
deeds/                  the Gno realm
  gnomod.toml           module path
  engine.gno            all game rules as plain functions (caller, coins and height passed in)
  deeds.gno             public entry points: read caller, coins and height, run the rule, pay out
  api.gno               JSON state for the web app
  svg.gno               the isometric board picture for gnoweb
  render.gno            gnoweb pages: board, lots, rules
  scene.gno             the village scenery, generated from the game's sprites
  engine_test.gno       unit tests, including the solvency check
  deeds_test.gno        end-to-end tests of the public functions with real coins
  worlds_test.gno       world seats: the 50-holder cap, overflow and foreclosure
  parity_test.gno       the harberger package and this engine agree, step by step
web/                    the village (Vite, React, TypeScript, Tailwind)
  src/game/             canvas isometric renderer: world layout, voxel drawing, sprites, movement
  src/lib/              chain reads, game wallet and transaction engine, block watcher, demo chain (sim.ts)
  src/ui/               HUD, action bar, panels, wallet, guide
  scripts/seed-local.mjs  fills a local village with activity for testing
  scripts/sim-check.ts    runs the realm's test scenarios against the demo chain
  scripts/scene/gen.ts    regenerates deeds/scene.gno from the game's sprites
```

Keeping the rules in plain functions means the tests check the real logic with exact block heights and amounts.

## Run it locally

You need [Go](https://go.dev/dl/), [Node.js](https://nodejs.org) 20+, and the Gno tools:

```sh
git clone https://github.com/gnolang/gno.git
cd gno
make install          # installs gno, gnokey and gnodev
```

**Realm tests** (36 tests, gno v1.8.1; the parity test needs the harberger package next to the realm in `gno/examples`):

```sh
cd deeds
gno test -v .
```

On Windows, `gno test` outside the gno repo tries to download library packages and fails. Copy `deeds/` to `gno/examples/gno.land/r/g19hrk47hvfctv67ra7k0sruaxgdv3qyk0zlze0h/village/tavern/v7` (and `harberger/` to `gno/examples/gno.land/p/g19hrk47hvfctv67ra7k0sruaxgdv3qyk0zlze0h/harberger/v1`) and run `gno test -v ./gno.land/r/g19hrk47hvfctv67ra7k0sruaxgdv3qyk0zlze0h/village/tavern/v7` from `gno/examples`.

**Local chain with the realm loaded** (gnoweb on http://localhost:8888, RPC on 26657):

```sh
gnodev local -paths gno.land/r/g19hrk47hvfctv67ra7k0sruaxgdv3qyk0zlze0h/village/tavern/v7 \
  -add-account <your-test-address>=100000000000ugnot
```

The realm opens to players only after `Seal`, which only `Admin` in `deeds/migrate.gno` may call. Locally, set `Admin` to your test address and call `Seal` (no import needed) before playing.

**The village**, pointed at that chain:

```sh
cd web
npm install
cp .env.example .env.development.local   # then set VITE_RPC=http://127.0.0.1:26657 and VITE_CHAIN_ID=dev
npm run dev                              # http://localhost:5173
```

Restore your funded test key in the game wallet, or fill the village with activity first:

```sh
node scripts/seed-local.mjs <testKeyHex1> <testKeyHex2>
```

Use throwaway keys only.

## Deploy

**Realm.** Set the module path in `deeds/gnomod.toml` to your own namespace, get test GNOT from the [faucet](https://faucet.gno.land), then:

```sh
gnokey maketx addpkg \
  -pkgdir ./deeds \
  -pkgpath gno.land/r/<your-address>/village/tavern/v7 \
  -gas-fee 1000000ugnot -gas-wanted 250000000 \
  -broadcast -chainid onyx-1 -remote https://rpc.onyx.testnets.gno.land:443 \
  <your-key-name>
```

Set `Admin` in `deeds/migrate.gno` to your address and `WebAppURL` in `deeds/render.gno` first, so the gnoweb page links to the village. Deploy a copy of `deeds/` without the `_test.gno` files: they are not needed on chain and storage costs 100 ugnot a byte (about 18.5 GNOT for the realm, 142M gas).

**Signboard.** Deploy a copy of `signboard/` without its test file, after the harberger package is on chain:

```sh
gnokey maketx addpkg   -pkgdir ./signboard   -pkgpath gno.land/r/<your-address>/village/signboard   -gas-fee 1000000ugnot -gas-wanted 60000000   -broadcast -chainid onyx-1 -remote https://rpc.onyx.testnets.gno.land:443   <your-key-name>
```

**Moving the village from an older realm.** A realm cannot be changed once deployed, so each version carries a one-time import. `node web/scripts/snapshot.mjs` reads every lot of the old realm (deposits net of the tax owed so far) and its lifetime record, and writes `migration/v5/import-lots.txt` and `migration/v5/import-history.txt`. The admin calls `Import` with the lots and exactly the deposits it prints, `ImportHistory` with the record (lifetime transactions, tax, fees, volume, buyouts and tends, and each player's lifetime earnings and tends; it moves no coins), then `Seal`, which opens play and disables both imports for good. Imported lots keep their owner, price, deposit, crop, sign and tended status; tax restarts at the import block. Unclaimed dividends stay in the old realm, so nothing is paid twice. The app reads the live realm alone and offers nothing from older versions. An old realm cannot be switched off, though, so a holder who goes to it directly (gnoweb or gnokey) can still claim old dividends or withdraw an old deposit there.

**The gnoweb picture.** `deeds/scene.gno` is generated from the game's own sprites, so the on-chain village looks like the game. After changing the art in `web/src/game/`, run `npx tsx scripts/scene/gen.ts ../deeds/scene.gno` from `web/`.

**Web app.** `npm run build` in `web/` writes a static site to `web/dist` (relative paths, so it works from any sub-folder). The GitHub Actions workflow in `.github/workflows/pages.yml` builds and publishes it to GitHub Pages on every push to `main`. To point it at another realm, set the `VITE_*` variables from `web/.env.example` at build time.

## Upgrades

Gno realms are immutable: once deployed, nobody can edit, pause or delete one, including the deployer. Tavern Deeds has no admin switch on purpose. Nobody runs this village; the code does. So every fix ships at a new versioned path, and the old version stays on chain as a public record.

| Version | Status | Why it exists |
|---|---|---|
| [v1](https://onyx.testnets.gno.land/r/g19hrk47hvfctv67ra7k0sruaxgdv3qyk0zlze0h/village/tavern) | Retired | First deploy, with the older gnoweb page. |
| [v2](https://onyx.testnets.gno.land/r/g19hrk47hvfctv67ra7k0sruaxgdv3qyk0zlze0h/village/tavern/v2) | Retired | Worlds of 50 holders and the village picture drawn from the game's sprites. Where the first players built the village. |
| [v3](https://onyx.testnets.gno.land/r/g19hrk47hvfctv67ra7k0sruaxgdv3qyk0zlze0h/village/tavern/v3) | Unused | Fixes the two issues in [Security](#security): `Buy` gets a `maxCost` limit, and tax keeps its rounding remainder. |
| [v4](https://onyx.testnets.gno.land/r/g19hrk47hvfctv67ra7k0sruaxgdv3qyk0zlze0h/village/tavern/v4) | Retired | v3 plus a one-time import, so the v2 village moved in rather than starting empty. Where the village grew to 12 holders. |
| [v5](https://onyx.testnets.gno.land/r/g19hrk47hvfctv67ra7k0sruaxgdv3qyk0zlze0h/village/tavern/v5) | Retired | Tended lots earn twice the dividend share of wilted ones, and the village's lifetime record moved in on chain with `ImportHistory`. One tend a day was enough for the full share. |
| [v6](https://onyx.testnets.gno.land/r/g19hrk47hvfctv67ra7k0sruaxgdv3qyk0zlze0h/village/tavern/v6) | Retired | Care slides: each tend in the last day adds 1% to a lot's share, up to double at 100 tends, and fades over a day. Where the village grew to 16 holders, 62 lots and 5,194 transactions. |
| [v7](https://onyx.testnets.gno.land/r/g19hrk47hvfctv67ra7k0sruaxgdv3qyk0zlze0h/village/tavern/v7) | **Live** | Fixes two tending issues a review found: a tend now settles tax first, so a burst just before a payout cannot take a double share of a quiet stretch, and only tends a minute or more apart count toward care. |

**How the move was done.** v4 deployed closed. `web/scripts/snapshot-v2.mjs` read every v2 lot at block 1,678,014 and wrote [`migration/import-lots.txt`](migration/import-lots.txt), which is kept in the repo as the record. The deployer called `Import` with that data and exactly the sum of the deposits, then `Seal`, which opened play and turned `Import` off for good. Every lot was then read back from both realms and compared: all 34 lots and 9 holders match on owner, price, crop, tends, emoji and sign. Deposits differ only by the tax charged since the import. The web app adds v2's history (transaction count, tax paid, volume, buyouts, the activity feed and each player's earnings) to world 1, so the village's record carries on unbroken.

**How the move into v5 was done.** v5 deployed closed. `web/scripts/snapshot.mjs` read every v4 lot at block 1,700,309 and the lifetime record of v2 and v4, and wrote [`migration/v4/`](migration/v4/). The deployer called `Import` with the 44 lots and exactly their 13.648175 GNOT of deposits, `ImportHistory` with the record (730 transactions, 648 tends, and each player's earnings and tends), then `Seal`. The verifier then matched all 44 lots against the import record. Unlike the v4 move, the history now lives in the realm itself: v5's `api/state` and `api/player` report it, and the app adds nothing.

**How the move into v6 was done.** The same way, from v5 at block 1,700,776, into [`migration/v5/`](migration/v5/): 44 lots with exactly their 13.546131 GNOT of deposits, then the record (743 transactions, 660 tends), then `Seal`. v5 kept no per-day tend counts, so every lot moved in at the base share and builds its care again; v6 keeps the counts, so a later move can carry them.

**How the move into v7 was done.** From v6 at block 1,722,296, into [`migration/v6/`](migration/v6/): 62 lots with exactly their 19.738970 GNOT of deposits, in two `Import` calls of 31 lots (one call would have needed more GNOT than the deployer held for the storage deposit, about 10 GNOT per half), then the record (5,194 transactions, 5,062 tends), then `Seal`. This time the care counts moved too, so the 37 lots tended in the last day kept their shares. The verifier then matched all 62 lots against the import record.

**What could not move, and the limit on it.**

- **Dividends** still waiting in v2 were not copied. They can be claimed only from v2, and the app has a button for that in the Tavern, so nothing is paid twice.
- **Deposits** were funded again in v4 by the deployer. v2 cannot be switched off, so a v2 holder could still withdraw their old deposit there by hand with `gnokey`. The most this can ever cost is the 13.1 testnet GNOT the deployer put in, and only the deployer pays it. Nobody can take another holder's coins: in v2, as in v4, only a lot's own holder can withdraw its deposit. The snapshot lists exactly who held what.

## Security

A review in December 2026 found and fixed these:

- **Front-running a buy (fixed in v3).** v2's `Buy` had no price limit, so an owner who saw a buy coming could raise the price in the same block and keep the buyer's extra deposit. v3's `Buy` takes `maxCost` and fails above it. The web app uses v4 (v3 plus the migration). Pointed at v2 (`VITE_REALM`), it buys with only the minimum deposit and tops up the rest once the buy confirms, so a raised price fails the buy.
- **Tax lost to rounding (fixed in v3).** v2 rounded each settlement's tax down to whole ugnot but still marked the blocks as paid, so a world settled every block collected no tax on cheap lots. v3 carries the fraction to the next settlement: settling often costs exactly what settling rarely does. The harberger package had the same two issues and is fixed in v1.
- **Clickjacking (fixed in the web app).** The game wallet signs without a pop-up, so the app refuses to run inside another site's frame, and Vercel sends `frame-ancestors 'none'`, `X-Frame-Options: DENY` and a strict Content Security Policy (scripts from the site only, the Onyx RPC as the one network target).

- **Migration (v4).** `Import` and `Seal` check the caller is `Admin`; `Import` refuses lots already held, holders seated in another world, more than 50 holders, emoji outside the palette, and any payment that is not exactly the sum of the deposits, so the realm stays solvent. Players cannot act until `Seal`, so nobody can claim a lot the import is about to fill.

`web/scripts/exploit-check.ts` replays both realm issues against the demo chain's port of the rules and checks they are closed. The game wallet's key is stored encrypted (AES-GCM) with a lock key the browser creates as non-extractable and keeps in IndexedDB, so a copy of the browser's storage carries only ciphertext; keys saved by older versions are encrypted on the next visit. The game shows the private key once when the wallet is made, and on request, so the player can keep a copy and paste it into another browser or into Adena. It is a testnet wallet: keep only testnet GNOT in it.

## Honest limits

- **Mainnet is real money.** The same realm runs on Gno.land mainnet, where moves spend real GNOT, and on the Onyx testnet with test GNOT. The mainnet village started empty: the testnet's lots and record stayed on the testnet. It is a game, not an investment.
- **The game wallet signs from the browser** so taps need no pop-up. Its key is stored encrypted and locked to the browser, but while the game is open the page can use it, so a malicious browser extension could too, as with any browser wallet. Keep only testnet GNOT in it, and keep a copy of the private key: clearing browser data loses the wallet otherwise.
- **Getting started needs test GNOT.** The faucet has a captcha that sometimes fails; one visit (at least 3 GNOT) covers a claim and many tends. The `?demo` link needs nothing.
- **Every tend costs gas** (about 0.02 GNOT, up to about 0.06 in a busy village: the game offers only a little more gas than recent tends used, since the chain keeps the whole fee offered). That is the point, since each tap is a real transaction, but a long tending streak is not free. Since v7 the first tend in each block settles every lot's tax, which costs several times a plain tend; making that cheaper needs a new realm version.
- **The village is small.** One world with 33 lots, 24 of them the house's (see below), and a handful of players, so buyouts are still few and the second world has never opened. The tests fill a world to 50 and send the 51st player on.
- **Some lots are the house's.** Most players stopped tending after the v7 move and their deposits ran out, which left only a handful of lots. So a separate house wallet, funded by the deployer, holds 24 lots at the 1 GNOT minimum, each labelled "House lot - buy me" with about 45 days of deposit. They are ordinary lots: anyone can buy one out for 1 GNOT, and the house earns and pays tax like any holder. [`web/scripts/seed-house.mjs`](web/scripts/seed-house.mjs) placed them.
- **One leftover from the v2 move.** v2 cannot be switched off, so a v2 holder could still withdraw their old deposit there. The most this can cost is the deployer's 13.1 test GNOT; see [Upgrades](#upgrades).
- **The full gnoweb picture is heavy.** Drawing all 144 lots takes 672M gas, under a quarter of gnoweb's budget, but it is the slowest page.
- **Immutable means no hotfixes.** A bug in a deployed version stays there; fixes ship at a new path, as v3 to v7 did.
- **Each move leaves coins behind.** v2, v4, v5 and v6 cannot be switched off: about 56 GNOT of old deposits and 56 GNOT of old dividends still sit in them. The game no longer reads or links them, but a holder who goes to an old realm directly can still take those coins out. It cannot touch the live village: v7 holds and owes only what was sent to v7, and the verifier checks that. Coins from an old realm are plain test GNOT in a wallet, like the faucet's. The deployer funded every deposit again in each new version; only the deployer's test GNOT is at stake.
- **The lifetime tax total includes v2's leftovers.** Tax is settled lazily, so the v2 deposits left behind kept being taxed after the move, and a late v2 transaction settled about 3.7 GNOT of it. The live realm's "tax paid" counts every coin of tax paid in any version, that included; `ImportHistory` runs once, so the figure stays.
- **The time of day is yours, not the chain's.** The sky follows your device's clock and the season its calendar (northern hemisphere). Looks only.

## Ideas for next

- Seasons with a snapshot gallery of the village.
- A "neighbour bonus" that pays extra to clusters of lots with the same emoji.

## License

MIT
