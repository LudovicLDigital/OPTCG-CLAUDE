import { describe, expect, it } from 'vitest'
import { byPlayShare, playShares, seriesStats, topMovers, type MarketData } from './market'
import type { Card } from './types'
import type { WorldStats } from './worldStats'

const card = (id: string, rarity: string, variant = 0): Card =>
  ({ id, code: id.replace(/_p\d+$/, ''), variant, rarity, name: id, colors: [], types: [], set: 'OP01' }) as unknown as Card

const market = (cards: Record<string, [number, number]>): MarketData => ({
  updatedAt: '',
  cmDate: null,
  tcgDate: null,
  history: true,
  error: null,
  cards: Object.fromEntries(Object.entries(cards).map(([id, [price, d7]]) => [id, { cm: [price, null, null, null, null, null], tcg: null, d: [d7, null, null, null] }])),
})

describe('playShares', () => {
  it('part des decklists qui jouent la carte, leader compris', () => {
    const world = { leaders: { L1: { decklists: 30, cards: { A: [30, 120], B: [10, 20] } }, L2: { decklists: 10, cards: { A: [5, 10] } } } } as unknown as WorldStats
    const s = playShares(world)
    expect(s.get('A')).toBe(87.5)
    expect(s.get('B')).toBe(25)
    expect(s.get('L1')).toBe(75)
  })
})

describe('byPlayShare', () => {
  it('les plus jouées d\'abord, ordre d\'origine conservé à égalité', () => {
    const list = ['X', 'A', 'Y', 'B'].map((code) => ({ code }))
    const shares = new Map([['A', 12.5], ['B', 40]])
    expect(byPlayShare(list, shares).map((c) => c.code)).toEqual(['B', 'A', 'X', 'Y'])
  })
})

describe('topMovers', () => {
  const cards = [card('A', 'SR'), card('B', 'R'), card('B_p1', 'R', 1), card('C', 'SR'), card('D', 'SEC'), card('E', 'SR'), card('F', 'L')]
  const shares = new Map([['A', 40], ['B', 20], ['F', 1]])
  const data = market({ A: [10, 50], B: [8, 30], B_p1: [60, 10], C: [5, -20], D: [80, -40], E: [2, 90], F: [6, 300] })
  it('ignore les rares de base, les cartes peu chères et les cartes ni jouées ni chères', () => {
    const { up, down } = topMovers(cards, data, shares, 'cm', 7)
    expect(up.map((m) => m.card.id)).toEqual(['A', 'B_p1']) // B : rare ; E : < 3 € ; F : peu jouée et < 30 €
    expect(down.map((m) => m.card.id)).toEqual(['D']) // C : pas jouée et < 30 €
  })
  it('« jouées en tournoi seulement » écarte les cartes de collection', () => {
    const { down } = topMovers(cards, data, shares, 'cm', 7, 10, true)
    expect(down).toEqual([])
  })
})

describe('seriesStats', () => {
  const series = { dates: ['2026-10-01', '2026-11-20', '2026-11-25', '2026-11-30'], p: { A: [[1, 1], [4, 3], null, [2, 1]] as ([number, number] | null)[] } }
  it('min, max, moyenne et variation sur la période', () => {
    const s = seriesStats(series, 'A', 30)
    expect(s.points.map((p) => p.date)).toEqual(['2026-11-20', '2026-11-30'])
    expect(s.max).toEqual({ value: 4, date: '2026-11-20' })
    expect(s.change).toBe(-50)
    expect(seriesStats(series, 'A', 0).avg).toBe(2.33)
  })
})
