import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Toaster } from '@/components/ui/sonner'
import { Game, type Focus } from '@/game/engine'
import { NOT_HERE, useChain } from '@/lib/useChain'
import { ActionBar } from '@/ui/ActionBar'
import { ChainTicker, demoURL, MapControls, WalletChip, WorldSwitcher } from '@/ui/Hud'
import { config } from '@/lib/config'
import { BoardPanel, PlotPanel, PoolPanel, TavernPanel, type Act, type ActOpts } from '@/ui/Panels'
import { ChipLayer, TxFeed, type Chip } from '@/ui/TxFeed'
import { WalletDialog } from '@/ui/WalletDialog'
import { MovePad } from '@/ui/MovePad'
import { tendStateFor, TEND_RESULT_MS } from '@/ui/TendStatus'
import { Guide } from '@/ui/Guide'
import { reducedMotion } from '@/lib/motion'
import { growthStage, harvestLevel } from '@/lib/econ'
import { useNotices } from '@/lib/useNotices'
import { isMusicOn, isMuted, onMusicChange, onMuteChange, setMusic, setMuted, sfx, startMusic } from '@/lib/sound'

const GUIDE_SEEN = 'tavern-deeds:guide-seen'
const MAX_IN_FLIGHT = 24
// Realm functions that act on a lot take the world first; Poke takes only the world.
const WORLD_FIRST = new Set(['Buy', 'SetPrice', 'TopUp', 'Withdraw', 'Abandon', 'Decorate', 'Tend', 'Poke'])

