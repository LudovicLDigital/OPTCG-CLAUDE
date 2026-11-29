import { describe, expect, it } from 'vitest'
import { deckProfile } from './deck'
import type { Card } from './types'

const card = (code: string, category: string, cost: number | null, counter: number | null) => ({ code, category, cost, counter }) as Card

const byCode = new Map<string, Card>([
  ['A', card('A', 'Character', 1, 1000)],
  ['B', card('B', 'Character', 2, 2000)],
  ['C', card('C', 'Character', 5, null)],
  ['D', card('D', 'Event', 2, null)],
  ['E', card('E', 'Character', 0, 1000)],
])

describe('deckProfile', () => {
  it('compte les counters et la courbe de coûts, trous compris', () => {
    const p = deckProfile({ A: 4, B: 3, C: 2, D: 4 }, { byCode })
    expect(p.counter1k).toBe(4)
    expect(p.counter2k).toBe(3)
    expect(p.noCounter).toBe(2)
    expect(p.curve).toEqual([
      { cost: 1, qty: 4, events: 0 },
      { cost: 2, qty: 7, events: 4 },
      { cost: 3, qty: 0, events: 0 },
      { cost: 4, qty: 0, events: 0 },
      { cost: 5, qty: 2, events: 0 },
    ])
  })

  it('affiche le coût 0 seulement s’il y en a, et met de côté les cartes inconnues', () => {
    const p = deckProfile({ E: 2, A: 1, ZZZ: 3 }, { byCode })
    expect(p.curve.map((c) => c.cost)).toEqual([0, 1])
    expect(p.unknown).toBe(3)
    expect(deckProfile({}, { byCode }).curve).toEqual([])
  })
})
