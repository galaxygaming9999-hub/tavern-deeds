import { useEffect, useState, type ReactNode } from 'react'
import { ExternalLink, X } from 'lucide-react'
import type { BoardState, Plot, PlayerState } from '@/lib/chain'
import {
  blocksLeft,
  blocksToTime,
  cropName,
  fmtGnot,
  nextGoal,
  goalFrom,
  careOf,
  careLine,
  fmtMult,
  sharesRule,
  tendRank,
  growthStage,
  HAT_NAMES,
  hatIndex,
  isWilted,
  minDeposit,
  parseGnot,
  periodTax,
  shortAddr,
  taxPct,
} from '@/lib/econ'
import { buyHasLimit, realmURL, UGNOT } from '@/lib/config'
import { Leaderboards } from '@/ui/Leaderboards'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { HatSwatch } from './Hud'
import { cn } from '@/lib/utils'
import { Pix } from './Pix'
import { TendStatus, type TendState } from './TendStatus'

/** realm: call another realm than config.realm (the old village's Claim). */
export type ActOpts = { label: string; send?: number; plot?: { x: number; y: number; world?: number }; realm?: string }
/** `then` runs once this move is confirmed (e.g. the deposit top-up after a buy). */
export type Act = (method: string, args: string[], opts: ActOpts & { then?: { method: string; args: string[]; opts: ActOpts } }) => void

export function Sheet({ title, onClose, children }: { title: ReactNode; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])
  return (
    <aside
      className="board-panel pointer-events-auto flex animate-in fade-in slide-in-from-right-4 duration-200 motion-reduce:animate-none max-h-[calc(100dvh-11.75rem)] sm:max-h-[calc(100dvh-12rem)] w-[min(380px,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-md"
      aria-label={typeof title === 'string' ? title : 'Details'}
    >
      <header className="flex items-center gap-2 border-b border-[#5a4128] px-4 py-3">
        <h2 className="pixel min-w-0 flex-1 truncate text-lg text-amber">
          <Pix>{title}</Pix>
        </h2>
        <button onClick={onClose} className="grid size-8 place-items-center rounded-[4px] text-muted-foreground transition hover:bg-white/5 hover:text-foreground" aria-label="Close">
          <X className="size-4" />
        </button>
      </header>
      <div className="flex-1 overflow-y-auto px-4 py-4">{children}</div>
    </aside>
  )
}

function Rows({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[13px]">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-muted-foreground">{k}</dt>
          <dd className="tabular text-right text-foreground">{v}</dd>
        </div>
      ))}
    </dl>
  )
}

export function GoldButton({ children, onClick, disabled, className }: { children: ReactNode; onClick: () => void; disabled?: boolean; className?: string }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'pixel w-full rounded-[4px] border border-[#ffd28a] bg-amber px-4 py-2.5 text-[18px] leading-tight text-[#2a1708]',
        'shadow-[inset_0_-3px_0_#c9852a] transition hover:brightness-105 active:translate-y-px',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber',
        'disabled:cursor-not-allowed disabled:opacity-45',
        className,
      )}
    >
      <Pix>{children}</Pix>
    </button>
  )
}

export function WoodButton({ children, onClick, disabled, danger }: { children: ReactNode; onClick: () => void; disabled?: boolean; danger?: boolean }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'w-full rounded-[4px] border px-3 py-2 text-sm transition focus-visible:outline-2 focus-visible:outline-amber disabled:opacity-45',
        danger ? 'border-[#8a3a30] bg-[#3a1d18] text-[#ffb0a6] hover:bg-[#4a241e]' : 'border-[#6b4c2e] bg-[#3a2a1d] text-foreground hover:bg-[#47331f]',
      )}
    >
      {children}
    </button>
  )
}

