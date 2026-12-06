import './polyfills'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

const root = document.getElementById('root')!

// The game wallet signs without a pop-up, so the game must never run inside
// another site's frame, where hidden overlays could steer taps into real
// transactions. Vercel also refuses framing by header; GitHub Pages cannot,
// so the page checks for itself.
let framed = true
try {
  framed = window.top !== window.self
} catch {
  framed = true
}

if (framed) {
  const p = document.createElement('p')
  p.style.cssText = 'font:16px system-ui;color:#f4ead8;background:#0d1124;padding:24px;margin:0'
  const a = document.createElement('a')
  a.href = location.href
  a.target = '_top'
  a.rel = 'noopener'
  a.textContent = 'Open Tavern Deeds in its own tab'
  a.style.color = '#ffb547'
  p.append('Tavern Deeds does not run inside other sites. ', a)
  root.replaceWith(p)
} else {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}
