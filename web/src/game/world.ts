// The village layout, in tile coordinates. +x runs to the screen's lower
// right, +y to its lower left. The 12x12 plots sit in 3x3 blocks of 4x4 lots
// with lanes between; the tavern square lies below them.

export const PLOTS = 12
export const OX = 2 // world x of plot (0, *)
export const OY = 2 // world y of plot (*, 0)
export const W = 18
export const H = 26

export function plotToWorld(x: number, y: number): { wx: number; wy: number } {
  return { wx: OX + x + Math.floor(x / 4), wy: OY + y + Math.floor(y / 4) }
}

/** The plot whose tile contains world point (wx, wy), or null. */
export function worldToPlot(wx: number, wy: number): { x: number; y: number } | null {
  const tx = Math.floor(wx) - OX
  const ty = Math.floor(wy) - OY
  if (tx < 0 || ty < 0) return null
  const bx = Math.floor(tx / 5)
  const by = Math.floor(ty / 5)
  const ix = tx - bx * 5
  const iy = ty - by * 5
  if (ix > 3 || iy > 3 || bx > 2 || by > 2) return null
  return { x: bx * 4 + ix, y: by * 4 + iy }
}

export type Landmark = 'tavern' | 'board' | 'pool' | 'well'

export type Building = {
  kind: Landmark | 'tree' | 'lantern'
  x: number // footprint origin
  y: number
  w: number
  d: number
  /** Where the player stands to use it. */
  door?: { x: number; y: number }
  seed?: number
}

export const TAVERN: Building = { kind: 'tavern', x: 7, y: 18, w: 4, d: 3, door: { x: 9, y: 21.6 } }
export const BOARD: Building = { kind: 'board', x: 4, y: 19, w: 1, d: 1, door: { x: 4.5, y: 20.7 } }
export const POOL: Building = { kind: 'pool', x: 12, y: 19, w: 2, d: 2, door: { x: 13, y: 21.7 } }

export const SPAWN = { x: 8.6, y: 22.6 }

function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

export type Tile = 'grass' | 'path' | 'plot' | 'plaza' | 'void'

export const tiles: Tile[][] = []
export const buildings: Building[] = [TAVERN, BOARD, POOL]

;(function build() {
  for (let y = 0; y < H; y++) {
    const row: Tile[] = []
    for (let x = 0; x < W; x++) row.push('grass')
    tiles.push(row)
  }
  // lanes around and between plot blocks
  for (let y = 1; y <= 16; y++) for (let x = 1; x <= 16; x++) tiles[y][x] = 'path'
  for (let y = 0; y < PLOTS; y++)
    for (let x = 0; x < PLOTS; x++) {
      const { wx, wy } = plotToWorld(x, y)
      tiles[wy][wx] = 'plot'
    }
  // tavern square
  for (let y = 17; y <= 23; y++) for (let x = 2; x <= 15; x++) tiles[y][x] = 'plaza'

  // trees around the edge, never on paths or the square
  const r = rng(7)
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const edge = x === 0 || y === 0 || x === W - 1 || y === H - 1
      const outerRing = tiles[y][x] === 'grass'
      if (!outerRing) continue
      if (edge ? r() < 0.75 : r() < 0.3) buildings.push({ kind: 'tree', x, y, w: 1, d: 1, seed: Math.floor(r() * 1e6) })
    }
  // lanterns on lane crossings and around the square
  for (const ly of [1, 6, 11, 16])
    for (const lx of [1, 6, 11, 16]) buildings.push({ kind: 'lantern', x: lx + 0.5, y: ly + 0.5, w: 0, d: 0 })
  for (const [lx, ly] of [
    [6.5, 21.5],
    [11.5, 21.5],
    [2.5, 23.5],
    [15.5, 23.5],
  ])
    buildings.push({ kind: 'lantern', x: lx, y: ly, w: 0, d: 0 })
})()

/** Can the player stand at (x, y)? */
export function walkable(x: number, y: number): boolean {
  if (x < 0.3 || y < 0.3 || x > W - 0.3 || y > H - 0.3) return false
  for (const b of buildings) {
    if (b.kind === 'lantern') {
      if (Math.abs(x - b.x) < 0.18 && Math.abs(y - b.y) < 0.18) return false
      continue
    }
    const pad = b.kind === 'tree' ? 0.15 : 0.2
    if (x > b.x - pad && x < b.x + b.w + pad && y > b.y - pad && y < b.y + b.d + pad) return false
  }
  return true
}

/** Which landmark the player at (x, y) is next to, if any. */
export function nearLandmark(x: number, y: number): Building | null {
  for (const b of [TAVERN, BOARD, POOL]) {
    if (!b.door) continue
    if (Math.hypot(x - b.door.x, y - b.door.y) < 1.3) return b
  }
  return null
}

/**
 * Tile route from (sx, sy) to (tx, ty) around buildings and trees, as a list
 * of waypoints ending at the exact target. Breadth-first search over tile
 * centres; diagonal steps only when both side tiles are open.
 */
export function findPath(sx: number, sy: number, tx: number, ty: number): { x: number; y: number }[] {
  const open = (i: number, j: number) => i >= 0 && j >= 0 && i < W && j < H && walkable(i + 0.5, j + 0.5)
  const si = Math.floor(sx)
  const sj = Math.floor(sy)
  const ti = Math.floor(tx)
  const tj = Math.floor(ty)
  if (si === ti && sj === tj) return [{ x: tx, y: ty }]
  const prev = new Int32Array(W * H).fill(-1)
  const start = sj * W + si
  prev[start] = start
  const queue = [start]
  const goal = tj * W + ti
  const steps = [
    [1, 0], [-1, 0], [0, 1], [0, -1],
    [1, 1], [1, -1], [-1, 1], [-1, -1],
  ]
  let found = false
  for (let q = 0; q < queue.length && !found; q++) {
    const cur = queue[q]
    const ci = cur % W
    const cj = (cur - ci) / W
    for (const [di, dj] of steps) {
      const ni = ci + di
      const nj = cj + dj
      const n = nj * W + ni
      if (ni < 0 || nj < 0 || ni >= W || nj >= H || prev[n] !== -1) continue
      // the goal tile may hold the target point even if its centre is blocked
      if (n !== goal && !open(ni, nj)) continue
      if (di && dj && (!open(ci + di, cj) || !open(ci, cj + dj))) continue
      prev[n] = cur
      if (n === goal) {
        found = true
        break
      }
      queue.push(n)
    }
  }
  if (!found) return [{ x: tx, y: ty }]
  const out: { x: number; y: number }[] = [{ x: tx, y: ty }]
  for (let c = prev[goal]; c !== start; c = prev[c]) {
    const ci = c % W
    out.push({ x: ci + 0.5, y: (c - ci) / W + 0.5 })
  }
  return out.reverse()
}
