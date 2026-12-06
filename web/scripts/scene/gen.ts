// Generates deeds/scene.gno: the game's own voxel sprites, recorded as SVG.
// Run from web/: npx tsx scripts/scene/gen.ts ../deeds/scene.gno
import { writeFileSync } from 'node:fs'
import { project, box, top, shade } from '../../src/game/voxel'
import { C, drawTree, drawLantern, lanternGlow, drawTavern, tavernLights, drawBoard, drawPool, drawOwnedPlot, drawCrop } from '../../src/game/sprites'
import { W, H, PLOTS, tiles, buildings, TAVERN, POOL, plotToWorld } from '../../src/game/world'

const HATS = ['#d6453d', '#5fa83a', '#3d6fd6', '#8a4fd6', '#2fb3a6']

const n = (v: number) => {
  const r = Math.round(v)
  return (Object.is(r, -0) ? 0 : r).toString()
}

// ---- a canvas that records SVG ----
const grads = new Map<string, string>() // key -> id
let gradDefs = ''
function gradId(color: string, alpha: number) {
  const key = color + alpha.toFixed(2)
  let id = grads.get(key)
  if (!id) {
    id = 'g' + grads.size
    grads.set(key, id)
    gradDefs += `<radialGradient id='${id}'><stop offset='0' stop-color='${color}' stop-opacity='${alpha.toFixed(2)}'/><stop offset='1' stop-color='${color}' stop-opacity='0'/></radialGradient>`
  }
  return id
}

class Rec {
  out = ''
  fillStyle: any = '#000'
  strokeStyle = '#000'
  lineWidth = 1
  font = ''
  textAlign = ''
  textBaseline = ''
  globalCompositeOperation = ''
  private pts: string[] = []
  private runFill = ''
  private runD = ''
  beginPath() { this.pts = [] }
  moveTo(x: number, y: number) { this.pts = [n(x) + ',' + n(y)] }
  lineTo(x: number, y: number) { this.pts.push(n(x) + ',' + n(y)) }
  closePath() {}
  flush() {
    if (this.runD) this.out += `<path fill='${this.runFill}' d='${this.runD}'/>`
    this.runD = ''
    this.runFill = ''
  }
  fill() {
    const f = String(this.fillStyle)
    // skip degenerate shapes that rounding collapsed
    if (new Set(this.pts).size < 3) return
    if (f !== this.runFill) { this.flush(); this.runFill = f }
    this.runD += 'M' + this.pts.join(',') + 'Z'
  }
  stroke() {
    this.flush()
    this.out += `<path fill='none' stroke='${this.strokeStyle}' stroke-width='${this.lineWidth}' d='M${this.pts.join(' ')}Z'/>`
  }
  createRadialGradient(x: number, y: number, _r0: number, _x1: number, _y1: number, r: number) {
    const g: any = { x, y, r, stops: [] as string[] }
    g.addColorStop = (_o: number, c: string) => g.stops.push(c)
    return g
  }
  fillRect(x: number, y: number, w: number, h: number) {
    this.flush()
    const f = this.fillStyle
    if (typeof f === 'object' && f.stops) {
      const c0: string = f.stops[0]
      const color = c0.slice(0, 7)
      const alpha = parseInt(c0.slice(7, 9), 16) / 255
      this.out += `<circle cx='${n(f.x)}' cy='${n(f.y)}' r='${n(f.r)}' fill='url(#${gradId(color, alpha)})'/>`
      return
    }
    this.out += `<rect x='${n(x)}' y='${n(y)}' width='${n(w)}' height='${n(h)}' fill='${f}'/>`
  }
  save() {}
  restore() {}
  setTransform() {}
  getTransform() { return { multiply: () => ({}) } }
  fillText() {}
  take() { this.flush(); const s = this.out; this.out = ''; return s }
}
const ctx = new Rec() as unknown as CanvasRenderingContext2D & Rec
;(globalThis as any).DOMMatrix = class {}

// ---- ground ----
const depth = 2.2
box(ctx, 0, 0, -depth, W, H, depth, C.dirt, { noTop: true, left: 0.8, right: 0.62 })
box(ctx, 0, 0, -0.35, W, H, 0.35, C.grassLo, { noTop: true })
top(ctx, 0, 0, 0, W, H, C.grass)
top(ctx, 1, 1, 0, 16, 16, C.path)
top(ctx, 2, 17, 0, 14, 7, C.plaza)
let ground = ctx.take()
ground += `<rect x='-2000' y='-2000' width='4000' height='4000' fill='url(#tg)' clip-path='url(#cg)'/>`
ground += `<rect x='-2000' y='-2000' width='4000' height='4000' fill='url(#tp)' clip-path='url(#cp)'/>`
ground += `<rect x='-2000' y='-2000' width='4000' height='4000' fill='url(#tz)' clip-path='url(#cz)'/>`

