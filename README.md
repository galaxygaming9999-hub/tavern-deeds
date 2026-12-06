# 🍺 Tavern Deeds

**Name your price. Pay tax on it. Anyone can buy you out.**

Tavern Deeds is a night-time gnome village on Gno.land where land is held under a *Harberger tax*. There are 144 lots. You walk your gnome to a lot, claim it and name your own price. You pay a small tax on that price, and you must sell to anyone who pays it. Every coin of tax goes to the people holding lots.

Every move is a real Gno.land transaction: claiming, buying, tending your crop, collecting dividends. A live ticker shows each one land in a block, with its height, gas and confirm time. Tap fast and you are benchmarking the chain.

> Built for the Gnome Tavern hackathon. Runs on the Gno.land testnet with test GNOT. It is a game, not an investment.

- **Play:** https://galaxygaming9999-hub.github.io/tavern-deeds/
- **Realm on gnoweb:** https://onyx.testnets.gno.land/r/g19hrk47hvfctv67ra7k0sruaxgdv3qyk0zlze0h/village/tavern (Onyx testnet, deployed at block 1,664,868)
- **Demo video:** coming soon

## Two ways to play

**The village (web app).** An isometric voxel world you walk around with WASD, the arrow keys, or by clicking. Stand on a lot and the action bar tells you what Space or E will do there. A guide on first launch explains every rule with small animated scenes.

**gnoweb.** The realm draws its own board as an isometric picture with `Render()`. Plot pages, the rules and transaction links all work in any gnoweb, with no app at all.

Both read and write the same realm. The rules live only on chain.

## How it plays

1. **Claim** an empty lot for 1 GNOT. The fee is split among everyone already holding a lot.
2. **Name your price.** Change it any time.
3. **Pay tax** of 2% of your price every 23,400 blocks (about a day on Onyx), from a deposit you send with your purchase and can top up.
4. **Anyone can buy you out** at your price. You get the full price plus your unused deposit back at once.
5. **All tax goes to holders.** Every held lot earns an equal share. Collect it at the tavern.
6. **Run out of deposit and you are foreclosed**: the lot goes back to empty.
7. **Tend your lot.** Each tap is one transaction that costs only gas. Your crop grows from bare soil to sprout, shrub, bloom and gold, and wilts if nobody tends it for a day. Tending never changes the money rules. It is the fast, visible action that makes the chain's speed something you can feel.

Price high and you pay more tax. Price low and someone takes your lot. The tax keeps land moving to whoever values it most, and it pays the people who play.

## The game wallet

The web app gives each player a key that lives in their browser and signs moves directly, so there is no wallet pop-up on every tap. It is an ordinary Gno.land address:

- **Fund it** from Adena (one approval per transfer) or the faucet.
- **Cash out** everything to any address.
- **Back up or restore** the key from the wallet panel.

Testnet only. Clearing browser data deletes the key.

### How fast tapping works

- Transactions are signed one after another with a locally tracked sequence number and broadcast without waiting for a block, so a burst of taps lands in the next one or two blocks.
- A block watcher reads every block over RPC, matches transaction hashes (SHA-256 of the raw transaction) and reports each one's height, gas used and confirm time.
- Tend uses a fixed gas budget (8.5M; about 6M is used, mostly loading the realm), so a tap never waits for a simulation. The budget rises on its own if the chain reports more gas used.
- Every other action is simulated first. That sets an exact gas budget, and a move the rules would refuse (lot already taken, deposit too small) fails with a clear message and no fee.

Measured on a local chain: a 12-tap burst confirmed 12 of 12, several in the same block, in 1.0 to 1.4 seconds each.

## Why a Harberger tax?

