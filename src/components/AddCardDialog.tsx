import { useDeferredValue, useMemo, useState } from 'react'
import type { CardIndex } from '../lib/cards'
import { CATEGORY_FR, COLOR_FR } from '../lib/cards'
import { changeDeckCardQty, setDeckLeader } from '../lib/db'
import type { Card, CardCounts, Deck } from '../lib/types'
import { CardImage, ColorDot, QtyStepper } from './CardView'

const LIMIT = 60

/** Recherche de cartes pour les ajouter au deck, avec la quantité dans le deck et le nombre possédé. */
export function AddCardDialog({ deck, index, owned, onClose }: { deck: Deck; index: CardIndex; owned: CardCounts; onClose: () => void }) {
  const [query, setQuery] = useState('')
  const q = useDeferredValue(query.trim().toLowerCase())
  const leader = deck.leader ? index.byCode.get(deck.leader) : undefined
  const [allColors, setAllColors] = useState(false)
  const leaderColorsOnly = !allColors

  const total = Object.values(deck.cards).reduce((s, n) => s + n, 0)

  // Sans recherche : les cartes déjà dans le deck, pour ajuster ou retirer rapidement.
  const inDeck = useMemo(
    () =>
      Object.keys(deck.cards)
        .map((code) => index.byCode.get(code))
        .filter((c): c is Card => !!c)
        .sort((a, b) => (a.cost ?? 0) - (b.cost ?? 0) || a.code.localeCompare(b.code)),
    [deck.cards, index],
  )

  const results = useMemo(() => {
    const base = index.all.filter((c) => c.variant === 0 || !index.byCode.get(c.code) || index.byCode.get(c.code) === c)
    return base
      .filter((c) => {
        // Sans leader, on propose d'abord les leaders ; avec un leader, les autres cartes.
        if (leader && c.category === 'Leader') return false
        if (leaderColorsOnly && leader && !c.colors.some((col) => leader.colors.includes(col))) return false
        if (!q) return false
        return `${c.code} ${c.name} ${c.types.join(' ')}`.toLowerCase().includes(q)
      })
      .sort((a, b) => (a.category === 'Leader' ? 0 : 1) - (b.category === 'Leader' ? 0 : 1) || (a.cost ?? 0) - (b.cost ?? 0) || a.code.localeCompare(b.code))
  }, [index, q, leader, leaderColorsOnly])

  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <div className="dialog wide" role="dialog" aria-modal="true" aria-label="Ajouter des cartes" onClick={(e) => e.stopPropagation()}>
        <div className="row between">
          <h2>Ajouter des cartes</h2>
          <span className={`small ${total > 50 ? 'warn' : 'muted'}`}>{total}/50 cartes</span>
        </div>
        <input className="input" type="search" autoFocus placeholder={leader ? 'Nom, code ou type (ex. Nami, OP01-016, Straw Hat)' : 'Commence par chercher ton leader'} value={query} onChange={(e) => setQuery(e.target.value)} />
        {leader && (
          <label className="toggle">
            <input type="checkbox" checked={leaderColorsOnly} onChange={(e) => setAllColors(!e.target.checked)} /> Couleurs du leader seulement ({leader.colors.map((c) => COLOR_FR[c] ?? c).join(' / ')})
          </label>
        )}
        <div className="card-list add-list">
          {!q && inDeck.length === 0 && <p className="muted small pad">Tape un nom, un code ou un type pour chercher.</p>}
          {!q && inDeck.length > 0 && <p className="muted small pad">Dans le deck ({inDeck.length} carte{inDeck.length > 1 ? 's' : ''} différente{inDeck.length > 1 ? 's' : ''}) :</p>}
          {!q && inDeck.map((c) => <ResultRow key={c.id} card={c} deck={deck} owned={owned[c.code] ?? 0} />)}
          {q && results.length === 0 && <p className="muted small pad">Aucune carte trouvée.</p>}
          {results.slice(0, LIMIT).map((c) => (
            <ResultRow key={c.id} card={c} deck={deck} owned={owned[c.code] ?? 0} />
          ))}
          {results.length > LIMIT && <p className="muted small pad">{results.length - LIMIT} autres résultats : précise ta recherche.</p>}
        </div>
        <div className="row end">
          <button type="button" className="btn primary" onClick={onClose}>
            Terminé
          </button>
        </div>
      </div>
    </div>
  )
}

function ResultRow({ card, deck, owned }: { card: Card; deck: Deck; owned: number }) {
  const isLeader = card.category === 'Leader'
  const inDeck = isLeader ? (deck.leader === card.code ? 1 : 0) : (deck.cards[card.code] ?? 0)
  return (
    <div className={`list-row ${inDeck ? 'owned' : ''}`}>
      <CardImage card={card} className="thumb" />
      <div className="grow row-text">
        <span className="row-name">
          {card.name} <ColorDot colors={card.colors} />
        </span>
        <span className="muted small">
          <code>{card.code}</code> · {CATEGORY_FR[card.category] ?? card.category}
          {card.cost != null && ` · coût ${card.cost}`} · {owned ? `${owned} possédée${owned > 1 ? 's' : ''}` : 'non possédée'}
        </span>
      </div>
      {isLeader ? (
        <button type="button" className={`btn ${inDeck ? 'ghost' : ''}`} disabled={!!inDeck} onClick={() => setDeckLeader(deck.id, card.code)}>
          {inDeck ? 'Leader' : 'Choisir'}
        </button>
      ) : (
        <QtyStepper qty={inDeck} label={`Exemplaires de ${card.name} dans le deck`} max={4} onChange={(d) => changeDeckCardQty(deck.id, card.code, d)} />
      )}
    </div>
  )
}
