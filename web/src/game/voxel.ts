// Isometric voxel drawing. World units are tiles; z is in tile heights.
// A unit cube projects to a 64x32 diamond with 32px sides.

export const TW = 64
export const TH = 32
export const ZH = 32

export type Pt = { x: number; y: number }

export function project(wx: number, wy: number, wz = 0): Pt {
  return { x: ((wx - wy) * TW) / 2, y: ((wx + wy) * TH) / 2 - wz * ZH }
}

export function unproject(sx: number, sy: number): { x: number; y: number } {
  const a = sx / (TW / 2)
  const b = sy / (TH / 2)
  return { x: (a + b) / 2, y: (b - a) / 2 }
}

const shadeCache = new Map<string, string>()

/** Multiply a #rrggbb colour by f (f < 1 darkens, f > 1 lightens). */
export function shade(hex: string, f: number): string {
  const key = hex + f
  const hit = shadeCache.get(key)
  if (hit) return hit
  const n = parseInt(hex.slice(1), 16)
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v * f)))
  const out =
    '#' +
    [c((n >> 16) & 255), c((n >> 8) & 255), c(n & 255)].map((v) => v.toString(16).padStart(2, '0')).join('')
  shadeCache.set(key, out)
  return out
}

/** Mix two #rrggbb colours: t=0 gives a, t=1 gives b. */
export function mix(a: string, b: string, t: number): string {
  const na = parseInt(a.slice(1), 16)
  const nb = parseInt(b.slice(1), 16)
  const ch = (s: number) =>
    Math.round(((na >> s) & 255) * (1 - t) + ((nb >> s) & 255) * t)
      .toString(16)
      .padStart(2, '0')
  return '#' + ch(16) + ch(8) + ch(0)
}

function quad(ctx: CanvasRenderingContext2D, a: Pt, b: Pt, c: Pt, d: Pt, fill: string) {
  ctx.fillStyle = fill
  ctx.beginPath()
  ctx.moveTo(a.x, a.y)
  ctx.lineTo(b.x, b.y)
  ctx.lineTo(c.x, c.y)
  ctx.lineTo(d.x, d.y)
  ctx.closePath()
  ctx.fill()
}

export type BoxOpts = { top?: number; left?: number; right?: number; noTop?: boolean }

/**
 * A box from (x, y, z) with size (sx, sy, sz). Draws the three faces a viewer
 * sees: top, the +y face (screen lower-left) and the +x face (lower-right).
 */
export function box(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  z: number,
  sx: number,
  sy: number,
  sz: number,
  color: string,
  o: BoxOpts = {},
) {
  const x1 = x + sx
  const y1 = y + sy
  const z1 = z + sz
  // +y face
  quad(ctx, project(x, y1, z1), project(x1, y1, z1), project(x1, y1, z), project(x, y1, z), shade(color, o.left ?? 0.72))
  // +x face
  quad(ctx, project(x1, y, z1), project(x1, y1, z1), project(x1, y1, z), project(x1, y, z), shade(color, o.right ?? 0.56))
  if (!o.noTop) quad(ctx, project(x, y, z1), project(x1, y, z1), project(x1, y1, z1), project(x, y1, z1), shade(color, o.top ?? 1))
}

/** Only the top face of a tile-sized area, at height z. */
export function top(ctx: CanvasRenderingContext2D, x: number, y: number, z: number, sx: number, sy: number, fill: string) {
  quad(ctx, project(x, y, z), project(x + sx, y, z), project(x + sx, y + sy, z), project(x, y + sy, z), fill)
}

/** A soft round glow, for lanterns and windows. Draw with 'lighter'. */
export function glow(ctx: CanvasRenderingContext2D, p: Pt, radius: number, color: string, alpha: number) {
  const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, radius)
  g.addColorStop(0, color + Math.round(alpha * 255).toString(16).padStart(2, '0'))
  g.addColorStop(1, color + '00')
  ctx.fillStyle = g
  ctx.fillRect(p.x - radius, p.y - radius, radius * 2, radius * 2)
}