function GnotField({ id, label, value, onChange, hint }: { id: string; label: string; value: string; onChange: (v: string) => void; hint?: string }) {
  const bad = value !== '' && parseGnot(value) === null
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id} className="text-[13px]">
        {label}
      </Label>
      <div className="relative">
        <Input id={id} inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={bad} className="tabular pr-14" />
        <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[11px] font-extrabold text-muted-foreground">GNOT</span>
      </div>
      {bad ? <p className="text-xs text-[#ff9a8f]">Enter an amount like 5 or 2.5</p> : hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  )
}

function DaysField({ value, onChange, taxPerDay }: { value: number; onChange: (n: number) => void; taxPerDay: number }) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor="days" className="text-[13px]">
        Tax deposit: {value} {value === 1 ? 'day' : 'days'} ({fmtGnot(taxPerDay * value)})
      </Label>
      <input
        id="days"
        type="range"
        min={1}
        max={30}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="accent-[#ffb547]"
      />
      <p className="text-xs text-muted-foreground">Your deposit pays the tax as blocks pass. When it runs out, the lot is foreclosed. Top it up any time.</p>
    </div>
  )
}

// ---------------- plot ----------------

export function PlotPanel({
  x,
  y,
  board,
  me,
  balance,
  act,
  onClose,
  onNeedWallet,
  seat = 0,
  openWorld = 1,
  onGoWorld,
  tend,
}: {
  x: number
  y: number
  board: BoardState
  me: string | null
  balance: number | null
  act: Act
  onClose: () => void
  onNeedWallet: () => void
  seat?: number
  openWorld?: number
  onGoWorld?: (w: number) => void
  tend?: TendState
}) {
  const p = board.plots.find((q) => q.x === x && q.y === y)
  const seats = { seat, openWorld, onGoWorld }
  const r = board.rules
  const title = p ? p.label || `Lot (${x}, ${y})` : `Lot (${x}, ${y})`
  return (
    <Sheet title={title} onClose={onClose}>
      {!p && <BuyForm x={x} y={y} board={board} cost={r.minPrice} me={me} balance={balance} act={act} onNeedWallet={onNeedWallet} {...seats} />}
      {p && p.owner !== me && (
        <div className="grid gap-5">
          <OwnerLine p={p} />
          <PlotStats p={p} board={board} />
          <BuyForm x={x} y={y} board={board} cost={p.price} me={me} balance={balance} act={act} onNeedWallet={onNeedWallet} owned={p} {...seats} />
        </div>
      )}
      {p && p.owner === me && <OwnerTools p={p} board={board} act={act} tend={tend} />}
    </Sheet>
  )
}

function OwnerLine({ p }: { p: Plot }) {
  return (
    <div className="flex items-center gap-2.5 rounded-[4px] bg-black/20 px-3 py-2">
      <HatSwatch addr={p.owner} />
      <div className="min-w-0 text-[13px] leading-tight">
        <div className="text-foreground">{HAT_NAMES[hatIndex(p.owner)]} hat gnome</div>
        <div className="tabular truncate text-muted-foreground">{shortAddr(p.owner)}</div>
      </div>
      <span className="ml-auto text-xl" aria-label="Plot sign">
        {p.emoji}
      </span>
    </div>
  )
}

function PlotStats({ p, board }: { p: Plot; board: BoardState }) {
  const r = board.rules
  const wilted = isWilted(p, board.height, r)
  const care = careOf(p, board.height, r)
  return (
    <Rows
      rows={[
        ['Price', <b className="tabular font-bold text-gold">{fmtGnot(p.price)}</b>],
        ['Tax per day', fmtGnot(periodTax(p.price, r))],
        ['Deposit left', `${fmtGnot(p.deposit)} (~${blocksToTime(blocksLeft(p, r))})`],
        ['Crop', `${cropName(p.tends)}${wilted ? ', wilting' : ''} · ${p.tends} ${p.tends === 1 ? 'tend' : 'tends'}`],
        ...(care
          ? [
              [
                'Dividend share',
                care.full === 1
                  ? care.recent
                    ? '🌱 Full (tended)'
                    : '🥀 Half (wilted)'
                  : `${fmtMult(care.mult)} · ${Math.min(care.recent, care.full)}/${care.full} tends in the last day`,
              ] as [string, ReactNode],
            ]
          : []),
        ['Paid for it', fmtGnot(p.paidFor)],
        ['Tax paid so far', fmtGnot(p.taxPaid)],
        ['Unclaimed dividends', fmtGnot(p.unclaimed)],
        ['Times sold', String(p.sales)],
      ]}
    />
  )
}

