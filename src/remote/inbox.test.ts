import { describe, expect, it } from 'vitest'
import type { SipEvent } from '../core/sips'
import { inboxFor } from './hostStore'

const players = [
  { id: 'a', name: 'Léa', color: '#111' },
  { id: 'b', name: 'Tom', color: '#222' },
  { id: 'c', name: 'Sam', color: '#333' },
]

describe('inboxFor', () => {
  it('rien reçu : pas de pop-up', () => {
    expect(inboxFor([{ id: 1, at: 0, kind: 'drink', pid: 'b', n: 2, reason: 'x' }], players, 'b')).toBeUndefined()
  })

  it('regroupe les gorgées données à la suite par le même joueur', () => {
    const ev: SipEvent[] = [
      { id: 1, at: 1000, kind: 'give', pid: 'a', to: 'b', n: 1 },
      { id: 2, at: 1500, kind: 'give', pid: 'a', to: 'c', n: 1 },
      { id: 3, at: 2000, kind: 'give', pid: 'a', to: 'b', n: 1 },
    ]
    expect(inboxFor(ev, players, 'b')).toEqual({ id: 3, from: 'Léa', color: '#111', n: 2 })
    expect(inboxFor(ev, players, 'c')).toEqual({ id: 2, from: 'Léa', color: '#111', n: 1 })
  })

  it('un autre donneur repart de zéro', () => {
    const ev: SipEvent[] = [
      { id: 1, at: 1000, kind: 'give', pid: 'a', to: 'b', n: 1 },
      { id: 2, at: 1100, kind: 'give', pid: 'c', to: 'b', n: 1 },
    ]
    expect(inboxFor(ev, players, 'b')).toMatchObject({ id: 2, from: 'Sam', n: 1 })
  })
})
