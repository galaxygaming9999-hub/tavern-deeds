import type { BoardState, Plot } from '@/lib/chain'
import { growthStage, HATS, hatIndex, isWilted, sheaves, shortAddr } from '@/lib/econ'
import { reducedMotion } from '@/lib/motion'
import { ambienceAt, flakeCount, makeFlakes, seasonWash, shade as skyShade, skyStops, stepFlakes, type Ambience, type Flake } from './sky'
import {
  BOARD,
  buildings,
  findPath,
  H,
  nearLandmark,
  plotToWorld,
  POOL,
  SPAWN,
  TAVERN,
  tiles,
  W,
  walkable,
  worldToPlot,
  type Landmark,
} from './world'
import {
  C,
  drawBoard,
  drawGnome,
  drawLantern,
  drawOwnedPlot,
  drawPool,
  drawTavern,
  drawTree,
  lanternGlow,
  tavernLights,
  type Facing,
} from './sprites'
import { box, project, shade, top, TH, TW, unproject } from './voxel'

type PendingLot = {
  x: number
  y: number
  world: number
  claim: boolean // a Buy: show the lot as it will look once ours
  since: number // engine time it started
  doneAt?: number // engine time the block answered
  ok?: boolean
}

export type Focus = { kind: 'plot'; x: number; y: number } | { kind: Landmark } | null

type Particle = { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; color: string; size: number }

type Drawable = { depth: number; draw: (ctx: CanvasRenderingContext2D) => void }

const SPEED = 3.2 // tiles per second
const STROLL = 0.75 // villagers amble, tiles per second
const MAX_VILLAGERS = 24

/** Another holder's gnome, strolling between their own lots. */
type Villager = { owner: string; x: number; y: number; route: { x: number; y: number }[]; restUntil: number; facing: Facing; walking: boolean; seed: number }

// Screen-aligned movement in world terms: "up" on screen is -x -y.
const DIRS: Record<string, [number, number]> = {
  up: [-1, -1],
  down: [1, 1],
  left: [-1, 1],
  right: [1, -1],
}

export class Game {
  private ctx: CanvasRenderingContext2D
  private ground: HTMLCanvasElement
  private groundOrigin = { x: 0, y: 0 }
  private stars: { x: number; y: number; r: number; p: number }[] = []
  private amb: Ambience = ambienceAt(new Date())
  private ambAt = 0
  private flakes: Flake[] = []
  private raf = 0
  private last = 0
  private t = 0

  board: BoardState | null = null
  me: string | null = null
  private plotMap = new Map<number, Plot>()

  player = { x: SPAWN.x, y: SPAWN.y, facing: 'py' as Facing, walking: false, tendUntil: 0 }
  private target: { x: number; y: number } | null = null
  private route: { x: number; y: number }[] = []
  private keys = new Set<string>()
  private cam = { x: 0, y: 0, zoom: 1.45, follow: true }
  private drag: { sx: number; sy: number; cx: number; cy: number; moved: boolean } | null = null
  private particles: Particle[] = []
  /** Lots with a move waiting for its block, keyed by transaction id. */
  private pendingLots = new Map<number, PendingLot>()
  /** The world on screen; pending marks only show in their own world. */
  world = 1
  private hover: { x: number; y: number } | null = null
  private focus: Focus = null
  private pendingInteract: Focus = null
  private villagers = new Map<string, Villager>()

  onFocus: (f: Focus) => void = () => {}
  onInteract: (f: Focus) => void = () => {}
  onTend: (x: number, y: number) => void = () => {}

