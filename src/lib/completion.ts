import type { CardCounts, Deck } from './types'

export interface CompletionLine {
  code: string
  needed: number
  owned: number
  missing: number
  isLeader: boolean
}

export interface Completion {
  /** Exemplaires possédés (plafonnés au besoin du deck) / exemplaires demandés */
  owned: number
  needed: number
  percent: number
  lines: CompletionLine[]
  missing: CompletionLine[]
}

/** Total possédé par code, toutes variantes confondues (une parallèle compte pour la carte de base). */
export function countsByCode(entries: { cardId: string; qty: number }[]): CardCounts {
  const out: CardCounts = {}
  for (const e of entries) {
    if (e.qty <= 0) continue
    const code = e.cardId.replace(/_.*$/, '')
    out[code] = (out[code] ?? 0) + e.qty
  }
  return out
}

/**
 * Complétion d'un deck par exemplaire : un deck qui demande 4 exemplaires d'une carte
 * possédée en 2 compte 2/4. Le leader compte pour 1.
 */
export function deckCompletion(deck: Pick<Deck, 'leader' | 'cards'>, owned: CardCounts): Completion {
  const lines: CompletionLine[] = []
  if (deck.leader) {
    const has = Math.min(1, owned[deck.leader] ?? 0)
    lines.push({ code: deck.leader, needed: 1, owned: has, missing: 1 - has, isLeader: true })
  }
  for (const [code, needed] of Object.entries(deck.cards)) {
    if (needed <= 0) continue
    const has = Math.min(needed, owned[code] ?? 0)
    lines.push({ code, needed, owned: has, missing: needed - has, isLeader: false })
  }
  const needed = lines.reduce((s, l) => s + l.needed, 0)
  const have = lines.reduce((s, l) => s + l.owned, 0)
  return {
    owned: have,
    needed,
    percent: needed ? Math.round((have / needed) * 1000) / 10 : 0,
    lines,
    missing: lines.filter((l) => l.missing > 0),
  }
}
