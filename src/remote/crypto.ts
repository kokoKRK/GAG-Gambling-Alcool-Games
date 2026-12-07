/**
 * Chiffrement de bout en bout TV ⇄ téléphone (Web Crypto) :
 * ECDH P-256 pour se mettre d'accord sur une clé, puis AES-GCM 256.
 *
 * Le canal temps réel est public pour quiconque connaît le code du salon :
 * sans ça, un ami curieux pourrait lire les cartes privées du poker ou
 * se faire passer pour un autre téléphone. AES-GCM authentifie aussi les
 * actions (un message modifié ou forgé ne se déchiffre pas).
 */

const ECDH = { name: 'ECDH', namedCurve: 'P-256' } as const

function subtle(): SubtleCrypto {
  const s = globalThis.crypto?.subtle
  if (!s) throw new Error('Web Crypto indisponible (page servie en HTTPS requise).')
  return s
}

export interface KeyPairJwk {
  publicKey: JsonWebKey
  privateKey: JsonWebKey
}

export async function generateKeyPair(): Promise<KeyPairJwk> {
  const pair = await subtle().generateKey(ECDH, true, ['deriveKey'])
  return {
    publicKey: await subtle().exportKey('jwk', pair.publicKey),
    privateKey: await subtle().exportKey('jwk', pair.privateKey),
  }
}

/** Clé AES partagée : maPrivée × saPublique (symétrique des deux côtés). */
export async function deriveSharedKey(myPrivate: JsonWebKey, theirPublic: JsonWebKey): Promise<CryptoKey> {
  const priv = await subtle().importKey('jwk', myPrivate, ECDH, false, ['deriveKey'])
  const pub = await subtle().importKey('jwk', theirPublic, ECDH, false, [])
  return subtle().deriveKey(
    { name: 'ECDH', public: pub },
    priv,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

function toB64(bytes: Uint8Array): string {
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s)
}

function fromB64(b64: string): Uint8Array<ArrayBuffer> {
  const s = atob(b64)
  const out = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i)
  return out
}

export async function seal(key: CryptoKey, data: unknown): Promise<{ iv: string; ct: string }> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const plain = new TextEncoder().encode(JSON.stringify(data))
  const ct = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv }, key, plain))
  return { iv: toB64(iv), ct: toB64(ct) }
}

/** `null` si le message est falsifié, pas pour nous, ou illisible. */
export async function open<T = unknown>(key: CryptoKey, iv: string, ct: string): Promise<T | null> {
  try {
    const plain = await subtle().decrypt({ name: 'AES-GCM', iv: fromB64(iv) }, key, fromB64(ct))
    return JSON.parse(new TextDecoder().decode(plain)) as T
  } catch {
    return null
  }
}

/** Même clé publique ? (comparaison des coordonnées). */
export function samePublicKey(a: JsonWebKey | undefined, b: JsonWebKey | undefined): boolean {
  return Boolean(a && b && a.x === b.x && a.y === b.y && a.crv === b.crv)
}
