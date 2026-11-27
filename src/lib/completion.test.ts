import { describe, expect, it } from 'vitest'
import { countsByCode, deckCompletion } from './completion'

describe('completion', () => {
  it('additionne les variantes', () => {
    expect(countsByCode([{ cardId: 'OP01-001', qty: 1 }, { cardId: 'OP01-001_p1', qty: 2 }, { cardId: 'OP01-002', qty: 0 }])).toEqual({ 'OP01-001': 3 })
  })
  it('calcule par exemplaire, leader inclus', () => {
    const c = deckCompletion({ leader: 'OP01-001', cards: { 'OP01-002': 4, 'OP01-003': 4, 'OP01-004': 2 } }, { 'OP01-001': 1, 'OP01-002': 2, 'OP01-003': 9 })
    expect(c.needed).toBe(11)
    expect(c.owned).toBe(7)
    expect(c.percent).toBe(63.6)
    expect(c.missing.map((l) => [l.code, l.missing])).toEqual([['OP01-002', 2], ['OP01-004', 2]])
  })
})
