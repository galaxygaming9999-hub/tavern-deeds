// Network settings. Override with VITE_* variables (see .env.example).
// ?demo plays against a simulated chain in the browser (lib/sim.ts): no wallet,
// no testnet GNOT, nothing real.
const demo = typeof location !== 'undefined' && new URLSearchParams(location.search).has('demo')

export const config = {
  demo,
  rpc: import.meta.env.VITE_RPC ?? 'https://rpc.onyx.testnets.gno.land:443',
  chainId: import.meta.env.VITE_CHAIN_ID ?? 'onyx-1',
  realm:
    import.meta.env.VITE_REALM ??
    'gno.land/r/g19hrk47hvfctv67ra7k0sruaxgdv3qyk0zlze0h/village/tavern/v2',
  gnoweb: import.meta.env.VITE_GNOWEB ?? 'https://onyx.testnets.gno.land',
  explorer: import.meta.env.VITE_EXPLORER ?? 'https://gnoscan.io',
  faucet: 'https://faucet.gno.land',
  // Onyx charges 1 ugnot per 1000 gas.
  gasPriceDenominator: 1000,
  // Seconds per block, used for "about a day" style estimates.
  blockSeconds: 3.7,
}

export const UGNOT = 1_000_000

export function realmURL(path = ''): string {
  return config.gnoweb + config.realm.replace(/^gno\.land/, '') + (path ? ':' + path : '')
}