// texture patterns: 4x4 tiles of speckles, in world units, mapped into iso
let seed = 99
const r = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0
  return seed / 4294967296
}
function pattern(id: string, base: string, stones: boolean) {
  const T = stones ? 2 : 3
  let s = `<pattern id='${id}' patternUnits='userSpaceOnUse' width='${T}' height='${T}' patternTransform='matrix(32,16,-32,16,0,0)'>`
  const byCol = new Map<string, string>()
  for (let ty = 0; ty < T; ty++)
    for (let tx = 0; tx < T; tx++)
      for (let i = 0; i < (stones ? 6 : 7); i++) {
        const sx = r() * 0.8 + 0.05
        const sy = r() * 0.8 + 0.05
        const sz = stones ? 0.16 + r() * 0.12 : 0.06 + r() * 0.06
        let col: string
        if (id === 'tp') col = r() < 0.5 ? C.pathHi : C.pathLo
        else if (id === 'tz') col = r() < 0.5 ? C.plazaHi : shade(C.plaza, 0.85)
        else col = r() < 0.6 ? shade(base, 1.12) : shade(base, 0.86)
        const f = (v: number) => v.toFixed(2).replace(/^0\./, '.').replace(/0$/, '')
        byCol.set(col, (byCol.get(col) ?? '') + `M${f(tx + sx)} ${f(ty + sy)}h${f(sz)}v${f(sz)}h-${f(sz)}z`)
      }
  for (const [col, d] of byCol) s += `<path fill='${col}' d='${d}'/>`
  return s + '</pattern>'
}
const clip = (id: string, x: number, y: number, w: number, h: number) => {
  const a = project(x, y), b = project(x + w, y), c = project(x + w, y + h), d = project(x, y + h)
  return `<clipPath id='${id}'><polygon points='${[a, b, c, d].map((p) => n(p.x) + ',' + n(p.y)).join(' ')}'/></clipPath>`
}

// an empty lot: lighter grass, speckles and four pegs
top(ctx, 0, 0, 0, 1, 1, C.grassHi)
for (let i = 0; i < 7; i++) {
  const sx = r() * 0.8 + 0.05, sy = r() * 0.8 + 0.05, s = 0.06 + r() * 0.06
  top(ctx, sx, sy, 0.001, s, s, r() < 0.6 ? shade(C.grassHi, 1.12) : shade(C.grassHi, 0.86))
}
for (const [px, py] of [[0.08, 0.08], [0.86, 0.08], [0.08, 0.86], [0.86, 0.86]]) box(ctx, px, py, 0, 0.06, 0.06, 0.1, '#c9b48a')
const lotDef = `<g id='l'>${ctx.take()}</g>`
for (let y = 0; y < PLOTS; y++)
  for (let x = 0; x < PLOTS; x++) {
    const { wx, wy } = plotToWorld(x, y)
    const p = project(wx, wy)
    ground += `<use href='#l' x='${n(p.x)}' y='${n(p.y)}'/>`
  }

// ---- owned-lot pieces, drawn at world (0,0) ----
let defs = lotDef
for (let i = 0; i < HATS.length; i++) {
  drawOwnedPlot(ctx, 0, 0, HATS[i], 0, false, false, 0)
  defs += `<g id='s${i}'>${ctx.take()}</g>`
}
for (let s = 1; s <= 4; s++)
  for (const w of [0, 1]) {
    drawCrop(ctx, 0, 0, s, w === 1, 0)
    defs += `<g id='c${s}${w}'>${ctx.take()}</g>`
  }
