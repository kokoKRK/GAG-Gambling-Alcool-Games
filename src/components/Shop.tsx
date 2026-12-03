import { useEffect, useState } from 'react'
import {
  BET_BOOSTS,
  CARD_SKINS,
  CURRENCY,
  SIDE_BETS,
} from '../shop/catalog'
import type { SkinId } from '../shop/types'
import { usePartyStore } from '../store/partyStore'
import { useAuthStore } from '../store/authStore'
import { supabase } from '../lib/supabase'
import { CardView } from './CardView'
import styles from './Shop.module.css'

export function Shop() {
  const players = usePartyStore((s) => s.players)
  const setScreen = usePartyStore((s) => s.setScreen)
  const buySkin = usePartyStore((s) => s.buySkin)
  const setActiveSkin = usePartyStore((s) => s.setActiveSkin)
  const placeSideBet = usePartyStore((s) => s.placeSideBet)
  const spendCoins = usePartyStore((s) => s.spendCoins)
  const buyChipSkin = usePartyStore((s) => s.buyChipSkin)
  const setChipSkin = usePartyStore((s) => s.setChipSkin)
  const activeBets = usePartyStore((s) => s.activeBets)
  const focusPlayerId = usePartyStore((s) => s.focusPlayerId)
  const syncCloudProfile = usePartyStore((s) => s.syncCloudProfile)
  const session = useAuthStore((s) => s.session)
  const profile = useAuthStore((s) => s.profile)
  const refreshProfile = useAuthStore((s) => s.refreshProfile)

  const [buyerId, setBuyerId] = useState(players[0]?.id ?? '')
  const [busy, setBusy] = useState(false)
  const buyer = players.find((p) => p.id === buyerId)

  useEffect(() => {
    if (!session || !profile || !focusPlayerId) return
    setBuyerId(focusPlayerId)
    syncCloudProfile(focusPlayerId, profile)
  }, [session, profile, focusPlayerId, syncCloudProfile])

  async function runCloudPurchase(
    rpc: 'buy_skin' | 'set_active_skin',
    params: Record<string, string | number>,
  ): Promise<boolean> {
    if (!session || !supabase) return false
    setBusy(true)
    const { error } = await supabase.rpc(rpc, params)
    if (error) {
      window.alert(`Achat impossible : ${error.message}`)
      setBusy(false)
      return false
    }
    await refreshProfile()
    const fresh = useAuthStore.getState().profile
    const localPlayerId = focusPlayerId ?? buyerId
    if (fresh && localPlayerId) syncCloudProfile(localPlayerId, fresh)
    setBusy(false)
    return true
  }

  async function onBuySkin(skinId: SkinId, price: number) {
    if (!session) {
      buySkin(buyerId, skinId, price)
      return
    }
    await runCloudPurchase('buy_skin', { p_skin_id: skinId, p_price: price })
  }

  async function onSetActiveSkin(skinId: SkinId) {
    if (!session) {
      setActiveSkin(buyerId, skinId)
      return
    }
    await runCloudPurchase('set_active_skin', { p_skin_id: skinId })
  }

  if (!players.length) {
    return (
      <div className={styles.page}>
        <button type="button" className={styles.back} onClick={() => setScreen('online')}>
          ← Salon
        </button>
        <p>
          Connecte-toi ou rejoins un salon en ligne pour accéder à la boutique et dépenser tes{' '}
          {CURRENCY}.
        </p>
        {!session && (
          <button type="button" className={styles.back} onClick={() => setScreen('auth')}>
            Aller à Compte
          </button>
        )}
      </div>
    )
  }

  return (
    <div className={styles.page}>
      <button type="button" className={styles.back} onClick={() => setScreen('home')}>
        ← Accueil
      </button>
      <header className={styles.head}>
        <h1>Boutique GAG</h1>
        <p>Tout se paie en {CURRENCY} — skins, boosts et paris de soirée. Aucun jeton séparé.</p>
      </header>

      <label className={styles.label}>
        Acheteur
        <select value={buyerId} onChange={(e) => setBuyerId(e.target.value)} disabled={Boolean(session)}>
          {players.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} — {p.coins} {CURRENCY}
            </option>
          ))}
        </select>
      </label>

      <section className={styles.section}>
        <h2>Skins de paquet</h2>
        <div className={styles.grid}>
          {CARD_SKINS.map((skin) => {
            const owned = buyer?.ownedSkins.includes(skin.id)
            const active = buyer?.activeSkin === skin.id
            return (
              <article key={skin.id} className={styles.card}>
                <div className={styles.preview}>
                  <CardView card={{ suit: '♠', rank: 'A' }} skin={skin.id} />
                  <CardView hidden skin={skin.id} />
                </div>
                <h3>{skin.name}</h3>
                <p>{skin.blurb}</p>
                <p className={styles.price}>
                  {skin.price === 0 ? 'Inclus' : `${skin.price} ${CURRENCY}`}
                </p>
                {owned ? (
                  <button
                    type="button"
                    className={active ? styles.activeBtn : styles.btn}
                    disabled={busy}
                    onClick={() => void onSetActiveSkin(skin.id as SkinId)}
                  >
                    {active ? 'Équipé' : 'Équiper'}
                  </button>
                ) : (
                  <button
                    type="button"
                    className={styles.btn}
                    disabled={busy || !buyer || (skin.price > 0 && buyer.coins < skin.price)}
                    onClick={() => void onBuySkin(skin.id as SkinId, skin.price)}
                  >
                    Acheter
                  </button>
                )}
              </article>
            )
          })}
        </div>
      </section>

      <section className={styles.section}>
        <h2>Skins de jetons</h2>
        <p className={styles.hint}>Style des jetons sur le tapis (couleurs = valeur casino).</p>
        <div className={styles.grid}>
          {(
            [
              { id: 'classic' as const, name: 'Classique', price: 0, blurb: 'Jetons casino standards.' },
              { id: 'brass' as const, name: 'Laiton', price: 150, blurb: 'Liseré laiton sur chaque jeton.' },
              { id: 'neon' as const, name: 'Néon', price: 280, blurb: 'Halo lumineux afterhours.' },
            ] as const
          ).map((item) => {
            const owned = buyer?.ownedChipSkins?.includes(item.id)
            const active = buyer?.chipSkin === item.id
            return (
              <article key={item.id} className={styles.card}>
                <h3>{item.name}</h3>
                <p>{item.blurb}</p>
                <p className={styles.price}>
                  {item.price === 0 ? 'Inclus' : `${item.price} ${CURRENCY}`}
                </p>
                {owned ? (
                  <button
                    type="button"
                    className={active ? styles.activeBtn : styles.btn}
                    onClick={() => setChipSkin(buyerId, item.id)}
                  >
                    {active ? 'Équipé' : 'Équiper'}
                  </button>
                ) : (
                  <button
                    type="button"
                    className={styles.btn}
                    disabled={!buyer || buyer.coins < item.price}
                    onClick={() => buyChipSkin(buyerId, item.id, item.price)}
                  >
                    Acheter
                  </button>
                )}
              </article>
            )
          })}
        </div>
      </section>

      <section className={styles.section}>
        <h2>Boosts de soirée</h2>
        <p className={styles.hint}>Effets de table payés en {CURRENCY} (session locale).</p>
        <div className={styles.grid}>
          {BET_BOOSTS.map((boost) => (
            <article key={boost.id} className={styles.card}>
              <h3>{boost.name}</h3>
              <p>{boost.blurb}</p>
              <p className={styles.price}>
                {boost.price} {CURRENCY}
              </p>
              <button
                type="button"
                className={styles.btn}
                disabled={!buyer || buyer.coins < boost.price}
                onClick={() => {
                  if (!spendCoins(buyerId, boost.price)) return
                  window.alert(`${boost.name} activé pour ${buyer?.name ?? 'toi'} (effet de soirée).`)
                }}
              >
                Acheter
              </button>
            </article>
          ))}
        </div>
      </section>

      <section className={styles.section}>
        <h2>Paris de soirée</h2>
        <p className={styles.hint}>Paris en {CURRENCY} sur des events de table — pas d’argent réel.</p>
        <div className={styles.grid}>
          {SIDE_BETS.map((bet) => {
            const live = activeBets.some((b) => b.offerId === bet.id && b.playerId === buyerId)
            return (
              <article key={bet.id} className={styles.card}>
                <h3>{bet.name}</h3>
                <p>{bet.blurb}</p>
                <p className={styles.price}>
                  Mise {bet.price} {CURRENCY} · payout ×{bet.payout}
                </p>
                <button
                  type="button"
                  className={styles.btn}
                  disabled={!buyer || buyer.coins < bet.price || live}
                  onClick={() => placeSideBet(buyerId, bet.id, bet.price, bet.payout)}
                >
                  {live ? 'Pari en cours' : 'Parier'}
                </button>
              </article>
            )
          })}
        </div>
      </section>
    </div>
  )
}
