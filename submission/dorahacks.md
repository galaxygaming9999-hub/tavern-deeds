# Tavern Deeds: DoraHacks submission text

Paste each section into the matching DoraHacks field. 

---

**Name:** Tavern Deeds

**One-liner:** Name your price. Pay tax on it. Anyone can buy you out. A gnome village on Gno.land where every lot is held under a Harberger tax and every tap is a real transaction.

**Details, first two lines** (the organizers' required format)

Mainnet deployment link: https://gno.land/r/g19hrk47hvfctv67ra7k0sruaxgdv3qyk0zlze0h/village/tavern/v7
Mainnet realm or package path: gno.land/r/g19hrk47hvfctv67ra7k0sruaxgdv3qyk0zlze0h/village/tavern/v7

**Links**

- Play on mainnet: https://tavern-deeds.vercel.app/?net=mainnet
- Play on the testnet: https://tavern-deeds.vercel.app
- Try with no wallet (30 seconds): https://tavern-deeds.vercel.app/?demo
- Realm on gnoweb: https://onyx.testnets.gno.land/r/g19hrk47hvfctv67ra7k0sruaxgdv3qyk0zlze0h/village/tavern/v7
- harberger package: https://onyx.testnets.gno.land/p/g19hrk47hvfctv67ra7k0sruaxgdv3qyk0zlze0h/harberger/v1
- Signboard, a second realm on the package: https://onyx.testnets.gno.land/r/g19hrk47hvfctv67ra7k0sruaxgdv3qyk0zlze0h/village/signboard
- Code: https://github.com/galaxygaming9999-hub/tavern-deeds
- Video: https://youtu.be/EBnKvVP4TJc
- DoraHacks entry: https://dorahacks.io/build/53830

---

## The problem

Most on-chain games hide the chain: you click, wait, and hope. And most on-chain land just sits with whoever grabbed it first. Tavern Deeds puts both in plain view. Land always moves to whoever values it most, and every move you make shows up in a block in front of you.

## How it works

Tavern Deeds is a night-time village of 144 lots, held under a **Harberger tax**:

1. **Claim** an empty lot for 1 GNOT and **name your own price**.
2. **Pay 2% of that price a day** from a deposit.
3. **Anyone can buy you out** at your price, at any time. You get paid at once, plus your unused deposit.
4. **Every coin of tax goes to the people holding lots**, through a dividend pool anyone can claim from. Care pays: each tend in the last day adds 1% to a lot's share, up to double at 100 tends a minute or more apart.
5. **Tend your crop**: each tap is one transaction that costs only gas. Crops grow to gold, then climb harvest levels that never end, each with a title. Tends past 100 a day raise your level but earn nothing extra, and care fades over a day.

Price high and you pay more tax. Price low and someone takes your lot.

## What's on chain

- **The realm holds every rule.** Buy, reprice, top up, withdraw, abandon, tend, claim, foreclose. The web app only reads and signs. There is no admin and no owner key.
- **Worlds of 50 holders.** When one fills, the 51st player's claim opens the next.
- **gnoweb is a full client.** The realm draws the village as an isometric picture from the game's own sprites, with lot pages and transaction links.
- **A game wallet signs without a pop-up**, so you can tap fast. Its key is stored encrypted and locked to the browser, and the same private key opens it in Adena. A block watcher matches every transaction and shows its height, gas and confirm time. Each tap says in words whether it's sending, in block #n, or why the chain refused it.
- **The rules ship as a package**, `harberger/v1`. **The Signboard** is a second realm built on it without changing a line: six hanging signs you buy, write on and get bought out of.

## Played for real

On the Onyx testnet, across v2, v4, v5, v6 and the live v7. The live realm carries the whole record on chain, so its own API reports these:

- 5,194 transactions;
- 5,062 tends;
- 28 buyouts at the holder's price;
- 222 GNOT moved, with 76.3 GNOT of tax and fees shared with holders;
- 6 holders and 33 lots today, 24 of them house lots (at its peak, 16 holders and 62 lots).

## Trust, checked

- **Verify it yourself:** `node tools/verify-village.mjs` reads the live realm and its coin balance over RPC, with no code shared with the app. It checks solvency, seats, lots, the migration record and the dividend shares. All five pass.
- **Tests:**
  - 36 realm tests and 13 package tests;
  - a 400-action parity test between the package and the realm;
  - a solvency check after each of 300 mixed actions;
  - Signboard tests with real coin flows.
  - CI runs them all on gno v1.8.1, the version Onyx runs.
- **A review found two bugs:** front-running a buy, and tax lost to rounding. Realms can't be edited, so I fixed both in a new version and moved the whole village over from a public snapshot. All 34 lots and 9 holders matched afterwards. v5 and v6 moved again, to make tending pay: every lot, and the village's lifetime record, imported on chain. A second review found tending could be gamed with a burst of taps before a payout; v7 fixes it, and the whole village moved again, care and all.

## Honest limits

- It runs on mainnet with real GNOT, and on the testnet with test GNOT. The game wallet's key is stored encrypted and locked to the browser, but the page uses it while the game is open, as any browser wallet does. Keep in it only what you'd spend on a game, and keep a copy of the private key the game shows you.
- The faucet's captcha can be flaky. The `?demo` link needs nothing.
- Each tend costs about 0.02 GNOT in gas, up to about 0.06 in a busy village: since v7 the first tend in a block settles every lot's tax, which costs several times a plain tap.
- The village is still small: one world, a few active holders.
- Some lots are the house's: once most players stopped tending, a house wallet funded by the deployer took 24 lots at the 1 GNOT minimum, labelled "House lot - buy me". Anyone can buy one out for 1 GNOT.
- Old versions can't be switched off. The game no longer reads them, but an old holder could still withdraw an old deposit there directly. The live village is unaffected, and only the deployer's test GNOT is at stake.

## What's next

- A snapshot gallery of the village through the seasons.
- A neighbour bonus for clusters of matching lots.
- More realms on the harberger package: names, seats, billboards.
