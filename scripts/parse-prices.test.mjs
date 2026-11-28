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
  it('place les réimpressions d’autres extensions après les versions d’origine', () => {
    const prods = [
      { idProduct: 1, name: 'Luffy (OP05-119)', idExpansion: 99 }, // réimpression ancienne dans une autre extension
      { idProduct: 2, name: 'Luffy (OP05-119)', idExpansion: 5 },
      { idProduct: 3, name: 'Luffy (OP05-119)', idExpansion: 5 },
      { idProduct: 4, name: 'Zoro (OP05-001)', idExpansion: 5 },
      { idProduct: 5, name: 'Nami (OP05-002)', idExpansion: 5 },
    ]
    const g = [1, 2, 3].map((id) => ({ idProduct: id, trend: id * 10, low: id }))
    const cs = [0, 1, 2].map((v) => ({ id: v ? `OP05-119_p${v}` : 'OP05-119', code: 'OP05-119', variant: v }))
    expect(mapPrices(prods, g, cs)).toEqual({ 'OP05-119': [20, 2, 2], 'OP05-119_p1': [30, 3, 3], 'OP05-119_p2': [10, 1, 1] })
  })

  it('associe base et parallèles dans l’ordre des produits, ignore les prix vides', () => {
    expect(mapPrices(products, guides, cards)).toEqual({
      'OP01-016': [0.31, 0.05, 10],
      'OP01-016_p1': [25.5, 19, 12],
      'OP01-004': [0.2, 0.02, 11],
    })
  })
})
