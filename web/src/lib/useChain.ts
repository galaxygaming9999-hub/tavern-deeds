import { useCallback, useEffect, useRef, useState } from 'react'
import { blockInfo, readBalance, readPlayer, readState, readWorlds, recentBlocks, rpcPausedFor, type BoardState, type PlayerState, type WorldsState } from './chain'
import { config } from './config'
import { SimEngine } from './sim'
import { KeyLockedError } from './keystore'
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
/** Shown when the chain answers but has no village at the realm's path. */
export const NOT_HERE = `The village isn't open on ${config.networkName} yet. Check back soon, or play on the testnet meanwhile.`

export function useChain() {
  const [board, setBoard] = useState<BoardState | null>(null)
  const [player, setPlayer] = useState<PlayerState | null>(null)
  const [balance, setBalance] = useState<number | null>(null)
  const [engine, setEngine] = useState<Engine | null>(null)
  const [txs, setTxs] = useState<TrackedTx[]>([])
  const [ticker, setTicker] = useState<Ticker>({ height: 0, blockMs: null, txsInBlock: 0, recentTxs: 0, online: true })
  const [error, setError] = useState<string | null>(null)
  /** Set when a saved game wallet can't be opened in this browser (its lock was cleared). */
  const [keyProblem, setKeyProblem] = useState<string | null>(null)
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
  const worldsCache = useRef<{ ws: WorldsState; at: number } | null>(null)
  const boardAt = useRef(0)
  const meAt = useRef(0)

  const refreshBoard = useCallback(async () => {
    boardAt.current = Date.now()
    try {
      // the list of worlds changes rarely: read it every 30 s
      let ws = worldsCache.current?.ws
      if (!ws || Date.now() - worldsCache.current!.at > 30_000) {
        ws = await readWorlds()
        worldsCache.current = { ws, at: Date.now() }
        setWorlds(ws)
      }
      if (worldRef.current === null) {
        // start where a newcomer would be seated; the player's own world wins once known
        worldRef.current = ws.open
        setWorldState(ws.open)
      }
      const w = worldRef.current
      const b = await readState(w)
      if (b.world === worldRef.current) setBoard(b) // drop answers for a world we left
      txByWorld.current.set(b.world, b.txCount)
      // the other worlds' counts matter less: read them every 30 s
      const others = ws.worlds.map((x) => x.world).filter((n) => n !== b.world)
      if (others.length && Date.now() - othersReadAt.current > 30_000) {
        othersReadAt.current = Date.now()
        const states = await Promise.all(others.map((n) => readState(n).catch(() => null)))
        for (const st of states) if (st) txByWorld.current.set(st.world, st.txCount)
      }
      let total = 0
      for (const x of ws.worlds) total += txByWorld.current.get(x.world) ?? 0
      setGameTx(total)
      setError(null)
    } catch (e) {
      const m = e instanceof Error ? e.message : String(e)
      // the chain answered, but the realm isn't there (or isn't enabled yet)
      setError(/InvalidPkgPath|InvalidFile|not found|unknown package|no such package/i.test(m) ? NOT_HERE : m)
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

  useEffect(() => {
    setPlayer(null)
    setBalance(null)
  }, [address])

  const refreshMe = useCallback(async () => {
    if (!address) return
    meAt.current = Date.now()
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

  // the latest refreshers, for upsert, which must keep one identity
  const refreshers = useRef({ refreshBoard, refreshMe })
  refreshers.current = { refreshBoard, refreshMe }
  // set while the block watcher settles moves: it refreshes the board itself afterwards
  const watching = useRef(false)

  const upsert = useCallback((tx: TrackedTx) => {
    const list = txsRef.current
    const i = list.findIndex((t) => t.id === tx.id)
    // A move can be settled twice: by the RPC answering its broadcast and by
    // the block watcher. The first word counts; later ones are ignored.
    if (i >= 0 && (list[i].status === 'confirmed' || list[i].status === 'failed')) return
    // Settled by the RPC's answer: show the move's effect now, not on the watcher's next look.
    if (!watching.current && i >= 0 && list[i].status === 'pending' && tx.status === 'confirmed') {
      void refreshers.current.refreshBoard()
      void refreshers.current.refreshMe()
    }
    const next = i >= 0 ? list.map((t) => (t.id === tx.id ? { ...t, ...tx } : t)) : [{ ...tx }, ...list].slice(0, MAX_TXS)
    txsRef.current = next
    setTxs(next)
    for (const l of listeners.current) l(tx)
  }, [])

  const activateKey = useCallback(
    async (keyHex: string) => {
      const w = await loadWallet(keyHex)
      const addr = await w.getAddress()
      await saveKey(keyHex)
      setKeyProblem(null)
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
    storedKey()
      .then((k) => (k ? activateKey(k) : null))
      .catch((e) => (e instanceof KeyLockedError ? setKeyProblem(e.message) : setError(e instanceof Error ? e.message : String(e))))
  }, [activateKey, upsert])

  // One loop watches the chain, gently: the public RPC shuts out an address
  // that asks too often. Each round is one request for the newest 20 block
  // headers. Full blocks are fetched only while one of our transactions is
  // waiting, the board is re-read when blocks carry transactions (at most
  // every 6 s, at least every 20 s), the player every 20 s or after their
  // own move. A hidden tab stops asking; a refusal pauses everything.
  useEffect(() => {
    refreshBoard()
    refreshMe()
  }, [refreshBoard, refreshMe])

  useEffect(() => {
    let seen = 0
    let stopped = false
    const tick = async () => {
      let wait = config.demo ? 1000 : 3000
      if (document.hidden) {
        wait = 5000
      } else if (rpcPausedFor() > 0) {
        setTicker((tk) => ({ ...tk, online: false }))
        wait = rpcPausedFor() + 250
      } else {
        try {
          const heads = await recentBlocks()
          const top = heads[heads.length - 1]
          if (top) {
            const prev = heads[heads.length - 2]
            setTicker({
              height: top.height,
              blockMs: prev ? top.time - prev.time : null,
              txsInBlock: top.numTxs,
              recentTxs: heads.reduce((a, h) => a + h.numTxs, 0),
              online: true,
            })
            const fresh = heads.filter((h) => h.height > seen)
            if (seen === 0) fresh.splice(0, fresh.length - 1)
            // confirm our own transactions: only blocks that hold some, only while we wait.
            // `seen` moves past a block only once it has been checked, so a failed read or a
            // hidden tab never skips the block that holds our transaction; a gap wider than
            // the 20 headers (after a hidden tab) is filled block by block, up to 60.
            let ours = false
            if (!txsRef.current.some((t) => t.status === 'pending')) seen = top.height
            else {
              const byHeight = new Map(heads.map((h) => [h.height, h]))
              const from = seen ? Math.max(seen + 1, top.height - 59) : top.height
              for (let hh = from; hh <= top.height; hh++) {
                const head = byHeight.get(hh)
                if (head && !head.numTxs) { seen = hh; continue }
                const h = { height: hh }
                const info = await blockInfo(h.height, !!head?.numTxs)
                info.txHashes.forEach((hash, i) => {
                  const tx = txsRef.current.find((t) => t.hash === hash && t.status === 'pending')
                  if (!tx) return
                  ours = true
                  const r = info.results[i]
                  if (r?.gasUsed) engine?.learn(tx.method, r.gasUsed)
                  if (r?.error) engine?.learnFromError(tx.method, r.rawError ?? r.error)
                  watching.current = true
                  upsert({
                    ...tx,
                    status: r?.error ? 'failed' : 'confirmed',
                    error: r?.error ?? undefined,
                    height: h.height,
                    gasUsed: r?.gasUsed,
                    doneAt: Date.now(),
                  })
                  watching.current = false
                })
                seen = hh
              }
            }
            const now = Date.now()
            const busy = fresh.some((h) => h.numTxs > 0)
            // the demo chain is local, so it can be read on every block
            const gap = config.demo ? 0 : 6000
            if (ours || (busy && now - boardAt.current > gap) || now - boardAt.current > 20_000) await refreshBoard()
            if (ours || now - meAt.current > 20_000) await refreshMe()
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
      }
      // a move of ours is waiting: look every second, so it shows as confirmed
      // about a second after its block, not up to three
      if (!config.demo && wait === 3000 && txsRef.current.some((t) => t.status === 'pending')) wait = 1000
      if (!stopped) timer = setTimeout(tick, wait)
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
  return { session, activateKey, keyProblem, refreshBoard, refreshMe, onTx, setEngine }
}
