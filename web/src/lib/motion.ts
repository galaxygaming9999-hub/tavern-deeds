// Honour the system "reduce motion" setting: still frames, no flights, no easing.
export function reducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}
