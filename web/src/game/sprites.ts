import { box, glow, mix, project, shade, top } from './voxel'

export const C = {
  night: '#141a33',
  deep: '#0b0f22',
  grass: '#3f7a3a',
  grassHi: '#4b8a42',
  grassLo: '#35693a',
  path: '#686873',
  pathHi: '#7c7c88',
  pathLo: '#54545f',
  plaza: '#77695d',
  plazaHi: '#8a7b6d',
  soil: '#6b4428',
  soilHi: '#7d5232',
  oak: '#8a5a34',
  oakDark: '#5c3b22',
  stone: '#7c7f8c',
  roof: '#7d2e2a',
  amber: '#ffb547',
  gold: '#e8b030',
  goldHi: '#ffd45c',
  leaf: '#2e6b35',
  leafHi: '#3b8443',
  skin: '#f0c49a',
  beard: '#f4f1ea',
  dirt: '#5a3d26',
  dirtDark: '#3e2a1a',
}

export type Facing = 'px' | 'py' | 'nx' | 'ny' // facing +x, +y, -x, -y

export type GnomeOpts = {
  hat: string
  coat?: string
  t: number // seconds, for animation
  walking?: boolean
  facing?: Facing
  /** 0..1 progress through a tend swing; undefined when idle. */
  tend?: number
  scale?: number
  dim?: boolean
}

/** A gnome made of stacked cubes: boots, coat, face, block beard, tall stepped hat. */
export function drawGnome(ctx: CanvasRenderingContext2D, x: number, y: number, o: GnomeOpts) {
  const s = o.scale ?? 1
  const f = o.facing ?? 'py'
  const step = o.walking ? Math.sin(o.t * 14) : 0
  const bob = o.walking ? Math.abs(step) * 0.035 : Math.sin(o.t * 2) * 0.008
  const coat = o.coat ?? '#3a4a7a'
  const tint = (c: string) => (o.dim ? mix(c, '#1a2040', 0.35) : c)
  const b = (dx: number, dy: number, z: number, sx: number, sy: number, sz: number, col: string) =>
    box(ctx, x + dx * s, y + dy * s, z * s, sx * s, sy * s, sz * s, tint(col))

  // shadow
  ctx.fillStyle = 'rgba(0,0,0,0.28)'
  const sp = project(x, y, 0)
  ctx.beginPath()
  ctx.ellipse(sp.x, sp.y, 13 * s, 6.5 * s, 0, 0, Math.PI * 2)
  ctx.fill()

  // boots: alternate when walking
  const l1 = step > 0 ? step * 0.06 : 0
  const l2 = step < 0 ? -step * 0.06 : 0
  b(-0.11, -0.03, l1, 0.09, 0.09, 0.12, '#3b2a20')
  b(0.03, -0.03, l2, 0.09, 0.09, 0.12, '#3b2a20')
  const z0 = 0.12 + bob
  // coat and belt
  b(-0.13, -0.11, z0, 0.26, 0.24, 0.24, coat)
  b(-0.135, -0.115, z0 + 0.06, 0.27, 0.25, 0.04, '#2a1e16')
  // arms; the tending arm swings forward
  const swing = o.tend !== undefined ? Math.sin(o.tend * Math.PI) : 0
  b(-0.2, -0.06, z0 + 0.06 + swing * 0.08, 0.07, 0.12, 0.16, coat)
  b(0.13, -0.06 + swing * 0.12, z0 + 0.06 + swing * 0.1, 0.07, 0.12, 0.16, coat)
  if (o.tend !== undefined) {
    // watering can
    b(0.15, 0.08 + swing * 0.14, z0 + 0.08 + swing * 0.12, 0.1, 0.12, 0.09, '#9aa3ad')
  }
  // head
  b(-0.1, -0.09, z0 + 0.24, 0.2, 0.19, 0.17, C.skin)
  // beard on the side the gnome faces, when that side is toward the viewer
  if (f === 'py') b(-0.11, 0.06, z0 + 0.12, 0.22, 0.07, 0.2, C.beard)
  if (f === 'px') b(0.06, -0.1, z0 + 0.12, 0.07, 0.21, 0.2, C.beard)
  if (f === 'py' || f === 'px') {
    // nose
    const nx = f === 'px' ? 0.1 : -0.02
    const ny = f === 'py' ? 0.1 : -0.02
    b(nx, ny, z0 + 0.3, 0.05, 0.05, 0.05, '#e39a7a')
  }
  // hat: three steps, the top one leaning back
  const hz = z0 + 0.41
  b(-0.14, -0.13, hz, 0.28, 0.27, 0.08, o.hat)
  b(-0.1, -0.1, hz + 0.08, 0.2, 0.19, 0.12, o.hat)
  b(-0.07, -0.08, hz + 0.2, 0.13, 0.13, 0.12, shade(o.hat, 1.08))
  b(-0.06, -0.09, hz + 0.32, 0.08, 0.08, 0.1, shade(o.hat, 1.15))
}

