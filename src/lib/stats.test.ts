import { describe, expect, it } from 'vitest'
import { leaderRecord, metaCardStats, record, typicalList } from './stats'
import type { Tournament } from './types'
import type { MetaDeck } from './meta'

const t = (leader: string, rounds: Tournament['rounds'], deletedAt: number | null = null): Tournament => ({
  id: Math.random().toString(), date: '2026-11-20', name: 'Boutique', leader, deckId: null, rounds, placement: null, players: null, notes: '', createdAt: 0, updatedAt: 0, deletedAt,
})

describe('stats', () => {
  it('compte victoires, défaites et nuls', () => {
    expect(record([{ opponent: null, result: 'W', order: null }, { opponent: null, result: 'L', order: null }, { opponent: null, result: 'D', order: null }, { opponent: null, result: 'W', order: null }])).toEqual({ w: 2, l: 1, d: 1, games: 4, winRate: 50 })
    expect(record([]).winRate).toBeNull()
  })

  it('fait le bilan par leader, premier/second et par matchup', () => {
    const list = [
      t('OP18-060', [
        { opponent: 'OP09-042', result: 'W', order: 'first' },
        { opponent: 'OP09-042', result: 'W', order: 'second' },
        { opponent: 'OP17-039', result: 'L', order: 'second' },
      ]),
      t('OP18-060', [{ opponent: 'OP17-039', result: 'W', order: 'first' }]),
      t('OP18-060', [{ opponent: 'OP17-039', result: 'W', order: 'first' }], 123), // supprimé
      t('OP13-001', [{ opponent: 'OP09-042', result: 'L', order: 'first' }]),
    ]
    const r = leaderRecord(list, 'OP18-060')
    expect(r.tournaments).toBe(2)
    expect(r.all).toMatchObject({ w: 3, l: 1, games: 4, winRate: 75 })
    expect(r.first).toMatchObject({ w: 2, l: 0 })
    expect(r.second).toMatchObject({ w: 1, l: 1, winRate: 50 })
    expect(r.matchups.map((m) => [m.opponent, m.winRate])).toEqual([['OP09-042', 100], ['OP17-039', 50]])
    expect(leaderRecord(list, null).all.games).toBe(5)
  })

  it('calcule les cartes les plus jouées, pondérées par les classements', () => {
    const deck = (cards: Record<string, number>, n: number): MetaDeck => ({ id: String(n), leader: 'L', cards, colors: [], source: 'Egman', url: '', results: Array.from({ length: n }, () => ({ tournament: 'T', date: '2026-11-01', format: null, players: null, placement: 1, tournamentUrl: null })) })
    const s = metaCardStats([deck({ A: 4, B: 2 }, 3), deck({ A: 4, C: 1 }, 1), { ...deck({ Z: 4 }, 1), leader: 'X' }], 'L')
    expect(s.lists).toBe(2)
    expect(s.placings).toBe(4)
    expect(s.cards).toEqual([
      { code: 'A', share: 100, avg: 4 },
      { code: 'B', share: 75, avg: 2 },
      { code: 'C', share: 25, avg: 1 },
    ])
    expect(typicalList(s.cards)).toEqual({ A: 4, B: 2 })
  })
})

describe('stats mondiales', () => {
  it('convertit les cartes et les matchups Limitless', async () => {
    const { worldCardStats, worldMatchups } = await import('./stats')
    expect(worldCardStats({ A: [10, 40], B: [5, 10] }, 10)).toEqual([
      { code: 'A', share: 100, avg: 4 },
      { code: 'B', share: 50, avg: 2 },
    ])
    expect(worldMatchups({ X: [3, 1, 0], Y: [1, 3, 1], SELF: [2, 2, 0], Z: [0, 0, 2] }, 'SELF').map((m) => [m.opponent, m.winRate, m.games])).toEqual([
      ['X', 75, 4],
      ['Y', 25, 4],
    ])
  })
})
