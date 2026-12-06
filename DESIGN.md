---
name: Tavern Deeds
description: A night-time voxel gnome village where every on-chain transaction is something your gnome visibly does.
colors:
  night-indigo: "#141a33"
  night-deep: "#0d1124"
  sky-top: "#0b0f22"
  lantern-amber: "#ffb547"
  coin-gold: "#ffd45c"
  amber-rim: "#ffd28a"
  amber-bevel: "#c9852a"
  ink-on-amber: "#2a1708"
  moss-confirmed: "#7fd36a"
  ember-failed: "#ff6b5e"
  ember-failed-text: "#ff9a8f"
  oak-board: "#2a1d14"
  oak-board-hi: "#34241a"
  oak-board-lo: "#271a12"
  oak-raised: "#3a2a1d"
  oak-raised-hover: "#47331f"
  oak-seam: "#5a4128"
  oak-edge: "#6b4c2e"
  frame-black: "#1a110b"
  parchment: "#f4ead8"
  parchment-muted: "#cdbb9f"
  hat-crimson: "#d6453d"
  hat-moss: "#5fa83a"
  hat-cobalt: "#3d6fd6"
  hat-violet: "#8a4fd6"
  hat-teal: "#2fb3a6"
  voxel-grass: "#3f7a3a"
  voxel-cobble: "#686873"
  voxel-oak: "#8a5a34"
  voxel-roof: "#7d2e2a"
  voxel-beard: "#f4f1ea"
typography:
  display:
    fontFamily: "Pixelify Sans, ui-monospace, monospace"
    fontSize: "22px"
    fontWeight: 500
    lineHeight: 1.25
    letterSpacing: "0.01em"
  headline:
    fontFamily: "Pixelify Sans, ui-monospace, monospace"
    fontSize: "18px"
    fontWeight: 500
    lineHeight: 1.25
    letterSpacing: "0.01em"
  title:
    fontFamily: "Nunito Sans Variable, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 800
    letterSpacing: "0.025em"
  body:
    fontFamily: "Nunito Sans Variable, system-ui, sans-serif"
    fontSize: "13.5px"
    fontWeight: 400
    lineHeight: 1.625
  ui:
    fontFamily: "Nunito Sans Variable, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.375
  numeral:
    fontFamily: "Nunito Sans Variable, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 800
    letterSpacing: "0em"
    fontFeature: "tnum"
  label:
    fontFamily: "Nunito Sans Variable, system-ui, sans-serif"
    fontSize: "10.5px"
    fontWeight: 400
    lineHeight: 1.25
rounded:
  none: "0px"
  pip: "1px"
  bar: "2px"
  key: "3px"
  well: "4px"
  field: "0.4rem"
spacing:
  edge: "12px"
  gap-sm: "6px"
  gap-md: "10px"
  panel-x: "16px"
  panel-y: "12px"
components:
  button-gold:
    backgroundColor: "{colors.lantern-amber}"
    textColor: "{colors.ink-on-amber}"
    typography: "{typography.headline}"
    rounded: "{rounded.well}"
    padding: "10px 16px"
  button-wood:
    backgroundColor: "{colors.oak-raised}"
    textColor: "{colors.parchment}"
    typography: "{typography.ui}"
    rounded: "{rounded.well}"
    padding: "8px 12px"
  button-wood-hover:
    backgroundColor: "{colors.oak-raised-hover}"
  button-wood-danger:
    backgroundColor: "#3a1d18"
    textColor: "#ffb0a6"
    rounded: "{rounded.well}"
    padding: "8px 12px"
  board-panel:
    backgroundColor: "{colors.oak-board}"
    textColor: "{colors.parchment}"
    rounded: "{rounded.none}"
    padding: "12px 16px"
  key-cap:
    backgroundColor: "#1c130c"
    textColor: "{colors.lantern-amber}"
    rounded: "{rounded.key}"
    height: "24px"
  well:
    backgroundColor: "rgba(0,0,0,0.25)"
    rounded: "{rounded.well}"
    padding: "12px"
  input-field:
    backgroundColor: "transparent"
    textColor: "{colors.parchment}"
    rounded: "{rounded.field}"
    height: "32px"
    padding: "4px 10px"
  tx-pip-confirmed:
    backgroundColor: "{colors.moss-confirmed}"
    size: "10px"
  tx-pip-pending:
    backgroundColor: "{colors.lantern-amber}"
    size: "10px"
  tx-pip-failed:
    backgroundColor: "{colors.ember-failed}"
    size: "10px"
---

# Design System: Tavern Deeds

## Overview

**Creative North Star: "The Lantern-Lit Ledger Village"**

The economy is a place. A full-bleed isometric voxel diorama, drawn on canvas, fills the screen: a night village of mossy grass blocks, cobble paths, dark oak and a single warm tavern. Interface lives on top of the world as dark oak boards pinned to the screen edges, never as a page around it. The player's gnome walks to a lot and does the thing; the board panels only name, number and confirm what happened.

