import { describe, expect, it } from 'vitest'
import { mapPrices } from './parse-prices.mjs'

const products = [
  { idProduct: 10, name: 'Nami (OP01-016)' },
  { idProduct: 12, name: 'Nami (OP01-016)' },
  { idProduct: 11, name: 'Usopp (OP01-004)' },
  { idProduct: 13, name: 'Don!! (Nami)' },
  { idProduct: 14, name: 'Nami (OP01-016)' },
]
const guides = [
  { idProduct: 10, trend: 0.31, low: 0.05 },
  { idProduct: 12, trend: 25.5, low: 19 },
  { idProduct: 11, trend: 0, avg7: 0.2, low: 0.02 },
  { idProduct: 14, trend: null, low: null },
]
const cards = [
  { id: 'OP01-016', code: 'OP01-016', variant: 0 },
  { id: 'OP01-016_p1', code: 'OP01-016', variant: 1 },
  { id: 'OP01-016_p2', code: 'OP01-016', variant: 2 },
  { id: 'OP01-004', code: 'OP01-004', variant: 0 },
  { id: 'OP99-001', code: 'OP99-001', variant: 0 },
]

describe('mapPrices', () => {
  it('associe base et parallèles dans l’ordre des produits, ignore les prix vides', () => {
    expect(mapPrices(products, guides, cards)).toEqual({
      'OP01-016': [0.31, 0.05, 10],
      'OP01-016_p1': [25.5, 19, 12],
      'OP01-004': [0.2, 0.02, 11],
    })
  })
})
