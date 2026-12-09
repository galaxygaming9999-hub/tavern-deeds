// Where the game wallet's key is kept, and how it is backed up.
//
// At rest the key is encrypted (AES-GCM) with a lock key that this browser
// creates once and keeps in IndexedDB as non-extractable: page code can use
// it to decrypt, but nothing can read it out or copy it to another machine.
// So the stored key is useless outside this browser profile, and anything
// that copies localStorage gets only ciphertext.
//
// To move to another browser or PC, the player keeps a copy of the private
// key (the game shows it when the wallet is made, and on request) and pastes
// it there. The same key imports into Adena.
//
// What this does not stop: code running inside this page while it is open
// (a malicious extension, say) can still use the key, as with any browser
// wallet. Testnet GNOT only.

const DB = 'tavern-deeds'
const STORE = 'locks'
const LOCK_ID = 'game-key-lock'

const enc = new TextEncoder()
const dec = new TextDecoder()

export function toB64(b: Uint8Array): string {
  let s = ''
  for (const x of b) s += String.fromCharCode(x)
  return btoa(s)
}
export function fromB64(s: string): Uint8Array {
  const r = atob(s)
  const out = new Uint8Array(r.length)
  for (let i = 0; i < r.length; i++) out[i] = r.charCodeAt(i)
  return out
}
// A fresh ArrayBuffer view: WebCrypto's types want ArrayBuffer, not a shared buffer.
const buf = (b: Uint8Array) => new Uint8Array(b).buffer as ArrayBuffer

function idb(): Promise<IDBDatabase> {
  return new Promise((ok, no) => {
    if (typeof indexedDB === 'undefined') return no(new Error('IndexedDB is not available'))
    const r = indexedDB.open(DB, 1)
    r.onupgradeneeded = () => r.result.createObjectStore(STORE)
    r.onsuccess = () => ok(r.result)
    r.onerror = () => no(r.error)
  })
}

function req<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((ok, no) => {
    r.onsuccess = () => ok(r.result)
    r.onerror = () => no(r.error)
  })
}

/** This browser's lock key, made on first use. Two tabs racing both end up with the first one written. */
async function lockKey(create: boolean): Promise<CryptoKey | null> {
  const db = await idb()
  try {
    const have = await req(db.transaction(STORE).objectStore(STORE).get(LOCK_ID))
    if (have instanceof CryptoKey) return have
    if (!create) return null
    const k = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
    try {
      await req(db.transaction(STORE, 'readwrite').objectStore(STORE).add(k, LOCK_ID))
      return k
    } catch {
      const won = await req(db.transaction(STORE).objectStore(STORE).get(LOCK_ID))
      if (won instanceof CryptoKey) return won
      throw new Error('Could not save the key lock')
    }
  } finally {
    db.close()
  }
}

type Sealed = { v: 1; iv: string; ct: string }

/** Encrypts the key with this browser's lock. Returns null where IndexedDB or WebCrypto is unavailable. */
export async function sealForBrowser(keyHex: string): Promise<string | null> {
  try {
    const k = await lockKey(true)
    if (!k) return null
    const iv = crypto.getRandomValues(new Uint8Array(12))
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, enc.encode(keyHex)))
    const s: Sealed = { v: 1, iv: toB64(iv), ct: toB64(ct) }
    return JSON.stringify(s)
  } catch {
    return null
  }
}

export class KeyLockedError extends Error {
  constructor() {
    super("This browser's saved game wallet can't be opened: its lock was cleared with the browser's site data. Paste your private key to get it back.")
    this.name = 'KeyLockedError'
  }
}

export function isSealed(stored: string): boolean {
  return stored.startsWith('{')
}

export async function openFromBrowser(stored: string): Promise<string> {
  let s: Sealed
  try {
    s = JSON.parse(stored) as Sealed
  } catch {
    throw new KeyLockedError()
  }
  const k = await lockKey(false).catch(() => null)
  if (!k) throw new KeyLockedError()
  try {
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf(fromB64(s.iv)) }, k, buf(fromB64(s.ct)))
    return dec.decode(pt)
  } catch {
    throw new KeyLockedError()
  }
}
