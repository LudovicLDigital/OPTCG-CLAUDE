import { describe, expect, it } from 'vitest'
import { isMajorResult, leaderShare, mergeDecks, rankResults, type MetaDeck } from './meta'

const deck = (id: string, source: string, date: string, placement: number, leader = 'L'): MetaDeck => ({
  id, leader, cards: { A: 4 }, colors: [], source, url: '', results: [{ tournament: source, date, format: null, players: 10, placement, tournamentUrl: null }],
})

describe('meta', () => {
  it('fusionne les sources et cumule les résultats d’une même liste', () => {
    const all = mergeDecks([[deck('x', 'Egman', '2026-11-01', 3)], [deck('x', 'Limitless', '2026-11-10', 1), deck('y', 'Limitless', '2026-11-02', 2)]])
    expect(all).toHaveLength(2)
    const x = all.find((d) => d.id === 'x')!
    expect(x.source).toBe('Egman')
    expect(x.sources).toEqual(['Egman', 'Limitless'])
    expect(x.results.map((r) => r.tournament)).toEqual(['Limitless', 'Egman'])
  })
  it('ne fusionne pas deux leaders différents par collision d’identifiant', () => {
    expect(mergeDecks([[deck('x', 'Egman', '2026-11-01', 1, 'L1')], [deck('x', 'Limitless', '2026-11-01', 1, 'L2')]])).toHaveLength(2)
  })
  it('calcule la part de méta d’un leader', () => {
    const world = { players: 200, leaders: { L: { players: 10 } } }
    expect(leaderShare('L', world)).toBe(0.05)
    expect(leaderShare('Z', world)).toBe(0)
    expect(leaderShare('L', null)).toBeNull()
  })
})

describe('rankResults', () => {
  const r = (tournament: string, placement: number, players: number | null, date = '2026-11-29') => ({ tournament, date, format: null, players, placement, tournamentUrl: null })
  it('met les régionaux avant les petits tournois, puis le classement relatif', () => {
    const cc = r('ChinoizeCup #142', 1, 111, '2026-11-30')
    const alicante = r("Victory Road's Alicante Regionals", 17, 1536)
    const bristol = r('Championship 26-27 Regionals Season 2 Bristol', 5, null)
    const osaka = r('Osaka CS', 1, 512)
    expect(rankResults([cc, alicante, bristol, osaka]).map((x) => x.tournament)).toEqual(['Osaka CS', "Victory Road's Alicante Regionals", 'Championship 26-27 Regionals Season 2 Bristol', 'ChinoizeCup #142'])
    expect(isMajorResult(cc)).toBe(false)
    expect(isMajorResult(r('Store 300', 3, 300))).toBe(true)
  })
})
