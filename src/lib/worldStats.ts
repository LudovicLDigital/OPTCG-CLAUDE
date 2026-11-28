import { useEffect, useState } from 'react'
import type { CardCounts } from './types'

/** Lecture d'un fichier de public/data, mis à jour chaque nuit par la GitHub Action. */
export function useDataFile<T>(file: string) {
  const [state, setState] = useState<{ data: T | null; error: string | null }>({ data: null, error: null })
  useEffect(() => {
    let alive = true
    fetch(`${import.meta.env.BASE_URL}data/${file}`)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`)
        return r.json() as Promise<T>
      })
      .then(
        (data) => alive && setState({ data, error: (data as { error?: string | null }).error ?? null }),
        (e: Error) => alive && setState({ data: null, error: e.message }),
      )
    return () => {
      alive = false
    }
  }, [file])
  return state
}

export interface BestFinish {
  tournament: string
  date: string
  players: number
  placing: number
  record: [number, number, number]
  url: string
  cards: CardCounts
}

export interface WorldLeaderStat {
  players: number
  wins: number
  losses: number
  ties: number
  /** Joueurs finissant dans le premier quart de leur tournoi */
  top: number
  events: number
  decklists: number
  /** Par leader adverse : [victoires, défaites, nuls] */
  matchups: Record<string, [number, number, number]>
  /** Par carte : [decks qui la jouent, exemplaires au total] */
  cards: Record<string, [number, number]>
  best: BestFinish[]
}

export interface WorldStats {
  updatedAt: string
  since: string
  days: number
  minPlayers: number
  source: string
  error: string | null
  tournaments: number
  players: number
  leaders: Record<string, WorldLeaderStat>
}

export const useWorldStats = () => useDataFile<WorldStats>('leader-stats.json')

/** Textes français : { CODE: [nom, effet, déclenchement] } */
export const useFrenchTexts = () => useDataFile<{ error: string | null; cards: Record<string, [string, string, string | null]> }>('cards-fr.json')

/** Taux de victoire en % sur les matchs décidés (les nuls ne comptent pas), ou null. */
export const winRate = (w: number, l: number) => (w + l ? Math.round((w / (w + l)) * 1000) / 10 : null)
