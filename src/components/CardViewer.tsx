import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { CATEGORY_FR, COLOR_FR } from '../lib/cards'
import { CardViewerContext } from '../lib/cardViewer'
import { changeQty, setManualPrice } from '../lib/db'
import { useCollection } from '../lib/hooks'
import { cardPrice, cardmarketSearchUrl, euros, parsePriceInput, usePrices } from '../lib/prices'
import type { Card } from '../lib/types'
import { useFrenchTexts } from '../lib/worldStats'
import { CardImage, ColorDot, QtyStepper } from './CardView'

/** Fournit la popup de détail : un clic sur une image de carte l'ouvre, partout dans l'app. */
export function CardViewerProvider({ children }: { children: ReactNode }) {
  const [card, setCard] = useState<Card | null>(null)
  return (
    <CardViewerContext.Provider value={setCard}>
      {children}
      {card && <CardDetailDialog card={card} onClose={() => setCard(null)} />}
    </CardViewerContext.Provider>
  )
}

function CardDetailDialog({ card, onClose }: { card: Card; onClose: () => void }) {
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
            <div className="row wrap">
              <a className="btn ghost" href={cardmarketSearchUrl(card.code)} target="_blank" rel="noreferrer">
                Cardmarket
              </a>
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
