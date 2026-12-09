import { describe, expect, it } from 'vitest'
import { usePartyStore } from '../core/party'
import { decideSeat } from './seating'
import { claimTv, type LockManagerLike } from './tvLock'

describe('un joueur par téléphone (bug « korto » + « korto 2 »)', () => {
  const players = [{ id: 'old', name: 'korto' }]

  it('même pseudo, ancien téléphone hors ligne : il reprend sa place au lieu de créer « korto 2 »', () => {
    expect(decideSeat(players, () => false, 'new', 'Korto')).toEqual({ kind: 'takeover', from: 'old' })
  })

  it('même pseudo, ancien téléphone encore connecté : refusé', () => {
    expect(decideSeat(players, () => true, 'new', 'korto').kind).toBe('refuse')
  })

  it('même téléphone : rien à faire ; nouveau pseudo : nouveau joueur', () => {
    expect(decideSeat(players, () => true, 'old', 'korto')).toEqual({ kind: 'known' })
    expect(decideSeat(players, () => false, 'x', 'Léa')).toEqual({ kind: 'new' })
  })

  it('la reprise garde gorgées, jetons et historique', () => {
    usePartyStore.setState({ players: [], events: [], requests: [], board: null })
    const s = usePartyStore.getState()
    s.addPlayer('old', 'korto')
    s.addPlayer('b', 'Tom')
    s.applyRound([{ pid: 'old', drink: 3, win: 0, reason: 'x' }])
    s.replacePlayerId('old', 'new')
    const st = usePartyStore.getState()
    expect(st.players.map((p) => p.id)).toEqual(['new', 'b'])
    expect(st.players[0]).toMatchObject({ name: 'korto', drunk: 3, stock: 7 })
    expect(st.events.every((e) => e.pid !== 'old')).toBe(true)
    // Et il n'y a toujours qu'un seul « korto »
    s.addPlayer('new', 'korto')
    expect(usePartyStore.getState().players.filter((p) => p.name.startsWith('korto'))).toHaveLength(1)
  })
})

/** Faux gestionnaire de verrous : `steal` fait échouer le détenteur précédent, comme navigator.locks. */
function fakeLocks(): LockManagerLike {
  let holder: { reject: (e: Error) => void } | null = null
  return {
    request(_name, { steal }, cb) {
      return new Promise((resolve, reject) => {
        if (holder && steal) holder.reject(new Error('AbortError'))
        holder = { reject }
        cb().then(resolve, reject)
      })
    },
  }
}

describe('une seule télé par salon (bug des cartes différentes)', () => {
  it('ouvrir une 2e télé dans le même navigateur met la 1re en pause', async () => {
    const locks = fakeLocks()
    let firstLost = false
    let secondLost = false
    claimTv(() => (firstLost = true), locks)
    claimTv(() => (secondLost = true), locks)
    await Promise.resolve()
    await Promise.resolve()
    expect(firstLost).toBe(true)
    expect(secondLost).toBe(false)
  })

  it('rendre la main volontairement ne déclenche pas la pause', async () => {
    const locks = fakeLocks()
    let lost = false
    const release = claimTv(() => (lost = true), locks)
    release()
    await Promise.resolve()
    expect(lost).toBe(false)
  })
})