function BuyForm({
  x,
  y,
  board,
  cost,
  me,
  balance,
  act,
  onNeedWallet,
  owned,
  seat = 0,
  openWorld = 1,
  onGoWorld,
}: {
  x: number
  y: number
  board: BoardState
  cost: number
  me: string | null
  balance: number | null
  act: Act
  onNeedWallet: () => void
  owned?: Plot
  seat?: number
  openWorld?: number
  onGoWorld?: (w: number) => void
}) {
  // the realm seats each holder in one world, at most maxHolders per world
  const sellerLeaves = !!owned && board.plots.filter((q) => q.owner === owned.owner).length === 1
  const elsewhere = seat > 0 && seat !== board.world
  const full = seat === 0 && board.holders >= board.maxHolders && !sellerLeaves
  const r = board.rules
  const [priceIn, setPriceIn] = useState(() => String(owned ? Math.max(5, Math.round((owned.price * 1.5) / UGNOT)) : 5))
  const [days, setDays] = useState(3)
  const price = parseGnot(priceIn)
  const validPrice = price !== null && price >= r.minPrice && price <= r.maxPrice
  const taxDay = validPrice ? periodTax(price, r) : 0
  const deposit = Math.max(taxDay * days, validPrice ? minDeposit(price, r) : 0)
  const send = cost + deposit
  const short = balance !== null && balance < send + 20_000
  if (me && (elsewhere || full)) {
    const go = elsewhere ? seat : openWorld
    return (
      <div className="grid gap-3">
        <p className="text-[13.5px] leading-relaxed text-muted-foreground">
          {elsewhere ? (
            <>
              Your lots are in <b className="text-foreground">world {seat}</b>. You hold lots in one world at a time, so you can look around here but not claim.
            </>
          ) : (
            <>
              World {board.world} is full: <b className="text-foreground">{board.maxHolders} holders</b>. Newcomers are seated in world {go}, where every lot works the same way.
            </>
          )}
        </p>
        {onGoWorld && <GoldButton onClick={() => onGoWorld(go)}>Go to world {go}</GoldButton>}
      </div>
    )
  }
  return (
    <div className="grid gap-4">
      {!owned && (
        <p className="text-[13.5px] leading-relaxed text-muted-foreground">
          Claim this lot for <b className="text-foreground">{fmtGnot(cost)}</b>. That fee is shared by everyone who already holds a lot. Then you
          name a price: anyone can buy the lot from you at that price, and you pay <b className="text-foreground">{taxPct(r)}</b> of it as tax each day.
        </p>
      )}
      {owned && (
        <p className="text-[13.5px] leading-relaxed text-muted-foreground">
          Pay the listed <b className="text-foreground">{fmtGnot(cost)}</b> and the lot is yours. The owner can't refuse: they get the price plus their unused deposit back. Then you set a new price.
        </p>
      )}
      <GnotField
        id="price"
        label="Your price for it"
        value={priceIn}
        onChange={setPriceIn}
        hint={validPrice ? `Tax: ${fmtGnot(taxDay)} a day. Higher is safer from buyers but costs more.` : `Between ${fmtGnot(r.minPrice)} and ${fmtGnot(r.maxPrice)}.`}
      />
      {validPrice && <DaysField value={days} onChange={setDays} taxPerDay={taxDay} />}
      <div className="rounded-[4px] bg-black/25 px-3 py-2.5">
        <Rows rows={[[owned ? 'Price to the owner' : 'Claim fee', fmtGnot(cost)], ['Tax deposit', fmtGnot(deposit)], ['You send', <b className="tabular font-bold text-gold">{fmtGnot(send)}</b>]]} />
      </div>
      {!me ? (
        <GoldButton onClick={onNeedWallet}>Make a game wallet first</GoldButton>
      ) : (
        <GoldButton
          disabled={!validPrice || short}
          onClick={() => {
            const label = `${owned ? 'Buy' : 'Claim'} lot (${x}, ${y})`
            if (buyHasLimit) {
              // the price shown is the most we pay: if the owner raises it first, the buy fails
              act('Buy', [String(x), String(y), String(price), String(cost)], { label, send, plot: { x, y } })
              return
            }
            // v2 has no limit: buy with only the minimum deposit, so a raised
            // price fails the buy, then top up the rest once it confirms
            const first = cost + minDeposit(price ?? 0, r)
            const rest = send - first
            act('Buy', [String(x), String(y), String(price)], {
              label,
              send: first,
              plot: { x, y },
              then: rest > 0 ? { method: 'TopUp', args: [String(x), String(y)], opts: { label: `Deposit for (${x}, ${y})`, send: rest, plot: { x, y } } } : undefined,
            })
          }}
        >
          {short ? 'Not enough GNOT: fund your wallet' : `${owned ? 'Buy' : 'Claim'} for ${fmtGnot(send)}`}
        </GoldButton>
      )}
    </div>
  )
}