// focus ring for a single lot's page
{
  const a = project(-0.04, -0.04, 0.08), b = project(1.04, -0.04, 0.08), c = project(1.04, 1.04, 0.08), d = project(-0.04, 1.04, 0.08)
  defs += `<polygon id='f' fill='none' stroke='#ffb547' stroke-width='3' points='${[a, b, c, d].map((p) => n(p.x) + ',' + n(p.y)).join(' ')}'/>`
}
// pool: the basin once, then gold blocks as two shared symbols (see drawPool)
const LEVELS = [0, 0.3, 0.6, 0.9, 1.2, 1.6]
box(ctx, 0.05, 0.05, 0, 1.9, 1.9, 0.22, C.stone)
top(ctx, 0.2, 0.2, 0.221, 1.6, 1.6, '#2b2f45')
defs += `<g id='pb'>${ctx.take()}</g>`
box(ctx, 0, 0, 0, 0.5, 0.5, 0.16, C.gold, { top: 1.1 })
defs += `<g id='k0'>${ctx.take()}</g>`
box(ctx, 0, 0, 0, 0.5, 0.5, 0.16, C.goldHi, { top: 1.1 })
defs += `<g id='k1'>${ctx.take()}</g>`
const COLS = [[0.3, 0.3, 0.9], [1.0, 0.35, 0.6], [0.35, 1.05, 0.7], [1.05, 1.05, 1.0], [0.7, 0.7, 1.3]]
LEVELS.forEach((lv, i) => {
  let g = `<use href='#pb'/>`
  for (const [cx, cy, k] of COLS) {
    const h = Math.max(0.12, lv * k)
    const cnt = Math.max(1, Math.round(h / 0.16))
    for (let j = 0; j < cnt; j++) {
      const p = project(cx, cy, 0.22 + j * 0.16)
      g += `<use href='#k${j % 2}' x='${n(p.x)}' y='${n(p.y)}'/>`
    }
  }
  const gp = project(1, 1, 0.6 + lv)
  g += `<circle cx='${n(gp.x)}' cy='${n(gp.y)}' r='${n(70 + lv * 30)}' fill='url(#${gradId('#ffd45c', 0.15)})' style='mix-blend-mode:screen'/>`
  defs += `<g id='p${i}'>${g}</g>`
})

// ---- static items by depth ----
type Item = { depth: number; svg: string }
const items: Item[] = []
const syms = new Set<string>()
const place = (id: string, wx: number, wy: number) => {
  const p = project(wx, wy)
  return `<use href='#${id}' x='${n(p.x)}' y='${n(p.y)}'/>`
}
drawLantern(ctx, 0, 0)
defs += `<g id='n'>${ctx.take()}</g>`
for (const bd of buildings) {
  if (bd.kind === 'tree') {
    const sd = bd.seed ?? 1
    const id = 't' + (sd % 3 === 0 ? 'p' : 'r') + (sd % 7)
    if (!syms.has(id)) {
      syms.add(id)
      drawTree(ctx, 0, 0, sd)
      defs += `<g id='${id}'>${ctx.take()}</g>`
    }
    items.push({ depth: bd.x + bd.y + 1, svg: place(id, bd.x, bd.y) })
  }
  else if (bd.kind === 'lantern') items.push({ depth: bd.x + bd.y + 0.1, svg: place('n', bd.x, bd.y) })
  else if (bd.kind === 'tavern') { drawTavern(ctx, bd.x, bd.y, bd.w, bd.d, 0); items.push({ depth: bd.x + bd.w + bd.y + bd.d - 0.5, svg: ctx.take() }) }
  else if (bd.kind === 'board') { drawBoard(ctx, bd.x, bd.y); items.push({ depth: bd.x + bd.y + 1.6, svg: ctx.take() }) }
}
const poolDepth = POOL.x + POOL.w + POOL.y + POOL.d - 0.4
items.sort((a, b) => a.depth - b.depth)

// lights, drawn over everything
for (const bd of buildings) if (bd.kind === 'lantern') lanternGlow(ctx, bd.x, bd.y, 0, bd.x * 3 + bd.y)
tavernLights(ctx, TAVERN.x, TAVERN.y, TAVERN.w, TAVERN.d, 0)
const lights = `<g style='mix-blend-mode:screen'>${ctx.take()}</g>`

// owned lots have depth wx+wy+0.5 with wx+wy = k; band k holds static items
// with depth <= k+0.5 not already placed.
let maxK = 0
for (let y = 0; y < PLOTS; y++) for (let x = 0; x < PLOTS; x++) { const { wx, wy } = plotToWorld(x, y); maxK = Math.max(maxK, wx + wy) }
const bands: string[] = []
let i = 0
for (let k = 0; k <= maxK; k++) {
  let s = ''
  while (i < items.length && items[i].depth <= k + 0.5) s += items[i++].svg
  bands.push(s)
}
let tailA = '', tailB = ''
while (i < items.length && items[i].depth <= poolDepth) tailA += items[i++].svg
while (i < items.length) tailB += items[i++].svg
tailB += lights
const poolAt = project(POOL.x, POOL.y)

