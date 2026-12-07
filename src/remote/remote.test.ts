import { describe, expect, it } from 'vitest'
import { deriveSharedKey, generateKeyPair, open, samePublicKey, seal } from './crypto'
import { cleanName, joinUrl, parseLinkMessage, readJoinCode } from './protocol'

describe('crypto TV ⇄ téléphone', () => {
  it('la TV et le téléphone obtiennent la même clé et se lisent', async () => {
    const tv = await generateKeyPair()
    const phone = await generateKeyPair()
    const kTv = await deriveSharedKey(tv.privateKey, phone.publicKey)
    const kPhone = await deriveSharedKey(phone.privateKey, tv.publicKey)
    const sealed = await seal(kTv, { cards: [{ rank: 'A', suit: '♠' }] })
    expect(await open(kPhone, sealed.iv, sealed.ct)).toEqual({ cards: [{ rank: 'A', suit: '♠' }] })
  })

  it('un autre téléphone ne peut pas lire les cartes privées', async () => {
    const tv = await generateKeyPair()
    const alice = await generateKeyPair()
    const bob = await generateKeyPair()
    const toAlice = await deriveSharedKey(tv.privateKey, alice.publicKey)
    const bobKey = await deriveSharedKey(bob.privateKey, tv.publicKey)
    const sealed = await seal(toAlice, { secret: 1 })
    expect(await open(bobKey, sealed.iv, sealed.ct)).toBeNull()
  })

  it('un message modifié est rejeté', async () => {
    const a = await generateKeyPair()
    const b = await generateKeyPair()
    const k = await deriveSharedKey(a.privateKey, b.publicKey)
    const sealed = await seal(k, { a: 'hit', n: 1 })
    const bytes = atob(sealed.ct)
    const flipped = btoa(String.fromCharCode(bytes.charCodeAt(0) ^ 1) + bytes.slice(1))
    expect(await open(k, sealed.iv, flipped)).toBeNull()
  })

  it('compare les clés publiques', async () => {
    const a = await generateKeyPair()
    const b = await generateKeyPair()
    expect(samePublicKey(a.publicKey, a.publicKey)).toBe(true)
    expect(samePublicKey(a.publicKey, b.publicKey)).toBe(false)
    expect(samePublicKey(undefined, a.publicKey)).toBe(false)
  })
})

describe('protocole', () => {
  it('valide les messages entrants', () => {
    expect(parseLinkMessage({ t: 'ping', pid: 'abc' })).toEqual({ t: 'ping', pid: 'abc' })
    expect(parseLinkMessage({ t: 'ping' })).toBeNull()
    expect(parseLinkMessage({ t: 'hello', pid: 'p', name: 'Jade', pub: {} })?.t).toBe('hello')
    expect(parseLinkMessage({ t: 'hello', pid: 'p', name: '', pub: {} })).toBeNull()
    expect(parseLinkMessage({ t: 'act', pid: 'p', iv: 'x', ct: 'y'.repeat(5000) })).toBeNull()
    expect(parseLinkMessage({ t: 'nope' })).toBeNull()
    expect(parseLinkMessage('hello')).toBeNull()
  })

  it('nettoie les pseudos', () => {
    expect(cleanName('  Jade\u0007  ')).toBe('Jade')
    expect(cleanName('x'.repeat(40))).toHaveLength(16)
  })

  it('construit et relit le lien du QR code', () => {
    const url = joinUrl('K7RM2X', { origin: 'https://ex.app', pathname: '/GAG/' })
    expect(url).toBe('https://ex.app/GAG/?join=K7RM2X')
    expect(readJoinCode('?join=k7rm2x')).toBe('K7RM2X')
    expect(readJoinCode('?join=ab')).toBeNull()
    expect(readJoinCode('?tv=1')).toBeNull()
  })
})
