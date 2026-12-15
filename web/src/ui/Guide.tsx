import { reducedMotion } from '@/lib/motion'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { C, drawGnome, drawOwnedPlot, drawPool, drawTavern, lanternGlow, drawLantern } from '@/game/sprites'
import { box, project, top } from '@/game/voxel'
import { HATS } from '@/lib/econ'
import { config } from '@/lib/config'
import { GoldButton, WoodButton } from './Panels'
import { cn } from '@/lib/utils'

type Scene = 'welcome' | 'claim' | 'tax' | 'buyout' | 'dividends' | 'tend' | 'wallet' | 'controls'

type Step = { scene: Scene; title: string; body: ReactNode }

const STEPS: Step[] = [
  {
    scene: 'welcome',
    title: 'Welcome to Tavern Deeds',
    body: (
      <>
        <p>
          A gnome village of <b>144 lots</b>, where land always ends up with whoever values it most. The rules live in a smart contract on
          Gno.land, so nobody runs this village. The code does.
        </p>
        <p>
          Each world is its own village and seats <b>50 lot holders</b>. When every world is full, the next newcomer opens a new one, and you start in a world with room.
          Visit any world with the arrows at the top.
        </p>
        {config.demo ? (
          <p>
            This is the <b>demo</b>: a simulated chain in your browser with pretend GNOT, playing by the realm's rules. In the real game
            every move is a <b>real transaction</b> on Gno.land.
          </p>
        ) : (
          <p>
            Everything you do here is a <b>real transaction</b> on the {config.networkName}{config.mainnet ? ', paid in real GNOT' : ''}. You'll watch each one land, block by block.
          </p>
        )}
      </>
    ),
  },
  {
    scene: 'claim',
    title: 'Claim a lot, name your price',
    body: (
      <>
        <p>
          Walk to an empty lot (it has four little pegs) and claim it for <b>1 GNOT</b>. That fee isn't kept by anyone: it is shared by everyone who
          already holds a lot.
        </p>
        <p>
          When you claim, you <b>set your own price</b> for the lot. Your flag goes up in your hat colour.
        </p>
      </>
    ),
  },
  {
    scene: 'tax',
    title: 'Pay tax on your own price',
    body: (
      <>
        <p>
          Each day (about 23,400 blocks) you pay <b>2% of your price</b> as tax, taken from a deposit you put down when you claim.
        </p>
        <p>
          Price it high and you're safe from buyers, but you pay more. Price it low and it's cheap to keep, but easy to take.{' '}
          <b>If the deposit runs out, the lot is foreclosed</b> and goes back to empty. Top it up any time.
        </p>
      </>
    ),
  },
  {
    scene: 'buyout',
    title: 'Anyone can buy you out',
    body: (
      <>
        <p>
          Every lot is always for sale at its owner's price. Pay it and the lot is yours, <b>no permission needed</b>. Then you set a new price.
        </p>
        <p>The old owner isn't robbed: they get the full price plus their unused deposit. This is a Harberger tax, an idea from economics.</p>
      </>
    ),
  },
  {
    scene: 'dividends',
    title: 'All tax goes to holders',
    body: (
      <>
        <p>
          Every coin of tax and every claim fee pours into the <b>dividend pool</b> by the tavern and is shared between the held lots. Every
          lot earns a share, and each tend in the last day adds <b>1% more</b>, up to <b>double at 100 tends</b> a minute or more apart. Care fades over a
          day. Watch the gold pile up.
        </p>
        <p>
          Walk into the <b>Tavern</b> to collect your share. Hold more lots, earn more.
        </p>
      </>
    ),
  },
  {
    scene: 'tend',
    title: 'Tend your lots',
    body: (
      <>
        <p>
          Stand on your lot and press <b>Space</b> (or tap Tend). Your gnome waters it, and the crop grows: sprout, shrub, bloom, then gold at 30 tends.
          Gold keeps going: harvest levels never end, each costing 10 tends more than the last, with a title for each. A lot not tended for a
          day wilts, and <b>a wilted lot earns half a dividend share</b>. One tend a day keeps the full share; tending more only raises your level.
        </p>
        <p>
          Each tend is its own transaction, costing only gas (about 0.02 GNOT, more in a busy village). Tap fast: the ticker shows each one confirming and how long the
          chain took. <b>It's a live benchmark of Gno.land.</b>
        </p>
      </>
    ),
  },
  {
    scene: 'wallet',
    title: 'Your game wallet',
    body: (
      <>
        {config.demo && (
          <p>
            <b>This is the demo.</b> It runs on a simulated chain in your browser with a demo wallet of pretend GNOT, so nothing here is real
            and nothing is saved. The rules are the realm's own.
          </p>
        )}
        <p>
          The game makes a wallet that lives in this browser and signs your moves itself, so there's <b>no pop-up on every tap</b>. Fund it once
          from Adena{config.faucet ? ' or the testnet faucet' : ' or any Gno wallet'}. Cash out back to Adena whenever you like.
        </p>
        <p>
          <b>Back up its key</b> from the wallet screen: clearing your browser data deletes it. {config.mainnet ? 'This is mainnet: moves spend real GNOT.' : 'This runs on testnet GNOT.'} It's a game, not an
          investment.
        </p>
      </>
    ),
  },
  {
    scene: 'controls',
    title: 'Getting around',
    body: (
      <ul className="grid gap-1.5">
        <li>
          <b>WASD</b> or <b>arrow keys</b> to walk, or <b>click</b> a lot or building to walk there.
        </li>
        <li>
          <b>E</b> to use what you're standing on. <b>Space</b> to tend your lot.
        </li>
        <li>
          <b>Drag</b> to look around, <b>scroll</b> to zoom. The buttons on the left do the same on a phone.
        </li>
        <li>
          The <b>notice board</b> by the tavern repeats these rules. This guide is behind the book button.
        </li>
      </ul>
    ),
  },
]

