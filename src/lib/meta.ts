import { useEffect, useState } from 'react'
import type { CardCounts } from './types'

export interface MetaResult {
  tournament: string
  date: string
  format: string | null
  players: number | null
  placement: number | null
  tournamentUrl: string | null
}

/** Un deck de tournoi récent (top cut), dédoublonné : `results` liste ses apparitions. */
export interface MetaDeck {
  id: string
  leader: string
  cards: CardCounts
  colors: string[]
  source: string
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