// ---- sky ----
const minX = project(0, H).x - 48, maxX = project(W, 0).x + 48
const minY = -120, maxY = project(W, H, -depth).y + 30
let stars = ''
let ss = 7
const sr = () => { ss = (ss * 1664525 + 1013904223) >>> 0; return ss / 4294967296 }
for (let k = 0; k < 70; k++) {
  const x = minX + sr() * (maxX - minX), y = minY + sr() * (maxY - minY) * 0.75
  const big = sr() < 0.15
  stars += `<rect x='${n(x)}' y='${n(y)}' width='${big ? 4 : 2}' height='${big ? 4 : 2}' fill='#e6e1ff' fill-opacity='${(0.25 + sr() * 0.45).toFixed(2)}'/>`
}

const head =
  `<defs>${pattern('tg', C.grass, false)}${pattern('tp', C.path, true)}${pattern('tz', C.plaza, true)}` +
  clip('cg', 0, 0, W, H) + clip('cp', 1, 1, 16, 16) + clip('cz', 2, 17, 14, 7) +
  `<linearGradient id='sky' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#0b0f22'/><stop offset='0.6' stop-color='#141a33'/><stop offset='1' stop-color='#1b2142'/></linearGradient>` +
  gradDefs + defs + `</defs>`

// ---- emit gno ----
// The data URI is percent-encoded, not base64: static parts are encoded here,
// so the chain only encodes the few bytes per owned lot.
const enc = (s: string) => s.replace(/%/g, '%25').replace(/</g, '%3C').replace(/>/g, '%3E').replace(/#/g, '%23').replace(/ /g, '%20').replace(/\(/g, '%28').replace(/\)/g, '%29').replace(/"/g, '%22')
const q = (s: string) => '"' + enc(s) + '"'
let gno = `package tavern

// Code generated by web/scripts/scene/gen.ts from the game's sprites. DO NOT EDIT.

// The scene's world bounds, in SVG units.
const (
	sceneMinX = ${Math.round(minX)}
	sceneMinY = ${minY}
	sceneW    = ${Math.round(maxX - minX)}
	sceneH    = ${Math.round(maxY - minY)}
)

// sceneSky is the sky and stars; sceneHead the shared definitions.
const sceneSky = ${q(`<rect x='${Math.round(minX)}' y='${minY}' width='${Math.round(maxX - minX)}' height='${Math.round(maxY - minY)}' fill='url(#sky)'/>` + stars)}

const sceneHead = ${q(head)}

const sceneGround = ${q(ground)}

// sceneBand(k) is the scenery drawn just before owned lots whose world x+y
// is k, so lots and scenery overlap in the right order. A switch keeps it in
// code rather than in stored realm state.
const sceneBandCount = ${bands.length}

func sceneBand(k int) string {
	switch k {
${bands.map((b, k) => (b ? `	case ${k}:\n		return ${q(b)}\n` : '')).join('')}	}
	return ""
}

const sceneTailA = ${q(tailA)}

const sceneTailB = ${q(tailB)}

// The pool is drawn at this offset.
const poolX, poolY = "${n(poolAt.x)}", "${n(poolAt.y)}"

// poolLevel is how many gold steps the pool shows for a tax+fee total (ugnot).
func poolLevel(total int64) int {
	switch {
	case total >= 811_000_000:
		return 5
	case total >= 150_000_000:
		return 4
	case total >= 42_300_000:
		return 3
	case total >= 11_300_000:
		return 2
	case total >= 2_500_000:
		return 1
	}
	return 0
}

// lotAt is where lot (x, y)'s pieces are placed, and its drawing band (world
// x+y). Lots sit in 3x3 blocks of 4x4 with a lane between blocks, from world
// (2, 2); a tile projects to a 64x32 diamond.
func lotAt(x, y int) (k, sx, sy int) {
	wx := 2 + x + x/4
	wy := 2 + y + y/4
	return wx + wy, (wx - wy) * 32, (wx + wy) * 16
}
`
writeFileSync(process.argv[2], gno)
console.log('bytes', gno.length, 'head', head.length, 'ground', ground.length, 'bands', bands.join('').length, 'tail', tailA.length + tailB.length)
