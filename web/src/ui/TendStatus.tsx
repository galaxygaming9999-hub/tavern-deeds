import type { TrackedTx } from '@/lib/wallet'

/** What the player's tends on one lot are doing right now. */
export type TendState = {
  inFlight: number
  last?: { ok: boolean; height?: number; error?: string; at: number }
}

/** How long the last tend's result stays on screen. */
export const TEND_RESULT_MS = 6000

export function tendStateFor(txs: TrackedTx[], x: number, y: number, world: number | null): TendState {
  const mine = txs.filter((t) => t.method === 'Tend' && t.plot?.x === x && t.plot?.y === y && (t.plot.world ?? world) === world)
  const inFlight = mine.filter((t) => t.status === 'signing' || t.status === 'pending').length
  const done = mine.filter((t) => (t.status === 'confirmed' || t.status === 'failed') && t.doneAt && Date.now() - t.doneAt < TEND_RESULT_MS)
  const l = done.sort((a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0))[0]
  return { inFlight, last: l && { ok: l.status === 'confirmed', height: l.height, error: l.error, at: l.doneAt! } }
}

/**
 * A one-line answer to "is my tap doing anything?", in text, so it reads on a
 * phone where the map's own cues sit under a thumb.
 */
export function TendStatus({ s, className = '' }: { s: TendState; className?: string }) {
  let text: string | null = null
  let tone = 'text-muted-foreground'
  if (s.inFlight > 0) {
    text = `Sending ${s.inFlight} ${s.inFlight === 1 ? 'tend' : 'tends'}…`
    tone = 'text-amber'
  } else if (s.last?.ok) {
    text = `✓ In block #${s.last.height?.toLocaleString() ?? '?'}`
    tone = 'text-moss'
  } else if (s.last) {
    text = `✗ ${s.last.error ?? 'The chain refused it'}`
    tone = 'text-[#ff8a7a]'
  }
  if (!text) return null
  return (
    <div role="status" aria-live="polite" className={`flex items-center gap-1.5 text-[12px] leading-snug ${tone} ${className}`}>
      {s.inFlight > 0 && <span className="inline-block size-2.5 shrink-0 animate-spin rounded-[1px] border-2 border-amber border-t-transparent motion-reduce:animate-none" />}
      <span className="min-w-0 truncate" title={text}>{text}</span>
    </div>
  )
}
