import { useEffect, useRef } from 'react'
import { toast } from 'sonner'
import type { BoardState, PlayerState } from './chain'
import { config } from './config'
import { blocksLeft, blocksToTime, fmtGnot, isTended, sharesRule, shortAddr } from './econ'

/** A deposit that covers less than this many blocks (about a day) gets a warning. */
const LOW_BLOCKS = 23_400

type Seen = { lots: Record<string, number>; earned: number }

const keyFor = (addr: string, world: number) => `td-notices:${config.demo ? 'demo' : config.realm}:${world}:${addr}`

function load(k: string): Seen | null {
  try {
    const v = localStorage.getItem(k)
    return v ? (JSON.parse(v) as Seen) : null
  } catch {
    return null
  }
}

/**
 * Tells you what happened to your lots, from the chain: on arrival, what
 * changed since your last visit (a lot bought from you, foreclosed, dividends
 * earned), and while you play, a lot bought from under you, a deposit running
 * low or a crop wilting down to half a dividend share. Each lasts a few
 * seconds; the lot panels say the same in full.
 */
export function useNotices(board: BoardState | null, address: string | null, player: PlayerState | null, released?: { current: Set<string> }) {
  const warned = useRef(new Set<string>())
  const lastWorld = useRef<number | null>(null)
  const greeted = useRef(false)

  useEffect(() => {
    if (!board || !address) return
    const k = keyFor(address, board.world)
    const prev = load(k)
    const mine = board.plots.filter((p) => p.owner === address)
    const lots: Record<string, number> = {}
    for (const p of mine) lots[`${p.x},${p.y}`] = p.price

    // Comparing against another world's record would invent losses.
    const sameWorld = lastWorld.current === null || lastWorld.current === board.world
    lastWorld.current = board.world

    if (prev && sameWorld) {
      for (const at of Object.keys(prev.lots)) {
        if (lots[at] !== undefined) continue
        const [x, y] = at.split(',').map(Number)
        if (released?.current.has(`${board.world}:${x}:${y}`)) continue // given up by the player: not news
        const now = board.plots.find((p) => p.x === x && p.y === y)
        if (now) {
          toast(`💰 Lot (${x}, ${y}) was bought by ${shortAddr(now.owner)} for ${fmtGnot(now.paidFor)}. You were paid that plus your deposit.`, { duration: 9000 })
        } else {
          toast(`🔨 Lot (${x}, ${y}) is no longer yours: its deposit ran out or it was given up.`, { duration: 9000 })
        }
      }
      // dividends are news once, on arrival; while playing, the Tavern shows them
      if (player && !greeted.current && player.earned > prev.earned + 1_000) {
        toast(`🪙 You earned ${fmtGnot(player.earned - prev.earned)} since you last looked. Dividends wait for you at the Tavern.`, { duration: 7000 })
      }
    }

    if (player) greeted.current = true
    const r = board.rules
    for (const p of mine) {
      const at = `${p.x},${p.y}`
      const left = blocksLeft(p, r)
      if (left < LOW_BLOCKS && !warned.current.has('low:' + at)) {
        warned.current.add('low:' + at)
        toast(`⏳ Lot (${p.x}, ${p.y}) has deposit for about ${blocksToTime(left)}. Top it up or it will be foreclosed.`, { duration: 9000 })
      }
      if (sharesRule(r) && p.tends > 0 && !isTended(p, board.height, r) && !warned.current.has('wilt:' + at)) {
        warned.current.add('wilt:' + at)
        toast(
          r.fullCareTends
            ? `🥀 Lot (${p.x}, ${p.y}) has gone a day untended and earns the base share. Tending raises it again, up to 2×.`
            : `🥀 Lot (${p.x}, ${p.y}) has wilted and earns half a dividend share. One tend restores it.`,
          { duration: 7000 },
        )
      }
      if (isTended(p, board.height, r)) warned.current.delete('wilt:' + at)
    }

    try {
      localStorage.setItem(k, JSON.stringify({ lots, earned: player?.earned ?? prev?.earned ?? 0 } satisfies Seen))
    } catch {
      // private mode: notices still work for this visit
    }
  }, [board, address, player])
}
