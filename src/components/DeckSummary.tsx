import type { CardIndex } from '../lib/cards'
import { deckProfile } from '../lib/deck'
import type { CardCounts } from '../lib/types'

/** Résumé compact en haut d'un deck : counters +1000 / +2000 et courbe de coûts (leader exclu). */
export function DeckSummary({ cards, index }: { cards: CardCounts; index: CardIndex }) {
  const p = deckProfile(cards, index)
  if (!p.curve.length) return null
  const max = Math.max(...p.curve.map((c) => c.qty))
  const hasEvents = p.curve.some((c) => c.events > 0)

  return (
    <div className="deck-summary">
      <div className="counter-chips">
        <div className="counter-chip">
          <strong>{p.counter1k}</strong>
          <span className="muted small">counter +1k</span>
        </div>
        <div className="counter-chip">
          <strong>{p.counter2k}</strong>
          <span className="muted small">counter +2k</span>
        </div>
        <div className="counter-chip">
          <strong>{p.noCounter}</strong>
          <span className="muted small" title="Personnages sans counter">sans counter</span>
        </div>
      </div>

      <figure className="cost-curve" aria-label="Nombre de cartes par coût">
        <div className="bars">
          {p.curve.map((c) => (
            <div key={c.cost} className="bar-col" title={`Coût ${c.cost} : ${c.qty} carte${c.qty > 1 ? 's' : ''}${c.events ? ` (dont ${c.events} événement/lieu)` : ''}`}>
              <span className={`bar-qty ${c.qty ? '' : 'muted'}`}>{c.qty}</span>
              <div className="bar" style={{ height: `${max ? (c.qty / max) * 100 : 0}%` }}>
                {c.events > 0 && <div className="bar-events" style={{ height: `${(c.events / c.qty) * 100}%` }} />}
              </div>
              <span className="bar-cost">{c.cost}</span>
            </div>
          ))}
        </div>
        <figcaption className="muted small">
          Cartes par coût
          {hasEvents && (
            <>
              {' · '}
              <span className="legend-swatch chars" /> personnages <span className="legend-swatch events" /> événements / lieux
            </>
          )}
          {p.unknown > 0 && ` · ${p.unknown} carte${p.unknown > 1 ? 's' : ''} inconnue${p.unknown > 1 ? 's' : ''} non comptée${p.unknown > 1 ? 's' : ''}`}
        </figcaption>
      </figure>
    </div>
  )
}
