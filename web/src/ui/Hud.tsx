import { forwardRef } from 'react'
import { BookOpen, ChevronLeft, ChevronRight, LocateFixed, Minus, Music, Plus, Volume2, VolumeX, Wallet } from 'lucide-react'
import type { WorldsState } from '@/lib/chain'
import type { Ticker } from '@/lib/useChain'
import type { TrackedTx } from '@/lib/wallet'
import { fmtGnot, HATS, hatIndex, shortAddr } from '@/lib/econ'
import { cn } from '@/lib/utils'
import { config } from '@/lib/config'

/** The real game's address: this page without ?demo. */
export function realGameURL(): string {
  return location.pathname
}

/** This page on the other network: mainnet with ?net=mainnet, testnet without. */
export function otherNetworkURL(): string {
  return location.pathname + (config.mainnet ? '' : '?net=mainnet')
}

/** The demo's address: this page with ?demo. */
export function demoURL(): string {
  return location.pathname + '?demo'
}

export function HatSwatch({ addr, className }: { addr: string | null; className?: string }) {
  const c = addr ? HATS[hatIndex(addr)] : '#6b5a48'
  // a tiny stepped hat, the same silhouette as the gnomes
  return (
    <svg viewBox="0 0 12 14" className={cn('size-5 shrink-0', className)} aria-hidden="true" shapeRendering="crispEdges">
      <rect x="5" y="0" width="2" height="3" fill={c} />
      <rect x="4" y="3" width="4" height="3" fill={c} />
      <rect x="3" y="6" width="6" height="3" fill={c} />
      <rect x="1" y="9" width="10" height="2" fill={c} />
      <rect x="3" y="11" width="6" height="3" fill="#f4f1ea" />
    </svg>
  )
}

export function WalletChip({
  address,
  balance,
  onClick,
}: {
  address: string | null
  balance: number | null
  onClick: () => void
}) {
  return (
    <button
      onClick={onClick}
      className="board-panel pointer-events-auto flex items-center gap-2.5 rounded-md px-3 py-2 text-left transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-amber"
    >
      {address ? <HatSwatch addr={address} /> : <Wallet className="size-5 text-amber" />}
      <span className="flex flex-col leading-tight">
        <span className="text-[13px] font-extrabold text-amber">{config.demo ? 'Demo wallet' : address ? 'Game wallet' : 'Make a game wallet'}</span>
        <span className="tabular text-xs text-muted-foreground">
          {address ? `${shortAddr(address)} · ${balance === null ? '…' : fmtGnot(balance)}` : 'No pop-ups, every tap on-chain'}
        </span>
      </span>
    </button>
  )
}

/** Which world is on screen, its seats, and a way to step between worlds. */
export function WorldSwitcher({
  world,
  worlds,
  seat,
  onChange,
}: {
  world: number | null
  worlds: WorldsState | null
  seat: number
  onChange: (w: number) => void
}) {
  if (!world || !worlds) return null
  const n = worlds.worlds.length
  const info = worlds.worlds[world - 1]
  const holders = info?.holders ?? 0
  const full = holders >= worlds.maxHolders
  const step =
    'grid size-8 place-items-center rounded-[4px] text-amber transition hover:bg-white/5 disabled:opacity-30 disabled:hover:bg-transparent focus-visible:outline-2 focus-visible:outline-amber'
  return (
    <div className="board-panel pointer-events-auto flex items-center gap-1 rounded-md px-1.5 py-1.5">
      <button className={step} disabled={world <= 1} onClick={() => onChange(world - 1)} aria-label="Previous world">
        <ChevronLeft className="size-4" />
      </button>
      <div className="flex min-w-[7.5rem] flex-col items-center px-1 leading-tight">
        <span className="text-[13px] font-extrabold text-amber">
          <span className="pixel">World</span> <span className="num">{world}</span>
          <span className="text-[11px] font-bold text-muted-foreground"> of {n}</span>
        </span>
        {seat && seat !== world ? (
          <button className="text-[11px] font-bold text-amber underline-offset-2 hover:underline" onClick={() => onChange(seat)}>
            Back to your world {seat}
          </button>
        ) : (
          <span className="tabular text-[11px] text-muted-foreground">
            {seat === world ? 'yours · ' : ''}
            {holders}/{worlds.maxHolders} holders{full ? ' · full' : ''}
          </span>
        )}
      </div>
      <button className={step} disabled={world >= n} onClick={() => onChange(world + 1)} aria-label="Next world">
        <ChevronRight className="size-4" />
      </button>
    </div>
  )
}

function Stat({ label, value, hot, wide }: { label: string; value: string; hot?: boolean; wide?: boolean }) {
  // `wide` stats only show on larger screens; phones keep block, total and yours
  return (
    <div className={cn('flex-col items-end leading-tight', wide ? 'hidden md:flex' : 'flex')}>
      <span className={cn('tabular text-[16px] font-extrabold', hot ? 'text-gold' : 'text-foreground')}>{value}</span>
      <span className="text-[10.5px] text-muted-foreground">{label}</span>
    </div>
  )
}

/**
 * Where transaction coins land: one pip per recent move, newest on the right.
 * Amber while waiting for a block, moss once confirmed, red if it failed.
 */
