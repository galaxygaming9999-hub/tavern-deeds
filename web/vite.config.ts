import path from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import type { Plugin } from 'vite'

// The same Content-Security-Policy as vercel.json, as a <meta> in built pages, so hosts that
// cannot send headers (GitHub Pages) still get it. Build only: the dev server injects inline
// scripts. frame-ancestors cannot be set from a meta tag; main.tsx guards against framing.
const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' https://rpc.onyx.testnets.gno.land https://rpc.gno.land; media-src 'self' blob:; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'none'"
const cspMeta = (): Plugin => ({
  name: 'csp-meta',
  apply: 'build',
  transformIndexHtml: (html) => html.replace('<head>', `<head>
    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`),
})

// base './' so the same build works at a domain root (Vercel) and under a
// GitHub Pages sub-path.
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), cspMeta()],
  resolve: { alias: { '@': path.resolve(__dirname, './src') } },
})
