import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { db } from './db'
import { countsByCode } from './completion'
import { PREF_PREFIX } from './channel'
import { getSyncStatus, subscribeSync } from './syncController'
import type { CardCounts, CollectionEntry, Deck, Tournament } from './types'

const EMPTY: CollectionEntry[] = []

/** Collection en direct : se met à jour toute seule quand IndexedDB change. */
export function useCollection() {
  const entries = useLiveQuery(() => db.collection.toArray(), [], EMPTY)
  const byId: Record<string, number> = {}
  const manualById: Record<string, number> = {}
  for (const e of entries) {
    byId[e.cardId] = e.qty
    if (e.manualPrice != null) manualById[e.cardId] = e.manualPrice
  }
  const byCode: CardCounts = countsByCode(entries)
  return { entries, byId, byCode, manualById }
}

export function useDecks(): Deck[] | undefined {
  return useLiveQuery(async () => (await db.decks.orderBy('updatedAt').reverse().toArray()).filter((d) => !d.deletedAt), [])
}

/** Préférence simple gardée dans le navigateur (affichage grille/liste, filtres…). */
export function usePref<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(`${PREF_PREFIX}${key}`)
      return raw == null ? initial : (JSON.parse(raw) as T)
    } catch {
      return initial
    }
  })
  useEffect(() => {
    localStorage.setItem(`${PREF_PREFIX}${key}`, JSON.stringify(value))
  }, [key, value])
  return [value, setValue] as const
}

/** Pour chaque code, la liste des decks qui l'utilisent (leader compris). */
export function usageByCode(decks: Deck[]): Map<string, Deck[]> {
  const map = new Map<string, Deck[]>()
  for (const d of decks) {
    const codes = new Set([...Object.keys(d.cards), ...(d.leader ? [d.leader] : [])])
    for (const c of codes) map.set(c, [...(map.get(c) ?? []), d])
  }
  return map
}

export function useTournaments(): Tournament[] | undefined {
  return useLiveQuery(async () => (await db.tournaments.orderBy('date').reverse().toArray()).filter((t) => !t.deletedAt), [])
}

/** État de la synchro (connecté, en cours, erreur…), mis à jour en direct. */
export function useSyncStatus() {
  return useSyncExternalStore(subscribeSync, getSyncStatus)
}
