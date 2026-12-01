import { useSyncExternalStore } from 'react'
import { PREF_PREFIX } from './channel'

/** Onglets principaux de l'app, dans l'ordre d'affichage. */
export const TABS = [
  { id: 'collection', label: 'Collection', path: '/collection' },
  { id: 'decks', label: 'Decks', path: '/decks' },
  { id: 'suggestions', label: 'Suggestions', path: '/suggestions' },
  { id: 'valeur', label: 'Valeur', path: '/valeur' },
  { id: 'marche', label: 'Marché', path: '/marche' },
  { id: 'tournois', label: 'Tournois', path: '/tournois' },
] as const

export type TabId = (typeof TABS)[number]['id']

/** Sur petit écran, seuls ces onglets restent visibles ; les autres passent dans le menu ☰. */
export const MAX_PRIORITY_TABS = 3
export const DEFAULT_PRIORITY: TabId[] = ['collection', 'decks', 'suggestions']

const KEY = `${PREF_PREFIX}nav-priority`
const listeners = new Set<() => void>()

/** Garde les onglets connus, sans doublon, dans l'ordre de TABS, au plus 3 (au moins 1). */
export function normalizePriority(ids: unknown): TabId[] {
  if (!Array.isArray(ids)) return DEFAULT_PRIORITY
  const wanted = new Set(ids)
  const out = TABS.map((t) => t.id).filter((id) => wanted.has(id)).slice(0, MAX_PRIORITY_TABS)
  return out.length ? out : DEFAULT_PRIORITY
}

function read(): TabId[] {
  try {
    const raw = localStorage.getItem(KEY)
    return raw == null ? DEFAULT_PRIORITY : normalizePriority(JSON.parse(raw))
  } catch {
    return DEFAULT_PRIORITY
  }
}

let current = read()

export function setPriorityTabs(ids: TabId[]) {
  current = normalizePriority(ids)
  try {
    localStorage.setItem(KEY, JSON.stringify(current))
  } catch {
    /* stockage indisponible : le choix vaut pour cette session */
  }
  listeners.forEach((l) => l())
}

/** Active/désactive un onglet prioritaire. Refuse d'en dépasser 3 ou d'en garder 0. */
export function togglePriority(ids: TabId[], id: TabId): TabId[] {
  if (ids.includes(id)) return ids.length > 1 ? ids.filter((x) => x !== id) : ids
  return ids.length < MAX_PRIORITY_TABS ? normalizePriority([...ids, id]) : ids
}

function subscribe(l: () => void) {
  listeners.add(l)
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      current = read()
      l()
    }
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(l)
    window.removeEventListener('storage', onStorage)
  }
}

export function usePriorityTabs(): TabId[] {
  return useSyncExternalStore(subscribe, () => current)
}
