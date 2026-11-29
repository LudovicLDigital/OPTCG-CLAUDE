import { describe, expect, it } from 'vitest'
import { findSubstitutes } from './substitutes'
import type { Card } from './types'

const card = (code: string, cost: number | null, counter: number | null, category = 'Character'): Card => ({
  id: code, code, variant: 0, name: code, rarity: 'C', category, cost, life: null, power: 5000, counter, colors: ['Red'], attribute: null, types: [], effect: '', trigger: null, block: null, set: 'OP01', series: '', image: '',
})

const cards = [card('A', 3, 1000), card('B', 3, 1000), card('C', 4, 1000), card('D', 3, 2000), card('E', 3, null, 'Event'), card('F', 5, 1000), card('G', 2, 1000), card('H', 3, 1000)]
const index = { byCode: new Map(cards.map((c) => [c.code, c])) }
const stats = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'].map((code, i) => ({ code, share: 90 - i * 10, avg: 3 }))

describe('cartes de remplacement', () => {
  it('garde le même counter, le même type et le même coût, des plus jouées aux moins jouées', () => {
    expect(findSubstitutes(cards[0], stats, index, {}, 'same').map((s) => s.card.code)).toEqual(['B', 'H'])
  })

  it('élargit le coût à ±1 puis à tous les coûts, limité à 3', () => {
    expect(findSubstitutes(cards[0], stats, index, {}, 'near').map((s) => s.card.code)).toEqual(['B', 'C', 'G'])
    expect(findSubstitutes(cards[0], stats, index, {}, 'any', 'same', 10).map((s) => s.card.code)).toEqual(['B', 'C', 'F', 'G', 'H'])
  })

  it('accepte les counters supérieurs, jamais inférieurs', () => {
    const brick = card('Z', 3, null)
    const all = [...cards, brick]
    const idx = { byCode: new Map(all.map((c) => [c.code, c])) }
    expect(findSubstitutes(brick, stats, idx, {}, 'same')).toEqual([])
    expect(findSubstitutes(brick, stats, idx, {}, 'same', 'higher').map((s) => s.card.code)).toEqual(['A', 'B', 'D'])
    expect(findSubstitutes(cards[3], stats, index, {}, 'same', 'higher').map((s) => s.card.code)).toEqual([])
  })

  it('indique les exemplaires déjà dans le deck et écarte celles déjà à 4', () => {
    expect(findSubstitutes(cards[0], stats, index, { B: 2 }, 'same')[0]).toMatchObject({ inDeck: 2 })
    expect(findSubstitutes(cards[0], stats, index, { B: 4 }, 'same').map((s) => s.card.code)).toEqual(['H'])
  })

  it('compare les événements entre eux (sans counter)', () => {
    const ev = [card('E1', 1, null, 'Event'), card('E2', 1, null, 'Event')]
    const idx = { byCode: new Map(ev.map((c) => [c.code, c])) }
    expect(findSubstitutes(ev[0], [{ code: 'E2', share: 50, avg: 2 }], idx, {}, 'same').map((s) => s.card.code)).toEqual(['E2'])
  })
})
