import type { BoardState, PlayerState } from '@/lib/chain'
import { careOf, cropName, fmtGnot, fmtMult, nextGoal, shortAddr, tendRank } from '@/lib/econ'
import { TendStatus, type TendState } from './TendStatus'
import type { Focus } from '@/game/engine'
import { cn } from '@/lib/utils'
import { Pix } from './Pix'

function Key({ children }: { children: string }) {
  return (
    <kbd className="hidden h-6 sm:inline-grid min-w-6 place-items-center rounded-[3px] border border-[#7a5a38] bg-[#1c130c] px-1.5 text-[11px] font-extrabold text-amber shadow-[inset_0_-2px_0_#5a4128]">
      {children}
    </kbd>
  )
}

/**
 * What the player can do right where their gnome stands. On touch screens
 * the buttons are the controls; on keyboards the keys are shown beside them.
 */
export function ActionBar({
  focus,
  board,
  me,
  player,
  onInteract,
  onTend,
  onWallet,
  onFindLot,
  tend,
}: {
  focus: Focus
  board: BoardState | null
  me: string | null
  player: PlayerState | null
  onInteract: () => void
  onTend: () => void
  onWallet: () => void
  onFindLot: () => void
  tend?: TendState
}) {
  let title = 'Walk the village'
  let detail = 'WASD or arrow keys to walk · click a lot to go there · drag to look around'
  // phones get a shorter line so the bar stays two lines tall
  let titleShort: string | null = null
  let detailShort: string | null = 'Steer with the stick or tap a lot · drag to look around'
  const myLots = board && me ? board.plots.filter((q) => q.owner === me).length : 0
  let primary: { label: string; key: string; run: () => void } | null = null
  let secondary: { label: string; key: string; run: () => void } | null = null
  let tendLine = false

  if (focus?.kind === 'plot' && board) {
    const p = board.plots.find((q) => q.x === focus.x && q.y === focus.y)
    if (!p) {
      title = `Lot (${focus.x}, ${focus.y}) is empty`
      titleShort = 'Empty lot'
      detail = `Claim it for ${fmtGnot(board.rules.minPrice)}, shared by every holder. You name its price.`
      detailShort = `Claim it for ${fmtGnot(board.rules.minPrice)} and name your price.`
      primary = { label: 'Claim this lot', key: 'E', run: onInteract }
    } else if (p.owner === me) {
      const crop = cropName(p.tends)
      const tends = `${p.tends} ${p.tends === 1 ? 'tend' : 'tends'}`
      const next = nextGoal(p.tends)
      const goal = `${next - p.tends} more to ${p.tends >= 30 ? 'the next level' : 'the next stage'}`
      const r = board.rules
      const care = careOf(p, board.height, r)
      const share = !care
        ? ''
        : care.full === 1
          ? care.recent
            ? ' · full dividend share'
            : ' · wilted: half dividend share, tend once to double it'
          : ` · dividend share ${fmtMult(care.mult)} (${Math.min(care.recent, care.full)}/${care.full} tends today)`
      title = `Your lot (${focus.x}, ${focus.y}) · ${crop}`
      titleShort = `${crop} · yours`
      detail = `Priced at ${fmtGnot(p.price)} · ${tends}, ${goal}${share} · #${tendRank(p, board.plots)} by tends.`
      detailShort = care && care.recent < care.full ? `Share ${fmtMult(care.mult)} · ${care.full - care.recent} tends to 2×` : `${tends} · ${goal}`
      tendLine = true
      primary = { label: tend?.inFlight ? `Tend · ${tend.inFlight}` : 'Tend', key: 'Space', run: onTend }
      secondary = { label: 'Manage', key: 'E', run: onInteract }
    } else {
      title = `${p.label || `Lot (${focus.x}, ${focus.y})`} · ${shortAddr(p.owner)}`
      titleShort = p.label || 'Someone’s lot'
      detail = `Listed at ${fmtGnot(p.price)}. Pay it and the lot is yours; they get the price plus their deposit.`
      detailShort = `Listed at ${fmtGnot(p.price)}`
      primary = { label: 'Buy this lot', key: 'E', run: onInteract }
    }
  } else if (focus?.kind === 'tavern') {
    title = 'The Tavern'
    if (!me) {
      detail = 'Every move here is a real transaction. Make a game wallet to start: it takes one click.'
      detailShort = 'Make a game wallet to start playing.'
      primary = { label: 'Make my game wallet', key: 'E', run: onWallet }
    } else if (player && player.pending > 0) {
      detail = `${fmtGnot(player.pending)} in dividends waiting for you.`
      detailShort = detail
      primary = { label: 'Collect dividends', key: 'E', run: onInteract }
    } else if (myLots === 0) {
      detail = 'Holders share every coin of tax here. Claim a lot first: empty ones have four little pegs.'
      detailShort = 'Claim a lot first to earn a share here.'
      primary = { label: 'Find an empty lot', key: 'E', run: onFindLot }
    } else {
      detail = 'Your share of the tax pool builds up here. Nothing to collect yet.'
      detailShort = 'Your share of the tax builds up here.'
      primary = { label: 'Open the tavern', key: 'E', run: onInteract }
    }
  } else if (focus?.kind === 'board') {
    title = 'Notice board'
    detail = 'Rules, recent happenings and the busiest gardeners.'
    detailShort = detail
    primary = { label: 'Read the board', key: 'E', run: onInteract }
  } else if (focus?.kind === 'pool') {
    title = 'Dividend pool'
    detail = 'Every coin of tax and claim fees lands here, then goes to plot holders. It grows as the village pays.'
    detailShort = 'Every coin of tax lands here, then goes to holders.'
    primary = { label: 'See the numbers', key: 'E', run: onInteract }
  }

  return (
    <div className="board-panel pointer-events-auto flex max-w-[min(680px,calc(100vw-1.5rem))] items-center gap-4 rounded-md px-4 py-3">
      <div className="min-w-0 flex-1">
        <div className="pixel truncate text-[18px] leading-tight text-amber">
          <span className="sm:hidden">
            <Pix>{titleShort ?? title}</Pix>
          </span>
          <span className="hidden sm:inline">
            <Pix>{title}</Pix>
          </span>
        </div>
        {tendLine && tend && (tend.inFlight > 0 || tend.last) ? (
          <TendStatus s={tend} />
        ) : (
          <div className="text-[12.5px] leading-snug text-muted-foreground">
            <span className="sm:hidden">{detailShort ?? detail}</span>
            <span className="hidden sm:inline">{detail}</span>
          </div>
        )}
      </div>
      {secondary && (
        <button
          onClick={secondary.run}
          className="flex shrink-0 items-center gap-2 rounded-[4px] border border-[#6b4c2e] bg-[#3a2a1d] px-2.5 py-2 sm:px-3 text-sm text-foreground transition hover:bg-[#47331f] focus-visible:outline-2 focus-visible:outline-amber"
        >
          {secondary.label} <Key>{secondary.key}</Key>
        </button>
      )}
      {primary && (
        <button
          onClick={primary.run}
          className={cn(
            'pixel flex shrink-0 items-center gap-2 rounded-[4px] border border-[#ffd28a] bg-amber px-4 py-2 text-[18px] leading-tight text-[#2a1708]',
            'shadow-[inset_0_-3px_0_#c9852a,0_4px_14px_rgba(255,181,71,0.25)] transition hover:brightness-105 active:translate-y-px active:shadow-[inset_0_-1px_0_#c9852a]',
            'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber',
          )}
        >
          {primary.label}
          <kbd className="hidden rounded-[3px] bg-[#2a1708]/15 px-1.5 font-sans text-[11px] font-extrabold sm:inline">{primary.key}</kbd>
        </button>
      )}
    </div>
  )
}