export function drawTree(ctx: CanvasRenderingContext2D, x: number, y: number, seed: number) {
  const tall = 0.9 + (seed % 7) * 0.08
  const pine = seed % 3 === 0
  box(ctx, x + 0.4, y + 0.4, 0, 0.2, 0.2, tall * 0.5, C.oakDark)
  if (pine) {
    box(ctx, x + 0.12, y + 0.12, tall * 0.4, 0.76, 0.76, 0.32, C.leaf)
    box(ctx, x + 0.22, y + 0.22, tall * 0.4 + 0.32, 0.56, 0.56, 0.3, C.leaf)
    box(ctx, x + 0.34, y + 0.34, tall * 0.4 + 0.62, 0.32, 0.32, 0.28, C.leafHi)
  } else {
    box(ctx, x + 0.1, y + 0.1, tall * 0.42, 0.8, 0.8, 0.55, C.leaf)
    box(ctx, x + 0.22, y + 0.2, tall * 0.42 + 0.55, 0.56, 0.58, 0.28, C.leafHi)
  }
}

export function drawLantern(ctx: CanvasRenderingContext2D, x: number, y: number) {
  box(ctx, x - 0.04, y - 0.04, 0, 0.08, 0.08, 0.95, '#2b2b33')
  box(ctx, x - 0.09, y - 0.09, 0.95, 0.18, 0.18, 0.16, C.amber, { top: 1.1, left: 1, right: 0.9 })
  box(ctx, x - 0.11, y - 0.11, 1.11, 0.22, 0.22, 0.05, '#2b2b33')
}

export function lanternGlow(ctx: CanvasRenderingContext2D, x: number, y: number, t: number, seed = 0) {
  const flicker = 0.9 + Math.sin(t * 7 + seed) * 0.05 + Math.sin(t * 13 + seed * 2) * 0.04
  glow(ctx, project(x, y, 1.03), 120, '#ffb547', 0.28 * flicker)
  glow(ctx, project(x, y, 0), 90, '#ffb547', 0.16 * flicker)
}

export function drawTavern(ctx: CanvasRenderingContext2D, bx: number, by: number, w: number, d: number, t: number) {
  // stone footing
  box(ctx, bx - 0.05, by - 0.05, 0, w + 0.1, d + 0.1, 0.3, C.stone)
  // walls
  box(ctx, bx, by, 0.3, w, d, 1.3, C.oak)
  // corner posts and a beam
  for (const [px, py] of [
    [bx + w - 0.12, by + d - 0.12],
    [bx - 0.02, by + d - 0.12],
    [bx + w - 0.12, by - 0.02],
  ])
    box(ctx, px, py, 0.3, 0.14, 0.14, 1.3, C.oakDark)
  box(ctx, bx - 0.02, by + d - 0.02, 1.0, w + 0.04, 0.06, 0.1, C.oakDark)
  box(ctx, bx + w - 0.02, by - 0.02, 1.0, 0.06, d + 0.04, 0.1, C.oakDark)
  // windows on both visible faces
  const flick = 1 + Math.sin(t * 5) * 0.03
  const win = shade(C.amber, flick)
  for (const wx of [bx + 0.45, bx + w - 1.0]) box(ctx, wx, by + d, 0.62, 0.5, 0.04, 0.36, win, { left: 1, right: 0.9 })
  for (const wy of [by + 0.45, by + d - 1.0]) box(ctx, bx + w, wy, 0.62, 0.04, 0.5, 0.36, win, { left: 1, right: 1 })
  // door on the +y face, under a lit lintel
  box(ctx, bx + w / 2 - 0.3, by + d, 0.3, 0.6, 0.05, 0.75, C.oakDark)
  box(ctx, bx + w / 2 - 0.34, by + d, 1.05, 0.68, 0.07, 0.06, C.amber, { left: 1 })
  // stepped roof
  box(ctx, bx - 0.2, by - 0.2, 1.6, w + 0.4, d + 0.4, 0.22, C.roof)
  box(ctx, bx + 0.15, by + 0.15, 1.82, w - 0.3, d - 0.3, 0.22, shade(C.roof, 1.06))
  box(ctx, bx + 0.5, by + 0.5, 2.04, w - 1.0, d - 1.0, 0.22, shade(C.roof, 1.12))
  box(ctx, bx + 0.85, by + 0.85, 2.26, w - 1.7, d - 1.7, 0.2, shade(C.roof, 1.18))
  // chimney
  box(ctx, bx + 0.4, by + 0.3, 1.8, 0.4, 0.4, 1.0, C.stone)
  // sign post with a hanging board
  box(ctx, bx + w + 0.25, by + d + 0.25, 0, 0.08, 0.08, 1.45, C.oakDark)
  box(ctx, bx + w - 0.15, by + d + 0.25, 1.35, 0.45, 0.06, 0.06, C.oakDark)
  box(ctx, bx + w - 0.18, by + d + 0.26, 0.85, 0.5, 0.04, 0.42, '#a8763f', { left: 0.95 })
  const sp = project(bx + w + 0.07, by + d + 0.3, 1.06)
  ctx.save()
  ctx.fillStyle = '#2a1708'
  ctx.font = '700 9px "Pixelify Sans", monospace'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.setTransform(ctx.getTransform().multiply(new DOMMatrix([1, 0.5, 0, 1, sp.x, sp.y])))
  ctx.fillText('ALE', -9, -4)
  ctx.restore()
}