function OwnerTools({ p, board, act, tend }: { p: Plot; board: BoardState; act: Act; tend?: TendState }) {
  const r = board.rules
  const x = p.x
  const y = p.y
  const stage = growthStage(p.tends)
  const [priceIn, setPriceIn] = useState(String(p.price / UGNOT))
  const [topIn, setTopIn] = useState(String(Math.max(0.1, (periodTax(p.price, r) * 3) / UGNOT)))
  const [wdIn, setWdIn] = useState('')
  const [emoji, setEmoji] = useState(p.emoji)
  const [label, setLabel] = useState(p.label)
  const [sure, setSure] = useState(false)
  const loc = { x, y }
  const next = nextGoal(p.tends)
  const from = goalFrom(p.tends)
  const care = careOf(p, board.height, r)
  const golden = stage >= 4
  const rank = tendRank(p, board.plots)
  return (
    <div className="grid gap-5">
      <div className="rounded-[4px] bg-black/25 p-3">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-[15px] font-extrabold text-foreground">{cropName(p.tends)}</span>
          <span className="tabular text-right text-xs text-muted-foreground">
            {`${next - p.tends} ${next - p.tends === 1 ? 'tend' : 'tends'} to ${golden ? 'the next level' : 'the next stage'}`}
          </span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-[2px] bg-black/40">
          <div className={`h-full transition-all ${golden ? 'bg-amber' : 'bg-moss'}`} style={{ width: `${Math.min(100, ((p.tends - from) / (next - from)) * 100)}%` }} />
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          {golden
            ? 'Harvest levels never end: each costs 10 tends more than the last. '
            : stage === 3
              ? 'Golden at 30 tends, then harvest levels without end. '
              : ''}
          #{rank} of {board.plots.length} lots in this world by tends.
        </p>
        <GoldButton className="mt-3" onClick={() => act('Tend', [String(x), String(y)], { label: `Tend lot (${x}, ${y})`, plot: loc })}>
          {tend?.inFlight ? `Tend · ${tend.inFlight} sending` : 'Tend'} <span className="hidden sm:inline">(Space)</span>
        </GoldButton>
        {tend && <TendStatus s={tend} className="mt-2" />}
        {care && (
          <>
            <p className={`mt-2 text-xs ${care.recent >= care.full ? 'text-moss' : 'text-amber'}`}>{careLine(care)}</p>
            {care.full > 1 && (
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-[2px] bg-black/40" title="Care: tends in the last day">
                <div className="h-full bg-moss transition-all" style={{ width: `${Math.min(100, (care.recent / care.full) * 100)}%` }} />
              </div>
            )}
          </>
        )}
        <p className="mt-2 text-xs text-muted-foreground">
          {care && care.full > 1
            ? `Gas only, no coins. Each tend in the last day adds 1% to this lot's dividend share, up to 2× at ${care.full}${board.rules.careGapBlocks ? ', if it comes a minute or more after the last one that counted' : ''}; care fades over a day.`
            : 'Gas only, no coins. Tends raise your level.'}
        </p>
      </div>
      <PlotStats p={p} board={board} />
      <Tabs defaultValue="price">
        <TabsList className="w-full">
          <TabsTrigger value="price">Price</TabsTrigger>
          <TabsTrigger value="deposit">Deposit</TabsTrigger>
          <TabsTrigger value="sign">Sign</TabsTrigger>
          <TabsTrigger value="leave">Leave</TabsTrigger>
        </TabsList>
        <TabsContent value="price" className="grid gap-3 pt-3">
          <GnotField id="newprice" label="New price" value={priceIn} onChange={setPriceIn} hint={parseGnot(priceIn) ? `Tax would be ${fmtGnot(periodTax(parseGnot(priceIn)!, r))} a day.` : undefined} />
          <WoodButton
            disabled={!parseGnot(priceIn) || parseGnot(priceIn)! < r.minPrice}
            onClick={() => act('SetPrice', [String(x), String(y), String(parseGnot(priceIn))], { label: `Reprice (${x}, ${y}) to ${fmtGnot(parseGnot(priceIn)!)}`, plot: loc })}
          >
            Set price
          </WoodButton>
        </TabsContent>
        <TabsContent value="deposit" className="grid gap-3 pt-3">
          <GnotField id="topup" label="Add to deposit" value={topIn} onChange={setTopIn} />
          <WoodButton disabled={!parseGnot(topIn)} onClick={() => act('TopUp', [String(x), String(y)], { label: `Top up (${x}, ${y})`, send: parseGnot(topIn)!, plot: loc })}>
            Top up
          </WoodButton>
          <GnotField id="withdraw" label="Take back from deposit" value={wdIn} onChange={setWdIn} hint={`Must leave some behind; you have ${fmtGnot(p.deposit, 6)}.`} />
          <WoodButton disabled={!parseGnot(wdIn)} onClick={() => act('Withdraw', [String(x), String(y), String(parseGnot(wdIn))], { label: `Withdraw from (${x}, ${y})`, plot: loc })}>
            Withdraw
          </WoodButton>
        </TabsContent>
        <TabsContent value="sign" className="grid gap-3 pt-3">
          <div className="grid grid-cols-8 gap-1" role="radiogroup" aria-label="Sign emoji">
            {r.palette.map((e) => (
              <button
                key={e}
                role="radio"
                aria-checked={e === emoji}
                onClick={() => setEmoji(e)}
                className={cn('grid aspect-square place-items-center rounded-[3px] text-lg transition', e === emoji ? 'bg-amber/25 ring-2 ring-amber' : 'bg-black/20 hover:bg-white/5')}
              >
                {e}
              </button>
            ))}
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="label" className="text-[13px]">
              Name (letters, numbers, up to 24)
            </Label>
            <Input id="label" value={label} maxLength={24} onChange={(e) => setLabel(e.target.value)} />
          </div>
          <WoodButton onClick={() => act('Decorate', [String(x), String(y), emoji, label], { label: `Decorate (${x}, ${y})`, plot: loc })}>Save sign</WoodButton>
        </TabsContent>
        <TabsContent value="leave" className="grid gap-3 pt-3">
          <p className="text-[13px] text-muted-foreground">Give the lot up and get your remaining deposit ({fmtGnot(p.deposit)}) back. Its crop and tends are lost.</p>
          {!sure ? (
            <WoodButton danger onClick={() => setSure(true)}>
              Abandon this lot
            </WoodButton>
          ) : (
            <WoodButton danger onClick={() => act('Abandon', [String(x), String(y)], { label: `Abandon (${x}, ${y})`, plot: loc })}>
              Yes, abandon it
            </WoodButton>
          )}
        </TabsContent>
      </Tabs>
    </div>
  )
}