Light is the organising idea. The ground is night indigo, and amber is the only light source: the tavern windows, the lanterns, the focus outline on the lot you stand on, the primary button, the panel's lit top plank. Gold belongs to coins (crop stage, dividend pool, the flying transaction coin). Moss and red are not light; they are verdicts on a transaction.

Type is split by job. A pixel display face carries names and calls to action in short runs; a legible humanist sans carries every sentence and every number, because the numbers (price, tax, deposit, block height, confirm time) are what players must read exactly.

**Key Characteristics:**
- Full-bleed isometric voxel canvas; UI is a set of edge-pinned oak boards over it.
- Night indigo ground, one amber light, gold for coins.
- Hard pixel edges: 9-slice stepped-corner frame on every board, crisp-edge SVG, no rounded panels.
- Pixel display face for titles and the gold button; body sans for all reading and all numerals.
- Transaction status is a three-colour vocabulary: amber pending, moss confirmed, red failed.
- Each gnome's hat colour is derived from its owner's address, and the same hat identifies that address in the UI.

## Colors

A night palette with one warm light, a coin gold, and a small, strict status vocabulary.

### Primary
- **Lantern Amber** (lantern-amber): the single light in the world and the single action colour in the UI. Tavern and lantern glow on the canvas, the lot focus outline, the gold button face, panel titles, the lit top plank of the board frame, focus rings, input caret, pending pips.
- **Coin Gold** (coin-gold): coins and value. The flying transaction coin, golden crop blocks, the dividend pool stack, "hot" ticker stats while your transactions are in flight, the confirm splash.

### Secondary
- **Moss Confirmed** (moss-confirmed): a transaction landed. Confirmed pips, the confirm-time readout, the chain-online dot, growth progress bars.
- **Ember Failed** (ember-failed): a transaction failed or the chain is unreachable. Failed pips and status wells; its lighter text step (ember-failed-text) carries error copy on oak.

### Tertiary: Hat colours
- **Crimson, Moss, Cobalt, Violet, Teal** (hat-crimson … hat-teal): one per address, chosen by a checksum of the address. Used on the gnome's stepped hat in the world, on that owner's plot flag, and on the HatSwatch beside an address in the UI. Never used for interface chrome or status.