export function tavernLights(ctx: CanvasRenderingContext2D, bx: number, by: number, w: number, d: number, t: number) {
  const f = 0.92 + Math.sin(t * 5) * 0.06
  glow(ctx, project(bx + w / 2, by + d + 0.3, 0.7), 110, '#ffb547', 0.32 * f)
  glow(ctx, project(bx + w + 0.3, by + d / 2, 0.8), 90, '#ffb547', 0.2 * f)
  glow(ctx, project(bx + 0.7, by + d + 0.2, 0.8), 70, '#ffb547', 0.18 * f)
}

export function drawBoard(ctx: CanvasRenderingContext2D, x: number, y: number) {
  box(ctx, x + 0.12, y + 0.45, 0, 0.1, 0.1, 1.0, C.oakDark)
  box(ctx, x + 0.78, y + 0.45, 0, 0.1, 0.1, 1.0, C.oakDark)
  box(ctx, x + 0.05, y + 0.5, 0.45, 0.9, 0.08, 0.6, '#9a6b3c', { left: 0.9 })
  box(ctx, x + 0.02, y + 0.46, 1.05, 0.96, 0.16, 0.08, C.roof)
  // pinned notes
  box(ctx, x + 0.15, y + 0.58, 0.62, 0.25, 0.01, 0.3, '#efe6cf', { left: 1 })
  box(ctx, x + 0.48, y + 0.58, 0.72, 0.3, 0.01, 0.22, '#f3d9a0', { left: 1 })
  box(ctx, x + 0.5, y + 0.58, 0.5, 0.2, 0.01, 0.16, '#e9e2d3', { left: 1 })
}

/** The dividend pool: gold voxel columns whose height follows the tax collected. */
export function drawPool(ctx: CanvasRenderingContext2D, x: number, y: number, level: number, t: number) {
  // stone basin
  box(ctx, x + 0.05, y + 0.05, 0, 1.9, 1.9, 0.22, C.stone)
  top(ctx, x + 0.2, y + 0.2, 0.221, 1.6, 1.6, '#2b2f45')
  const cols = [
    [0.3, 0.3, 0.9],
    [1.0, 0.35, 0.6],
    [0.35, 1.05, 0.7],
    [1.05, 1.05, 1.0],
    [0.7, 0.7, 1.3],
  ]
  for (const [cx, cy, k] of cols) {
    const h = Math.max(0.12, level * k)
    const n = Math.max(1, Math.round(h / 0.16))
    for (let i = 0; i < n; i++) {
      const c = i % 2 === 0 ? C.gold : C.goldHi
      box(ctx, x + cx, y + cy, 0.22 + i * 0.16, 0.5, 0.5, 0.16, c, { top: 1.1 })
    }
  }
  const sparkle = (Math.sin(t * 3) + 1) / 2
  glow(ctx, project(x + 1, y + 1, 0.6 + level), 70 + level * 30, '#ffd45c', 0.12 + sparkle * 0.06)
}

