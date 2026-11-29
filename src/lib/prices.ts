import { useEffect, useState } from 'react'

export interface PriceData {
  updatedAt: string
  priceDate: string | null
  source: string
  currency: string
  error: string | null
  /** cardId → [prix tendance, prix le plus bas, idProduct Cardmarket] */
  prices: Record<string, [number, number, number]>
}

export function usePrices() {
  const [state, setState] = useState<{ data: PriceData | null; error: string | null }>({ data: null, error: null })
  useEffect(() => {
    let alive = true
    fetch(`${import.meta.env.BASE_URL}data/prices.json`)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`)
        return r.json() as Promise<PriceData>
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

/** Prix d'une carte : estimation Cardmarket, prix manuel, et celui retenu pour les totaux et le tri. */
export interface CardPrice {
  /** Tendance Cardmarket */
  estimate: number | null
  /** Prix le plus bas Cardmarket */
  low: number | null
  manual: number | null
  /** Prix retenu : le prix manuel s'il existe, sinon la tendance Cardmarket */
  unit: number | null
}

/**
 * Prix d'une variante. Si la variante n'a pas de prix Cardmarket et que c'est la carte de base,
 * on essaie le code seul (anciens fichiers de prix).
 */
export function cardPrice(card: { id: string; code: string; variant: number }, data: PriceData | null | undefined, manualById: Record<string, number>): CardPrice {
  const p = data?.prices[card.id] ?? (card.variant === 0 ? data?.prices[card.code] : undefined)
  const manual = manualById[card.id] ?? null
  const estimate = p?.[0] ?? null
  return { estimate, low: p?.[1] ?? null, manual, unit: manual ?? estimate }
}

/** Lit un prix tapé par l'utilisateur (« 10 », « 11,88 », « 11.88 € »). Vide → null, illisible → undefined. */
export function parsePriceInput(text: string): number | null | undefined {
  const t = text.replace(/€/g, '').replace(/\s/g, '').replace(',', '.')
  if (!t) return null
  if (!/^\d+(\.\d{0,2})?$/.test(t)) return undefined
  return Number(t)
}

const fmt = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' })
export const euros = (n: number) => fmt.format(n)

/** Recherche Cardmarket pour une carte (pas d'URL produit directe dans les fichiers publics). */
export const cardmarketSearchUrl = (code: string) => `https://www.cardmarket.com/fr/OnePiece/Products/Search?searchString=${encodeURIComponent(code)}`
