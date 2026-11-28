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
