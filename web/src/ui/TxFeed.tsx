import { useEffect, useState } from 'react'
import { Check, ExternalLink, Loader2, X } from 'lucide-react'
import type { TrackedTx } from '@/lib/wallet'
import { config } from '@/lib/config'
import { cn } from '@/lib/utils'

function secs(t: TrackedTx) {
  return ((t.doneAt ?? Date.now()) - t.sentAt) / 1000
}

/** How long a finished move stays in the feed. Failures stay longer, so they can be read. */
const SHOW_OK_MS = 5000
const SHOW_FAIL_MS = 12000
const MAX_ROWS = 3

type Row = { t: TrackedTx; count: number }

/**
 * Your moves in flight and just finished, newest first. Finished moves fade out
 * after a few seconds (the ticker keeps the totals), and a run of taps on the
 * same thing, like tending one lot, shows as one row with a count.
 */
export function TxFeed({ txs }: { txs: TrackedTx[] }) {
  const [, force] = useState(0)
  const now = Date.now()
  const recent = txs.filter((t) => {
    if (t.status === 'pending' || t.status === 'signing') return true
    const age = now - (t.doneAt ?? t.sentAt)
    return age < (t.status === 'failed' ? SHOW_FAIL_MS : SHOW_OK_MS)
  })
  const live = recent.some((t) => t.status === 'pending' || t.status === 'signing')
  useEffect(() => {
    if (recent.length === 0) return
    const id = setInterval(() => force((n) => n + 1), live ? 200 : 1000)
    return () => clearInterval(id)
  }, [recent.length, live])

  const rows: Row[] = []
  for (const t of recent) {
    const last = rows[rows.length - 1]
    // merge a run of the same move; a failure always gets its own row
    if (last && last.t.label === t.label && t.status !== 'failed' && last.t.status !== 'failed') last.count++
    else rows.push({ t, count: 1 })
  }
  const shown = rows.slice(0, MAX_ROWS)
  if (shown.length === 0) return null
  return (
    <ol className="pointer-events-auto flex w-[280px] flex-col gap-1.5" aria-label="Your transactions" aria-live="polite">
      {shown.map(({ t, count }) => (
        <li
          key={t.id}
          className={cn(
            'board-panel flex items-center gap-2.5 rounded-md px-3 py-1.5 text-[12px] animate-in fade-in slide-in-from-right-2 motion-reduce:animate-none',
            t.status === 'failed' && 'border-[#8a3a30]',
          )}
        >
          <span
            className={cn(
              'grid size-5 shrink-0 place-items-center rounded-[3px]',
              t.status === 'confirmed' && 'bg-moss/20 text-moss',
              t.status === 'failed' && 'bg-destructive/20 text-destructive',
              (t.status === 'pending' || t.status === 'signing') && 'bg-amber/15 text-amber',
            )}
          >
            {t.status === 'confirmed' ? (
              <Check className="size-3" />
            ) : t.status === 'failed' ? (
              <X className="size-3" />
            ) : (
              <Loader2 className="size-3 animate-spin" />
            )}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-foreground">
              {t.label}
              {count > 1 && <span className="ml-1.5 text-amber">×{count}</span>}
            </span>
            <span className={cn('block truncate', t.status === 'failed' ? 'text-[#ff9a8f]' : 'text-muted-foreground')}>
              {t.status === 'signing' && 'Signing…'}
              {t.status === 'pending' && `Waiting for a block · ${secs(t).toFixed(1)}s`}
              {t.status === 'confirmed' && `Block #${t.height?.toLocaleString()} · ${secs(t).toFixed(1)}s`}
              {t.status === 'failed' && (t.error ?? 'Failed')}
            </span>
          </span>
          {t.hash && !config.demo && (
            <a
              href={`${config.explorer}/transactions/details?txhash=${encodeURIComponent(t.hash)}&chainId=${config.chainId}`}
              target="_blank"
              rel="noreferrer"
              className="shrink-0 text-muted-foreground transition hover:text-amber"
              aria-label="Open in the explorer"
            >
              <ExternalLink className="size-3.5" />
            </a>
          )}
        </li>
      ))}
    </ol>
  )
}

type Chip = { id: number; from: { x: number; y: number }; to: { x: number; y: number }; go: boolean }

/** A voxel coin flies from the lot to the ticker's pip row each time a move is broadcast. */
export function ChipLayer({ chips }: { chips: Chip[] }) {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {chips.map((c) => (
        <span
          key={c.id}
          className="tx-coin absolute"
          style={{
            left: -9,
            top: -9,
            transform: `translate(${(c.go ? c.to : c.from).x}px, ${(c.go ? c.to : c.from).y}px)`,
            transition: 'transform 650ms cubic-bezier(0.16, 1, 0.3, 1)',
          }}
        />
      ))}
    </div>
  )
}

export type { Chip }
