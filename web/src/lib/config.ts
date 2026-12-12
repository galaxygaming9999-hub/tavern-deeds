// Network settings. Override with VITE_* variables (see .env.example).
// ?demo plays against a simulated chain in the browser (lib/sim.ts): no wallet,
// no testnet GNOT, nothing real.
// ?net=mainnet plays the same realm on Gno.land mainnet, with real GNOT.
const params = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams()
const demo = params.has('demo')
const mainnet = !demo && params.get('net') === 'mainnet'

const REALM = 'gno.land/r/g19hrk47hvfctv67ra7k0sruaxgdv3qyk0zlze0h/village/tavern/v7'

const net = mainnet
  ? {
      rpc: 'https://rpc.gno.land:443',
      chainId: 'gnoland-1',
      realm: REALM,
      gnoweb: 'https://gno.land',
      networkName: 'Gno.land mainnet',
      coins: 'real GNOT',
      faucet: null as string | null,
    }
  : {
      rpc: import.meta.env.VITE_RPC ?? 'https://rpc.onyx.testnets.gno.land:443',
      chainId: import.meta.env.VITE_CHAIN_ID ?? 'onyx-1',
      realm: import.meta.env.VITE_REALM ?? REALM,
      gnoweb: import.meta.env.VITE_GNOWEB ?? 'https://onyx.testnets.gno.land',
      networkName: 'Onyx testnet',
      coins: 'test GNOT',
      faucet: 'https://faucet.gno.land' as string | null,
    }

export const config = {
  demo,
  mainnet,
  ...net,
  explorer: import.meta.env.VITE_EXPLORER ?? 'https://gnoscan.io',
  // Onyx and mainnet both charge 1 ugnot per 1000 gas.
  gasPriceDenominator: 1000,
  // Seconds per block, used for "about a day" style estimates.
  blockSeconds: 3.7,
}

// From realm v3 on (and in the demo, which follows v3), Buy takes the most the
// buyer will pay, so a price raised in the same block fails the buy instead of
// taking the deposit. Against v2 the app buys with the minimum deposit and tops
// up the rest after, which caps the same risk.
export const buyHasLimit = config.demo || !/\/v2$/.test(config.realm)

export const UGNOT = 1_000_000

export function realmURL(path = ''): string {
  return config.gnoweb + config.realm.replace(/^gno\.land/, '') + (path ? ':' + path : '')
}
