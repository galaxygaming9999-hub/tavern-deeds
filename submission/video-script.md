# Tavern Deeds: demo video script

**Length:** about 2:00. **Format:** 1920×1080, 60 fps, screen recording plus your voice, with the narration burned in as captions.
**Narration:** about 290 words, at a calm pace (about 140 words a minute). Every line is also in [`captions.srt`](captions.srt), timed to these shots.

## Before you record

- **Two browser windows:**
  - **Demo:** https://tavern-deeds.vercel.app/?demo&time=night. Reload it right before recording so the village starts fresh. `time=night` keeps the lamps lit whatever your clock says; try `&season=autumn` or `&season=winter` for falling leaves or snow.
  - **Live game:** https://tavern-deeds.vercel.app/?time=night with your funded game wallet, and one empty lot in mind to claim.
- **Tabs to have open:**
  - the v6 realm on gnoweb;
  - the Signboard on gnoweb (`…/village/signboard`);
  - a terminal in the repo, ready to run `node tools/verify-village.mjs`;
  - the README, scrolled to **Honest limits**.
- **Phone shot (optional, 5 seconds):** the demo on your phone, steering with the thumb stick. Screen-record it on the phone.
- **Music:** turn the in-game music **off** (the note button) and keep sound effects **on**. The claim fanfare and the SOLD! sound carry the video.
- **Window size:** zoom the browser to 100%, and hide bookmarks and extensions. Make the terminal font large (at least 20 pt).
- **Recording tool:** OBS, or the Xbox Game Bar (Win+Alt+R).
- **Narration:** record it separately and lay it over the footage. It's much easier than talking while playing.

## Shots

| Time | On screen | Narration |
|---|---|---|
| **0:00–0:08** | **Hook.** The live village at night, wide, with other players' gnomes wandering. | "This is Tavern Deeds: a gnome village on Gno.land where every piece of land is always for sale." |
| **0:08–0:26** | **The rule.** In the demo, step through the welcome guide's animated cards. | "You name your own price and pay two percent of it a day in tax. Anyone can buy you out at that price. Price it high and you pay more. Price it low and someone takes it. Every coin of tax goes to the people holding lots." |
| **0:26–0:44** | **Claim and tend.** Press "Find an empty lot", claim it, then tap Tend 10–15 times fast. Hold on the "Sending 3 tends…" line turning into "✓ In block #…" and the crop growing, then on the care bar filling and the share line ("1.12× dividend share from 12 tends in the last day"). | "Every move is a real transaction. Tap to tend your crop: each tap lands in a block. And care pays. Every tend in the last day raises your share of the tax, up to double at a hundred." |
| **0:44–0:56** | **Buyout.** Walk to a neighbour's cheap lot and press Buy. SOLD! Then open the Dividend pool. | "See a lot priced too low? Buy it. The old holder gets paid at once, and the tax pool pays every holder a share." |
| **0:56–1:04** | **Phone.** The demo on a phone, steering with the thumb stick. (Skip it if you have no phone shot; give the time to the next shot.) | "It plays on a phone too, with a thumb stick." |
| **1:04–1:22** | **Live on Onyx.** Switch to the live game. Claim a real lot and show the ticker with 700+ transactions and "12/50 holders". Then the v6 realm page on gnoweb. | "None of this is a mock-up. It runs on the Onyx testnet: over seven hundred transactions from real players so far. The realm also draws its own village for gnoweb, so you can play with no app at all." |
| **1:22–1:36** | **Proof.** In the terminal, run `node tools/verify-village.mjs` and let the five PASS lines appear. | "Don't take my word for it. This script reads the chain directly and checks the realm holds every coin it owes, lot by lot." |
| **1:36–1:50** | **Reuse.** The Signboard page on gnoweb, then the README's Honest limits. | "The tax rules ship as a package. The Signboard is a second realm built on it without changing a line. And the README lists the honest limits, too." |
| **1:50–2:00** | **End.** The village, wide, with the title and `tavern-deeds.vercel.app/?demo`. | "Try it with no wallet at tavern-deeds dot vercel dot app. Name your price." |

## Captions

The narration is in [`captions.srt`](captions.srt). Once your edit is final, move the timings to match your voice if they drift (any subtitle editor, or by hand), then burn them in with FFmpeg:

```sh
ffmpeg -i tavern-deeds.mp4 -vf "subtitles=captions.srt:force_style='FontName=Arial,FontSize=22,PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,BorderStyle=1,Outline=2,Shadow=0,MarginV=40'" -c:a copy tavern-deeds-captioned.mp4
```

Run it from the folder that holds both files. Burned-in captions mean judges who watch on mute still follow every point.

## Notes

- **Biggest win:** keep the **claim → tend → SOLD!** run tight. It's the 30 seconds that sells the game.
- **The care bar:** in the demo the share updates as each tend lands, so tap steadily rather than in one burst and let the bar visibly climb. If the shot runs long, cut the middle of the tapping, not the share line at the end.
- **No narration over sounds:** don't talk over the claim fanfare or the SOLD! sound. Pause your narration for them.
- **Changing numbers:** if the live numbers have grown by recording day, say the real ones, or just say "hundreds of transactions".
- **The Signboard** must be deployed before you film its page (see the README's Deploy section). If it isn't, cut to the harberger package page and say "The tax rules ship as a reusable package."
- **Upload:** upload to YouTube as **Unlisted** or Public and paste that link into DoraHacks and the README's "Demo video" line.