  private canvas: HTMLCanvasElement

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas 2D is not available')
    this.ctx = ctx
    this.ground = this.buildGround()
    for (let i = 0; i < 160; i++)
      this.stars.push({ x: Math.random(), y: Math.random() * 0.7, r: Math.random() < 0.15 ? 2 : 1, p: Math.random() * 6 })
    const c = project(SPAWN.x, SPAWN.y)
    this.cam.x = c.x
    this.cam.y = c.y
  }

  start() {
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - (this.last || now)) / 1000)
      this.last = now
      this.t += dt
      this.updateSky(dt)
      this.update(dt)
      this.strollVillagers(dt)
      this.render()
      this.raf = requestAnimationFrame(loop)
    }
    this.raf = requestAnimationFrame(loop)
  }

  stop() {
    cancelAnimationFrame(this.raf)
  }

  setBoard(b: BoardState) {
    this.board = b
    this.plotMap.clear()
    for (const p of b.plots) this.plotMap.set(p.y * 12 + p.x, p)
  }

  plotAt(x: number, y: number): Plot | undefined {
    return this.plotMap.get(y * 12 + x)
  }

  // ---------- input ----------

  keyDown(e: KeyboardEvent): boolean {
    const k = e.key.toLowerCase()
    const map: Record<string, string> = { w: 'up', arrowup: 'up', s: 'down', arrowdown: 'down', a: 'left', arrowleft: 'left', d: 'right', arrowright: 'right' }
    if (map[k]) {
      this.keys.add(map[k])
      this.target = null
      this.cam.follow = true
      return true
    }
    if (k === ' ') {
      this.tendHere()
      return true
    }
    if (k === 'e' || k === 'enter') {
      if (this.focus) this.onInteract(this.focus)
      return true
    }
    return false
  }

  keyUp(e: KeyboardEvent) {
    const k = e.key.toLowerCase()
    const map: Record<string, string> = { w: 'up', arrowup: 'up', s: 'down', arrowdown: 'down', a: 'left', arrowleft: 'left', d: 'right', arrowright: 'right' }
    if (map[k]) this.keys.delete(map[k])
  }

  clearKeys() {
    this.keys.clear()
  }

  /** The on-screen joystick, in screen terms: x right, y down, length 0 to 1. */
  private stick: { x: number; y: number } | null = null

  setStick(v: { x: number; y: number } | null) {
    this.stick = v && Math.hypot(v.x, v.y) > 0.15 ? v : null
    if (this.stick) {
      this.target = null
      this.cam.follow = true
    }
  }

  pointerDown(cx: number, cy: number) {
    this.drag = { sx: cx, sy: cy, cx: this.cam.x, cy: this.cam.y, moved: false }
  }

  pointerMove(cx: number, cy: number) {
    const w = this.toWorld(cx, cy)
    this.hover = worldToPlot(w.x, w.y)
    this.canvas.style.cursor = this.hover || this.landmarkAt(w.x, w.y) ? 'pointer' : 'default'
    if (!this.drag) return
    const dx = cx - this.drag.sx
    const dy = cy - this.drag.sy
    if (!this.drag.moved && Math.hypot(dx, dy) < 6) return
    this.drag.moved = true
    this.cam.follow = false
    this.cam.x = this.drag.cx - dx / this.cam.zoom
    this.cam.y = this.drag.cy - dy / this.cam.zoom
  }

  pointerUp(cx: number, cy: number) {
    const d = this.drag
    this.drag = null
    if (d && d.moved) return
    const w = this.toWorld(cx, cy)
    const plot = worldToPlot(w.x, w.y)
    this.cam.follow = true
    if (plot) {
      const { wx, wy } = plotToWorld(plot.x, plot.y)
      this.walkTo(wx + 0.5, wy + 0.92, { kind: 'plot', x: plot.x, y: plot.y })
      return
    }
    const lm = this.landmarkAt(w.x, w.y)
    if (lm && lm.door) {
      this.walkTo(lm.door.x, lm.door.y, { kind: lm.kind as Landmark })
      return
    }
    if (walkable(w.x, w.y)) this.walkTo(w.x, w.y, null)
  }

  wheel(deltaY: number, cx: number, cy: number) {
    const before = this.toWorldScreen(cx, cy)
    const z = Math.min(2.4, Math.max(0.55, this.cam.zoom * Math.exp(-deltaY * 0.0012)))
    this.cam.zoom = z
    const after = this.toWorldScreen(cx, cy)
    this.cam.x += before.x - after.x
    this.cam.y += before.y - after.y
    this.cam.follow = false
  }

  zoomBy(f: number) {
    this.cam.zoom = Math.min(2.4, Math.max(0.55, this.cam.zoom * f))
  }

  recenter() {
    this.cam.follow = true
  }

  walkTo(x: number, y: number, then: Focus) {
    this.route = findPath(this.player.x, this.player.y, x, y)
    this.target = this.route.shift() ?? null
    this.pendingInteract = then
  }

  /** Walk to a plot and open it (used by panels and the guide). */
  goToPlot(x: number, y: number) {
    const { wx, wy } = plotToWorld(x, y)
    this.cam.follow = true
    this.walkTo(wx + 0.5, wy + 0.92, { kind: 'plot', x, y })
  }

  goToLandmark(kind: Landmark) {
    const b = kind === 'tavern' ? TAVERN : kind === 'board' ? BOARD : POOL
    if (b.door) {
      this.cam.follow = true
      this.walkTo(b.door.x, b.door.y, { kind })
    }
  }

  private landmarkAt(wx: number, wy: number) {
    for (const b of [TAVERN, BOARD, POOL]) {
      if (wx >= b.x - 0.3 && wx <= b.x + b.w + 0.3 && wy >= b.y - 0.3 && wy <= b.y + b.d + 0.6) return b
    }
    return null
  }

  tendHere() {
    const f = this.focus
    if (f && f.kind === 'plot') {
      const p = this.plotAt(f.x, f.y)
      if (p && this.me && p.owner === this.me) {
        this.player.tendUntil = this.t + 0.55
        const { wx, wy } = plotToWorld(f.x, f.y)
        this.splash(wx + 0.5, wy + 0.5, '#7fc8ff', 14)
        this.onTend(f.x, f.y)
        return
      }
      this.onInteract(f)
    }
  }

  // ---------- effects ----------

  splash(x: number, y: number, color: string, n: number) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2
      const sp = 0.6 + Math.random() * 0.8
      this.particles.push({ x, y, z: 0.3, vx: Math.cos(a) * sp * 0.5, vy: Math.sin(a) * sp * 0.5, vz: 1.2 + Math.random(), life: 0, max: 0.6 + Math.random() * 0.4, color, size: 3 })
    }
  }

  /** Mark a lot as waiting for a block: a pulsing amber ring, and for a claim a ghost of the lot to come. */
  markPending(id: number, x: number, y: number, world: number, claim: boolean) {
    if (!this.pendingLots.has(id)) this.pendingLots.set(id, { x, y, world, claim, since: this.t })
  }

  /** The block answered: the ring turns moss (or red) and fades. */
  settlePending(id: number, ok: boolean) {
    const p = this.pendingLots.get(id)
    if (p) {
      p.doneAt = this.t
      p.ok = ok
    }
  }

  confirmBurst(px: number, py: number, ok: boolean) {
    const { wx, wy } = plotToWorld(px, py)
    this.splash(wx + 0.5, wy + 0.5, ok ? '#ffd45c' : '#ff6b5e', ok ? 18 : 10)
  }

  /** Where a plot appears on screen, in canvas CSS pixels (for flying chips). */
  plotToClient(x: number, y: number): { x: number; y: number } {
    const { wx, wy } = plotToWorld(x, y)
    const p = project(wx + 0.5, wy + 0.5, 0.4)
    return this.toClient(p.x, p.y)
  }

  // ---------- simulation ----------

  /** Reads the clock every few seconds and moves the season's weather. */
  private updateSky(dt: number) {
    if (this.t - this.ambAt > 5 || this.ambAt === 0) {
      this.ambAt = this.t || 0.001
      const before = this.amb.season
      this.amb = ambienceAt(new Date())
      const want = reducedMotion() ? 0 : flakeCount(this.amb)
      if (before !== this.amb.season || Math.abs(this.flakes.length - want) > 4) this.flakes = makeFlakes(this.amb.season, want)
    }
    stepFlakes(this.flakes, this.amb.season, dt, this.t)
  }

  /** Time of day and season, for the HUD. */
  ambience(): Ambience {
    return this.amb
  }

  private update(dt: number) {
    let mx = 0
    let my = 0
    for (const k of this.keys) {
      mx += DIRS[k][0]
      my += DIRS[k][1]
    }
    // the joystick pushes in screen directions: right is world (1,-1), down is (1,1)
    let pace = 1
    if (this.stick && !mx && !my) {
      mx = this.stick.x + this.stick.y
      my = -this.stick.x + this.stick.y
      pace = Math.min(1, 0.35 + Math.hypot(this.stick.x, this.stick.y) * 0.75)
    }
    if (mx || my) {
      this.pendingInteract = null
      this.target = null
      this.route = []
    } else if (this.target) {
      const dx = this.target.x - this.player.x
      const dy = this.target.y - this.player.y
      const dist = Math.hypot(dx, dy)
      if (dist < 0.08 && this.route.length) {
        this.target = this.route.shift()!
      } else if (dist < 0.08) {
        this.target = null
        if (this.pendingInteract) {
          const f = this.pendingInteract
          this.pendingInteract = null
          this.focus = f
          this.onFocus(f)
          this.onInteract(f)
        }
      } else {
        mx = dx / dist
        my = dy / dist
      }
    }
    const len = Math.hypot(mx, my)
    this.player.walking = len > 0
    if (len > 0) {
      const vx = (mx / len) * SPEED * pace * dt
      const vy = (my / len) * SPEED * pace * dt
      const p = this.player
      let moved = false
      if (walkable(p.x + vx, p.y + vy)) {
        p.x += vx
        p.y += vy
        moved = true
      } else if (walkable(p.x + vx, p.y)) {
        p.x += vx
        moved = true
      } else if (walkable(p.x, p.y + vy)) {
        p.y += vy
        moved = true
      }
      if (!moved && this.target) {
        this.target = null
        this.route = []
      }
      // face the dominant world axis
      if (Math.abs(vx) > Math.abs(vy)) p.facing = vx > 0 ? 'px' : 'nx'
      else p.facing = vy > 0 ? 'py' : 'ny'
    }

    // what the player stands on or next to
    const plot = worldToPlot(this.player.x, this.player.y)
    let f: Focus = null
    if (plot) f = { kind: 'plot', x: plot.x, y: plot.y }
    else {
      const lm = nearLandmark(this.player.x, this.player.y)
      if (lm) f = { kind: lm.kind as Landmark }
    }
    if (JSON.stringify(f) !== JSON.stringify(this.focus)) {
      this.focus = f
      this.onFocus(f)
    }

    if (this.cam.follow) {
      const c = project(this.player.x, this.player.y, 0.5)
      const k = reducedMotion() ? 1 : 1 - Math.exp(-dt * 6)
      this.cam.x += (c.x - this.cam.x) * k
      this.cam.y += (c.y - this.cam.y) * k
    }

    for (const pt of this.particles) {
      pt.life += dt
      pt.x += pt.vx * dt
      pt.y += pt.vy * dt
      pt.z += pt.vz * dt
      pt.vz -= 4.5 * dt
      if (pt.z < 0.05) {
        pt.z = 0.05
        pt.vz = 0
      }
    }
    this.particles = this.particles.filter((p) => p.life < p.max)
  }

  // ---------- rendering ----------

  private buildGround(): HTMLCanvasElement {
    const minX = -H * (TW / 2) - 8
    const maxX = W * (TW / 2) + 8
    const depth = 2.2
    const c = document.createElement('canvas')
    c.width = Math.ceil(maxX - minX)
    c.height = Math.ceil(((W + H) * TH) / 2 + depth * 32 + 16)
    this.groundOrigin = { x: -minX, y: 8 }
    const g = c.getContext('2d')!
    g.translate(this.groundOrigin.x, this.groundOrigin.y)
    let seed = 99
    const r = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0
      return seed / 4294967296
    }
    // island sides first, so tiles sit on top
    for (let y = 0; y < H; y++) {
      box(g, W - 1, y, -depth, 1, 1, depth, C.dirt, { noTop: true, left: 0.8, right: 0.62 })
      box(g, W - 1, y, -0.35, 1, 1, 0.35, C.grassLo, { noTop: true })
    }
    for (let x = 0; x < W; x++) {
      box(g, x, H - 1, -depth, 1, 1, depth, C.dirt, { noTop: true, left: 0.8, right: 0.62 })
      box(g, x, H - 1, -0.35, 1, 1, 0.35, C.grassLo, { noTop: true })
    }
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const t = tiles[y][x]
        const base = t === 'path' ? C.path : t === 'plaza' ? C.plaza : t === 'plot' ? C.grassHi : C.grass
        top(g, x, y, 0, 1, 1, base)
        // pixel texture: small speckles for grass, stones for cobbles
        const n = t === 'path' || t === 'plaza' ? 6 : 7
        for (let i = 0; i < n; i++) {
          const sx = r() * 0.8 + 0.05
          const sy = r() * 0.8 + 0.05
          const s = t === 'path' || t === 'plaza' ? 0.16 + r() * 0.12 : 0.06 + r() * 0.06
          let col: string
          if (t === 'path') col = r() < 0.5 ? C.pathHi : C.pathLo
          else if (t === 'plaza') col = r() < 0.5 ? C.plazaHi : shade(C.plaza, 0.85)
          else col = r() < 0.6 ? shade(base, 1.12) : shade(base, 0.86)
          top(g, x + sx, y + sy, 0.001, s, s, col)
        }
        if (t === 'plot') {
          // corner pegs mark an empty lot; owned soil covers them
          for (const [px, py] of [
            [0.08, 0.08],
            [0.86, 0.08],
            [0.08, 0.86],
            [0.86, 0.86],
          ])
            box(g, x + px, y + py, 0, 0.06, 0.06, 0.1, '#c9b48a')
        }
      }
    return c
  }

  private dpr() {
    return Math.min(2, window.devicePixelRatio || 1)
  }

  resize(w: number, h: number) {
    const d = this.dpr()
    this.canvas.width = Math.round(w * d)
    this.canvas.height = Math.round(h * d)
    this.canvas.style.width = w + 'px'
    this.canvas.style.height = h + 'px'
  }

  private toWorldScreen(cx: number, cy: number) {
    const w = this.canvas.clientWidth
    const h = this.canvas.clientHeight
    return { x: (cx - w / 2) / this.cam.zoom + this.cam.x, y: (cy - h / 2) / this.cam.zoom + this.cam.y }
  }

  private toWorld(cx: number, cy: number) {
    const s = this.toWorldScreen(cx, cy)
    return unproject(s.x, s.y)
  }

  private toClient(sx: number, sy: number) {
    const w = this.canvas.clientWidth
    const h = this.canvas.clientHeight
    return { x: (sx - this.cam.x) * this.cam.zoom + w / 2, y: (sy - this.cam.y) * this.cam.zoom + h / 2 }
  }

  /** A spot on one of the owner's lots, away from the plot's edge. */
  private lotSpot(lots: Plot[], v: Villager): { x: number; y: number } {
    v.seed = (v.seed * 1103515245 + 12345) >>> 0
    const p = lots[v.seed % lots.length]
    const { wx, wy } = plotToWorld(p.x, p.y)
    const r = (v.seed >>> 8) & 0xff
    return { x: wx + 0.28 + (r & 15) / 15 * 0.44, y: wy + 0.28 + (r >> 4) / 15 * 0.44 }
  }

  /** Keep one gnome per other holder (recent tenders first), each pottering between its own lots. */
  private strollVillagers(dt: number) {
    const b = this.board
    if (!b) {
      this.villagers.clear()
      return
    }
    const lotsOf = new Map<string, Plot[]>()
    const order = [...b.plots].sort((a, c) => c.lastTend - a.lastTend)
    for (const p of order) {
      if (p.owner === this.me) continue
      const l = lotsOf.get(p.owner)
      if (l) l.push(p)
      else if (lotsOf.size < MAX_VILLAGERS) lotsOf.set(p.owner, [p])
    }
    for (const k of [...this.villagers.keys()]) if (!lotsOf.has(k)) this.villagers.delete(k)
    const still = reducedMotion()
    for (const [owner, lots] of lotsOf) {
      let v = this.villagers.get(owner)
      const onOwnLot = (x: number, y: number) => {
        const q = worldToPlot(x, y)
        return !!q && lots.some((p) => p.x === q.x && p.y === q.y)
      }
      if (!v) {
        let seed = 0
        for (let i = 0; i < owner.length; i++) seed = (seed * 31 + owner.charCodeAt(i)) >>> 0
        v = { owner, x: 0, y: 0, route: [], restUntil: this.t + (seed % 40) / 10, facing: 'py', walking: false, seed }
        const s0 = this.lotSpot(lots, v)
        v.x = s0.x
        v.y = s0.y
        this.villagers.set(owner, v)
      }
      // the lot it stood on was sold or abandoned: hop back onto one it holds
      if (!v.route.length && !onOwnLot(v.x, v.y)) {
        const s0 = this.lotSpot(lots, v)
        v.x = s0.x
        v.y = s0.y
      }
      if (still) {
        v.walking = false
        v.route = []
        continue
      }
      if (!v.route.length) {
        v.walking = false
        if (this.t < v.restUntil) continue
        const to = this.lotSpot(lots, v)
        v.route = findPath(v.x, v.y, to.x, to.y)
      }
      const next = v.route[0]
      const dx = next.x - v.x
      const dy = next.y - v.y
      const dist = Math.hypot(dx, dy)
      const stepLen = STROLL * dt
      if (dist <= stepLen) {
        v.x = next.x
        v.y = next.y
        v.route.shift()
        if (!v.route.length) v.restUntil = this.t + 3 + ((v.seed >>> 4) % 70) / 10
      } else {
        v.x += (dx / dist) * stepLen
        v.y += (dy / dist) * stepLen
        v.walking = true
        v.facing = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'px' : 'nx') : dy > 0 ? 'py' : 'ny'
      }
    }
  }

  private render() {
    const ctx = this.ctx
    const d = this.dpr()
    const cw = this.canvas.width
    const ch = this.canvas.height

    // sky: night, dawn, day or dusk from the player's clock
    const amb = this.amb
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    const stops = skyStops(amb)
    const sky = ctx.createLinearGradient(0, 0, 0, ch)
    sky.addColorStop(0, stops[0])
    sky.addColorStop(0.6, stops[1])
    sky.addColorStop(1, stops[2])
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, cw, ch)
    const starry = 1 - amb.light
    for (const s of this.stars) {
      if (starry < 0.05) break
      const a = (0.35 + 0.35 * Math.sin(this.t * 1.3 + s.p)) * starry
      ctx.fillStyle = `rgba(230,225,255,${a})`
      ctx.fillRect(Math.round(s.x * cw), Math.round(s.y * ch), s.r * d, s.r * d)
    }

    const z = this.cam.zoom * d
    ctx.setTransform(z, 0, 0, z, cw / 2 - this.cam.x * z, ch / 2 - this.cam.y * z)
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(this.ground, -this.groundOrigin.x, -this.groundOrigin.y)

    const items: Drawable[] = []
    const b = this.board
    const height = b?.height ?? 0

    // hover highlight
    if (this.hover) {
      const { wx, wy } = plotToWorld(this.hover.x, this.hover.y)
      top(ctx, wx, wy, 0.002, 1, 1, 'rgba(255,212,92,0.16)')
    }

    // plots
    if (b) {
      for (const p of b.plots) {
        const { wx, wy } = plotToWorld(p.x, p.y)
        const hat = HATS[hatIndex(p.owner)]
        const stage = growthStage(p.tends)
        const wilted = isWilted(p, height, b.rules)
        const mine = p.owner === this.me
        const sh = sheaves(p.tends)
        items.push({ depth: wx + wy + 0.5, draw: (ctx) => drawOwnedPlot(ctx, wx, wy, hat, stage, wilted, mine, this.t, sh) })
      }
    }

    // lots waiting for a block
    for (const [id, pl] of this.pendingLots) {
      const age = pl.doneAt === undefined ? 0 : this.t - pl.doneAt
      // keep a confirmed claim's ghost until the board shows the lot as ours, so it never blinks out
      const landed = !!b?.plots.some((q) => q.x === pl.x && q.y === pl.y && q.owner === this.me)
      if (age > 1.4 && (!pl.ok || !pl.claim || landed || age > 8)) {
        this.pendingLots.delete(id)
        continue
      }
      if (pl.world !== this.world) continue
      const { wx, wy } = plotToWorld(pl.x, pl.y)
      items.push({ depth: wx + wy + 0.55, draw: (ctx) => this.drawPending(ctx, wx, wy, pl, landed) })
    }

    // villagers: other holders stroll between their own lots, a tiny address above each
    for (const v of this.villagers.values()) {
      const hat = HATS[hatIndex(v.owner)]
      const phase = v.seed % 10
      items.push({
        depth: v.x + v.y + 0.3,
        draw: (ctx) => {
          drawGnome(ctx, v.x, v.y, { hat, t: this.t + phase, walking: v.walking, facing: v.facing, scale: 0.9, dim: true, coat: '#4a3a5a' })
          const top = project(v.x, v.y, 1.05)
          ctx.font = '600 6px "Nunito Sans Variable", system-ui, sans-serif'
          ctx.textAlign = 'center'
          ctx.textBaseline = 'bottom'
          ctx.fillStyle = 'rgba(10,12,28,0.55)'
          ctx.fillText(shortAddr(v.owner), top.x + 0.5, top.y + 0.5)
          ctx.fillStyle = 'rgba(236,226,206,0.62)'
          ctx.fillText(shortAddr(v.owner), top.x, top.y)
          ctx.textAlign = 'start'
          ctx.textBaseline = 'alphabetic'
        },
      })
    }

    // buildings
    for (const bd of buildings) {
      if (bd.kind === 'tree') items.push({ depth: bd.x + bd.y + 1, draw: (ctx) => drawTree(ctx, bd.x, bd.y, bd.seed ?? 1) })
      else if (bd.kind === 'lantern') items.push({ depth: bd.x + bd.y + 0.1, draw: (ctx) => drawLantern(ctx, bd.x, bd.y) })
      else if (bd.kind === 'tavern') {
        items.push({ depth: bd.x + bd.w + bd.y + bd.d - 0.5, draw: (ctx) => drawTavern(ctx, bd.x, bd.y, bd.w, bd.d, this.t) })
      }
      else if (bd.kind === 'board') items.push({ depth: bd.x + bd.y + 1.6, draw: (ctx) => drawBoard(ctx, bd.x, bd.y) })
      else if (bd.kind === 'pool') {
        const level = b ? Math.min(1.6, Math.log10(1 + (b.totalTax + b.totalFees) / 1e6) * 0.55) : 0
        items.push({ depth: bd.x + bd.w + bd.y + bd.d - 0.4, draw: (ctx) => drawPool(ctx, bd.x, bd.y, level, this.t) })
      }
    }

    // the player
    const me = this.me ? HATS[hatIndex(this.me)] : C.amber
    const tending = this.t < this.player.tendUntil
    const playerItem: Drawable = {
      depth: this.player.x + this.player.y + 0.3,
      draw: (ctx) =>
        drawGnome(ctx, this.player.x, this.player.y, {
          hat: me,
          t: this.t,
          walking: this.player.walking,
          facing: this.player.facing,
          tend: tending ? 1 - (this.player.tendUntil - this.t) / 0.55 : undefined,
          coat: '#2f5a8a',
        }),
    }
    items.push(playerItem)

    // a warm ring on the ground marks where you stand, under everything else
    const ring = project(this.player.x, this.player.y, 0.01)
    ctx.save()
    ctx.translate(ring.x, ring.y)
    ctx.scale(1, 0.5)
    const halo = ctx.createRadialGradient(0, 0, 4, 0, 0, 30)
    halo.addColorStop(0, 'rgba(255,181,71,0.55)')
    halo.addColorStop(1, 'rgba(255,181,71,0)')
    ctx.fillStyle = halo
    ctx.beginPath()
    ctx.arc(0, 0, 30, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = 'rgba(255,212,92,0.85)'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(0, 0, 17, 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()

    items.sort((a, c) => a.depth - c.depth)
    const after: Drawable[] = []
    let passed = false
    for (const it of items) {
      it.draw(ctx)
      if (passed) after.push(it)
      if (it === playerItem) passed = true
    }

    // see-through pass: your lots stay outlined, and wherever something in
    // front covers your gnome, only the covered part shows as a lit silhouette
    if (this.me && b) {
      for (const p of b.plots) if (p.owner === this.me) this.outlinePlot(ctx, p.x, p.y, 'rgba(255,181,71,0.55)', 1.5)
    }
    if (after.length) this.silhouette(ctx, playerItem, after)

    // particles
    for (const pt of this.particles) {
      const p = project(pt.x, pt.y, pt.z)
      ctx.globalAlpha = 1 - pt.life / pt.max
      ctx.fillStyle = pt.color
      ctx.fillRect(Math.round(p.x - pt.size / 2), Math.round(p.y - pt.size / 2), pt.size, pt.size)
    }
    ctx.globalAlpha = 1

    // the time of day's shade and the season's wash, then lamplight on top
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.fillStyle = skyShade(amb)
    ctx.fillRect(0, 0, cw, ch)
    const wash = seasonWash(amb.season)
    if (wash) {
      ctx.fillStyle = wash
      ctx.fillRect(0, 0, cw, ch)
    }
    ctx.restore()
    ctx.globalCompositeOperation = 'lighter'
    ctx.globalAlpha = 0.15 + 0.85 * (1 - amb.light)
    for (const bd of buildings) if (bd.kind === 'lantern') lanternGlow(ctx, bd.x, bd.y, this.t, bd.x * 3 + bd.y)
    tavernLights(ctx, TAVERN.x, TAVERN.y, TAVERN.w, TAVERN.d, this.t)
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'

    // the season's weather: snow, blossom, fireflies or falling leaves
    if (this.flakes.length) {
      ctx.save()
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      const glow = amb.season === 'summer'
      if (glow) ctx.globalCompositeOperation = 'lighter'
      for (const f of this.flakes) {
        ctx.globalAlpha = glow ? 0.45 + 0.45 * Math.sin(this.t * 3 + f.p) : 0.85
        ctx.fillStyle = f.c
        const s = f.r * d
        ctx.fillRect(Math.round(f.x * cw), Math.round(f.y * ch), s, s)
      }
      ctx.restore()
    }

    // focus ring under the player's lot
    if (this.focus && this.focus.kind === 'plot') {
      const pulse = reducedMotion() ? 0.7 : 0.55 + Math.sin(this.t * 4) * 0.2
      this.outlinePlot(ctx, this.focus.x, this.focus.y, `rgba(255,212,92,${pulse})`, 2)
    }
  }

  private sil?: { a: HTMLCanvasElement; b: HTMLCanvasElement }
  /** Draw the covered part of the player's gnome as a solid amber shape. */
  private drawPending(ctx: CanvasRenderingContext2D, wx: number, wy: number, pl: PendingLot, landed: boolean) {
    const still = reducedMotion()
    const waiting = pl.doneAt === undefined
    const age = waiting ? 0 : this.t - pl.doneAt!
    const fade = waiting ? 1 : Math.max(0, 1 - Math.max(0, age - 0.6) / 0.8)
    // the lot to come, half there, bobbing gently while the block is out
    if (pl.claim && !landed && pl.ok !== false && this.me) {
      ctx.save()
      ctx.globalAlpha = waiting ? 0.42 + (still ? 0 : Math.sin((this.t - pl.since) * 4) * 0.12) : 0.75
      drawOwnedPlot(ctx, wx, wy, HATS[hatIndex(this.me)], 0, false, false, this.t)
      ctx.restore()
    }
    // the ring: amber while waiting, moss once confirmed, red if it failed
    const color = waiting ? '255,181,71' : pl.ok ? '127,211,106' : '255,107,94'
    const pulse = waiting && !still ? 0.5 + 0.5 * Math.sin((this.t - pl.since) * 5) : 1
    const grow = waiting ? 0 : Math.min(1, age / 0.5) * 0.08
    const a = project(wx - grow, wy - grow, 0.08)
    const b2 = project(wx + 1 + grow, wy - grow, 0.08)
    const c = project(wx + 1 + grow, wy + 1 + grow, 0.08)
    const d = project(wx - grow, wy + 1 + grow, 0.08)
    ctx.strokeStyle = `rgba(${color},${(0.45 + 0.55 * pulse) * fade})`
    ctx.lineWidth = 2.5
    ctx.beginPath()
    ctx.moveTo(a.x, a.y)
    ctx.lineTo(b2.x, b2.y)
    ctx.lineTo(c.x, c.y)
    ctx.lineTo(d.x, d.y)
    ctx.closePath()
    ctx.stroke()
    if (waiting) {
      // three amber blocks circle above the lot: the move is out, waiting for its block
      const spin = still ? 0 : (this.t - pl.since) * 2.4
      for (let i = 0; i < 3; i++) {
        const ang = spin + (i * Math.PI * 2) / 3
        const bx = wx + 0.5 + Math.cos(ang) * 0.26 - 0.05
        const by = wy + 0.5 + Math.sin(ang) * 0.26 - 0.05
        box(ctx, bx, by, 1.15 + (still ? 0 : Math.sin(spin * 2 + i) * 0.04), 0.1, 0.1, 0.1, C.amber, { top: 1.1 })
      }
    } else if (pl.ok && age < 1.2) {
      // a moss tick rises from the lot
      const p = project(wx + 0.5, wy + 0.5, 1.1 + age * 0.4)
      ctx.save()
      ctx.globalAlpha = fade
      ctx.strokeStyle = '#7fd36a'
      ctx.lineWidth = 4
      ctx.lineCap = 'square'
      ctx.beginPath()
      ctx.moveTo(p.x - 8, p.y)
      ctx.lineTo(p.x - 2, p.y + 6)
      ctx.lineTo(p.x + 9, p.y - 6)
      ctx.stroke()
      ctx.restore()
    }
  }

  private silhouette(ctx: CanvasRenderingContext2D, player: Drawable, cover: Drawable[]) {
    const w = ctx.canvas.width
    const h = ctx.canvas.height
    if (!this.sil) this.sil = { a: document.createElement('canvas'), b: document.createElement('canvas') }
    const { a, b } = this.sil
    for (const c of [a, b]) if (c.width !== w || c.height !== h) { c.width = w; c.height = h }
    const m = ctx.getTransform()
    const ga = a.getContext('2d')!
    const gb = b.getContext('2d')!
    // a: the gnome as a flat amber shape
    ga.setTransform(1, 0, 0, 1, 0, 0)
    ga.clearRect(0, 0, w, h)
    ga.setTransform(m)
    player.draw(ga)
    ga.setTransform(1, 0, 0, 1, 0, 0)
    ga.globalCompositeOperation = 'source-in'
    ga.fillStyle = 'rgba(255,190,90,0.85)'
    ga.fillRect(0, 0, w, h)
    ga.globalCompositeOperation = 'source-over'
    // b: everything drawn in front of the gnome
    gb.setTransform(1, 0, 0, 1, 0, 0)
    gb.clearRect(0, 0, w, h)
    gb.setTransform(m)
    for (const it of cover) it.draw(gb)
    gb.setTransform(1, 0, 0, 1, 0, 0)
    // keep only the covered part of the gnome
    ga.globalCompositeOperation = 'destination-in'
    ga.drawImage(b, 0, 0)
    ga.globalCompositeOperation = 'source-over'
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.drawImage(a, 0, 0)
    ctx.restore()
  }

  private outlinePlot(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, width: number) {
    const { wx, wy } = plotToWorld(x, y)
    const a = project(wx, wy, 0.01)
    const bb = project(wx + 1, wy, 0.01)
    const c = project(wx + 1, wy + 1, 0.01)
    const dd = project(wx, wy + 1, 0.01)
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.beginPath()
    ctx.moveTo(a.x, a.y)
    ctx.lineTo(bb.x, bb.y)
    ctx.lineTo(c.x, c.y)
    ctx.lineTo(dd.x, dd.y)
    ctx.closePath()
    ctx.stroke()
  }

  /** Walk to the nearest empty lot and open it. */
  goToNearestEmpty() {
    const b = this.board
    if (!b) return
    let best: { x: number; y: number; d: number } | null = null
    for (let y = 0; y < 12; y++)
      for (let x = 0; x < 12; x++) {
        if (b.plots.some((p) => p.x === x && p.y === y)) continue
        const { wx, wy } = plotToWorld(x, y)
        const d = Math.hypot(wx + 0.5 - this.player.x, wy + 0.5 - this.player.y)
        if (!best || d < best.d) best = { x, y, d }
      }
    if (best) this.goToPlot(best.x, best.y)
  }
}