/** A tiny animated diorama for each step, drawn with the game's own sprites. */
function SceneArt({ scene }: { scene: Scene }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current
    if (!c) return
    const ctx = c.getContext('2d')!
    const d = Math.min(2, window.devicePixelRatio || 1)
    const w = c.clientWidth
    const h = c.clientHeight
    c.width = w * d
    c.height = h * d
    let raf = 0
    const t0 = performance.now()
    const draw = (now: number) => {
      const t = (now - t0) / 1000
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      const sky = ctx.createLinearGradient(0, 0, 0, c.height)
      sky.addColorStop(0, '#0b0f22')
      sky.addColorStop(1, '#1b2142')
      ctx.fillStyle = sky
      ctx.fillRect(0, 0, c.width, c.height)
      const zoom = 1.35 * d
      // centre a 4x4 patch
      const centre = project(2, 2)
      ctx.setTransform(zoom, 0, 0, zoom, c.width / 2 - centre.x * zoom, c.height / 2 - centre.y * zoom + 18 * d)
      for (let y = 0; y < 4; y++) {
        box(ctx, 3, y, -0.6, 1, 1, 0.6, C.dirt, { noTop: true })
      }
      for (let x = 0; x < 4; x++) box(ctx, x, 3, -0.6, 1, 1, 0.6, C.dirt, { noTop: true })
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) top(ctx, x, y, 0, 1, 1, (x + y) % 2 ? C.grass : C.grassHi)
      const peg = (x: number, y: number) => {
        for (const [px, py] of [
          [0.08, 0.08],
          [0.86, 0.08],
          [0.08, 0.86],
          [0.86, 0.86],
        ])
          box(ctx, x + px, y + py, 0, 0.06, 0.06, 0.1, '#c9b48a')
      }
      const cyc = (period: number) => (t % period) / period
      switch (scene) {
        case 'welcome':
          drawTavern(ctx, 0.5, 0.4, 2.4, 1.8, t)
          drawLantern(ctx, 3.4, 2.9)
          drawGnome(ctx, 2.2, 3.1, { hat: HATS[0], t, facing: 'py' })
          drawGnome(ctx, 3.2, 1.6, { hat: HATS[2], t: t + 1, facing: 'px', scale: 0.9 })
          ctx.globalCompositeOperation = 'lighter'
          lanternGlow(ctx, 3.4, 2.9, t)
          ctx.globalCompositeOperation = 'source-over'
          break
        case 'claim': {
          const k = cyc(4)
          peg(1, 1)
          if (k > 0.45) drawOwnedPlot(ctx, 1, 1, HATS[1], 0, false, true, t)
          const gx = k < 0.45 ? 3.2 - k * 3.2 : 1.75
          drawGnome(ctx, gx, 1.7 + (k < 0.45 ? k * 0.2 : 0.09), { hat: HATS[1], t, walking: k < 0.45, facing: 'nx' })
          peg(2, 2)
          peg(0, 2)
          break
        }
        case 'tax': {
          drawOwnedPlot(ctx, 1, 1, HATS[3], 2, false, true, t)
          // the deposit drains coin by coin, then refills
          const k = cyc(5)
          const coins = Math.max(0, 6 - Math.floor(k * 8))
          for (let i = 0; i < coins; i++) box(ctx, 2.5, 1.6, i * 0.12, 0.35, 0.35, 0.12, i % 2 ? C.goldHi : C.gold)
          drawGnome(ctx, 1.4, 2.6, { hat: HATS[3], t, facing: 'px' })
          break
        }
        case 'buyout': {
          const k = cyc(5)
          const hat = k < 0.5 ? HATS[0] : HATS[4]
          drawOwnedPlot(ctx, 1, 1, hat, 1, false, false, t)
          drawGnome(ctx, 0.6, 2.6, { hat: HATS[0], t, facing: 'px', scale: 0.9 })
          drawGnome(ctx, k < 0.4 ? 3.4 - k * 3 : 2.2, 1.6, { hat: HATS[4], t, walking: k < 0.4, facing: 'nx' })
          if (k > 0.4 && k < 0.7) {
            const p = (k - 0.4) / 0.3
            box(ctx, 2.1 - p * 1.4, 1.6 + p * 1.0, 0.5 + Math.sin(p * Math.PI) * 0.5, 0.2, 0.2, 0.08, C.goldHi)
          }
          break
        }
        case 'dividends': {
          const k = cyc(6)
          drawPool(ctx, 1, 1, 0.3 + k * 0.8, t)
          drawOwnedPlot(ctx, 0, 3, HATS[1], 1, false, false, t)
          drawOwnedPlot(ctx, 3, 0, HATS[2], 1, false, false, t)
          drawOwnedPlot(ctx, 3, 3, HATS[0], 2, false, false, t)
          break
        }
        case 'tend': {
          const k = cyc(3)
          const stage = Math.min(4, Math.floor(cyc(12) * 5))
          drawOwnedPlot(ctx, 1, 1, HATS[2], stage, false, true, t)
          drawGnome(ctx, 1.85, 2.3, { hat: HATS[2], t, facing: 'ny', tend: k < 0.25 ? k / 0.25 : undefined })
          if (k < 0.3)
            for (let i = 0; i < 5; i++) {
              const pp = project(1.5 + Math.sin(i * 2.1) * 0.2, 1.5 + Math.cos(i * 1.7) * 0.2, 0.3 + (k * 4 - i * 0.1) * 0.4)
              ctx.fillStyle = '#7fc8ff'
              ctx.fillRect(Math.round(pp.x), Math.round(pp.y), 2, 2)
            }
          break
        }
        case 'wallet': {
          drawGnome(ctx, 1.8, 1.8, { hat: HATS[4], t, facing: 'py', scale: 1.3 })
          const k = cyc(2.5)
          for (let i = 0; i < 3; i++) {
            const p = (k + i / 3) % 1
            const pp = project(1.8 + p * 1.6, 1.8 - p * 1.2, 0.8 + p * 1.2)
            ctx.globalAlpha = 1 - p
            ctx.fillStyle = C.goldHi
            ctx.fillRect(Math.round(pp.x) - 3, Math.round(pp.y) - 3, 6, 6)
          }
          ctx.globalAlpha = 1
          break
        }
        case 'controls': {
          const k = cyc(6)
          const path = [
            [0.5, 0.5],
            [3.5, 0.5],
            [3.5, 3.5],
            [0.5, 3.5],
          ]
          const seg = Math.floor(k * 4)
          const f = k * 4 - seg
          const a = path[seg]
          const b = path[(seg + 1) % 4]
          const facing = (['px', 'py', 'nx', 'ny'] as const)[seg]
          peg(1, 1)
          drawOwnedPlot(ctx, 2, 2, HATS[1], 3, false, true, t)
          drawGnome(ctx, a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, { hat: HATS[1], t, walking: true, facing })
          break
        }
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.fillStyle = 'rgba(16,20,52,0.22)'
      ctx.fillRect(0, 0, c.width, c.height)
      if (!still) raf = requestAnimationFrame(draw)
    }
    // with reduced motion, one frame partway through the scene tells the story
    const still = reducedMotion()
    if (still) draw(t0 + 2200)
    else raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [scene])
  return <canvas ref={ref} className="h-[180px] w-full rounded-[4px] border border-[#5a4128]" aria-hidden="true" />
}

