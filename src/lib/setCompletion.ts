import type { Card, CardCounts } from './types'

export interface SetCompletion {
  /** Cartes différentes de l'extension (codes, ou variantes si `variants`) */
  total: number
  owned: number
  missing: number
  percent: number
  /** Playsets : 4 exemplaires par carte (1 pour un leader), toutes variantes confondues */
  playsetPercent: number
}

/**
 * Complétion d'une extension. Ne compte que les cartes dont le code appartient à l'extension
 * (les réimpressions d'autres extensions vendues dans le même booster sont ignorées).
 */
export function setCompletion(cards: Card[], set: string, byCode: CardCounts, byId: Record<string, number>, variants = false): SetCompletion {
  const inSet = cards.filter((c) => c.set === set && (variants || c.variant === 0))
  const total = inSet.length
  const owned = inSet.filter((c) => (variants ? (byId[c.id] ?? 0) : (byCode[c.code] ?? 0)) > 0).length
  let need = 0
  let have = 0
  for (const c of cards) {
    if (c.set !== set || c.variant !== 0) continue
    const n = c.category === 'Leader' ? 1 : 4
    need += n
    have += Math.min(n, byCode[c.code] ?? 0)
  }
  const pct = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : 0)
  return { total, owned, missing: total - owned, percent: pct(owned, total), playsetPercent: pct(have, need) }
}

export interface WantLine {
  code: string
  name: string
  qty: number
}

/**
 * Cartes manquantes d'une extension, prêtes à copier (format Wants Cardmarket).
 * `one` : 1 exemplaire de chaque carte jamais possédée ; `playset` : de quoi compléter 4 exemplaires (1 pour un leader).
 */
export function setMissingLines(cards: Card[], set: string, byCode: CardCounts, mode: 'one' | 'playset'): WantLine[] {
  const out: WantLine[] = []
  for (const c of cards) {
    if (c.set !== set || c.variant !== 0) continue
    const have = byCode[c.code] ?? 0
    const target = mode === 'one' ? 1 : c.category === 'Leader' ? 1 : 4
    if (have < target) out.push({ code: c.code, name: c.name, qty: target - have })
  }
  return out.sort((a, b) => a.code.localeCompare(b.code))
}

/** Exemplaires en trop au-delà de `keep` (4 par défaut), toutes versions confondues. */
export const surplus = (byCode: CardCounts, code: string, keep = 4) => Math.max(0, (byCode[code] ?? 0) - keep)
