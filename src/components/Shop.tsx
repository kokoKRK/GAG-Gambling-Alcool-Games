import { useEffect, useState } from 'react'
import {
  BET_BOOSTS,
  CARD_SKINS,
  CURRENCY,
  SIDE_BETS,
  SIP_PACKS,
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
  const buySipPack = usePartyStore((s) => s.buySipPack)
  const giftSip = usePartyStore((s) => s.giftSip)
  const placeSideBet = usePartyStore((s) => s.placeSideBet)
  const spendCoins = usePartyStore((s) => s.spendCoins)
  const grantCoins = usePartyStore((s) => s.grantCoins)
  const activeBets = usePartyStore((s) => s.activeBets)
  const focusPlayerId = usePartyStore((s) => s.focusPlayerId)
  const syncCloudProfile = usePartyStore((s) => s.syncCloudProfile)
  const session = useAuthStore((s) => s.session)
  const profile = useAuthStore((s) => s.profile)
  const refreshProfile = useAuthStore((s) => s.refreshProfile)

  const [buyerId, setBuyerId] = useState(players[0]?.id ?? '')
  const [giftTo, setGiftTo] = useState(players[1]?.id ?? '')
  const [busy, setBusy] = useState(false)
  const buyer = players.find((p) => p.id === buyerId)

  useEffect(() => {
    if (!session || !profile || !focusPlayerId) return
    setBuyerId(focusPlayerId)
    syncCloudProfile(focusPlayerId, profile)
  }, [session, profile, focusPlayerId, syncCloudProfile])

  async function runCloudPurchase(
    rpc: 'buy_skin' | 'buy_sip_pack' | 'set_active_skin',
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

  async function onBuySipPack(sips: number, price: number) {
    if (!session) {
      buySipPack(buyerId, sips, price)
      return
    }
    await runCloudPurchase('buy_sip_pack', { p_sips: sips, p_price: price })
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
        <button type="button" className={styles.back} onClick={() => setScreen('lobby')}>
          ← Lobby
        </button>
        <p>Ajoute des joueurs au lobby avant d’ouvrir la boutique.</p>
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
        <p>
          Monnaie virtuelle {CURRENCY} uniquement. Skins, gorgées à offrir, paris de soirée.
        </p>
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
        <h2>Gorgées à redistribuer</h2>
        <div className={styles.grid}>
          {SIP_PACKS.map((pack) => (
            <article key={pack.id} className={styles.card}>
              <h3>{pack.name}</h3>
              <p>{pack.blurb}</p>
              <p className={styles.price}>
                {pack.price} {CURRENCY} → {pack.sips} gorgées
              </p>
              <button
                type="button"
                className={styles.btn}
                disabled={busy || !buyer || buyer.coins < pack.price}
                onClick={() => void onBuySipPack(pack.sips, pack.price)}
              >
                Acheter
              </button>
            </article>
          ))}
        </div>
        {buyer && buyer.sipBank > 0 && (
          <div className={styles.gift}>
            <p>
              Stock de {buyer.name} : <strong>{buyer.sipBank}</strong> gorgée(s)
            </p>
            <label>
              Offrir à
              <select value={giftTo} onChange={(e) => setGiftTo(e.target.value)}>
                {players
                  .filter((p) => p.id !== buyerId)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </select>
            </label>
            <button type="button" className={styles.btn} onClick={() => giftSip(buyerId, giftTo, 1)}>
              Offrir 1 gorgée
            </button>
          </div>
        )}
      </section>

      <section className={styles.section}>
        <h2>Boosts de soirée</h2>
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
                  if (boost.effect.type === 'sipShield' && boost.effect.sipsAbsorbed > 0) {
                    // Bouclier v1 : crédite des gorgées en stock (à ne pas boire — tu les « absorbes »)
                    usePartyStore
                      .getState()
                      .buySipPack(buyerId, boost.effect.sipsAbsorbed, 0)
                  }
                  if (boost.effect.type === 'winMultiplier') {
                    grantCoins(buyerId, Math.floor(boost.price * 0.2))
                  }
                  window.alert(`${boost.name} activé pour ${buyer?.name}.`)
                }}
              >
                Activer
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
