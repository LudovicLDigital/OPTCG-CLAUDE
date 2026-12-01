import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { CATEGORY_FR, COLOR_FR, type CardIndex } from '../lib/cards'
import { CardViewerContext } from '../lib/cardViewer'
import { changeQty, db, setManualPrice, swapDeckCard } from '../lib/db'
import { useCollection, usePref } from '../lib/hooks'
import { COST_RANGE_LABEL, COUNTER_RANGE_LABEL, findSubstitutes, useLeaderCardStats, type CostRange, type CounterRange } from '../lib/substitutes'
import { cardPrice, cardmarketSearchUrl, euros, parsePriceInput, usePrices } from '../lib/prices'
import type { Card } from '../lib/types'
import { useFrenchTexts } from '../lib/worldStats'
import { CardImage, ColorDot, QtyStepper } from './CardView'

/** Fournit la popup de détail : un clic sur une image de carte l'ouvre, partout dans l'app. */
export function CardViewerProvider({ index, children }: { index: CardIndex; children: ReactNode }) {
  const [open, setOpen] = useState<{ card: Card; deckId?: string } | null>(null)
  const show = useCallback((card: Card, deckId?: string) => setOpen({ card, deckId }), [])
  return (
    <CardViewerContext.Provider value={show}>
      {children}
      {open && <CardDetailDialog key={open.card.id} card={open.card} deckId={open.deckId} index={index} onOpen={show} onClose={() => setOpen(null)} />}
    </CardViewerContext.Provider>
  )
}

