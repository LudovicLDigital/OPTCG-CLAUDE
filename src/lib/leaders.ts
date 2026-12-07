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

/**
 * Retrouve un leader depuis du texte tapé ou collé : code (`OP18-060`, éventuellement suivi du nom),
 * nom exact, ou morceau de nom s'il ne désigne qu'un seul leader. Sinon null (inconnu ou ambigu).
 */
export function resolveLeader(raw: string, leaders: Card[]): string | null {
  const t = raw.trim()
  if (!t) return null
  const code = t.match(/^([A-Z]{1,4}\d{0,3}-\d{3})/i)?.[1]?.toUpperCase()
  if (code) return leaders.some((l) => l.code === code) ? code : null
  const low = t.toLowerCase()
  const exact = leaders.filter((l) => l.name.toLowerCase() === low)
  if (exact.length === 1) return exact[0].code
  if (exact.length > 1) return null
  const partial = leaders.filter((l) => l.name.toLowerCase().includes(low))
  return partial.length === 1 ? partial[0].code : null
}
