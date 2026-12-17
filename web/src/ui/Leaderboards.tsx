import { useEffect, useState } from 'react'
import type { BoardState } from '@/lib/chain'
import { readLifetime, readState, readWorlds } from '@/lib/chain'
import { config } from '@/lib/config'
import { blocksToTime, cropName, fmtGnot, harvestLevel, levelTitle, shortAddr } from '@/lib/econ'
import { HatSwatch } from '@/ui/Hud'
import { cn } from '@/lib/utils'

type Board = 'contest' | 'tends' | 'earned' | 'held' | 'price'

/**
 * The mainnet competition announced on Dec 16 2026: the top 3 by lifetime
 * tends win, among players holding at least 5 lots with at least 500 tends.
 */
export const CONTEST = { lots: 5, tends: 500, winners: 3, prize: '470 GNOT', ends: 'Dec 22' }

const TABS: { key: Board; label: string }[] = [
  ...(config.mainnet ? [{ key: 'contest' as Board, label: 'Contest' }] : []),
  { key: 'tends', label: 'Tenders' },
  { key: 'earned', label: 'Earners' },
  { key: 'held', label: 'Longest held' },
  { key: 'price', label: 'Priciest' },
]

type Row = { key: string; addr: string; name: string; value: string; ok?: boolean }
type Entrant = { addr: string; lots: number; tends: number }

/**
 * The village's rankings, all read from the chain: tends per player (with the
 * harvest title of their best lot), lifetime earnings per player, lots held
 * the longest, and the priciest lots.
 */
// a lot changing hands re-reads every owner; recent answers stand for a minute, so the RPC is not flooded
const lifeCache = new Map<string, { v: { earned: number; tends: number }; at: number }>()

async function lifetime(a: string) {
  const hit = lifeCache.get(a)
  if (hit && Date.now() - hit.at < 60_000) return hit.v
  const v = await readLifetime(a)
  lifeCache.set(a, { v, at: Date.now() })
  return v
}

/** Every holder in every world, with their lots and lifetime tends. */
async function readEntrants(): Promise<Entrant[]> {
  const ws = await readWorlds()
  const lots = new Map<string, number>()
  for (const w of ws.worlds) {
    if (w.owned === 0) continue
    const b = await readState(w.world)
    for (const p of b.plots) lots.set(p.owner, (lots.get(p.owner) ?? 0) + 1)
  }
  const out: Entrant[] = []
  for (const [addr, n] of lots) {
    try {
      out.push({ addr, lots: n, tends: (await lifetime(addr)).tends })
    } catch {
      // skip an address the RPC would not answer for now
    }
  }
  return out
}