function CardDetailDialog({ card, deckId, index, onOpen, onClose }: { card: Card; deckId?: string; index: CardIndex; onOpen: (card: Card, deckId?: string) => void; onClose: () => void }) {
  const { data: fr } = useFrenchTexts()
  const { data: prices } = usePrices()
  const { byId, byCode, manualById } = useCollection()
  const [name, effect, trigger] = fr?.cards[card.code] ?? []
  const effectText = effect || card.effect
  const triggerText = trigger || card.trigger
  const price = cardPrice(card, prices, manualById)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const stats: [string, string | number][] = []
  if (card.life != null) stats.push(['Vie', card.life])
  if (card.cost != null) stats.push(['Coût', card.cost])
  if (card.power != null) stats.push(['Puissance', card.power])
  if (card.counter != null) stats.push(['Contre', `+${card.counter}`])
  if (card.attribute) stats.push(['Attribut', card.attribute])

  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <div className="dialog wide card-detail" role="dialog" aria-modal="true" aria-label={name || card.name} onClick={(e) => e.stopPropagation()}>
        <button type="button" className="btn ghost icon close" aria-label="Fermer" onClick={onClose}>
          ×
        </button>
        <div className="card-detail-body">
          <CardImage card={card} className="big" zoom={false} />
          <div className="card-detail-text">
            <h2>{name || card.name}</h2>
            <p className="muted small row-name">
              <ColorDot colors={card.colors} /> {card.id.replace(/_p(\d+)$/, ' · parallèle $1')} · {card.rarity} · {CATEGORY_FR[card.category] ?? card.category} · {card.colors.map((c) => COLOR_FR[c] ?? c).join(' / ')}
            </p>
            {stats.length > 0 && (
              <div className="card-stats">
                {stats.map(([k, v]) => (
                  <span key={k}>
                    <span className="muted small">{k}</span> <strong>{v}</strong>
                  </span>
                ))}
              </div>
            )}
            {card.types.length > 0 && <p className="muted small">{card.types.join(' / ')}</p>}
            {effectText ? <p className="card-effect">{effectText}</p> : <p className="muted small">Pas d'effet.</p>}
            {triggerText && (
              <p className="card-effect">
                <span className="badge">Déclenchement</span> {triggerText}
              </p>
            )}
            {fr && !effect && card.effect && <p className="muted small">Texte officiel anglais : pas (encore) de version française sur le site Bandai.</p>}
            <p className="muted small">{card.series}</p>
            <div className="row wrap">
              <span className="muted small">Possédées</span>
              <QtyStepper qty={byId[card.id] ?? 0} label={`Exemplaires de ${card.name}`} onChange={(d) => changeQty(card.id, d)} />
              {(byCode[card.code] ?? 0) > (byId[card.id] ?? 0) && <span className="muted small">({byCode[card.code]} toutes versions)</span>}
            </div>
            <div className="price-block">
              <div className="row wrap">
                <span className="muted small">Cardmarket</span>
                {price.estimate != null ? (
                  <span className="price">
                    {euros(price.estimate)} <span className="muted small">tendance{price.low != null && ` · ${euros(price.low)} le plus bas`}</span>
                  </span>
                ) : (
                  <span className="muted small">pas d'estimation</span>
                )}
              </div>
              {/* La clé recrée le champ quand le prix enregistré change (chargement de la base, effacement…) */}
              <ManualPrice key={`${card.id}:${price.manual}`} cardId={card.id} value={price.manual} />
            </div>
            {deckId && card.category !== 'Leader' && <Substitutes card={card} deckId={deckId} index={index} byCode={byCode} onOpen={onOpen} />}
            <div className="row wrap">
              <a className="btn ghost" href={cardmarketSearchUrl(card.code)} target="_blank" rel="noreferrer">
                Cardmarket
              </a>
              <Link className="btn ghost" to={`/marche/${encodeURIComponent(card.id)}`} onClick={onClose}>
                Historique des prix
              </Link>
              {card.category === 'Leader' && (
                <Link className="btn" to={`/leader/${card.code}`} onClick={onClose}>
                  Stats du leader
                </Link>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

/** Saisie du prix manuel : enregistré en quittant le champ ou avec Entrée ; vide = effacé. */
function ManualPrice({ cardId, value }: { cardId: string; value: number | null }) {
  const [text, setText] = useState(value != null ? String(value).replace('.', ',') : '')
  const [invalid, setInvalid] = useState(false)

  function commit() {
    const v = parsePriceInput(text)
    if (v === undefined) return setInvalid(true)
    setInvalid(false)
    if (v !== value) void setManualPrice(cardId, v)
  }

  return (
    <div className="row wrap">
      <label className="muted small" htmlFor={`manual-${cardId}`}>
        Mon prix
      </label>
      <input
        id={`manual-${cardId}`}
        className={`input price-input ${invalid ? 'invalid' : ''}`}
        inputMode="decimal"
        placeholder="ex. 10,50"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      />
      <span className="muted small">€</span>
      {value != null && (
        <button type="button" className="btn ghost" onClick={() => setManualPrice(cardId, null)}>
          Effacer
        </button>
      )}
      {invalid && <span className="small warn">Prix illisible</span>}
    </div>
  )
}

/** Cartes de remplacement, quand la fiche est ouverte depuis un deck qui contient la carte. */
function Substitutes({ card, deckId, index, byCode, onOpen }: { card: Card; deckId: string; index: CardIndex; byCode: Record<string, number>; onOpen: (card: Card, deckId?: string) => void }) {
  const deck = useLiveQuery(() => db.decks.get(deckId), [deckId])
  const { cards: stats, loading } = useLeaderCardStats(deck?.leader ?? null)
  const { data: fr } = useFrenchTexts()
  const [range, setRange] = usePref<CostRange>('subs.cost', 'same')
  const [counter, setCounter] = usePref<CounterRange>('subs.counter', 'higher')
  const inDeck = deck?.cards[card.code] ?? 0
  if (!deck || !inDeck) return null

  const subs = findSubstitutes(card, stats, index, deck.cards, range, counter)
  const base = card.counter ? `contre +${card.counter}` : 'sans contre'
  const criteria = [CATEGORY_FR[card.category] ?? card.category, counter === 'same' ? base : card.counter ? `${base} ou plus` : 'tout contre']

  async function swap(to: Card, qty: number) {
    const n = await swapDeckCard(deckId, card.code, to.code, qty)
    // Toutes les copies remplacées : la fiche passe à la nouvelle carte
    if (n && n >= inDeck) onOpen(to, deckId)
  }

  return (
    <div className="subs">
      <strong className="small">Remplacer par</strong>
      <div className="row wrap subs-filters">
        <div className="segmented" role="group" aria-label="Coût des remplaçantes">
          {(Object.keys(COST_RANGE_LABEL) as CostRange[]).map((r) => (
            <button key={r} type="button" className={range === r ? 'on' : ''} onClick={() => setRange(r)}>
              {COST_RANGE_LABEL[r]}
            </button>
          ))}
        </div>
        <div className="segmented" role="group" aria-label="Contre des remplaçantes">
          {(Object.keys(COUNTER_RANGE_LABEL) as CounterRange[]).map((r) => (
            <button key={r} type="button" className={counter === r ? 'on' : ''} onClick={() => setCounter(r)}>
              {COUNTER_RANGE_LABEL[r]}
            </button>
          ))}
        </div>
      </div>
      <p className="muted small">
        Parmi les cartes les plus jouées du leader · {criteria.join(' · ')}
        {range !== 'any' && card.cost != null && ` · coût ${range === 'same' ? card.cost : `${Math.max(0, card.cost - 1)} à ${card.cost + 1}`}`}
      </p>
      {!deck.leader ? (
        <p className="muted small">Choisis un leader pour le deck pour voir des cartes de remplacement.</p>
      ) : loading ? (
        <p className="muted small">Chargement des stats du leader…</p>
      ) : !stats.length ? (
        <p className="muted small">Pas encore de stats de tournoi pour ce leader.</p>
      ) : !subs.length ? (
        <p className="muted small">Aucune carte jouée avec ce leader ne correspond.{(range !== 'any' || counter === 'same') && ' Élargis les critères.'}</p>
      ) : (
        <div className="subs-list">
          {subs.map((s) => {
            const owned = byCode[s.card.code] ?? 0
            const room = Math.min(inDeck, 4 - s.inDeck)
            return (
              <div key={s.card.code} className="sub">
                <CardImage card={s.card} zoom={false} className="sub-img" />
                <div className="sub-text">
                  <button type="button" className="link-button row-name" onClick={() => onOpen(s.card, deckId)}>
                    {fr?.cards[s.card.code]?.[0] || s.card.name}
                  </button>
                  <span className="muted small">
                    {s.card.code} · coût {s.card.cost ?? '—'}
                    {s.card.power != null && ` · ${s.card.power}`}
                    {s.card.category === 'Character' && ` · ${s.card.counter ? `contre +${s.card.counter}` : 'sans contre'}`}
                  </span>
                  <span className="muted small">
                    {s.stat.share}% des decks · ×{s.stat.avg.toLocaleString('fr-FR')}
                  </span>
                  <span className={`small ${owned >= inDeck ? 'ok-text' : owned ? 'partial-text' : 'muted'}`}>
                    {owned ? `${owned} possédée${owned > 1 ? 's' : ''}` : 'Pas possédée'}
                    {s.inDeck > 0 && ` · ${s.inDeck} dans le deck`}
                  </span>
                  <div className="row wrap">
                    {room > 1 && (
                      <button type="button" className="btn ghost small-btn" onClick={() => swap(s.card, 1)}>
                        Échanger 1
                      </button>
                    )}
                    <button type="button" className="btn small-btn" onClick={() => swap(s.card, room)}>
                      Échanger{room > 1 ? ` ×${room}` : ''}
                    </button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