### Neutral
- **Night Indigo / Night Deep / Sky Top** (night-indigo, night-deep, sky-top): app background and the canvas sky gradient (sky-top to night-indigo to #1b2142).
- **Oak Board** (oak-board, with oak-board-hi to oak-board-lo as the panel face gradient): every panel surface.
- **Oak Raised / Raised Hover** (oak-raised, oak-raised-hover): wood buttons and secondary controls.
- **Oak Seam / Oak Edge** (oak-seam, oak-edge): borders, header dividers, input strokes, wood-button rims.
- **Frame Black** (frame-black): the outer stroke of the board frame, coins and pips.
- **Parchment / Parchment Muted** (parchment, parchment-muted): foreground text and secondary text on oak.
- **Ink on Amber** (ink-on-amber): text on the gold button.
- **Voxel materials** (voxel-grass, voxel-cobble, voxel-oak, voxel-roof, voxel-beard): the canvas world's base block colours; each block face is shaded from its base by the renderer, with hi/lo steps per material.

### Named Rules
**The One Light Rule.** Amber is the only light in the world. Anything that glows on the canvas or gets a lit edge in the UI is amber or coin gold; nothing else emits light.

**The Three Verdicts Rule.** A transaction is amber while signing or waiting for a block, moss once confirmed, red if it failed. These three colours mean only that, everywhere: pips, feed wells, readouts, splashes.

**The Hat Is Identity Rule.** Hat colours identify an address and nothing else.

## Typography

**Display Font:** Pixelify Sans 500/700 (with ui-monospace, monospace)
**Body Font:** Nunito Sans Variable (with system-ui, sans-serif)

**Character:** A chunky pixel face for the village's signage, paired with a warm, round humanist sans that does all the reading.

### Hierarchy
- **Display** (Pixelify 500, 22px, 1.25): guide step titles; 19 to 20px for the game title card and the wallet dialog title.
- **Headline** (Pixelify 500, 18px, 1.25): panel (sheet) titles, the action bar's "what Space/E does here" line, gold button labels.
- **Title** (Nunito 800, 14px, tracking 0.025em): section headings inside panels and dialogs.
- **Body** (Nunito 400, 13.5 to 14px, 1.625): explanatory copy in panels and the guide.
- **UI** (Nunito 400, 12.5 to 13px, 1.375): data rows, action-bar detail line, feed rows, wood buttons.
- **Numeral** (Nunito 800, tabular figures, 16px in the ticker): every number. Inside pixel text, digit runs are set at 800 weight in the body face.
- **Label** (Nunito 400, 10.5 to 11px): ticker stat captions, unit suffixes (GNOT, extrabold), title-card subtitle.

### Named Rules
**The Honest Digits Rule.** Pixelify never sets a numeral. Any pixel-face string that may contain digits goes through the Pix wrapper, which re-sets each digit run (with a leading # or +) in the body face at weight 800 with tabular figures. Numbers in body text use tabular figures.

**The Short Signage Rule.** The pixel face is for names and calls to action of a few words. Sentences are always body face.

## Layout

The canvas is full-bleed and owns the viewport (body does not scroll). UI is absolutely positioned at 12px (edge) from the viewport edges, never in a page column:
- **Top-left:** title card (hidden below sm) and the wallet chip.
- **Top-right:** the chain ticker; detail sheets dock below it (top 10.75rem on phones, 6.25rem from sm, so the ticker's pip row stays visible).
- **Left-centre:** a vertical stack of 40px square map controls (zoom in, zoom out, centre on gnome, guide), 8px apart.
- **Bottom-centre:** the context action bar, max width min(680px, 100vw − 1.5rem). Hidden on phones while a sheet is open.
- **Bottom-right (lg and up):** the transaction feed, 300px wide, up to six rows.

Sheets are min(380px, 100vw − 1.5rem) wide and scroll internally, capped at 100dvh − 9.5rem (phones) or − 11rem. Panel padding is 16px horizontal, 12px vertical; inner spacing steps are 6px and 10px. Breakpoints are Tailwind defaults: sm hides keyboard hints and shortens action-bar copy, md reveals the wide ticker stats (block time, chain tx, village tx), lg reveals the feed.

## Elevation & Depth

Depth comes from the world, not from UI stacking. The canvas carries real isometric depth: face-shaded voxels, soft elliptical ground shadows under gnomes (rgba(0,0,0,0.28)), and additive amber glows around lanterns and tavern windows. UI boards sit on the world with one shared soft drop shadow and get their own sense of material from the frame: lit top plank, mid-tone sides, shadowed bottom plank. The face inside stays plain, so text never sits on a seam.

### Shadow Vocabulary
- **Board lift** (`box-shadow: 0 10px 28px rgba(5, 6, 20, 0.55)`): every board panel. The only drop shadow in the UI.
- **Gold bevel** (`box-shadow: inset 0 -3px 0 #c9852a`): the gold button's pressed-wood underside; collapses to `inset 0 -1px 0` on active with a 1px downward nudge. The action-bar instance adds `0 4px 14px rgba(255,181,71,0.25)` as lantern spill.
- **Key bevel** (`box-shadow: inset 0 -2px 0 #5a4128`): keyboard key caps.
- **Coin glow** (`box-shadow: 0 0 12px rgba(255, 212, 92, 0.6)`): the flying transaction coin; the online dot uses `0 0 6px #7fd36a`.

### Named Rules
**The Bevel Not Float Rule.** Controls read as carved or pressed wood (inset bottom bevels), not as floating cards. Only whole boards cast a drop shadow.

## Shapes

Hard and stepped. Board panels have zero radius: the 6px 9-slice SVG frame draws a frame-black outline with stepped (notched) pixel corners, rendered crisp-edged. Inside a board, small controls take a tight 4px corner (buttons, wells, icon buttons), key caps 3px, progress bars 2px, pips and the online dot 1px or square. The shadcn input keeps its 0.4rem field radius. Coins and pips are squares with a 2px frame-black border. The HatSwatch reproduces the gnome's stepped hat silhouette in a 12×14 crisp-edge SVG; voxel geometry on the canvas is all axis-aligned boxes.

## Components

### Buttons
Pressed wood and lit amber; chunky and tactile.
- **Shape:** tight corners (4px).
- **Gold (primary):** amber face, amber-rim 1px border, ink-on-amber pixel label at 18px, gold bevel. One gold button per context. Hover brightens 5%; active nudges down 1px and flattens the bevel; focus is a 2px amber outline offset 2px; disabled at 45% opacity. In the action bar it carries a key hint chip (ink at 15% on amber, body face 11px extrabold).
- **Wood (secondary):** oak-raised face, oak-edge border, parchment body-face label at 14px; hover to oak-raised-hover. Carries a key cap when a shortcut exists.
- **Wood danger:** deep ember face (#3a1d18), ember border (#8a3a30), pale ember text (#ffb0a6). Used for abandon and similar.
- **Board icon button:** a 40px square board panel with an amber lucide icon (map controls); hover brightens 10%.

### Board Panel (signature)
- **Frame:** 6px 9-slice stepped-pixel oak frame, amber top plank, zero radius.
- **Face:** vertical oak gradient (oak-board-hi to oak-board-lo), no interior seams.
- **Shadow:** board lift.
- **Use:** every surface over the canvas: title card, wallet chip, ticker, action bar, sheets, feed rows, dialogs (guide and wallet dialog content are board panels too).

### Sheets
A board panel with a header (pixel 18px amber title through Pix, close button) divided from the body by an oak-seam rule. Body holds wells (black at 20 to 25% over oak, 4px corners, 12px padding), key/value rows (muted label left, tabular value right), and shadcn tabs for grouped actions.

### Inputs / Fields
- **Style:** transparent field with an oak-seam stroke, 32px tall, tabular figures; unit suffix ("GNOT") inset right at 11px extrabold muted.
- **Focus:** stroke turns amber with a 3px amber ring at 50%.
- **Error:** stroke turns ember; helper text in ember-failed-text.
- **Range:** native slider tinted amber.

### Chain Ticker and Pips (signature)
A board panel of stats: tabular 16px extrabold values over 10.5px muted captions, right-aligned. The value turns coin gold while your transactions are in flight. Below sits the pip row: one 10px square per recent move, newest on the right, coloured by the Three Verdicts, with the last confirm time ("+3.6s") in moss. Pips are where transaction coins land.

### Transaction Coin
An 18px two-tone voxel coin (light gold over gold over amber bevel, frame-black border, coin glow) that flies from the lot to the ticker's pips on broadcast, 650ms on cubic-bezier(0.16, 1, 0.3, 1).

### Action Bar
A board panel naming the lot or building the gnome stands at: pixel headline in amber (through Pix), one muted detail line, then at most one wood and one gold button. Phones get shorter copy and no key hints.

### Transaction Feed
Up to six board-panel rows: a 24px status well (verdict colour at 15 to 20% behind a check, spinner or cross), the action label, and a status line ("Waiting for a block · 1.2s", "Block #1,496 · 2.5s · 0.31M gas"), with an explorer link icon that turns amber on hover. Failed rows get an ember border.

### Gnomes (canvas)
Stacked-cube figures: boots, coat, belt, block head, white block beard, tall stepped hat in the owner's hat colour. Walking alternates boots and bobs; tending swings an arm with a grey watering can. Other players' gnomes are dimmed toward indigo and wear a muted coat. The player's own gnome always stays findable: an amber ground ring and halo mark where it stands, it stops at the middle of a lot's front edge (in front of its crop), and any part of it covered by something in front is drawn as a flat amber silhouette over the cover. Buildings never fade.

### Motion
Motion confirms action: camera follow eases toward the gnome (exponential, rate 6/s), the focus outline pulses in gold, tends splash water, confirms splash gold and failures red, coins fly to the ticker. With `prefers-reduced-motion: reduce`, the camera snaps instead of easing, the focus outline holds steady at 0.7 opacity, transaction coins do not fly, and guide scenes render one still frame partway through instead of animating.

### The gnoweb page

The realm's own page on gnoweb carries the world as far as gnoweb allows. Gnoweb owns the page chrome, fonts and colours, so the world lives in the picture and in the order of the content:

- **The village picture:** the game's own sprites, recorded as SVG (`deeds/scene.gno`), with each held lot's soil, hat-colour flag and crop added by the chain. It sits in the stepped oak frame, amber top plank included. A lot's page zooms on that lot and outlines it in lantern amber.
- **One light:** primary actions (Play, Claim this lot, Buy this lot) use gnoweb's `warning` button, its amber; everything else is `outline`. Abandon is `caution outline`.
- **Cards, not lists:** headline numbers sit in a row of three `gno-frame` cards; the full ledger folds into a `gno-details` block.
- **Lots, not plots:** copy follows the game's words. Empty lots on the map are 🟫, tilled earth.

## Do's and Don'ts

### Do:
- **Do** put every UI surface on a board panel with the stepped oak frame and zero radius.
- **Do** keep amber as the only light and the only primary action colour; one gold button per context.
- **Do** route any pixel-face string that may contain digits through Pix, and set numbers in the body face with tabular figures.
- **Do** colour transaction state only with amber (pending), moss (confirmed), red (failed).
- **Do** show an address with its HatSwatch in the gnome's hat colour.
- **Do** keep the canvas full-bleed and pin UI to the edges at 12px.
- **Do** give pressed controls an inset bottom bevel rather than a drop shadow.

### Don't:
- **Don't** set numerals in Pixelify Sans; its small digits misread (5 as S, 9 as 8).
- **Don't** round board panels or replace the stepped frame with a smooth border.
- **Don't** use moss or red as decoration, or hat colours for UI chrome.
- **Don't** introduce a second light hue; glows are amber or coin gold.
- **Don't** set sentences in the pixel face.
- **Don't** wrap the game in a page layout or dashboard grid; the world is the screen.