A Harberger tax (from Glen Weyl and Eric Posner's *Radical Markets*) fixes two problems with ordinary ownership:

- **Nobody can sit on land forever.** Holding costs money, and every lot is always for sale.
- **Nobody can lie about value.** Price it low to save tax and you risk being bought out. Price it high and you pay for it.

In Tavern Deeds, the tax is also the yield. Holding a lot is like being in a liquidity pool: you earn a share of everything the village pays in.

## Contract

Realm path: `gno.land/r/g19hrk47hvfctv67ra7k0sruaxgdv3qyk0zlze0h/village/tavern`

| Function | Coins to send | What it does |
|---|---|---|
| `Buy(x, y, newPrice)` | cost + deposit | Claim an empty lot (cost 1 GNOT) or buy an owned one (cost = its price). Anything above the cost becomes your deposit, which must cover at least one period of tax at `newPrice`. |
| `SetPrice(x, y, newPrice)` | none | Change your lot's price. |
| `TopUp(x, y)` | any | Add to your lot's deposit. |
| `Withdraw(x, y, amount)` | none | Take part of your deposit back. |
| `Abandon(x, y)` | none | Give up the lot and get the rest of your deposit back. |
| `Decorate(x, y, emoji, label)` | none | Pick an emoji from the palette and a short name. |
| `Tend(x, y)` | none | Water your crop. Counts toward its growth stage. |
| `Claim()` | none | Withdraw your dividends. |
| `Poke()` | none | Collect tax from every lot now and foreclose empty deposits. Anyone can call it. |
| `Pending(addr)` | (read) | Your claimable dividends. |
| `PlotOwner(x, y)` | (read) | Owner and price of a lot, for other realms to use. |

Prices are in `ugnot` (1 GNOT = 1,000,000 ugnot). Coordinates go from 0 to 11.

The realm also serves machine-readable state for the web app through `Render`: `:api/state` (the whole board, rules and activity as JSON) and `:api/player/<address>`.

### How the money works

- The realm only ever holds coins it owes someone: deposits, credited dividends, uncredited dividends and a few ugnot of rounding dust. A test runs 300 mixed actions and checks this after every step.
- Tax is settled lazily. Every money action first charges all lots their tax up to the current block. That keeps the accounting exact without a keeper bot.
- Dividends use a running "dividend per lot" counter, so paying everyone takes one addition instead of a loop over holders.
- Payouts to a seller happen in the same transaction as the buy. Dividends are pulled with `Claim`.
- Tending skips tax settlement so it stays cheap.

### Safety choices

- Only direct calls from a user wallet are accepted, so another realm cannot spend a user's sent coins on their behalf.
- Only `ugnot` is accepted. Actions that take no coins reject any coins sent.
- Emoji come from a fixed palette and names are stripped to letters, digits and simple punctuation, so nobody can inject markdown or links into the board.
- Prices are capped at 100,000 GNOT and tax math guards against overflow.
- There is no admin and no owner key. Nobody can change the rules or take the pool.

## Project layout

```
deeds/                  the Gno realm
  gnomod.toml           module path
  engine.gno            all game rules as plain functions (caller, coins and height passed in)
  deeds.gno             public entry points: read caller, coins and height, run the rule, pay out
  api.gno               JSON state for the web app
  svg.gno               the isometric board picture for gnoweb
  render.gno            gnoweb pages: board, lots, rules
  engine_test.gno       unit tests, including the solvency check
  deeds_test.gno        end-to-end tests of the public functions with real coins
web/                    the village (Vite, React, TypeScript, Tailwind)
  src/game/             canvas isometric renderer: world layout, voxel drawing, sprites, movement
  src/lib/              chain reads, game wallet and transaction engine, block watcher
  src/ui/               HUD, action bar, panels, wallet, guide
  scripts/seed-local.mjs  fills a local village with activity for testing
```

Keeping the rules in plain functions means the tests check the real logic with exact block heights and amounts.

## Run it locally

You need [Go](https://go.dev/dl/), [Node.js](https://nodejs.org) 20+, and the Gno tools:

```sh
git clone https://github.com/gnolang/gno.git
cd gno
make install          # installs gno, gnokey and gnodev
```

**Realm tests** (18 tests, gno v1.8.1):

```sh
cd deeds
gno test -v .
```

On Windows, `gno test` outside the gno repo tries to download library packages and fails. Copy `deeds/` to `gno/examples/gno.land/r/g19hrk47hvfctv67ra7k0sruaxgdv3qyk0zlze0h/village/tavern` and run `gno test -v ./gno.land/r/g19hrk47hvfctv67ra7k0sruaxgdv3qyk0zlze0h/village/tavern` from `gno/examples`.

**Local chain with the realm loaded** (gnoweb on http://localhost:8888, RPC on 26657):

```sh
gnodev local -paths gno.land/r/g19hrk47hvfctv67ra7k0sruaxgdv3qyk0zlze0h/village/tavern \
  -add-account <your-test-address>=100000000000ugnot
```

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
  -pkgpath gno.land/r/<your-address>/village/tavern \
  -gas-fee 10000000ugnot -gas-wanted 100000000 \
  -broadcast -chainid onyx-1 -remote https://rpc.onyx.testnets.gno.land:443 \
  <your-key-name>
```

Set `WebAppURL` in `deeds/render.gno` first, so the gnoweb page links to the village.

**Web app.** `npm run build` in `web/` writes a static site to `web/dist` (relative paths, so it works from any sub-folder). The GitHub Actions workflow in `.github/workflows/pages.yml` builds and publishes it to GitHub Pages on every push to `main`. To point it at another realm, set the `VITE_*` variables from `web/.env.example` at build time.

## Ideas for next

- Seasons with a snapshot gallery of the village.
- A "neighbour bonus" that pays extra to clusters of lots with the same emoji.
- A small public package so other realms can reuse the Harberger engine.

## License

MIT