export function Guide({ open, onOpenChange, hasWallet, onFinish }: { open: boolean; onOpenChange: (o: boolean) => void; hasWallet: boolean; onFinish: () => void }) {
  const [i, setI] = useState(0)
  const step = STEPS[i]
  const last = i === STEPS.length - 1
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o)
        if (!o) setI(0)
      }}
    >
      <DialogContent className="board-panel gap-0 p-0 sm:max-w-[520px]">
        <div className="p-4 pb-0">
          <SceneArt scene={step.scene} />
        </div>
        <div className="grid gap-3 p-5 pt-4">
          <div className="flex items-center gap-1" aria-label={`Step ${i + 1} of ${STEPS.length}`}>
            {STEPS.map((s, n) => (
              <button
                key={s.scene}
                onClick={() => setI(n)}
                className={cn('h-1.5 flex-1 rounded-[1px] transition', n <= i ? 'bg-amber' : 'bg-[#4a3626] hover:bg-[#5a4128]')}
                aria-label={`Go to: ${s.title}`}
              />
            ))}
          </div>
          <DialogTitle className="pixel text-[22px] leading-tight text-amber">{step.title}</DialogTitle>
          <DialogDescription render={<div />} className="grid gap-2.5 text-[14px] leading-relaxed text-[#e6d8bf] [&_b]:text-foreground">
            {step.body}
          </DialogDescription>
          <div className="mt-2 flex gap-2">
            {i > 0 && (
              <div className="w-28">
                <WoodButton onClick={() => setI(i - 1)}>Back</WoodButton>
              </div>
            )}
            <GoldButton
              onClick={() => {
                if (last) {
                  onFinish()
                  setI(0)
                } else setI(i + 1)
              }}
            >
              {last ? (hasWallet ? 'Start playing' : 'Make my game wallet') : 'Next'}
            </GoldButton>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