function Pips({ txs }: { txs: TrackedTx[] }) {
  const recent = txs.slice(0, 14).reverse()
  const last = txs.find((t) => t.status === 'confirmed' || t.status === 'failed')
  return (
    <div className="flex h-3.5 items-center gap-1" data-pips aria-hidden="true">
      {recent.map((t) => (
        <span
          key={t.id}
          className={cn(
            'tx-pip shrink-0',
            t.status === 'confirmed' && 'bg-moss',
            t.status === 'failed' && 'bg-destructive',
            (t.status === 'pending' || t.status === 'signing') && 'bg-amber',
          )}
        />
      ))}
      {recent.length === 0 && <span className="text-[10.5px] text-muted-foreground">your moves land here</span>}
      {last && (
        <span className={cn('tabular ml-auto pl-2 text-[11px] font-extrabold', last.status === 'confirmed' ? 'text-moss' : 'text-destructive')}>
          {last.status === 'confirmed' && last.doneAt ? `+${((last.doneAt - last.sentAt) / 1000).toFixed(1)}s` : 'failed'}
        </span>
      )}
    </div>
  )
}

/** Live chain numbers: the benchmark side of the game. */
export const ChainTicker = forwardRef<HTMLDivElement, { ticker: Ticker; txs: TrackedTx[]; gameTx: number | null }>(
  function ChainTicker({ ticker, txs, gameTx }, ref) {
    const done = txs.filter((t) => t.status === 'confirmed' && t.doneAt)
    const avg = done.length ? done.reduce((a, t) => a + (t.doneAt! - t.sentAt), 0) / done.length / 1000 : null
    const pending = txs.filter((t) => t.status === 'pending' || t.status === 'signing').length
    return (
      <div ref={ref} className="board-panel pointer-events-auto flex flex-col gap-1.5 px-3 py-2 md:px-3.5">
        <div className="flex items-center gap-3 md:gap-4">
          <span className="flex items-center gap-1.5">
            <span
              className={cn('size-2 rounded-[1px]', ticker.online ? 'bg-moss shadow-[0_0_6px_#7fd36a]' : 'bg-destructive')}
              aria-label={ticker.online ? 'Chain online' : 'Chain unreachable'}
            />
            <Stat label="block" value={ticker.height ? '#' + ticker.height.toLocaleString() : '…'} />
          </span>
          <Stat wide label="block time" value={ticker.blockMs ? (ticker.blockMs / 1000).toFixed(1) + 's' : '…'} />
          <Stat wide label="chain tx / 20 blocks" value={String(ticker.recentTxs)} />
          <Stat label="total tx" value={gameTx === null ? '…' : gameTx.toLocaleString()} />
          <Stat label={pending ? `yours · ${pending} in flight` : 'yours confirmed'} value={String(done.length)} hot={pending > 0} />
          <Stat wide label="avg confirm" value={avg === null ? '–' : avg.toFixed(1) + 's'} />
        </div>
        <Pips txs={txs} />
        {!config.demo && (
          <div className="flex items-center justify-between gap-3 border-t border-white/10 pt-1.5 text-[11px]">
            <span className="text-muted-foreground">
              <span className={cn('pixel', config.mainnet ? 'text-destructive' : 'text-amber')}>{config.networkName}</span> · {config.coins}
            </span>
            <a href={otherNetworkURL()} className="font-extrabold text-amber underline-offset-2 hover:underline">
              {config.mainnet ? 'Switch to testnet' : 'Play on mainnet'}
            </a>
          </div>
        )}
        {config.demo && (
          <div className="flex items-center justify-between gap-3 border-t border-white/10 pt-1.5 text-[11px]">
            <span className="text-muted-foreground">
              <span className="pixel text-amber">Demo</span> · simulated chain, pretend GNOT
            </span>
            <a href={realGameURL()} className="font-extrabold text-amber underline-offset-2 hover:underline">
              Play on Onyx
            </a>
          </div>
        )}
      </div>
    )
  },
)

export function MapControls({
  onZoom,
  onCenter,
  onGuide,
  muted,
  onMute,
  music,
  onMusic,
}: {
  onZoom: (f: number) => void
  onCenter: () => void
  onGuide: () => void
  muted: boolean
  onMute: () => void
  music: boolean
  onMusic: () => void
}) {
  const b =
    'board-panel pointer-events-auto grid size-10 place-items-center rounded-md text-amber transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-amber'
  return (
    <div className="flex flex-col gap-2">
      <button className={b} onClick={() => onZoom(1.2)} aria-label="Zoom in">
        <Plus className="size-4" />
      </button>
      <button className={b} onClick={() => onZoom(1 / 1.2)} aria-label="Zoom out">
        <Minus className="size-4" />
      </button>
      <button className={b} onClick={onCenter} aria-label="Centre on my gnome">
        <LocateFixed className="size-4" />
      </button>
      <button className={b} onClick={onGuide} aria-label="Open the guide">
        <BookOpen className="size-4" />
      </button>
      <button className={b} onClick={onMute} aria-label={muted ? 'Turn sound on' : 'Turn sound off'} aria-pressed={!muted}>
        {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
      </button>
      <button
        className={cn(b, (!music || muted) && 'text-muted-foreground')}
        onClick={onMusic}
        disabled={muted}
        aria-label={music ? 'Turn music off' : 'Turn music on'}
        aria-pressed={music}
        title={muted ? 'Sound is off' : music ? 'Music on' : 'Music off'}
      >
        <span className="relative">
          <Music className="size-4" />
          {!music && <span className="absolute top-1/2 left-[-2px] h-[2px] w-[20px] -rotate-45 bg-current" aria-hidden="true" />}
        </span>
      </button>
    </div>
  )
}
