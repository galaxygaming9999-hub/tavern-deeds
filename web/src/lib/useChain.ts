import { useCallback, useEffect, useRef, useState } from 'react'
import { blockInfo, latestHeight, readBalance, readPlayer, readState, readWorlds, type BoardState, type PlayerState, type WorldsState } from './chain'
import { config } from './config'
import { SimEngine } from './sim'
import { loadWallet, saveKey, storedKey, TxEngine, type Engine, type TrackedTx } from './wallet'

export type Ticker = {
  height: number
  blockMs: number | null // time between the last two blocks
  txsInBlock: number // all transactions in the newest block, anyone's
  recentTxs: number // transactions in the last 20 blocks
  online: boolean
}

export type Session = {
  /** The world on screen (1-based); null until we know where to start. */
  world: number | null
  setWorld: (w: number) => void
  worlds: WorldsState | null
  board: BoardState | null
  player: PlayerState | null
  balance: number | null
  address: string | null
  engine: Engine | null
  txs: TrackedTx[]
  ticker: Ticker
  /** Successful moves in every world since the realm went live. */
  gameTx: number | null
  error: string | null
}

const MAX_TXS = 40

/** Everything the game reads from the chain, polled, plus the game wallet. */
export function useChain() {
  const [board, setBoard] = useState<BoardState | null>(null)
  const [player, setPlayer] = useState<PlayerState | null>(null)
  const [balance, setBalance] = useState<number | null>(null)
  const [engine, setEngine] = useState<Engine | null>(null)
  const [txs, setTxs] = useState<TrackedTx[]>([])
  const [ticker, setTicker] = useState<Ticker>({ height: 0, blockMs: null, txsInBlock: 0, recentTxs: 0, online: true })
  const [error, setError] = useState<string | null>(null)
  const txsRef = useRef<TrackedTx[]>([])
  const listeners = useRef(new Set<(tx: TrackedTx) => void>())
  const address = engine?.address ?? null
  const [world, setWorldState] = useState<number | null>(null)
  const [worlds, setWorlds] = useState<WorldsState | null>(null)
  const worldRef = useRef<number | null>(null)
  const chosen = useRef(false) // the player picked a world: stop following home
  const txByWorld = useRef(new Map<number, number>())
  const othersReadAt = useRef(0)
  const [gameTx, setGameTx] = useState<number | null>(null)

  const refreshBoard = useCallback(async () => {
    try {
      const ws = await readWorlds()
      setWorlds(ws)
      if (worldRef.current === null) {
        // start where a newcomer would be seated; the player's own world wins once known
        worldRef.current = ws.open
        setWorldState(ws.open)
      }
      const w = worldRef.current
      const b = await readState(w)
      if (b.world === worldRef.current) setBoard(b) // drop answers for a world we left
      txByWorld.current.set(b.world, b.txCount)
      // the other worlds' counts change less often on screen: read them every 15 s
      const others = ws.worlds.map((x) => x.world).filter((n) => n !== b.world)
      if (others.length && Date.now() - othersReadAt.current > 15_000) {
        othersReadAt.current = Date.now()
        const states = await Promise.all(others.map((n) => readState(n).catch(() => null)))
        for (const st of states) if (st) txByWorld.current.set(st.world, st.txCount)
      }
      let total = 0
      for (const x of ws.worlds) total += txByWorld.current.get(x.world) ?? 0
      setGameTx(total)
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }, [])

  const setWorld = useCallback(
    (w: number) => {
      chosen.current = true
      if (w === worldRef.current) return
      worldRef.current = w
      setWorldState(w)
      setBoard(null)
      refreshBoard()
    },
    [refreshBoard],
  )

  const refreshMe = useCallback(async () => {
    if (!address) return
    try {
      const [pl, bal] = await Promise.all([readPlayer(address), readBalance(address)])
      setPlayer(pl)
      setBalance(bal)
      // go home on load, and follow the player when their seat moves
      if (!chosen.current && pl.home !== worldRef.current) {
        worldRef.current = pl.home
        setWorldState(pl.home)
        setBoard(null)
        refreshBoard()
      }
    } catch {
      /* keep the last values */
    }
  }, [address, refreshBoard])

  const upsert = useCallback((tx: TrackedTx) => {
    const list = txsRef.current
    const i = list.findIndex((t) => t.id === tx.id)
    const next = i >= 0 ? list.map((t) => (t.id === tx.id ? { ...t, ...tx } : t)) : [{ ...tx }, ...list].slice(0, MAX_TXS)
    txsRef.current = next
    setTxs(next)
    for (const l of listeners.current) l(tx)
  }, [])

  const activateKey = useCallback(
    async (keyHex: string) => {
      const w = await loadWallet(keyHex)
      const addr = await w.getAddress()
      saveKey(keyHex)
      const eng = new TxEngine(w, addr)
      eng.onChange = upsert
      txsRef.current = []
      setTxs([])
      setEngine(eng)
      return addr
    },
    [upsert],
  )

  // restore a saved game wallet; the demo always starts with a fresh demo wallet
  useEffect(() => {
    if (config.demo) {
      const eng = new SimEngine()
      eng.onChange = upsert
      setEngine(eng)
      return
    }
    const k = storedKey()
    if (k) activateKey(k).catch((e) => setError(String(e)))
  }, [activateKey, upsert])

  // board every 3s; me every 4s
  useEffect(() => {
    refreshBoard()
    const id = setInterval(refreshBoard, 3000)
    return () => clearInterval(id)
  }, [refreshBoard])
  useEffect(() => {
    refreshMe()
    const id = setInterval(refreshMe, 4000)
    return () => clearInterval(id)
  }, [refreshMe])

  // watch blocks: confirm our transactions and feed the ticker
  useEffect(() => {
    let seen = 0
    let lastTime = 0
    const window20: number[] = []
    let stopped = false
    const tick = async () => {
      try {
        const h = await latestHeight()
        if (seen === 0) seen = h - 1
        // catch up block by block (never skip one: it may hold our tx), at most 30 per tick
        const last = Math.min(h, seen + 30)
        for (let n = seen + 1; n <= last; n++) {
          const info = await blockInfo(n)
          window20.push(info.txHashes.length)
          if (window20.length > 20) window20.shift()
          const blockMs = lastTime ? info.time - lastTime : null
          lastTime = info.time
          setTicker({ height: n, blockMs, txsInBlock: info.txHashes.length, recentTxs: window20.reduce((a, b) => a + b, 0), online: true })
          let ours = false
          info.txHashes.forEach((hash, i) => {
            const tx = txsRef.current.find((t) => t.hash === hash && t.status === 'pending')
            if (!tx) return
            ours = true
            const r = info.results[i]
            if (r?.gasUsed) engine?.learn(tx.method, r.gasUsed)
            if (r?.error) engine?.learnFromError(tx.method, r.error)
            upsert({
              ...tx,
              status: r?.error ? 'failed' : 'confirmed',
              error: r?.error ?? undefined,
              height: n,
              gasUsed: r?.gasUsed,
              doneAt: Date.now(),
            })
          })
          if (ours) {
            refreshBoard()
            refreshMe()
          }
          seen = n
        }
        // give up on transactions the chain never included
        const now = Date.now()
        for (const t of txsRef.current)
          if (t.status === 'pending' && now - t.sentAt > 60_000) {
            engine?.resync()
            upsert({ ...t, status: 'failed', error: 'Not included after a minute; it was probably dropped.', doneAt: now })
          }
      } catch {
        setTicker((tk) => ({ ...tk, online: false }))
      }
      if (!stopped) timer = setTimeout(tick, 1100)
    }
    let timer = setTimeout(tick, 300)
    return () => {
      stopped = true
      clearTimeout(timer)
    }
  }, [engine, refreshBoard, refreshMe, upsert])

  const onTx = useCallback((fn: (tx: TrackedTx) => void) => {
    listeners.current.add(fn)
    return () => {
      listeners.current.delete(fn)
    }
  }, [])

  const session: Session = { world, setWorld, worlds, board, player, balance, address, engine, txs, ticker, gameTx, error }
  return { session, activateKey, refreshBoard, refreshMe, onTx, setEngine }
}
