import type { CardIndex } from './cards'
import { metaCardStats, worldCardStats, type MetaCardStat } from './stats'
import type { Card, CardCounts } from './types'
import { useMetaDecks } from './meta'
import { useWorldStats } from './worldStats'
import { addLists, majorLeaderStats, useMajorEvents } from './majors'

/** Critère de coût : même coût, coût à ±1, ou peu importe. */
export type CostRange = 'same' | 'near' | 'any'

export const COST_RANGE_LABEL: Record<CostRange, string> = { same: 'Même coût', near: 'Coût ±1', any: 'Tout coût' }

/** Critère de counter : identique, ou identique ou supérieur (une carte sans counter peut céder sa place à une +1000). */
export type CounterRange = 'same' | 'higher'

export const COUNTER_RANGE_LABEL: Record<CounterRange, string> = { same: 'Même contre', higher: 'Contre ≥' }

export interface Substitute {
  card: Card
  stat: MetaCardStat
  /** Exemplaires déjà dans le deck */
  inDeck: number
}

/**
 * Cartes de remplacement : parmi les cartes les plus jouées du leader, celles du même type
 * (personnage, événement, lieu) avec le même counter (ou un counter supérieur) et un coût proche, des plus jouées aux moins jouées.
 * Les cartes déjà présentes en 4 exemplaires dans le deck sont écartées.
 */
export function findSubstitutes(card: Card, stats: MetaCardStat[], index: Pick<CardIndex, 'byCode'>, deck: CardCounts, range: CostRange, counter: CounterRange = 'same', limit = 3): Substitute[] {
  const out: Substitute[] = []
  for (const stat of stats) {
    if (stat.code === card.code) continue
    const c = index.byCode.get(stat.code)
    if (!c || c.category !== card.category) continue
    const gain = (c.counter ?? 0) - (card.counter ?? 0)
    if (gain < 0 || (counter === 'same' && gain > 0)) continue
    if (range !== 'any' && card.cost != null && c.cost != null) {
      const gap = Math.abs(c.cost - card.cost)
      if (gap > (range === 'same' ? 0 : 1)) continue
    }
    const inDeck = deck[c.code] ?? 0
    // Déjà jouée à 4 : rien à échanger
    if (inDeck >= 4) continue
    out.push({ card: c, stat, inDeck })
    if (out.length >= limit) break
  }
  return out
}

/** Cartes les plus jouées d'un leader : decklists Limitless et listes classées des régionaux, sinon top 8 Egman (comme la page du leader). */
export function useLeaderCardStats(leader: string | null) {
  const { data: world } = useWorldStats()
  const { data: meta } = useMetaDecks()
  const { data: majors } = useMajorEvents()
  if (!leader) return { cards: [] as MetaCardStat[], loading: false }
  const w = world?.leaders[leader]
  const lists = majors ? majorLeaderStats(majors.events, leader).lists : []
  const merged = addLists(w?.cards, w?.decklists ?? 0, lists)
  if (merged.decklists) return { cards: worldCardStats(merged.cards, merged.decklists), loading: false }
  const egman = meta ? metaCardStats(meta.decks, leader).cards : []
  return { cards: egman, loading: !world || !meta }
}
