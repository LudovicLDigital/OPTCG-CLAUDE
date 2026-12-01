import { describe, expect, it } from 'vitest'
import { addPoint, backfillDates, cardmarketSnapshot, change, emptyHistory, matchTcgplayer, stringifyHistory, summarize, tcgplayerSnapshot } from './parse-market.mjs'

const num = (value) => [{ name: 'Number', value }]

describe('matchTcgplayer', () => {
  const cards = [0, 1, 2].map((v) => ({ id: v ? `OP01-016_p${v}` : 'OP01-016', code: 'OP01-016', variant: v }))
  it('met la version de base avant les parallèles, puis les réimpressions d’autres extensions', () => {
    const products = [
      { productId: 5, groupId: 1, name: 'Nami (Parallel)', extendedData: num('OP01-016') },
      { productId: 9, groupId: 1, name: 'Nami (Manga)', extendedData: num('OP01-016') },
      { productId: 3, groupId: 77, name: 'Nami', extendedData: num('OP01-016') }, // promo dans un autre groupe
      { productId: 7, groupId: 1, name: 'Nami', extendedData: num('OP01-016') },
      { productId: 8, groupId: 1, name: 'Usopp', extendedData: num('OP01-004') },
      { productId: 10, groupId: 1, name: 'Booster Box', extendedData: [] },
    ]
    expect(Object.fromEntries(matchTcgplayer(products, cards))).toEqual({ 'OP01-016': 7, 'OP01-016_p1': 5, 'OP01-016_p2': 9 })
  })
})

describe('snapshots', () => {
  it('Cardmarket : arrondit, ignore les zéros', () => {
    const map = new Map([['A', 1], ['B', 2], ['C', 3]])
    const guides = [
      { idProduct: 1, trend: 2.345, low: 1, avg: 2, avg1: 0, avg7: 2.1, avg30: 1.9 },
      { idProduct: 2, trend: 0, low: null },
    ]
    expect(cardmarketSnapshot(guides, map)).toEqual({ A: [2.35, 1, 2, null, 2.1, 1.9] })
  })
  it('TCGplayer : préfère Normal avec un prix market', () => {
    const map = new Map([['A', 1]])
    const prices = [
      { productId: 1, subTypeName: 'Foil', marketPrice: 9, lowPrice: 8 },
      { productId: 1, subTypeName: 'Normal', marketPrice: 3, lowPrice: 2, midPrice: 3.5, highPrice: 10 },
    ]
    expect(tcgplayerSnapshot(prices, map)).toEqual({ A: [3, 2, 3.5, 10] })
  })
})

describe('historique', () => {
  it('insère les dates dans l’ordre et remplace un point existant', () => {
    const h = emptyHistory()
    addPoint(h.cm, '2026-12-10', { A: [10, 8] })
    addPoint(h.cm, '2026-12-01', { A: [5, 4], B: [1, 1] })
    addPoint(h.cm, '2026-12-10', { A: [12, 9] })
    expect(h.cm.dates).toEqual(['2026-12-01', '2026-12-10'])
    expect(h.cm.p).toEqual({ A: [[5, 4], [12, 9]], B: [[1, 1], null] })
    expect(JSON.parse(stringifyHistory(h))).toEqual(h)
  })

  it('calcule la variation sur 7 jours avec une tolérance', () => {
    const s = { dates: ['2026-11-01', '2026-11-20', '2026-11-25', '2026-11-30'], p: { A: [[1, 1], [10, 9], [11, 10], [15, 12]] } }
    expect(change(s, 'A', 7)).toBe(50) // 20/11 → 30/11 : 10 → 15
    expect(change(s, 'A', 29)).toBe(1400) // 01/11 → 30/11
    expect(change(s, 'A', 30)).toBeNull() // pas de point assez ancien
    expect(change(s, 'A', 3)).toBe(36.4) // 25/11 → 30/11
    expect(change({ dates: ['2026-11-29', '2026-11-30'], p: { A: [[1, 1], [2, 2]] } }, 'A', 7)).toBeNull()
    expect(change(s, 'Z', 7)).toBeNull()
  })

  it('résume les prix du jour et les variations', () => {
    const h = emptyHistory()
    addPoint(h.cm, '2026-11-23', { A: [10, 9] })
    addPoint(h.cm, '2026-11-30', { A: [8, 7] })
    expect(summarize({ A: [8, 7, 8, 8, 8, 9] }, {}, { OP01: h }, () => 'OP01')).toEqual({ A: { cm: [8, 7, 8, 8, 8, 9], tcg: null, d: [-20, null, null, null] } })
  })

  it('liste les archives à rattraper, une par semaine', () => {
    expect(backfillDates('2024-02-20', 5)).toEqual(['2024-02-13'])
    expect(backfillDates('2026-12-01', 2)).toEqual(['2026-11-24', '2026-11-17'])
  })
})
