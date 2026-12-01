import { useMemo } from 'react'
import type { Card } from './types'
import { useDataFile, useWorldStats, type WorldStats } from './worldStats'
import { majorLists, useMajorEvents } from './majors'

/** Résumé quotidien des prix (scripts/fetch-market.mjs). */
export interface MarketCard {
  /** Cardmarket, en euros : [tendance, plus bas, moyenne des ventes, moy. 1 j, moy. 7 j, moy. 30 j] */
  cm: (number | null)[] | null
  /** TCGplayer, en dollars : [market, plus bas, moyen, plus haut] */
  tcg: (number | null)[] | null
  /** Variations en % : [Cardmarket 7 j, Cardmarket 30 j, TCGplayer 7 j, TCGplayer 30 j] */
  d: (number | null)[]
}

export interface MarketData {
  updatedAt: string
  cmDate: string | null
  tcgDate: string | null
  history: boolean
  error: string | null
  cards: Record<string, MarketCard>
}

/** Une série de l'historique : dates triées et, par carte, un point [prix, plus bas] ou null par date. */
export interface PriceSeries {
  dates: string[]
  p: Record<string, ([number | null, number | null] | null)[]>
}

export interface MarketHistory {
  cm: PriceSeries
  tcg: PriceSeries
}

export const useMarket = () => useDataFile<MarketData>('market.json')

const setKey = (s: string) => (s || 'autres').replace(/[^A-Za-z0-9-]/g, '_')
export const useMarketHistory = (card: Card) => useDataFile<MarketHistory>(`market-history/${setKey(card.set)}.json`)

export type Source = 'cm' | 'tcg'
export type Period = 7 | 30

export const SOURCE_LABEL: Record<Source, string> = { cm: 'Cardmarket', tcg: 'TCGplayer' }

