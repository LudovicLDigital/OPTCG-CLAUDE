import { describe, expect, it } from 'vitest'
import { buildLeaderStats, decklistCards, leaderOf } from './parse-limitless.mjs'

const dl = (leader, extra = {}) => ({ leader: { set: leader.split('-')[0], number: leader.split('-')[1] }, character: [{ count: 4, set: 'OP18', number: '084' }], event: [{ count: 2, set: 'OP15', number: '078' }], ...extra })
const st = (player, leader, placing, w, l, withList = true) => ({ name: `Nom ${player}`, player, placing, record: { wins: w, losses: l, ties: 0 }, deck: { id: leader }, decklist: withList ? dl(leader) : null })

const event = {
  tournament: { id: 't1', name: 'Cup', date: '2026-11-25T19:00:00.000Z', players: 4 },
  standings: [st('a', 'OP18-060', 1, 2, 0), st('b', 'OP09-042', 2, 1, 1), st('c', 'OP18-060', 3, 1, 1, false), { player: 'd', placing: 4, record: { wins: 0, losses: 2, ties: 0 }, deck: {}, decklist: null }],
  pairings: [
    { player1: 'a', player2: 'b', winner: 'a' },
    { player1: 'c', player2: 'b', winner: 'b' },
    { player1: 'a', player2: 'c', winner: 'a' },
    { player1: 'c', player2: 'd', winner: 'c' },
    { player1: 'b', winner: 'b' }, // bye
  ],
}

describe('parse-limitless', () => {
  it('trouve le leader et lit la decklist', () => {
    expect(leaderOf({ deck: {}, decklist: dl('OP13-001') })).toBe('OP13-001')
    expect(leaderOf({ deck: {} })).toBeNull()
    expect(decklistCards(dl('OP18-060'))).toEqual({ 'OP18-084': 4, 'OP15-078': 2 })
  })

  it('agrège joueurs, bilans, top 25 %, matchups et cartes, sans noms de joueurs', () => {
    const s = buildLeaderStats([event])
    expect(s.tournaments).toBe(1)
    expect(s.players).toBe(3)
    const g = s.leaders['OP18-060']
    expect(g).toMatchObject({ players: 2, wins: 3, losses: 1, top: 1, events: 1, decklists: 1 })
    expect(g.matchups).toEqual({ 'OP09-042': [1, 1, 0], 'OP18-060': [1, 0, 0] })
    expect(s.leaders['OP09-042'].matchups).toEqual({ 'OP18-060': [1, 1, 0] })
    expect(g.cards).toEqual({ 'OP18-084': [1, 4], 'OP15-078': [1, 2] })
    expect(g.best[0]).toMatchObject({ placing: 1, players: 4, record: [2, 0, 0], tournament: 'Cup' })
    expect(JSON.stringify(s)).not.toMatch(/Nom |"a"|"player"/)
  })
})

describe('decks Limitless pour les suggestions', async () => {
  const { extractLimitlessDecks } = await import('./parse-limitless.mjs')
  const big = (leader, n) => ({ leader: { set: leader.split('-')[0], number: leader.split('-')[1] }, character: [{ count: n, set: 'OP18', number: '084' }, { count: 4, set: 'OP18', number: '085' }] })
  const standing = (player, leader, placing, n = 46) => ({ player, placing, record: { wins: 4, losses: 1, ties: 0 }, deck: { id: leader }, decklist: big(leader, n) })
  const ev = (id, players, standings) => ({ tournament: { id, name: `Cup ${id}`, date: '2026-11-20T10:00:00Z', players }, standings, pairings: [] })

  it('garde le premier quart des tournois assez grands, par leader, sans noms de joueurs', () => {
    const events = [
      ev('t1', 16, [standing('a', 'OP18-060', 1), standing('b', 'OP09-042', 4), standing('c', 'OP13-001', 5), standing('d', 'OP18-060', 2, 10)]),
      ev('t2', 8, [standing('e', 'OP05-001', 1)]), // trop petit
      ev('t3', 40, [standing('f', 'OP18-060', 3, 45)]),
    ]
    const decks = extractLimitlessDecks(events, { deckId: (d) => `${d.leader}:${JSON.stringify(d.cards)}` })
    expect(decks.map((d) => d.leader).sort()).toEqual(['OP09-042', 'OP18-060', 'OP18-060'])
    const best = decks.find((d) => d.leader === 'OP18-060' && d.results[0].tournament === 'Cup t1')
    expect(best.results[0]).toMatchObject({ placement: 1, players: 16, record: [4, 1, 0], tournamentUrl: 'https://play.limitlesstcg.com/tournament/t1/standings' })
    expect(JSON.stringify(decks)).not.toMatch(/"player"|"a"/)
  })

  it('limite le nombre de decks par leader', () => {
    const events = [ev('t1', 40, Array.from({ length: 10 }, (_, i) => standing(`p${i}`, 'OP18-060', i + 1, 40 + i)))]
    expect(extractLimitlessDecks(events, { perLeader: 3, deckId: (d) => JSON.stringify(d.cards) })).toHaveLength(3)
  })
})
