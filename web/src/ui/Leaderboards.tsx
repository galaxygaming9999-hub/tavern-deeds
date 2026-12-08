import { useEffect, useState } from 'react'
import type { BoardState } from '@/lib/chain'
import { readEarned } from '@/lib/chain'
import { blocksToTime, cropName, fmtGnot, harvestLevel, levelTitle, shortAddr } from '@/lib/econ'
import { HatSwatch } from '@/ui/Hud'
import { cn } from '@/lib/utils'

type Board = 'tends' | 'earned' | 'held' | 'price'

const TABS: { key: Board; label: string }[] = [
  { key: 'tends', label: 'Tenders' },
  { key: 'earned', label: 'Earners' },
  { key: 'held', label: 'Longest held' },
  { key: 'price', label: 'Priciest' },
]

type Row = { key: string; addr: string; name: string; value: string }

/**
 * The village's rankings, all read from the chain: tends per player (with the
 * harvest title of their best lot), lifetime earnings per player, lots held
 * the longest, and the priciest lots.
 */
// a lot changing hands re-reads every owner; recent answers stand for a minute, so the RPC is not flooded
const earnedCache = new Map<string, { v: number; at: number }>()

export function Leaderboards({ board, me }: { board: BoardState; me: string | null }) {
  const [tab, setTab] = useState<Board>('tends')
  const [earned, setEarned] = useState<Record<string, number> | null>(null)
  const owners = [...new Set(board.plots.map((p) => p.owner))]
  const ownersKey = owners.sort().join(',')

  useEffect(() => {
    if (tab !== 'earned') return
    let live = true
    ;(async () => {
      const out: Record<string, number> = {}
      for (const a of ownersKey.split(',').filter(Boolean)) {
        const hit = earnedCache.get(a)
        if (hit && Date.now() - hit.at < 60_000) { out[a] = hit.v; continue }
        try {
          out[a] = await readEarned(a)
          earnedCache.set(a, { v: out[a], at: Date.now() })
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

  let rows: Row[] = []
  if (tab === 'tends') {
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
  rows = rows.slice(0, 8)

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
      {tab === 'earned' && earned === null ? (
        <p className="text-[13px] text-muted-foreground">Reading every holder's earnings from the chain…</p>
      ) : rows.length === 0 ? (
        <p className="text-[13px] text-muted-foreground">Nothing to rank yet.</p>
      ) : (
        <ol className="grid gap-1.5">
          {rows.map((r, i) => (
            <li key={r.key} className="flex items-center gap-2 text-[13px]">
              <span className="tabular w-4 text-muted-foreground">{i + 1}</span>
              <HatSwatch addr={r.addr} className="size-4 shrink-0" />
              <span className={cn('min-w-0 truncate', r.addr === me ? 'text-amber' : 'text-foreground')}>
                {r.addr === me ? 'You' : shortAddr(r.addr)}
                {r.name && <span className="text-muted-foreground"> · {r.name}</span>}
              </span>
              <span className="tabular ml-auto shrink-0 text-muted-foreground">{r.value}</span>
            </li>
          ))}
        </ol>
      )}
      {tab === 'earned' && <p className="mt-2 text-[11.5px] text-muted-foreground">Lifetime dividends and sale profit of today's holders, across every version of the village.</p>}
    </section>
  )
}
