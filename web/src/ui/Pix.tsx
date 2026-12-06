import type { ReactNode } from 'react'

/**
 * Display text in the pixel face with every number set in the body face.
 * Pixelify's small digits misread (5 as S, 9 as 8), and numbers are the
 * part of this game people must read exactly.
 */
export function Pix({ children }: { children: ReactNode }) {
  if (typeof children !== 'string') return <>{children}</>
  const parts = children.split(/([#+]?\d[\d.,]*)/)
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <span key={i} className="num">
            {part}
          </span>
        ) : (
          part
        ),
      )}
    </>
  )
}
