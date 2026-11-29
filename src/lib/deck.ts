import type { CardIndex } from './cards'
import type { ParsedLine } from './decklist'
import type { Card, CardCounts } from './types'

/** Transforme une liste importée en deck : le leader est détecté, les parallèles ramenées à leur code. */
export function entriesToDeck(entries: ParsedLine[], index: CardIndex) {
  let leader: string | null = null
  const cards: CardCounts = {}
  for (const e of entries) {
    const card = index.byId.get(e.cardId) ?? index.byCode.get(e.code)
    if (!leader && card?.category === 'Leader') {
      leader = e.code
      continue
    }
    cards[e.code] = (cards[e.code] ?? 0) + e.qty
  }
  return { leader, cards }
}

export function variantLabel(card: Pick<Card, 'variant'>) {
  return card.variant ? `Parallèle ${card.variant}` : 'Base'
}

export interface DeckProfile {
  /** Nombre d'exemplaires avec un counter +1000 / +2000 (personnages surtout) */
  counter1k: number
  counter2k: number
  /** Exemplaires de personnages sans counter */
  noCounter: number
  /** Exemplaires par coût, du plus petit au plus grand coût affiché (trous compris) */
  curve: { cost: number; qty: number; events: number }[]
  /** Exemplaires dont la carte est inconnue de la base (pas de coût) */
  unknown: number
}

/** Profil d'un deck : counters et courbe de coûts, leader exclu. */
export function deckProfile(cards: CardCounts, index: Pick<CardIndex, 'byCode'>): DeckProfile {
  let counter1k = 0
  let counter2k = 0
  let noCounter = 0
  let unknown = 0
  const byCost = new Map<number, { qty: number; events: number }>()
  for (const [code, qty] of Object.entries(cards)) {
    if (qty <= 0) continue
    const card = index.byCode.get(code)
    if (!card || card.cost == null) {
      unknown += qty
      continue
    }
    if (card.counter === 1000) counter1k += qty
    else if (card.counter === 2000) counter2k += qty
    else if (card.category === 'Character') noCounter += qty
    const slot = byCost.get(card.cost) ?? { qty: 0, events: 0 }
    slot.qty += qty
    if (card.category !== 'Character') slot.events += qty
    byCost.set(card.cost, slot)
  }
  const costs = [...byCost.keys()]
  const curve: DeckProfile['curve'] = []
  if (costs.length) {
    const min = Math.min(1, ...costs)
    const max = Math.max(...costs)
    for (let c = min; c <= max; c++) curve.push({ cost: c, ...(byCost.get(c) ?? { qty: 0, events: 0 }) })
  }
  return { counter1k, counter2k, noCounter, curve, unknown }
}