const eur = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' })
const usd = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'USD' })
export const money = (n: number, source: Source) => (source === 'cm' ? eur : usd).format(n)
export const pct = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %`

/** Prix de référence d'une carte : tendance Cardmarket ou « market » TCGplayer. */
export function currentPrice(m: MarketCard | undefined, source: Source): number | null {
  return (source === 'cm' ? m?.cm?.[0] : m?.tcg?.[0]) ?? null
}

/** Variation sur la période, ou null si l'historique ne remonte pas assez loin. */
export function periodChange(m: MarketCard | undefined, source: Source, period: Period): number | null {
  return m?.d[(source === 'cm' ? 0 : 2) + (period === 7 ? 0 : 1)] ?? null
}

/** Raretés suivies par le marché (V1) : les communes, peu communes et rares de base sont ignorées. */
const LOW_RARITIES = new Set(['C', 'UC', 'R'])
export const isTracked = (card: Card) => card.variant > 0 || !LOW_RARITIES.has(card.rarity)

/**
 * Popularité en tournoi : part des decklists (Limitless sur 30 jours, plus les listes classées des régionaux) qui jouent la carte (en %).
 * Un leader compte pour les decks qu'il mène. Une parallèle a la popularité de la carte de base.
 */
export function playShares(world: WorldStats | null | undefined, extra: { leader: string; cards: Record<string, number> }[] = []): Map<string, number> {
  const out = new Map<string, number>()
  if (!world && !extra.length) return out
  let total = 0
  const decks = new Map<string, number>()
  for (const [leader, s] of Object.entries(world?.leaders ?? {})) {
    total += s.decklists
    decks.set(leader, (decks.get(leader) ?? 0) + s.decklists)
    for (const [code, [n]] of Object.entries(s.cards)) decks.set(code, (decks.get(code) ?? 0) + n)
  }
  // Listes classées des régionaux et autres grands tournois officiels
  for (const l of extra) {
    total++
    decks.set(l.leader, (decks.get(l.leader) ?? 0) + 1)
    for (const code of Object.keys(l.cards)) decks.set(code, (decks.get(code) ?? 0) + 1)
  }
  if (!total) return out
  for (const [code, n] of decks) out.set(code, Math.round((n / total) * 1000) / 10)
  return out
}

/** Popularité en tournoi de chaque carte (Limitless + régionaux), recalculée quand les données arrivent. */
export function usePlayShares(enabled = true) {
  const { data: world } = useWorldStats()
  const { data: majors } = useMajorEvents()
  return useMemo(() => (enabled ? playShares(world, majorLists(majors?.events)) : new Map<string, number>()), [enabled, world, majors])
}

/** Trie les cartes par popularité en tournoi décroissante ; à égalité, l'ordre d'origine est conservé. */
export function byPlayShare<T extends { code: string }>(cards: T[], shares: Map<string, number>): T[] {
  return cards
    .map((c, i) => ({ c, i, s: shares.get(c.code) ?? 0 }))
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map((x) => x.c)
}

/** Critères des tops (expliqués dans l'onglet). */
export const MOVER_RULES = {
  /** Prix minimum pour figurer dans un top */
  minPrice: 3,
  /** Jouée dans au moins ce % des decks de tournoi… */
  minShare: 2,
  /** …ou carte de collection chère (au moins ce prix) */
  collectorPrice: 30,
  /** Variation minimale en valeur, pour écarter les mouvements de quelques centimes */
  minMove: 0.5,
}

export interface Mover {
  card: Card
  price: number
  change: number
  share: number
}

/**
 * Top des hausses et des baisses : cartes suivies, assez chères, et populaires (jouées en tournoi ou cartes
 * de collection chères), classées par variation en %. À variation égale, la plus jouée passe devant.
 */
export function topMovers(cards: Card[], market: MarketData | null, shares: Map<string, number>, source: Source, period: Period, limit = 10, playedOnly = false) {
  const list: Mover[] = []
  if (!market) return { up: list, down: list, candidates: 0 }
  const r = MOVER_RULES
  for (const card of cards) {
    if (!isTracked(card)) continue
    const m = market.cards[card.id]
    const price = currentPrice(m, source)
    const change = periodChange(m, source, period)
    if (price == null || price < r.minPrice) continue
    const share = shares.get(card.code) ?? 0
    if (share < r.minShare && (playedOnly || price < r.collectorPrice)) continue
    if (change == null) continue
    const before = price / (1 + change / 100)
    if (Math.abs(price - before) < r.minMove) continue
    list.push({ card, price, change, share })
  }
  const up = list.filter((x) => x.change > 0).sort((a, b) => b.change - a.change || b.share - a.share)
  const down = list.filter((x) => x.change < 0).sort((a, b) => a.change - b.change || b.share - a.share)
  return { up: up.slice(0, limit), down: down.slice(0, limit), candidates: list.length }
}

export interface SeriesStats {
  first: number | null
  last: number | null
  min: { value: number; date: string } | null
  max: { value: number; date: string } | null
  avg: number | null
  change: number | null
  points: { date: string; price: number | null; low: number | null }[]
}

/** Points et statistiques d'une carte sur les `days` derniers jours (0 = tout l'historique). */
export function seriesStats(series: PriceSeries | undefined, id: string, days: number): SeriesStats {
  const list = series?.p[id] ?? []
  const dates = series?.dates ?? []
  const lastDate = dates.length ? Date.parse(dates[dates.length - 1]) : 0
  const points: SeriesStats['points'] = []
  dates.forEach((date, i) => {
    if (days && lastDate - Date.parse(date) > days * 864e5) return
    const p = list[i]
    if (p && (p[0] != null || p[1] != null)) points.push({ date, price: p[0], low: p[1] })
  })
  const priced = points.filter((p) => p.price != null) as { date: string; price: number }[]
  if (!priced.length) return { first: null, last: null, min: null, max: null, avg: null, change: null, points }
  let min = priced[0]
  let max = priced[0]
  for (const p of priced) {
    if (p.price < min.price) min = p
    if (p.price > max.price) max = p
  }
  const first = priced[0].price
  const last = priced[priced.length - 1].price
  return {
    first,
    last,
    min: { value: min.price, date: min.date },
    max: { value: max.price, date: max.date },
    avg: Math.round((priced.reduce((s, p) => s + p.price, 0) / priced.length) * 100) / 100,
    change: priced.length > 1 ? Math.round(((last - first) / first) * 1000) / 10 : null,
    points,
  }
}

export const cardmarketUrl = (card: Card) => `https://www.cardmarket.com/fr/OnePiece/Products/Search?searchString=${encodeURIComponent(card.code)}`
export const tcgplayerUrl = (card: Card) => `https://www.tcgplayer.com/search/one-piece-card-game/product?q=${encodeURIComponent(card.code)}&productLineName=one-piece-card-game`
