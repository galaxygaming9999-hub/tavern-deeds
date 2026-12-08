import { useEffect, useRef, useState } from 'react'

const R = 44 // how far the knob travels from the centre, in px

/**
 * A virtual joystick for touch screens: put a thumb on the ball and drag it
 * the way you want to walk. The further you push, the faster the gnome goes.
 */
export function MovePad({ onStick }: { onStick: (v: { x: number; y: number } | null) => void }) {
  const base = useRef<HTMLDivElement>(null)
  const active = useRef<number | null>(null)
  const [knob, setKnob] = useState({ x: 0, y: 0 })

  const move = (cx: number, cy: number) => {
    const r = base.current!.getBoundingClientRect()
    let dx = cx - (r.left + r.width / 2)
    let dy = cy - (r.top + r.height / 2)
    const d = Math.hypot(dx, dy)
    if (d > R) {
      dx = (dx / d) * R
      dy = (dy / d) * R
    }
    setKnob({ x: dx, y: dy })
    onStick({ x: dx / R, y: dy / R })
  }
  // a panel opening removes the pad mid-drag: stop walking
  const stick = useRef(onStick)
  stick.current = onStick
  useEffect(() => () => stick.current(null), [])
  const end = (e: { pointerId: number }) => {
    if (active.current !== e.pointerId) return
    active.current = null
    setKnob({ x: 0, y: 0 })
    onStick(null)
  }

  return (
    <div
      ref={base}
      role="application"
      aria-label="Joystick: drag the ball to walk"
      className="pointer-events-auto relative size-[8.5rem] touch-none rounded-full border-2 border-[#6b4c2e] bg-[#1c130c]/70 shadow-[inset_0_4px_14px_rgba(0,0,0,0.55)] select-none"
      onPointerDown={(e) => {
        active.current = e.pointerId
        try {
          e.currentTarget.setPointerCapture(e.pointerId)
        } catch {
          // no capture for this pointer: moves over the base still steer
        }
        move(e.clientX, e.clientY)
      }}
      onPointerMove={(e) => active.current === e.pointerId && move(e.clientX, e.clientY)}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* four faint notches so the stick reads as a stick at a glance */}
      {[0, 90, 180, 270].map((a) => (
        <span
          key={a}
          className="absolute top-1/2 left-1/2 h-1 w-2.5 -translate-y-1/2 rounded-[1px] bg-[#7a5a38]"
          style={{ transform: `rotate(${a}deg) translateX(3.3rem)`, transformOrigin: '0 50%' }}
        />
      ))}
      <div
        className="absolute top-1/2 left-1/2 size-14 rounded-full border-2 border-[#ffd28a] bg-amber shadow-[inset_0_-5px_0_#c9852a,0_4px_12px_rgba(0,0,0,0.5)]"
        style={{
          transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))`,
          transition: active.current === null ? 'transform 120ms ease-out' : 'none',
        }}
      />
    </div>
  )
}
