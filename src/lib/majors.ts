import type { CardCounts } from './types'
import { useDataFile } from './worldStats'

/** Une place classée d'un grand tournoi ; `cards` est null quand la liste n'est pas publiée. */
export interface MajorResult {
  placement: number
  leader: string
  colors: string[]
  cards: CardCounts | null
}

/** Régional, Championship, Treasure Cup… (Egman Deck Builder, « Large Official Event »). */
export interface MajorEvent {
  id: string
  name: string
  date: string
  players: number | null
  rounds: number | null
  format: string | null
  url: string | null
  /** Joueurs inscrits par leader (les leaders regroupés en « Other » n'y sont pas) */
  leaders: Record<string, number>
  /** Joueurs qualifiés en phase finale par leader */
  topCut: Record<string, number>
  results: MajorResult[]
}

export interface MajorData {
  updatedAt: string
  since: string
  source: string
  error: string | null
  events: MajorEvent[]
}

export const useMajorEvents = () => useDataFile<MajorData>('major-events.json')

const sum = (o: Record<string, number>) => Object.values(o).reduce((s, n) => s + n, 0)

/** Leaders les plus joués d'un tournoi, en % des inscrits. */
export function eventLeaderShares(e: MajorEvent, limit = 8) {
  const total = e.players || sum(e.leaders)
  if (!total) return []
  return Object.entries(e.leaders)
    .map(([code, n]) => ({ code, players: n, share: Math.round((n / total) * 1000) / 10, topCut: e.topCut[code] ?? 0 }))
    .sort((a, b) => b.players - a.players)
    .slice(0, limit)
}

export interface MajorBest {
  event: MajorEvent
  placement: number
  cards: CardCounts | null
}

export interface MajorLeaderStat {
  /** Joueurs inscrits avec ce leader */
  entries: number
  /** Joueurs inscrits dans les tournois dont la répartition est connue */
  total: number
  /** Qualifiés en phase finale avec ce leader */
  topCut: number
  /** Tournois où il apparaît */
  events: number
  /** Tournois recensés */
  allEvents: number
  /** Meilleurs résultats, place relative à la taille du tournoi */
  best: MajorBest[]
  /** Listes classées publiées */
  lists: CardCounts[]
}

/** Résultats d'un leader dans les grands tournois officiels. */
export function majorLeaderStats(events: MajorEvent[], leader: string, bestCount = 5): MajorLeaderStat {
  const out: MajorLeaderStat = { entries: 0, total: 0, topCut: 0, events: 0, allEvents: events.length, best: [], lists: [] }
  for (const e of events) {
    const n = e.leaders[leader] ?? 0
    const mine = e.results.filter((r) => r.leader === leader)
    if (sum(e.leaders)) out.total += e.players || sum(e.leaders)
    out.entries += n
    out.topCut += e.topCut[leader] ?? 0
    if (n || mine.length) out.events++
    for (const r of mine) {
      out.best.push({ event: e, placement: r.placement, cards: r.cards })
      if (r.cards) out.lists.push(r.cards)
    }
  }
  const size = (b: MajorBest) => b.event.players ?? 1000
  out.best.sort((a, b) => a.placement / size(a) - b.placement / size(b) || size(b) - size(a))
  out.best = out.best.slice(0, bestCount)
  return out
}

/** Ajoute des listes à un décompte { code: [decks, exemplaires] } (format des stats Limitless). */
export function addLists(base: Record<string, [number, number]> | undefined, baseCount: number, lists: CardCounts[]) {
  const cards: Record<string, [number, number]> = {}
  for (const [code, [n, q]] of Object.entries(base ?? {})) cards[code] = [n, q]
  for (const l of lists)
    for (const [code, q] of Object.entries(l)) {
      const e = (cards[code] ??= [0, 0])
      e[0]++
      e[1] += q
    }
  return { cards, decklists: baseCount + lists.length }
}

/** Toutes les listes classées publiées des grands tournois, avec leur leader. */
export function majorLists(events: MajorEvent[] | null | undefined) {
  const out: { leader: string; cards: CardCounts }[] = []
  for (const e of events ?? []) for (const r of e.results) if (r.cards) out.push({ leader: r.leader, cards: r.cards })
  return out
}
