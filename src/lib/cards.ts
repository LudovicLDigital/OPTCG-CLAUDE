import { useEffect, useState } from 'react'
import type { Card, CardDatabase } from './types'

export interface CardIndex {
  updatedAt: string
  all: Card[]
  byId: Map<string, Card>
  /** Carte de base (variante 0) par code ; à défaut, la première variante connue. */
  byCode: Map<string, Card>
  /** Toutes les variantes d'un code */
  variants: Map<string, Card[]>
}

let cache: Promise<CardIndex> | null = null

function buildIndex(db: CardDatabase): CardIndex {
  const byId = new Map<string, Card>()
  const byCode = new Map<string, Card>()
  const variants = new Map<string, Card[]>()
  for (const c of db.cards) {
    byId.set(c.id, c)
    const list = variants.get(c.code) ?? []
    list.push(c)
    variants.set(c.code, list)
    const base = byCode.get(c.code)
    if (!base || c.variant < base.variant) byCode.set(c.code, c)
  }
  for (const list of variants.values()) list.sort((a, b) => a.variant - b.variant)
  return { updatedAt: db.updatedAt, all: db.cards, byId, byCode, variants }
}

export function loadCards(): Promise<CardIndex> {
  cache ??= fetch(`${import.meta.env.BASE_URL}data/cards.json`)
    .then((r) => {
      if (!r.ok) throw new Error(`Base de cartes introuvable (HTTP ${r.status})`)
      return r.json() as Promise<CardDatabase>
    })
    .then(buildIndex)
    .catch((e) => {
      cache = null
      throw e
    })
  return cache
}

export function useCards() {
  const [state, setState] = useState<{ index: CardIndex | null; error: string | null }>({ index: null, error: null })
  useEffect(() => {
    let alive = true
    loadCards().then(
      (index) => alive && setState({ index, error: null }),
      (e: Error) => alive && setState({ index: null, error: e.message }),
    )
    return () => {
      alive = false
    }
  }, [])
  return state
}

export const COLORS = ['Red', 'Green', 'Blue', 'Purple', 'Black', 'Yellow'] as const
export const COLOR_FR: Record<string, string> = { Red: 'Rouge', Green: 'Vert', Blue: 'Bleu', Purple: 'Violet', Black: 'Noir', Yellow: 'Jaune' }
export const CATEGORY_FR: Record<string, string> = { Leader: 'Leader', Character: 'Personnage', Event: 'Événement', Stage: 'Lieu' }
export const CATEGORY_ORDER = ['Leader', 'Character', 'Event', 'Stage']