export default function App() {
  const { session, activateKey, keyProblem, onTx, setEngine } = useChain()
  const { board, player, balance, address, engine, txs, ticker, world, setWorld, worlds } = session
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const tickerRef = useRef<HTMLDivElement>(null)
  const gameRef = useRef<Game | null>(null)
  const [focus, setFocus] = useState<Focus>(null)
  const [panel, setPanel] = useState<Focus>(null)
  const [walletOpen, setWalletOpen] = useState(false)
  const [guideOpen, setGuideOpen] = useState(() => !localStorage.getItem(GUIDE_SEEN))
  const [chips, setChips] = useState<Chip[]>([])
  const [muted, setMutedState] = useState(isMuted)
  const released = useRef(new Set<string>()) // lots the player abandoned: not a loss
  useNotices(board, address, player, released)
  useEffect(() => onMuteChange(setMutedState), [])
  // a saved wallet this browser can no longer open: say so once, and open the wallet to restore it
  useEffect(() => {
    if (!keyProblem) return
    toast.error('Your saved game wallet needs restoring.', { description: 'Use your backup file or key.' })
    setWalletOpen(true)
  }, [keyProblem])
  const [music, setMusicState] = useState(isMusicOn)
  useEffect(() => onMusicChange(setMusicState), [])
  // browsers only allow audio after the player interacts: start the music then
  useEffect(() => {
    const go = () => {
      startMusic()
      window.removeEventListener('pointerdown', go)
      window.removeEventListener('keydown', go)
    }
    window.addEventListener('pointerdown', go)
    window.addEventListener('keydown', go)
    return () => {
      window.removeEventListener('pointerdown', go)
      window.removeEventListener('keydown', go)
    }
  }, [])

  const followUps = useRef(new Map<number, { method: string; args: string[]; opts: ActOpts }>())
  const act: Act = useCallback(
    (method, args, opts) => {
      if (!engine) {
        setWalletOpen(true)
        toast('Make a game wallet first. It takes one click.')
        return
      }
      const inFlight = txs.filter((t) => t.status === 'pending' || t.status === 'signing').length
      if (inFlight >= MAX_IN_FLIGHT) {
        toast('Easy there: two dozen moves are still waiting for a block.')
        return
      }
      if (!world) return
      const a = WORLD_FIRST.has(method) ? [String(world), ...args] : args
      const { then, ...o } = opts
      const tx = engine.call(method, a, o.plot ? { ...o, plot: { ...o.plot, world } } : o)
      if (then) followUps.current.set(tx.id, then)
    },
    [engine, txs, world],
  )

  // keep the latest handlers reachable from the game loop
  const handlers = useRef({ act, board, address })
  handlers.current = { act, board, address }

  useEffect(() => {
    const c = canvasRef.current
    if (!c) return
    const g = new Game(c)
    gameRef.current = g
    if (import.meta.env.DEV) (window as unknown as { __game: Game }).__game = g
    const fit = () => g.resize(c.parentElement!.clientWidth, c.parentElement!.clientHeight)
    fit()
    g.start()
    g.onFocus = (f) => setFocus(f)
    g.onInteract = (f) => setPanel(f)
    g.onTend = (x, y) => {
      if (handlers.current.address) sfx.tend()
      handlers.current.act('Tend', [String(x), String(y)], { label: `Tend lot (${x}, ${y})`, plot: { x, y } })
    }

    const typing = () => {
      const el = document.activeElement
      return el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || !!document.querySelector('[role="dialog"]')
    }
    // Enter, Space and arrows belong to a focused button, link, tab or radio, not the gnome
    const onControl = (e: KeyboardEvent) => {
      const el = document.activeElement
      return el instanceof HTMLElement && el !== document.body && !!el.closest('button,a,select,[role="tab"],[role="radio"],[contenteditable="true"]') &&
        [' ', 'Enter', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)
    }
    const kd = (e: KeyboardEvent) => {
      if (typing() || onControl(e) || e.metaKey || e.ctrlKey || e.altKey) return
      if (e.repeat && e.key === ' ') return
      if (g.keyDown(e)) e.preventDefault()
    }
    const ku = (e: KeyboardEvent) => g.keyUp(e)
    const blur = () => g.clearKeys()
    const pt = (e: PointerEvent) => {
      const r = c.getBoundingClientRect()
      return [e.clientX - r.left, e.clientY - r.top] as const
    }
    const pd = (e: PointerEvent) => {
      c.setPointerCapture(e.pointerId)
      g.pointerDown(...pt(e))
    }
    const pm = (e: PointerEvent) => g.pointerMove(...pt(e))
    const pu = (e: PointerEvent) => g.pointerUp(...pt(e))
    const wh = (e: WheelEvent) => {
      e.preventDefault()
      const r = c.getBoundingClientRect()
      g.wheel(e.deltaY, e.clientX - r.left, e.clientY - r.top)
    }
    window.addEventListener('keydown', kd)
    window.addEventListener('keyup', ku)
    window.addEventListener('blur', blur)
    window.addEventListener('resize', fit)
    c.addEventListener('pointerdown', pd)
    c.addEventListener('pointermove', pm)
    c.addEventListener('pointerup', pu)
    c.addEventListener('wheel', wh, { passive: false })
    return () => {
      g.stop()
      window.removeEventListener('keydown', kd)
      window.removeEventListener('keyup', ku)
      window.removeEventListener('blur', blur)
      window.removeEventListener('resize', fit)
      c.removeEventListener('pointerdown', pd)
      c.removeEventListener('pointermove', pm)
      c.removeEventListener('pointerup', pu)
      c.removeEventListener('wheel', wh)
    }
  }, [])

  useEffect(() => {
    if (board) gameRef.current?.setBoard(board)
  }, [board])
  useEffect(() => {
    if (gameRef.current) gameRef.current.me = address
  }, [address])
  useEffect(() => {
    if (gameRef.current && world) gameRef.current.world = world
  }, [world])

  // transaction side effects: flying chips, bursts on the lot, failure toasts
  useEffect(
    () =>
      onTx((tx) => {
        const g = gameRef.current
        // mark the lot while its move waits for a block (tends have their own swing)
        if (g && tx.plot && tx.method !== 'Tend') {
          if (tx.status === 'signing' || tx.status === 'pending') g.markPending(tx.id, tx.plot.x, tx.plot.y, tx.plot.world ?? g.world, tx.method === 'Buy')
          else g.settlePending(tx.id, tx.status === 'confirmed')
        }
        const here = !tx.plot?.world || tx.plot.world === g?.world
        if (tx.status === 'pending' && tx.plot && g && here && tickerRef.current && !reducedMotion()) {
          const from = g.plotToClient(tx.plot.x, tx.plot.y)
          // land on the pip row, where this move's pip waits for its block
          const pips = tickerRef.current.querySelector('[data-pips]') ?? tickerRef.current
          const r = pips.getBoundingClientRect()
          const chip: Chip = { id: tx.id, from, to: { x: Math.min(r.right - 50, r.left + 14 * 14), y: r.top + r.height / 2 }, go: false }
          setChips((cs) => [...cs.slice(-20), chip])
          requestAnimationFrame(() => requestAnimationFrame(() => setChips((cs) => cs.map((c) => (c.id === tx.id ? { ...c, go: true } : c)))))
          setTimeout(() => setChips((cs) => cs.filter((c) => c.id !== tx.id)), 680)
        }
        if ((tx.status === 'confirmed' || tx.status === 'failed') && tx.plot && g && here) g.confirmBurst(tx.plot.x, tx.plot.y, tx.status === 'confirmed')
        // sounds
        if (tx.status === 'pending' && tx.method !== 'Tend') sfx.sent()
        if (tx.status === 'failed') sfx.failed()
        if (tx.status === 'confirmed') {
          if (tx.method === 'Tend') {
            const p = tx.plot && handlers.current.board?.plots.find((q) => q.x === tx.plot!.x && q.y === tx.plot!.y)
            sfx.tendConfirmed(p ? growthStage(p.tends + 1) : 0)
          } else if (tx.method === 'Buy') sfx.claimed()
          else if (tx.method === 'Abandon' && tx.plot) {
            released.current.add(`${tx.plot.world}:${tx.plot.x}:${tx.plot.y}`)
            sfx.confirmed()
          }
          else if (tx.method === 'Claim') sfx.coins()
          else sfx.confirmed()
        }
        if (tx.status === 'failed') toast.error(`${tx.label}: ${tx.error ?? 'failed'}`)
        const next = followUps.current.get(tx.id)
        if (next && (tx.status === 'confirmed' || tx.status === 'failed')) {
          followUps.current.delete(tx.id)
          if (tx.status === 'confirmed') handlers.current.act(next.method, next.args, next.opts)
        }
        if (tx.status === 'confirmed' && tx.method !== 'Tend') toast.success(`${tx.label} confirmed in block #${tx.height}`)
      }),
    [onTx],
  )

  // sounds for what happens to your lots between your own moves: a crop
  // reaching a new stage, or a lot bought out from under you or foreclosed
  const mine = useRef<{ world: number; addr: string; lots: Map<number, number> } | null>(null)
  useEffect(() => {
    if (!board || !address) return
    const now = new Map<number, number>()
    for (const p of board.plots) if (p.owner === address) now.set(p.y * board.rules.size + p.x, growthStage(p.tends) + harvestLevel(p.tends))
    const before = mine.current
    mine.current = { world: board.world, addr: address, lots: now }
    if (!before || before.world !== board.world || before.addr !== address) return
    let lost = false
    let grew = false
    for (const [i, stage] of before.lots) {
      const s = now.get(i)
      const key = `${board.world}:${i % board.rules.size}:${Math.floor(i / board.rules.size)}`
      if (s === undefined && released.current.delete(key)) continue
      if (s === undefined) lost = true
      else if (s > stage) grew = true
    }
    if (lost) sfx.lost()
    else if (grew) sfx.grew()
  }, [board, address])

  // re-render once a tend's result has had its moment on screen
  const [, bump] = useState(0)
  useEffect(() => {
    const t = setTimeout(() => bump((n) => n + 1), TEND_RESULT_MS + 100)
    return () => clearTimeout(t)
  }, [txs])
  const focusTend = focus?.kind === 'plot' ? tendStateFor(txs, focus.x, focus.y, world) : undefined
  const panelTend = panel?.kind === 'plot' ? tendStateFor(txs, panel.x, panel.y, world) : undefined

  const closePanel = useCallback(() => setPanel(null), [])
  const goWorld = useCallback(
    (w: number) => {
      setPanel(null)
      setWorld(w)
    },
    [setWorld],
  )
  const openWallet = useCallback(() => setWalletOpen(true), [])

  return (
    <main className="relative h-dvh w-full overflow-hidden select-none">
      <canvas ref={canvasRef} className="block touch-none" aria-label="The Tavern Deeds village. Walk with WASD or arrow keys, or click a lot." />
      <h1 className="sr-only">Tavern Deeds</h1>

      {/* top bar */}
      <div className="pointer-events-none absolute inset-x-3 top-3 flex flex-wrap items-start justify-between gap-2 sm:gap-3">
        <div className="flex items-center gap-3">
          <div className="board-panel pointer-events-auto hidden items-center gap-2.5 rounded-md py-1.5 pr-3 pl-1.5 sm:flex">
            <img src="./favicon.svg" alt="" width={36} height={36} className="size-9 shrink-0 [image-rendering:pixelated]" />
            <div>
              <div className="pixel text-[19px] leading-none text-amber">Tavern Deeds</div>
              <div className="mt-1 text-[11px] text-muted-foreground">a Harberger village on Gno.land</div>
            </div>
          </div>
          <WalletChip address={address} balance={balance} onClick={openWallet} />
          <WorldSwitcher world={world} worlds={worlds} seat={player?.seat ?? 0} onChange={setWorld} />
        </div>
        <div>
          <ChainTicker ref={tickerRef} ticker={ticker} txs={txs} gameTx={session.gameTx} />
        </div>
      </div>

      {/* left: map controls */}
      <div className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2">
        <MapControls onZoom={(f) => gameRef.current?.zoomBy(f)} onCenter={() => gameRef.current?.recenter()} onGuide={() => setGuideOpen(true)} muted={muted} onMute={() => setMuted(!muted)} music={music} onMusic={() => setMusic(!music)} />
      </div>

      {/* right: panel */}
      <div className="pointer-events-none absolute top-[10.75rem] right-3 sm:top-[6.25rem]">
        {panel && board && panel.kind === 'plot' && (
          <PlotPanel key={`${panel.x}-${panel.y}`} x={panel.x} y={panel.y} board={board} me={address} balance={balance} act={act} onClose={closePanel} onNeedWallet={openWallet} seat={player?.seat ?? 0} openWorld={worlds?.open ?? 1} onGoWorld={goWorld} tend={panelTend} />
        )}
        {panel && board && panel.kind === 'tavern' && <TavernPanel board={board} player={player} me={address} act={act} onClose={closePanel} onNeedWallet={openWallet} />}
        {panel && board && panel.kind === 'board' && <BoardPanel board={board} me={address} onClose={closePanel} onGuide={() => setGuideOpen(true)} />}
        {panel && board && panel.kind === 'pool' && <PoolPanel board={board} onClose={closePanel} />}
      </div>

      {/* bottom: action bar and transaction feed */}
      <div className={`pointer-events-none absolute inset-x-3 bottom-3 items-end justify-center gap-3 ${panel && (samePlace(panel, focus) || !focus) ? 'hidden' : panel ? 'hidden sm:flex' : 'flex'}`}>
        <ActionBar
          focus={focus}
          board={board}
          me={address}
          player={player}
          onInteract={() => focus && setPanel(focus)}
          onTend={() => gameRef.current?.tendHere()}
          onWallet={openWallet}
          onFindLot={() => gameRef.current?.goToNearestEmpty()}
          tend={focusTend}
        />
      </div>
      <div className="pointer-events-none absolute right-3 bottom-24 hidden lg:block">{!panel && <TxFeed txs={txs} />}</div>
      {/* touch screens: a joystick above the action bar */}
      {!panel && (
        <div className="pointer-events-none absolute right-4 bottom-[6.75rem] hidden pointer-coarse:block">
          <MovePad onStick={(v) => gameRef.current?.setStick(v)} />
        </div>
      )}

      {!board && (
        <div className="board-panel absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-md px-5 py-4 text-center">
          <div className="pixel text-amber">{session.error === NOT_HERE ? 'Not open here yet' : session.error ? 'Cannot reach the chain' : 'Lighting the lanterns…'}</div>
          {session.error && <div className="mt-1 max-w-xs text-xs text-muted-foreground">{session.error}</div>}
          {session.error && !config.demo && (
            <a href={demoURL()} className="mt-2 inline-block text-[13px] font-bold text-amber underline-offset-2 hover:underline">
              Try the demo meanwhile
            </a>
          )}
        </div>
      )}

      <ChipLayer chips={chips} />
      <WalletDialog
        open={walletOpen}
        onOpenChange={setWalletOpen}
        address={address}
        balance={balance}
        engine={engine}
        activateKey={activateKey}
        keyProblem={keyProblem}
        onForget={() => setEngine(null)}
      />
      <Guide
        open={guideOpen}
        onOpenChange={(o) => {
          setGuideOpen(o)
          if (!o) localStorage.setItem(GUIDE_SEEN, '1')
        }}
        hasWallet={!!address}
        onFinish={() => {
          localStorage.setItem(GUIDE_SEEN, '1')
          setGuideOpen(false)
          if (!address) setWalletOpen(true)
        }}
      />
      <Toaster position="top-center" />
    </main>
  )
}

/** Whether the open panel is about the spot the gnome is standing on, so the action bar would only repeat it. */
function samePlace(a: Focus, b: Focus): boolean {
  if (!a || !b || a.kind !== b.kind) return false
  return a.kind === 'plot' && b.kind === 'plot' ? a.x === b.x && a.y === b.y : true
}
