import type { Round, Tournament } from './types'
import type { MetaDeck } from './meta'

export interface Record3 {
  w: number
  l: number
  d: number
  games: number
  /** Victoires / matchs (les nuls comptent comme matchs joués), en %, ou null sans match */
  winRate: number | null
}

export function record(rounds: Round[]): Record3 {
  const w = rounds.filter((r) => r.result === 'W').length
  const l = rounds.filter((r) => r.result === 'L').length
  const d = rounds.filter((r) => r.result === 'D').length
  const games = w + l + d
  return { w, l, d, games, winRate: games ? Math.round((w / games) * 100) : null }
}

export const recordText = (r: Record3) => `${r.w}V-${r.l}D${r.d ? `-${r.d}N` : ''}`

export interface Matchup extends Record3 {
  opponent: string
  first: Record3
  second: Record3
}

export type OrderAdvice = { order: 'first' | 'second' | 'even'; first: number; second: number } | null

/**
 * Conseil premier/second d'après mes matchs : seulement avec au moins `min` matchs de chaque côté.
 * Moins de 5 points d'écart = « peu importe ».
 */
export function orderAdvice(first: Record3, second: Record3, min = 3): OrderAdvice {
  if (first.games < min || second.games < min || first.winRate == null || second.winRate == null) return null
  const diff = first.winRate - second.winRate
  return { order: Math.abs(diff) < 5 ? 'even' : diff > 0 ? 'first' : 'second', first: first.winRate, second: second.winRate }
}

export interface LeaderRecord {
  /** Nombre de tournois (hors parties libres) */
  tournaments: number
  /** Nombre de parties libres */
  casual: number
  all: Record3
  first: Record3
  second: Record3
  /** Par leader adverse, du meilleur au pire */
  matchups: Matchup[]
}

/** Bilan de mes tournois et parties libres avec un leader (ou tous mes leaders si `leader` est null). */
export function leaderRecord(tournaments: Tournament[], leader: string | null): LeaderRecord {
  const mine = tournaments.filter((t) => !t.deletedAt && (leader == null || t.leader === leader))
  const rounds = mine.flatMap((t) => t.rounds)
  const byOpp = new Map<string, Round[]>()
  for (const r of rounds) if (r.opponent) byOpp.set(r.opponent, [...(byOpp.get(r.opponent) ?? []), r])
  const matchups = [...byOpp].map(([opponent, rs]) => ({ opponent, ...record(rs), first: record(rs.filter((r) => r.order === 'first')), second: record(rs.filter((r) => r.order === 'second')) }))
  matchups.sort((a, b) => (b.winRate ?? 0) - (a.winRate ?? 0) || b.games - a.games || a.opponent.localeCompare(b.opponent))
  return {
    tournaments: mine.filter((t) => t.kind !== 'casual').length,
    casual: mine.filter((t) => t.kind === 'casual').length,
    all: record(rounds),
    first: record(rounds.filter((r) => r.order === 'first')),
    second: record(rounds.filter((r) => r.order === 'second')),
    matchups,
  }
}

export interface MetaCardStat {
  code: string
  /** Part des decks classés qui jouent la carte, en % */
  share: number
  /** Nombre moyen d'exemplaires quand elle est jouée */
  avg: number
}

/**
 * Cartes les plus jouées par les decks classés (top 8) d'un leader.
 * Chaque liste compte autant de fois qu'elle a été classée.
 */
export function metaCardStats(decks: MetaDeck[], leader: string) {
  const lists = decks.filter((d) => d.leader === leader)
  let placings = 0
  const seen = new Map<string, { n: number; copies: number }>()
  for (const d of lists) {
    const weight = Math.max(1, d.results.length)
    placings += weight
    for (const [code, qty] of Object.entries(d.cards)) {
      const s = seen.get(code) ?? { n: 0, copies: 0 }
      s.n += weight
      s.copies += qty * weight
      seen.set(code, s)
    }
  }
  const cards: MetaCardStat[] = [...seen].map(([code, s]) => ({ code, share: Math.round((s.n / placings) * 100), avg: Math.round((s.copies / s.n) * 10) / 10 }))
  cards.sort((a, b) => b.share - a.share || b.avg - a.avg || a.code.localeCompare(b.code))
  return { lists: lists.length, placings, cards }
}

/** Liste « type » : les cartes jouées par au moins la moitié des decks, arrondies, dans la limite de 50 cartes. */
export function typicalList(cards: MetaCardStat[]): Record<string, number> {
  const out: Record<string, number> = {}
  let total = 0
  for (const c of cards) {
    if (c.share < 50) break
    const q = Math.min(4, Math.max(1, Math.round(c.avg)), 50 - total)
    if (q <= 0) break
    out[c.code] = q
    total += q
  }
  return out
}

/** Cartes les plus jouées d'après les decklists Limitless d'un leader ({ code: [decks, exemplaires] }). */
export function worldCardStats(cards: Record<string, [number, number]>, decklists: number): MetaCardStat[] {
  const out = Object.entries(cards).map(([code, [n, copies]]) => ({ code, share: Math.round((n / Math.max(1, decklists)) * 100), avg: Math.round((copies / n) * 10) / 10 }))
  return out.sort((a, b) => b.share - a.share || b.avg - a.avg || a.code.localeCompare(b.code))
}

export interface WorldMatchup {
  opponent: string
  w: number
  l: number
  t: number
  /** matchs décidés (hors nuls) */
  games: number
  winRate: number
}

/** Matchups du meilleur au pire ; les miroirs sont exclus. */
export function worldMatchups(matchups: Record<string, [number, number, number]>, self: string): WorldMatchup[] {
  return Object.entries(matchups)
    .filter(([opp]) => opp !== self)
    .map(([opponent, [w, l, t]]) => ({ opponent, w, l, t, games: w + l, winRate: w + l ? Math.round((w / (w + l)) * 100) : 0 }))
    .filter((m) => m.games > 0)
    .sort((a, b) => b.winRate - a.winRate || b.games - a.games)
}
