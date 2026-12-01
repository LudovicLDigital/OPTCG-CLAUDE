import { describe, expect, it } from 'vitest'
import { addLists, eventLeaderShares, majorLeaderStats, majorLists, type MajorEvent } from './majors'
import { playShares } from './market'

const ev = (over: Partial<MajorEvent>): MajorEvent => ({ id: 'x', name: 'Regional', date: '2026-11-29', players: 100, rounds: 7, format: null, url: null, leaders: {}, topCut: {}, results: [], ...over })
const events = [
  ev({ id: 'a', name: 'Alicante', players: 1000, leaders: { L1: 300, L2: 100 }, topCut: { L1: 10, L2: 2 }, results: [{ placement: 1, leader: 'L2', colors: [], cards: { A: 4 } }, { placement: 2, leader: 'L1', colors: [], cards: { A: 2, B: 4 } }] }),
  ev({ id: 'b', name: 'Bristol', players: 200, leaders: { L1: 50 }, topCut: { L1: 4 }, results: [{ placement: 1, leader: 'L1', colors: [], cards: { B: 4 } }, { placement: 3, leader: 'L1', colors: [], cards: null }] }),
]

describe('majors', () => {
  it('résume un leader sur les grands tournois', () => {
    const s = majorLeaderStats(events, 'L1')
    expect(s).toMatchObject({ entries: 350, total: 1200, topCut: 14, events: 2, allEvents: 2 })
    expect(s.best.map((b) => [b.event.name, b.placement])).toEqual([['Alicante', 2], ['Bristol', 1], ['Bristol', 3]])
    expect(s.lists).toHaveLength(2)
  })
  it('part des leaders d\'un tournoi', () => {
    expect(eventLeaderShares(events[0])).toEqual([
      { code: 'L1', players: 300, share: 30, topCut: 10 },
      { code: 'L2', players: 100, share: 10, topCut: 2 },
    ])
  })
  it('ajoute les listes des régionaux aux decklists en ligne', () => {
    expect(addLists({ A: [1, 3] }, 2, [{ A: 4 }, { B: 1 }])).toEqual({ cards: { A: [2, 7], B: [1, 1] }, decklists: 4 })
  })
  it('compte les listes des régionaux dans la popularité des cartes', () => {
    const s = playShares(null, majorLists(events))
    expect(s.get('A')).toBe(66.7)
    expect(s.get('L1')).toBe(66.7)
    expect(s.get('B')).toBe(66.7)
  })
})