export function Leaderboards({ board, me }: { board: BoardState; me: string | null }) {
  const [tab, setTab] = useState<Board>(config.mainnet ? 'contest' : 'tends')
  const [earned, setEarned] = useState<Record<string, number> | null>(null)
  const [entrants, setEntrants] = useState<Entrant[] | null>(null)
  const owners = [...new Set(board.plots.map((p) => p.owner))]
  const ownersKey = owners.sort().join(',')

  useEffect(() => {
    if (tab !== 'earned') return
    let live = true
    ;(async () => {
      const out: Record<string, number> = {}
      for (const a of ownersKey.split(',').filter(Boolean)) {
        try {
          out[a] = (await lifetime(a)).earned
        } catch {
          // skip an address the RPC would not answer for now
        }
      }
      if (live) setEarned(out)
    })()
    return () => {
      live = false
    }
  }, [tab, ownersKey])

  // the contest spans every world: re-read it each minute while it is shown
  useEffect(() => {
    if (tab !== 'contest') return
    let live = true
    const load = () =>
      readEntrants().then(
        (e) => live && setEntrants(e),
        () => {},
      )
    load()
    const t = setInterval(load, 60_000)
    return () => {
      live = false
      clearInterval(t)
    }
  }, [tab])

  let rows: Row[] = []
  if (tab === 'contest') {
    rows = (entrants ?? [])
      .filter((e) => e.tends > 0)
      .sort((a, b) => Number(qualifies(b)) - Number(qualifies(a)) || b.tends - a.tends || b.lots - a.lots)
      .map((e) => ({ key: e.addr, addr: e.addr, name: `${e.lots} ${e.lots === 1 ? 'lot' : 'lots'}`, value: `${e.tends.toLocaleString()} tends`, ok: qualifies(e) }))
  } else if (tab === 'tends') {
    const by = new Map<string, { tends: number; best: number }>()
    for (const p of board.plots) {
      const e = by.get(p.owner) ?? { tends: 0, best: 0 }
      by.set(p.owner, { tends: e.tends + p.tends, best: Math.max(e.best, p.tends) })
    }
    rows = [...by.entries()]
      .filter(([, e]) => e.tends > 0)
      .sort((a, b) => b[1].tends - a[1].tends)
      .map(([addr, e]) => {
        const l = harvestLevel(e.best)
        return { key: addr, addr, name: l > 0 ? levelTitle(l) : cropName(e.best), value: `${e.tends.toLocaleString()} tends` }
      })
  } else if (tab === 'earned') {
    rows = earned
      ? Object.entries(earned)
          .filter(([, v]) => v > 0)
          .sort((a, b) => b[1] - a[1])
          .map(([addr, v]) => ({ key: addr, addr, name: '', value: fmtGnot(v) }))
      : []
  } else if (tab === 'held') {
    rows = [...board.plots]
      .sort((a, b) => a.acquired - b.acquired)
      .map((p) => ({ key: `${p.x}-${p.y}`, addr: p.owner, name: p.label || `Lot (${p.x}, ${p.y})`, value: blocksToTime(board.height - p.acquired) }))
  } else {
    rows = [...board.plots]
      .sort((a, b) => b.price - a.price)
      .map((p) => ({ key: `${p.x}-${p.y}`, addr: p.owner, name: p.label || `Lot (${p.x}, ${p.y})`, value: fmtGnot(p.price) }))
  }
  rows = rows.slice(0, tab === 'contest' ? 20 : 8)

  return (
    <section>
      <h3 className="mb-2 text-[14px] font-extrabold tracking-wide text-foreground">Leaderboards</h3>
      <div className="mb-2 flex flex-wrap gap-1" role="tablist" aria-label="Leaderboards">
        {TABS.map((t) => (
          <button
            key={t.key}
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={cn(
              'rounded-[3px] px-2 py-1 text-[12px] font-bold transition',
              tab === t.key ? 'bg-amber text-[#2a1708]' : 'bg-black/25 text-muted-foreground hover:text-foreground',
            )}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'contest' && (
        <p className="mb-2 text-[12.5px] leading-snug text-muted-foreground">
          Top {CONTEST.winners} by tends win <b className="text-foreground">{CONTEST.prize}</b> each. To qualify, hold {CONTEST.lots}+ lots and reach {CONTEST.tends}+ tends by {CONTEST.ends}.
        </p>
      )}
      {(tab === 'earned' && earned === null) || (tab === 'contest' && entrants === null) ? (
        <p className="text-[13px] text-muted-foreground">Reading every holder from the chain…</p>
      ) : rows.length === 0 ? (
        <p className="text-[13px] text-muted-foreground">Nothing to rank yet.</p>
      ) : (
        <ol className="grid gap-1.5">
          {rows.map((r, i) => (
            <li key={r.key} className="flex items-center gap-2 text-[13px]">
              <span className={cn('tabular w-4', r.ok && i < CONTEST.winners ? 'font-bold text-amber' : 'text-muted-foreground')}>{i + 1}</span>
              <HatSwatch addr={r.addr} className="size-4 shrink-0" />
              <span className={cn('min-w-0 truncate', r.addr === me ? 'text-amber' : 'text-foreground')}>
                {r.addr === me ? 'You' : shortAddr(r.addr)}
                {r.name && <span className="text-muted-foreground"> · {r.name}</span>}
              </span>
              <span className="tabular ml-auto shrink-0 text-muted-foreground">{r.value}</span>
              {r.ok !== undefined && (
                <span className={cn('w-14 shrink-0 text-right text-[11px] font-bold', r.ok ? 'text-amber' : 'text-muted-foreground/70')}>{r.ok ? 'qualifies' : 'not yet'}</span>
              )}
            </li>
          ))}
        </ol>
      )}
      {tab === 'contest' && <p className="mt-2 text-[11.5px] text-muted-foreground">Lifetime tends of every holder, across all worlds, read from the chain each minute.</p>}
      {tab === 'earned' && <p className="mt-2 text-[11.5px] text-muted-foreground">Lifetime dividends and sale profit of today's holders, across every version of the village.</p>}
    </section>
  )
}

function qualifies(e: Entrant) {
  return e.lots >= CONTEST.lots && e.tends >= CONTEST.tends
}
