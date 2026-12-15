import { useState } from 'react'
import { Copy, ExternalLink, KeyRound, Lock } from 'lucide-react'
import { toast } from 'sonner'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { config } from '@/lib/config'
import { fmtGnot, HAT_NAMES, hatIndex, parseGnot } from '@/lib/econ'
import { connectAdena, fundFromAdena, hasAdena } from '@/lib/adena'
import { forgetKey, isValidKeyHex, keyProtection, newKeyHex, storedKey, type Engine } from '@/lib/wallet'
import { GoldButton, WoodButton } from './Panels'
import { demoURL, HatSwatch, realGameURL } from './Hud'

const SEND_FEE = 1_000 // keep enough for the cash-out transaction's own fee

export function WalletDialog({
  open,
  onOpenChange,
  address,
  balance,
  engine,
  activateKey,
  keyProblem,
  onForget,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  address: string | null
  balance: number | null
  engine: Engine | null
  activateKey: (hex: string) => Promise<string>
  keyProblem?: string | null
  onForget: () => void
}) {
  const [importing, setImporting] = useState(false)
  const [importKey, setImportKey] = useState('')
  const [adena, setAdena] = useState<string | null>(null)
  const [fundIn, setFundIn] = useState('10')
  const [busy, setBusy] = useState(false)
  const [reveal, setReveal] = useState<string | null>(null)
  /** The key of a wallet made just now, shown until the player says they saved it. */
  const [fresh, setFresh] = useState<string | null>(null)
  const [forgetSure, setForgetSure] = useState(false)
  const [cashTo, setCashTo] = useState('')

  async function create() {
    setBusy(true)
    try {
      const k = newKeyHex()
      await activateKey(k)
      setFresh(k)
    } catch (e) {
      toast.error(String(e))
    } finally {
      setBusy(false)
    }
  }

  async function doImport() {
    const key = importKey.trim().replace(/^0x/i, '')
    if (!isValidKeyHex(key)) return toast.error("That isn't a private key: it should be 64 characters of 0-9 and a-f.")
    setBusy(true)
    try {
      await activateKey(key)
      setImporting(false)
      setImportKey('')
      toast.success('Game wallet restored.')
    } catch (e) {
      toast.error(String(e))
    } finally {
      setBusy(false)
    }
  }

  async function showKey() {
    try {
      setReveal(await storedKey())
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e))
    }
  }

  async function linkAdena() {
    try {
      const a = await connectAdena()
      setAdena(a.address)
      setCashTo((c) => c || a.address)
      if (a.chainId && a.chainId !== config.chainId) toast.warning(`Adena is on ${a.chainId}. Switch it to ${config.chainId} to send.`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e))
    }
  }

  async function fund() {
    const amt = parseGnot(fundIn)
    if (!adena || !address || !amt) return
    setBusy(true)
    try {
      await fundFromAdena(adena, address, amt)
      toast.success(`Sent ${fmtGnot(amt)} from Adena. It lands within a block or two.`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  function cashOut() {
    if (!engine || balance === null) return
    const to = cashTo.trim()
    if (!/^g1[0-9a-z]{38}$/.test(to)) return toast.error('Enter a g1… address to send to.')
    const amt = balance - SEND_FEE
    if (amt <= 0) return toast.error('Nothing to cash out.')
    engine.send(to, amt, `Cash out ${fmtGnot(amt)}`)
    onOpenChange(false)
  }

  function copy(text: string, what: string) {
    navigator.clipboard.writeText(text).then(
      () => toast.success(`${what} copied`),
      () => toast.error('Could not copy; select it by hand.'),
    )
  }

  if (config.demo)
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="board-panel max-h-[90dvh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="pixel text-xl text-amber">Demo wallet</DialogTitle>
            <DialogDescription className="text-[13.5px] leading-relaxed">
              You're playing on a simulated chain in this browser, with the realm's own rules and pretend GNOT. Nothing is signed or sent, and
              nothing is saved when you leave.
            </DialogDescription>
          </DialogHeader>
          {address && (
            <div className="grid gap-4">
              <div className="flex items-center gap-3 rounded-[4px] bg-black/25 p-3">
                <HatSwatch addr={address} className="size-8" />
                <div className="min-w-0 flex-1">
                  <div className="text-[13px] text-muted-foreground">{HAT_NAMES[hatIndex(address)]} hat · pretend balance</div>
                  <div className="tabular text-lg font-extrabold text-gold">{balance === null ? '…' : fmtGnot(balance, 4)}</div>
                  <div className="tabular truncate text-xs text-muted-foreground">{address}</div>
                </div>
              </div>
              <GoldButton
                onClick={() => {
                  engine?.topUp?.()
                  toast.success('Added 25 pretend GNOT.')
                }}
              >
                Add 25 pretend GNOT
              </GoldButton>
              <a
                href={realGameURL()}
                className="inline-flex items-center justify-center gap-1.5 rounded-[4px] border border-[#6b4c2e] bg-[#3a2a1d] px-3 py-2 text-sm text-foreground transition hover:bg-[#47331f]"
              >
                Play for real on the Onyx testnet
              </a>
            </div>
          )}
        </DialogContent>
      </Dialog>
    )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="board-panel max-h-[90dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="pixel text-xl text-amber">Game wallet</DialogTitle>
          <DialogDescription className="text-[13.5px] leading-relaxed">
            A wallet that lives in this browser, encrypted and locked to it, and signs your moves directly, so there's no pop-up per tap.
            Every move is still a real Gno.land transaction from this address.{' '}
            {config.mainnet ? <b className="text-amber">This is mainnet: every move spends real GNOT. Keep in it only what you'd spend on a game.</b> : 'Testnet GNOT only.'}
          </DialogDescription>
        </DialogHeader>

        {!address && keyProblem && (
          <p className="rounded-[4px] border border-[#8f2a24] bg-[#3a1715] p-3 text-[13px] leading-relaxed text-foreground">{keyProblem}</p>
        )}

        {!address && !importing && (
          <div className="grid gap-3">
            {keyProblem ? (
              <>
                <GoldButton onClick={() => setImporting(true)}>Paste my private key</GoldButton>
                <WoodButton disabled={busy} onClick={create}>
                  Make a new game wallet instead
                </WoodButton>
              </>
            ) : (
              <>
                <GoldButton disabled={busy} onClick={create}>
                  Create my game wallet
                </GoldButton>
                <WoodButton onClick={() => setImporting(true)}>I have a private key</WoodButton>
              </>
            )}
            <a href={demoURL()} className="text-center text-[13px] font-bold text-amber underline-offset-2 hover:underline">
              Just looking? Try the demo: no wallet, no GNOT
            </a>
          </div>
        )}

        {!address && importing && (
          <div className="grid gap-3">
            <Label htmlFor="importkey">Private key (64 characters)</Label>
            <Input
              id="importkey"
              type="password"
              value={importKey}
              onChange={(e) => setImportKey(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && doImport()}
              autoComplete="off"
              spellCheck={false}
              className="tabular"
            />
            <p className="text-xs text-muted-foreground">The key you saved from this game, or one exported from Adena.</p>
            <GoldButton disabled={busy} onClick={doImport}>
              Restore
            </GoldButton>
            <WoodButton onClick={() => setImporting(false)}>Back</WoodButton>
          </div>
        )}

        {address && fresh && (
          <div className="grid gap-3">
            <div className="grid gap-2 rounded-[4px] border border-[#8a6a2c] bg-black/30 p-3">
              <h3 className="text-[15px] font-extrabold text-gold">Save your private key now</h3>
              <p className="text-[13px] leading-relaxed text-muted-foreground">
                This key <b className="text-foreground">is</b> your wallet. Copy it somewhere safe, like a password manager or a note in Google
                Drive. To play on another browser or computer, paste it there. It also opens this wallet in Adena (Add account, Import private
                key).
              </p>
              <div className="flex items-center gap-2 rounded-[4px] bg-black/40 p-2">
                <code className="tabular min-w-0 flex-1 text-[11px] break-all text-foreground">{fresh}</code>
                <button onClick={() => copy(fresh, 'Private key')} className="grid size-8 place-items-center rounded-[4px] text-muted-foreground hover:text-amber" aria-label="Copy private key">
                  <Copy className="size-4" />
                </button>
              </div>
              <p className="text-xs text-muted-foreground">Anyone with this key controls the wallet. Never share it. Nobody from the game will ask for it.</p>
            </div>
            <GoldButton
              onClick={() => {
                setFresh(null)
                toast.success('Game wallet ready. Fund it to start playing.')
              }}
            >
              I saved it
            </GoldButton>
          </div>
        )}

        {address && !fresh && (
          <div className="grid gap-5">
            <div className="flex items-center gap-3 rounded-[4px] bg-black/25 p-3">
              <HatSwatch addr={address} className="size-8" />
              <div className="min-w-0 flex-1">
                <div className="text-[13px] text-muted-foreground">{HAT_NAMES[hatIndex(address)]} hat · balance</div>
                <div className="tabular text-lg font-extrabold text-gold">{balance === null ? '…' : fmtGnot(balance, 4)}</div>
                <div className="tabular truncate text-xs text-muted-foreground">{address}</div>
              </div>
              <button onClick={() => copy(address, 'Address')} className="grid size-9 place-items-center rounded-[4px] text-muted-foreground hover:bg-white/5 hover:text-amber" aria-label="Copy address">
                <Copy className="size-4" />
              </button>
            </div>

            <section className="grid gap-2.5">
              <h3 className="text-[14px] font-extrabold tracking-wide text-foreground">Fund it</h3>
              {hasAdena() ? (
                adena ? (
                  <div className="flex items-end gap-2">
                    <div className="grid flex-1 gap-1.5">
                      <Label htmlFor="fund" className="text-[13px]">
                        Send from Adena
                      </Label>
                      <Input id="fund" inputMode="decimal" value={fundIn} onChange={(e) => setFundIn(e.target.value)} className="tabular" />
                    </div>
                    <GoldButton className="w-auto" disabled={busy || !parseGnot(fundIn)} onClick={fund}>
                      Send
                    </GoldButton>
                  </div>
                ) : (
                  <WoodButton onClick={linkAdena}>Connect Adena (one approval per transfer)</WoodButton>
                )
              ) : (
                <p className="text-[13px] text-muted-foreground">
                  No Adena found in this browser. {config.faucet ? 'Use the faucet below, or install Adena from adena.app.' : 'Install Adena from adena.app, or send GNOT to the address above from any Gno wallet.'}
                </p>
              )}
              {config.faucet ? (
                <>
              <a
                href={config.faucet}
                target="_blank"
                rel="noreferrer"
                onClick={() => copy(address, 'Address')}
                className="inline-flex items-center justify-center gap-1.5 rounded-[4px] border border-[#6b4c2e] bg-[#3a2a1d] px-3 py-2 text-sm text-foreground transition hover:bg-[#47331f]"
              >
                Copy address and open the faucet <ExternalLink className="size-3.5" />
              </a>
              <p className="text-xs text-muted-foreground">
                <b className="text-foreground">One faucet visit is enough.</b> Ask for at least 5 GNOT: a lot costs about 1.3 GNOT to claim, and a
                tend about 0.02 to 0.06 GNOT of gas, so 5 GNOT is a lot plus about 100 tends.
              </p>
              <p className="text-xs text-muted-foreground">
                The faucet is run by the Gno testnet, not this game. If its captcha fails, reload the faucet page and try once more; your address
                is still copied.
              </p>
              {!balance && (
                <a href={demoURL()} className="text-[13px] font-bold text-amber underline-offset-2 hover:underline">
                  No testnet GNOT yet? Try the demo first
                </a>
              )}
                </>
              ) : (
                <p className="text-xs text-muted-foreground">
                  <b className="text-foreground">There's no faucet on mainnet.</b> Send GNOT from Adena or any Gno wallet to the address above. A lot
                  costs about 1.3 GNOT to claim, and a tend about 0.02 to 0.06 GNOT of gas, so 5 GNOT is a lot plus about 100 tends.
                </p>
              )}
            </section>

            <section className="grid gap-2.5">
              <h3 className="text-[14px] font-extrabold tracking-wide text-foreground">Cash out</h3>
              <div className="grid gap-1.5">
                <Label htmlFor="cashto" className="text-[13px]">
                  Send everything to
                </Label>
                <Input id="cashto" placeholder="g1…" value={cashTo} onChange={(e) => setCashTo(e.target.value)} className="tabular" spellCheck={false} />
              </div>
              <WoodButton disabled={!balance || balance <= SEND_FEE} onClick={cashOut}>
                Send {balance && balance > SEND_FEE ? fmtGnot(balance - SEND_FEE, 4) : 'balance'}
              </WoodButton>
              <p className="text-xs text-muted-foreground">Coins in lot deposits stay there until you withdraw, abandon or get bought out.</p>
            </section>

            <section className="grid gap-2.5">
              <h3 className="text-[14px] font-extrabold tracking-wide text-foreground">Your private key</h3>
              <p className="flex items-start gap-2 text-xs text-muted-foreground">
                <Lock className="mt-px size-3.5 shrink-0 text-amber" />
                {keyProtection() === 'browser'
                  ? "Saved here encrypted and locked to this browser. Copying this browser's files to another computer won't carry it."
                  : "This browser can't encrypt it, so it's saved here as plain text."}
              </p>
              <p className="text-xs text-muted-foreground">
                Keep a copy somewhere safe. It's how you play on another browser or computer, and it opens this wallet in Adena too. Without it,
                clearing this browser's data loses the wallet and its lots and coins.
              </p>
              {reveal ? (
                <div className="flex items-center gap-2 rounded-[4px] bg-black/40 p-2">
                  <code className="tabular min-w-0 flex-1 text-[11px] break-all text-foreground">{reveal}</code>
                  <button onClick={() => copy(reveal, 'Private key')} className="grid size-8 place-items-center rounded-[4px] text-muted-foreground hover:text-amber" aria-label="Copy private key">
                    <Copy className="size-4" />
                  </button>
                </div>
              ) : (
                <WoodButton onClick={showKey}>
                  <span className="inline-flex items-center gap-2">
                    <KeyRound className="size-4" /> Show my private key
                  </span>
                </WoodButton>
              )}
              {!forgetSure ? (
                <WoodButton danger onClick={() => setForgetSure(true)}>
                  Remove this wallet from the browser
                </WoodButton>
              ) : (
                <WoodButton
                  danger
                  onClick={() => {
                    forgetKey()
                    setForgetSure(false)
                    setReveal(null)
                    onForget()
                  }}
                >
                  Yes, remove it. I saved my private key.
                </WoodButton>
              )}
            </section>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
