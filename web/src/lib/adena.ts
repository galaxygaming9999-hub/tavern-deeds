// Minimal Adena wallet bridge: connect, read the address, and send GNOT to the
// game wallet with one approval. Adena injects window.adena.

import { config } from './config'

type AdenaResponse<T> = { status: 'success' | 'failure'; code: number; message?: string; data: T }

type Adena = {
  AddEstablish(name: string): Promise<AdenaResponse<unknown>>
  GetAccount(): Promise<AdenaResponse<{ address: string; chainId: string; coins: string }>>
  DoContract(req: {
    messages: { type: string; value: Record<string, unknown> }[]
    gasFee: number
    gasWanted: number
    memo?: string
  }): Promise<AdenaResponse<{ hash: string }>>
}

declare global {
  interface Window {
    adena?: Adena
  }
}

export function hasAdena(): boolean {
  return typeof window !== 'undefined' && !!window.adena
}

export async function connectAdena(): Promise<{ address: string; chainId: string }> {
  const a = window.adena
  if (!a) throw new Error('Adena is not installed. Get it at adena.app' + (config.faucet ? ', or use the faucet instead.' : '.'))
  await a.AddEstablish('Tavern Deeds')
  const acc = await a.GetAccount()
  if (acc.status !== 'success') throw new Error(acc.message ?? 'Adena did not share an account.')
  return { address: acc.data.address, chainId: acc.data.chainId }
}

export async function fundFromAdena(from: string, to: string, ugnot: number): Promise<string> {
  const a = window.adena
  if (!a) throw new Error('Adena is not installed.')
  const res = await a.DoContract({
    messages: [
      { type: '/bank.MsgSend', value: { from_address: from, to_address: to, amount: `${ugnot}ugnot` } },
    ],
    gasFee: 1000,
    gasWanted: 200_000,
    memo: 'Fund Tavern Deeds game wallet',
  })
  if (res.status !== 'success') throw new Error(res.message ?? 'The transfer was not approved.')
  return res.data.hash
}
