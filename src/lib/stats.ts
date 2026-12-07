import type { BatchLine, Round, Tournament } from './types'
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

export interface LeaderRecord {
  /** Tournois (hors séries saisies en lot) */
  tournaments: number
  /** Séries hors tournoi (simulateur…) */
  sessions: number
  all: Record3
  first: Record3
  second: Record3
  /** Par leader adverse, du meilleur au pire */
  matchups: Matchup[]
}

export type ResultSource = 'all' | 'tournament' | 'sim'

export const isSim = (t: Tournament) => t.kind === 'sim'

/** Toutes les parties d'un tournoi ou d'une série : rondes, plus les lignes en lot dépliées en parties. */
export function roundsOf(t: Tournament): Round[] {
  const out = [...(t.rounds ?? [])]
  for (const b of t.batch ?? []) {
    const n = (k: number) => Math.max(0, Math.floor(k || 0))
    for (const [result, k] of [['W', b.w], ['L', b.l], ['D', b.d]] as const) for (let i = 0; i < n(k); i++) out.push({ opponent: b.opponent, result, order: b.order })
  }
  return out
}

/** Date (AAAA-MM-JJ) d'il y a `days` jours, en heure locale. */
export const daysAgo = (days: number, now = new Date()) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - days).toLocaleDateString('sv-SE')

/** Filtre par source (tournois, séries hors tournoi) et par période (`days` derniers jours, null = tout). */
export function filterResults(list: Tournament[], source: ResultSource, days: number | null, now = new Date()) {
  const since = days == null ? null : daysAgo(days, now)
  return list.filter((t) => !t.deletedAt && (source === 'all' || (source === 'sim') === isSim(t)) && (since == null || t.date >= since))
}

/** Bilan de mes tournois et séries avec un leader (ou tous mes leaders si `leader` est null). */
export function leaderRecord(tournaments: Tournament[], leader: string | null): LeaderRecord {
  const mine = tournaments.filter((t) => !t.deletedAt && (leader == null || t.leader === leader))
  const rounds = mine.flatMap(roundsOf)
  const byOpp = new Map<string, Round[]>()
  for (const r of rounds) if (r.opponent) byOpp.set(r.opponent, [...(byOpp.get(r.opponent) ?? []), r])
  const matchups = [...byOpp].map(([opponent, rs]) => ({ opponent, ...record(rs), first: record(rs.filter((r) => r.order === 'first')), second: record(rs.filter((r) => r.order === 'second')) }))
  matchups.sort((a, b) => (b.winRate ?? 0) - (a.winRate ?? 0) || b.games - a.games || a.opponent.localeCompare(b.opponent))
  return {
    tournaments: mine.filter((t) => !isSim(t)).length,
    sessions: mine.filter(isSim).length,
    all: record(rounds),
    first: record(rounds.filter((r) => r.order === 'first')),
    second: record(rounds.filter((r) => r.order === 'second')),
    matchups,
  }
}

/** Lundi (AAAA-MM-JJ) de la semaine d'une date AAAA-MM-JJ. */
export function weekOf(date: string) {
  const d = new Date(`${date}T12:00`)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d.toLocaleDateString('sv-SE')
}

export interface WeekRecord extends Record3 {
  /** Lundi de la semaine */
  week: string
  tournament: Record3
  sim: Record3
}

/** Bilan semaine par semaine, la plus récente d'abord (semaines sans partie omises). */
export function weeklyRecord(tournaments: Tournament[], leader: string | null): WeekRecord[] {
  const byWeek = new Map<string, { t: Round[]; s: Round[] }>()
  for (const t of tournaments) {
    if (t.deletedAt || (leader != null && t.leader !== leader)) continue
    const w = weekOf(t.date)
    const cur = byWeek.get(w) ?? { t: [], s: [] }
    ;(isSim(t) ? cur.s : cur.t).push(...roundsOf(t))
    byWeek.set(w, cur)
  }
  return [...byWeek]
    .map(([week, { t, s }]) => ({ week, ...record([...t, ...s]), tournament: record(t), sim: record(s) }))
    .filter((w) => w.games > 0)
    .sort((a, b) => b.week.localeCompare(a.week))
}

/** Total d'une liste de lignes en lot. */
export function batchRecord(lines: BatchLine[]): Record3 {
  const w = lines.reduce((s, b) => s + (b.w || 0), 0)
  const l = lines.reduce((s, b) => s + (b.l || 0), 0)
  const d = lines.reduce((s, b) => s + (b.d || 0), 0)
  const games = w + l + d
  return { w, l, d, games, winRate: games ? Math.round((w / games) * 100) : null }
}

const ORDER_WORDS: Record<string, 'first' | 'second'> = { '1er': 'first', '1st': 'first', first: 'first', premier: 'first', otp: 'first', '1': 'first', '2e': 'second', '2nd': 'second', '2eme': 'second', '2ème': 'second', second: 'second', otd: 'second', '2': 'second' }

/**
 * Lit une liste collée, une ligne par adversaire :
 *  `OP11-041 7-3` · `Nami 7-3` · `OP11-041 1er 4-1` · `OP11-041 2e 3-2-1` (nuls en 3e)
 *  `OP11-041 4-1 3-2` = en premier 4-1, en second 3-2.
 * `resolve` transforme le texte du leader (code ou nom) en code, ou null s'il est inconnu.
 */
export function parseBatchText(text: string, resolve: (raw: string) => string | null): { lines: BatchLine[]; errors: string[] } {
  const lines: BatchLine[] = []
  const errors: string[] = []
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) continue
    // Le code du leader (OP11-041) ressemble à un score : on cherche le score après lui.
    const skip = line.match(/^[A-Z]{1,4}\d{0,3}-\d{3}/i)?.[0].length ?? 0
    const scores = [...line.slice(skip).matchAll(/(?<![\w-])(\d+)\s*[-/:]\s*(\d+)(?:\s*[-/:]\s*(\d+))?/g)]
    if (!scores.length) {
      errors.push(`${line} (score introuvable, ex. 7-3)`)
      continue
    }
    let head = line.slice(0, skip + (scores[0].index ?? 0)).replace(/[\s,;:]+$/, '')
    let order: BatchLine['order'] = null
    const m = head.match(/[\s,;:(]+(1er|1st|first|premier|otp|2e|2nd|2[eè]me|second|otd)\)?$/i)
    if (m) {
      order = ORDER_WORDS[m[1].toLowerCase()] ?? null
      head = head.slice(0, m.index).trim()
    }
    head = head.replace(/[\s,;:]+$/, '')
    const opponent = resolve(head)
    if (!opponent) {
      errors.push(`${line} (leader « ${head || '?'} » inconnu)`)
      continue
    }
    const toLine = (s: RegExpMatchArray, o: BatchLine['order']): BatchLine => ({ opponent, order: o, w: Number(s[1]), l: Number(s[2]), d: Number(s[3] ?? 0) })
    if (scores.length >= 2 && !order) lines.push(toLine(scores[0], 'first'), toLine(scores[1], 'second'))
    else lines.push(toLine(scores[0], order))
  }
  return { lines, errors }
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