export function drawCrop(ctx: CanvasRenderingContext2D, x: number, y: number, stage: number, wilted: boolean, t: number) {
  const green = wilted ? '#7b7a3e' : '#4fae3f'
  const dark = wilted ? '#6a5a32' : '#2f7d34'
  const sway = Math.sin(t * 2 + x * 3 + y) * 0.01
  const cx = x + 0.5
  const cy = y + 0.5
  if (stage === 1) {
    box(ctx, cx - 0.06, cy - 0.06, 0.08, 0.12, 0.12, 0.14, green)
    return
  }
  if (stage === 2) {
    box(ctx, cx - 0.2, cy - 0.1, 0.08, 0.16, 0.16, 0.2, dark)
    box(ctx, cx + 0.04, cy - 0.2, 0.08, 0.16, 0.16, 0.26, green)
    box(ctx, cx - 0.06, cy + 0.06, 0.08, 0.16, 0.16, 0.22, green)
    return
  }
  if (stage === 3) {
    box(ctx, cx - 0.26, cy - 0.26, 0.08, 0.52, 0.52, 0.3, dark)
    box(ctx, cx - 0.18 + sway, cy - 0.18, 0.38, 0.36, 0.36, 0.18, green)
    const petal = wilted ? '#9a7d5a' : '#f08bb4'
    box(ctx, cx - 0.2, cy + 0.05, 0.4, 0.1, 0.1, 0.1, petal)
    box(ctx, cx + 0.08, cy - 0.2, 0.46, 0.1, 0.1, 0.1, petal)
    box(ctx, cx + 0.1, cy + 0.1, 0.5, 0.1, 0.1, 0.1, wilted ? petal : '#ffe07a')
    return
  }
  if (stage >= 4) {
    box(ctx, cx - 0.28, cy - 0.28, 0.08, 0.56, 0.56, 0.24, dark)
    const g = wilted ? '#9a8a4a' : C.gold
    const gh = wilted ? '#a89a5a' : C.goldHi
    box(ctx, cx - 0.22, cy - 0.1, 0.32, 0.18, 0.18, 0.34, g, { top: 1.1 })
    box(ctx, cx + 0.04, cy - 0.24, 0.32, 0.18, 0.18, 0.46, gh, { top: 1.1 })
    box(ctx, cx - 0.04, cy + 0.06, 0.32, 0.18, 0.18, 0.28, gh, { top: 1.1 })
    box(ctx, cx - 0.06 + sway, cy - 0.06, 0.66, 0.12, 0.12, 0.2, g, { top: 1.15 })
  }
}

export function drawOwnedPlot(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  hat: string,
  stage: number,
  wilted: boolean,
  mine: boolean,
  t: number,
  sheafCount = 0,
) {
  // tilled soil with furrows
  box(ctx, x + 0.05, y + 0.05, 0, 0.9, 0.9, 0.07, C.soil)
  for (let i = 0; i < 3; i++) top(ctx, x + 0.12 + i * 0.28, y + 0.1, 0.071, 0.12, 0.8, C.soilHi)
  // owner's flag in their hat colour
  box(ctx, x + 0.08, y + 0.08, 0.07, 0.06, 0.06, 1.0, '#d9cdb8')
  const wave = Math.sin(t * 3 + x + y) * 0.02
  // cloth lifted toward cream so every hat colour stands off the grass,
  // a cream hem stripe, and a dark outline around the face you see
  const fz = 0.72 + wave
  box(ctx, x + 0.14, y + 0.08, fz, 0.36, 0.04, 0.26, mix(hat, '#fff4dc', 0.18), { left: 0.95, right: 0.8 })
  box(ctx, x + 0.14, y + 0.08, fz, 0.36, 0.04, 0.05, '#f4ead8', { left: 0.95, right: 0.8 })
  const fa = project(x + 0.14, y + 0.12, fz)
  const fb = project(x + 0.5, y + 0.12, fz)
  const fc = project(x + 0.5, y + 0.12, fz + 0.26)
  const fd = project(x + 0.14, y + 0.12, fz + 0.26)
  ctx.strokeStyle = '#1a110b'
  ctx.lineWidth = 1.25
  ctx.beginPath()
  ctx.moveTo(fa.x, fa.y)
  ctx.lineTo(fb.x, fb.y)
  ctx.lineTo(fc.x, fc.y)
  ctx.lineTo(fd.x, fd.y)
  ctx.closePath()
  ctx.stroke()
  drawCrop(ctx, x, y, stage, wilted, t)
  // harvest sheaves past Golden, in a row along the lot's right edge
  for (let i = 0; i < sheafCount; i++) {
    const sy = y + 0.14 + i * 0.15
    box(ctx, x + 0.78, sy, 0.07, 0.12, 0.11, 0.16, wilted ? '#9a8a4a' : C.gold, { top: 1.1 })
    box(ctx, x + 0.79, sy + 0.01, 0.23, 0.1, 0.09, 0.03, wilted ? '#a89a5a' : C.goldHi)
  }
  if (mine) {
    // a warm outline marks your own plots
    ctx.strokeStyle = 'rgba(255,181,71,0.75)'
    ctx.lineWidth = 1.5
    const a = project(x + 0.03, y + 0.03, 0.075)
    const b = project(x + 0.97, y + 0.03, 0.075)
    const c = project(x + 0.97, y + 0.97, 0.075)
    const d = project(x + 0.03, y + 0.97, 0.075)
    ctx.beginPath()
    ctx.moveTo(a.x, a.y)
    ctx.lineTo(b.x, b.y)
    ctx.lineTo(c.x, c.y)
    ctx.lineTo(d.x, d.y)
    ctx.closePath()
    ctx.stroke()
  }
}
