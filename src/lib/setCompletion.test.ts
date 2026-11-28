import { describe, expect, it } from 'vitest'
import { setCompletion } from './setCompletion'
import type { Card } from './types'

const card = (id: string, category = 'Character'): Card => {
  const code = id.replace(/_.*$/, '')
  return { id, code, variant: id.includes('_p') ? 1 : 0, name: id, rarity: 'C', category, cost: 1, life: null, power: null, counter: null, colors: ['Red'], attribute: null, types: [], effect: '', trigger: null, block: null, set: code.split('-')[0], series: '', image: '' }
}
const cards = [card('OP18-001', 'Leader'), card('OP18-001_p1', 'Leader'), card('OP18-002'), card('OP18-003'), card('OP18-004'), card('OP17-119_p2')]

describe('setCompletion', () => {
  it('compte les cartes de base de l’extension, parallèles comprises comme possédées', () => {
    const c = setCompletion(cards, 'OP18', { 'OP18-001': 1, 'OP18-002': 4, 'OP18-003': 1, 'OP17-119': 1 }, { 'OP18-001_p1': 1, 'OP18-002': 4, 'OP18-003': 1 })
    expect(c).toEqual({ total: 4, owned: 3, missing: 1, percent: 75, playsetPercent: 46.2 })
  })
  it('mode parallèles : chaque variante compte', () => {
    const c = setCompletion(cards, 'OP18', {}, { 'OP18-001_p1': 1, 'OP18-002': 1 }, true)
    expect(c).toMatchObject({ total: 5, owned: 2, missing: 3, percent: 40 })
  })
})
