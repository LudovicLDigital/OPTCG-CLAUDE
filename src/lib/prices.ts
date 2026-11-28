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

const fmt = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' })
export const euros = (n: number) => fmt.format(n)

/** Recherche Cardmarket pour une carte (pas d'URL produit directe dans les fichiers publics). */
export const cardmarketSearchUrl = (code: string) => `https://www.cardmarket.com/fr/OnePiece/Products/Search?searchString=${encodeURIComponent(code)}`
