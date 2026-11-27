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