// ---------------- tavern ----------------

export function TavernPanel({ board, player, me, act, onClose, onNeedWallet }: { board: BoardState; player: PlayerState | null; me: string | null; act: Act; onClose: () => void; onNeedWallet: () => void }) {
  const mine = me ? board.plots.filter((p) => p.owner === me) : []
  const holders = new Map<string, number>()
  for (const p of board.plots) holders.set(p.owner, (holders.get(p.owner) ?? 0) + 1)
  const top = [...holders.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5)
  return (
    <Sheet title="The Tavern" onClose={onClose}>
      <div className="grid gap-5">
        <p className="text-[13.5px] leading-relaxed text-muted-foreground">
          {sharesRule(board.rules)
            ? board.rules.fullCareTends
              ? `Every coin of tax and every claim fee is shared between the held lots by care: each lot earns one share, plus 1% more for each tend in the last day, up to double at ${board.rules.fullCareTends} tends. Your share builds up here until you collect it.`
              : 'Every coin of tax and every claim fee is shared between the held lots: a lot tended in the last day holds 2 shares, a wilted one 1. Your share builds up here until you collect it.'
            : 'Every coin of tax and every claim fee is split equally between the lots that are held. Your share builds up here until you collect it.'}
        </p>
        <div className="rounded-[4px] bg-black/25 p-3">
          <Rows
            rows={[
              ['Waiting for you', <b className="tabular font-bold text-gold">{player ? fmtGnot(player.pending) : me ? '…' : '–'}</b>],
              ['Earned all time', player ? fmtGnot(player.earned) : '–'],
              ['Your lots', String(mine.length)],
              ['Your tends', player ? String(player.tends) : '–'],
              ...(player?.oldPending ?? []).map((o) => [`From the ${oldName(o.realm)}`, <b className="tabular font-bold text-gold">{fmtGnot(o.amount)}</b>] as [string, ReactNode]),
            ]}
          />
          <div className="mt-3">
            {me ? (
              <GoldButton disabled={!player || player.pending <= 0} onClick={() => act('Claim', [], { label: 'Collect dividends' })}>
                {player && player.pending > 0 ? `Collect ${fmtGnot(player.pending)}` : 'Nothing to collect yet'}
              </GoldButton>
            ) : (
              <GoldButton onClick={onNeedWallet}>Make a game wallet first</GoldButton>
            )}
            {me &&
              (player?.oldPending ?? []).map((o) => (
                <div key={o.realm} className="mt-2">
                  <GoldButton onClick={() => act('Claim', [], { label: `Collect ${oldName(o.realm)} dividends`, realm: o.realm })}>
                    {`Collect ${fmtGnot(o.amount)} from the ${oldName(o.realm)}`}
                  </GoldButton>
                </div>
              ))}
          </div>
        </div>
        <section>
          <h3 className="mb-2 text-[14px] font-extrabold tracking-wide text-foreground">Biggest landholders</h3>
          {top.length === 0 ? (
            <p className="text-[13px] text-muted-foreground">No one holds a lot yet. The first claim pays nobody, so it waits for the next holder.</p>
          ) : (
            <ol className="grid gap-1.5">
              {top.map(([addr, n], i) => (
                <li key={addr} className="flex items-center gap-2 text-[13px]">
                  <span className="tabular w-4 text-muted-foreground">{i + 1}</span>
                  <HatSwatch addr={addr} className="size-4" />
                  <span className={cn('tabular truncate', addr === me ? 'text-amber' : 'text-foreground')}>{addr === me ? 'You' : shortAddr(addr)}</span>
                  <span className="tabular ml-auto text-muted-foreground">
                    {n} {n === 1 ? 'lot' : 'lots'}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>
        <WoodButton onClick={() => (me ? act('Poke', [], { label: 'Collect tax from every lot' }) : onNeedWallet())}>Collect tax from every lot now</WoodButton>
        <p className="-mt-3 text-xs text-muted-foreground">Tax is settled whenever anyone acts. This forces it now and forecloses lots whose deposit ran out.</p>
      </div>
    </Sheet>
  )
}

// ---------------- notice board ----------------

export function BoardPanel({ board, me, onClose, onGuide }: { board: BoardState; me?: string | null; onClose: () => void; onGuide: () => void }) {
  const r = board.rules
  return (
    <Sheet title="Notice board" onClose={onClose}>
      <div className="grid gap-5">
        <section className="grid gap-2 text-[13.5px] leading-relaxed text-muted-foreground">
          <p>
            <b className="text-foreground">Claim</b> an empty lot for {fmtGnot(r.minPrice)}. <b className="text-foreground">Name your price.</b> Pay{' '}
            <b className="text-foreground">{taxPct(r)}</b> of it each day from a deposit.
          </p>
          <p>
            <b className="text-foreground">Anyone can buy you out</b> at your price. <b className="text-foreground">All tax goes to holders.</b> Run out of deposit and the lot is foreclosed.
          </p>
          <WoodButton onClick={onGuide}>Read the full guide</WoodButton>
        </section>
        <section>
          <h3 className="mb-2 text-[14px] font-extrabold tracking-wide text-foreground">Lately in the village</h3>
          {board.activity.length === 0 ? (
            <p className="text-[13px] text-muted-foreground">Quiet so far. Be the first to claim a lot.</p>
          ) : (
            <ul className="grid gap-1.5 text-[13px] text-foreground">
              {board.activity.slice(0, 10).map((a, i) => (
                <li key={i} className="leading-snug">
                  {a}
                </li>
              ))}
            </ul>
          )}
        </section>
        <Leaderboards board={board} me={me ?? null} />
        <a href={realmURL()} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-[13px] text-amber underline-offset-4 hover:underline">
          See the realm on gnoweb <ExternalLink className="size-3.5" />
        </a>
      </div>
    </Sheet>
  )
}

// ---------------- pool ----------------

export function PoolPanel({ board, onClose }: { board: BoardState; onClose: () => void }) {
  const r = board.rules
  return (
    <Sheet title="Dividend pool" onClose={onClose}>
      <div className="grid gap-4">
        <p className="text-[13.5px] leading-relaxed text-muted-foreground">The gold piles up as the village pays tax. Every coin is shared by the {board.owned} lots that are held.</p>
        <Rows
          rows={[
            ['Tax paid in', fmtGnot(board.totalTax)],
            ['Claim fees paid in', fmtGnot(board.totalFees)],
            ['Paid per lot so far', fmtGnot(board.accPerPlot)],
            ['Lots held', `${board.owned} / ${r.size * r.size}`],
            ['Buyouts', String(board.totalSales)],
            ['Trade volume', fmtGnot(board.totalVolume)],
            ['Tends', board.totalTends.toLocaleString()],
            ['Village transactions', board.txCount.toLocaleString()],
            ['Tax rate', `${taxPct(r)} per ${r.periodBlocks.toLocaleString()} blocks`],
          ]}
        />
      </div>
    </Sheet>
  )
}

/** A short name for an older version of the village, e.g. "v4 village". */
function oldName(realm: string): string {
  return (realm.split('/').pop() ?? 'old') + ' village'
}
