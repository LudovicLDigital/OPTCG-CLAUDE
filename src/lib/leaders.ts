import { useMemo } from 'react'
import type { CardIndex } from './cards'
import { COLOR_FR } from './cards'
import type { Card } from './types'

/** Tous les leaders (une ligne par code), les plus joués en méta d'abord si `popularity` est fourni. */
export function useLeaders(index: CardIndex, popularity?: Record<string, { entries: number }>) {
  return useMemo(() => {
    const list = [...index.byCode.values()].filter((c) => c.category === 'Leader')
    const pop = (c: Card) => popularity?.[c.code]?.entries ?? 0
    return list.sort((a, b) => pop(b) - pop(a) || b.code.localeCompare(a.code))
  }, [index, popularity])
}

export const leaderLabel = (c: Card) => `${c.code} · ${c.name} (${c.colors.map((x) => COLOR_FR[x] ?? x).join('/')})`
