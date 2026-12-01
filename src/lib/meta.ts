import { useEffect, useState } from 'react'
import type { CardCounts } from './types'

export interface MetaResult {
  tournament: string
  date: string
  format: string | null
  players: number | null
  placement: number | null
  tournamentUrl: string | null
  /** Région du tournoi (One Piece Top Decks) */
  region?: string | null
  /** Nom donné au deck par la source (One Piece Top Decks) */
  name?: string | null
  /** Bilan [victoires, défaites, nuls] (Limitless) */
  record?: [number, number, number]
}

export type DeckSource = 'Egman' | 'Limitless' | 'OP Top Decks'

/** Un deck de tournoi récent (top cut), dédoublonné : `results` liste ses apparitions. */
export interface MetaDeck {
  id: string
  leader: string
  cards: CardCounts
  colors: string[]
  source: string
  /** Toutes les sources où cette liste apparaît (rempli par mergeDecks) */
  sources?: string[]
  url: string
  results: MetaResult[]
}

export interface MetaData {
  updatedAt: string
  since: string
  source: string
  error: string | null
  /** Popularité par leader sur la période (absent des anciens fichiers) */
  leaders?: Record<string, { entries: number; topCut: number; events: number }>
  decks: MetaDeck[]
}

/** Fichiers de decks lus par l'onglet Suggestions, un par source. */
export const SUGGESTION_FILES = ['meta-decks.json', 'limitless-decks.json', 'topdecks-decks.json'] as const

export const SOURCE_LABEL: Record<string, string> = {
  Egman: 'Régionaux, CS et ChinoizeCup (Egman)',
  Limitless: 'En ligne et boutiques (Limitless)',
  'OP Top Decks': 'Tournois locaux (OP Top Decks)',
}

/** Rassemble les decks des différentes sources ; une même liste trouvée deux fois cumule ses résultats. */
export function mergeDecks(lists: MetaDeck[][]): MetaDeck[] {
  const byId = new Map<string, MetaDeck>()
  for (const list of lists)
    for (const d of list) {
      const prev = byId.get(d.id)
      if (prev && prev.leader === d.leader) {
        prev.results.push(...d.results)
        if (!prev.sources!.includes(d.source)) prev.sources!.push(d.source)
      } else byId.set(prev ? `${d.id}-${d.source}` : d.id, { ...d, sources: [d.source], results: [...d.results] })
    }
  const all = [...byId.values()]
  for (const d of all) d.results.sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '') || (a.placement ?? 99) - (b.placement ?? 99))
  return all
}

/** Résultat dans un régional, un Championship, une Treasure Cup, un CS… (ou un tournoi d'au moins 256 joueurs). */
export function isMajorResult(r: MetaResult) {
  return /regional|championship|treasure cup|world|\bCS\b/i.test(r.tournament) || (r.players ?? 0) >= 256
}

/** Classement relatif (0 = vainqueur) : une 17e place sur 1 536 vaut mieux qu'une 4e sur 60. */
const relPlace = (r: MetaResult) => ((r.placement ?? 32) - 1) / Math.max(r.players ?? 64, 8)

/** Résultats du plus prestigieux au moins prestigieux : grands tournois d'abord, puis classement relatif, puis date. */
export function rankResults(results: MetaResult[]): MetaResult[] {
  return [...results].sort((a, b) => Number(isMajorResult(b)) - Number(isMajorResult(a)) || relPlace(a) - relPlace(b) || (b.date ?? '').localeCompare(a.date ?? ''))
}

/** Part des joueurs (0 à 1) qui jouent ce leader, d'après les stats mondiales ; 0 s'il n'y apparaît pas. */
export function leaderShare(leader: string, world: { players: number; leaders: Record<string, { players: number }> } | null | undefined) {
  if (!world?.players) return null
  return (world.leaders[leader]?.players ?? 0) / world.players
}

interface DeckFile {
  error: string | null
  since?: string
  decks: MetaDeck[]
}

/** Charge toutes les sources de decks ; une source indisponible n'empêche pas d'afficher les autres. */
export function useSuggestionDecks() {
  const [state, setState] = useState<{ decks: MetaDeck[] | null; errors: string[]; since: string | null }>({ decks: null, errors: [], since: null })
  useEffect(() => {
    let alive = true
    Promise.all(
      SUGGESTION_FILES.map((f) =>
        fetch(`${import.meta.env.BASE_URL}data/${f}`)
          .then((r) => (r.ok ? (r.json() as Promise<DeckFile>) : Promise.reject(new Error(`HTTP ${r.status}`))))
          .then(
            (d) => ({ file: f, decks: d.decks ?? [], error: d.error, since: d.since ?? null }),
            (e: Error) => ({ file: f, decks: [] as MetaDeck[], error: e.message, since: null }),
          ),
      ),
    ).then((res) => {
      if (!alive) return
      const since = res.map((r) => r.since).filter((x): x is string => !!x).sort()[0] ?? null
      setState({ decks: mergeDecks(res.map((r) => r.decks)), errors: res.filter((r) => r.error).map((r) => `${r.file.replace('.json', '')} : ${r.error}`), since })
    })
    return () => {
      alive = false
    }
  }, [])
  return state
}

export function useMetaDecks() {
  const [state, setState] = useState<{ data: MetaData | null; error: string | null }>({ data: null, error: null })
  useEffect(() => {
    let alive = true
    fetch(`${import.meta.env.BASE_URL}data/meta-decks.json`)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`)
        return r.json() as Promise<MetaData>
      })
      .then(
        (data) => alive && setState({ data, error: data.error }),
        (e: Error) => alive && setState({ data: null, error: e.message }),
      )
    return () => {
      alive = false
    }
  }, [])
  return state
}
