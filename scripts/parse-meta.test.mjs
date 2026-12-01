import { describe, expect, it } from 'vitest'
import { extractLeaderStats, extractMajorEvents, extractMetaDecks, isMajorEvent, parseEgmanDeckUrl } from './parse-meta.mjs'

const full = (leader) => `https://deckbuilder.egmanevents.com/?deck=${leader}:1,OP18-084:4,OP18-085:4,EB05-034:2,EB05-047:2,OP18-064:4,OP18-083:4,OP18-088:3,OP13-091:1,OP18-119:4,OP18-093:4,OP18-065:2,OP15-078:4,OP18-095:4,OP18-096:4,OP18-097:4&type=optcg`

const tournaments = [
  {
    tournament_name: 'Cup A', start_date: '2026-11-25', format: 'OP18', player_count: 78, source: 'https://example.org/t/1',
    tournament_results: [
      { placement: 1, deck_type: 'OP18-060', deck_colors: ['Purple', 'Black'], player_name: 'X', deck_list_url: [full('OP18-060')] },
      { placement: 2, deck_type: 'OP18-021', deck_list_url: ['https://deckbuilder.egmanevents.com/?deck=OP18-021:1,EB02-017:4&type=optcg'] }, // incomplet
      { placement: 12, deck_list_url: [full('OP18-079')] }, // hors top 8
      { placement: 3, deck_list_url: [] },
    ],
  },
  { tournament_name: 'Cup B', start_date: '2026-11-20', tournament_results: [{ placement: 4, deck_list_url: [full('OP18-060')] }] },
  { tournament_name: 'Vieux', start_date: '2026-01-01', tournament_results: [{ placement: 1, deck_list_url: [full('OP17-001')] }] },
]

describe('parse-meta', () => {
  it('lit un lien Egman', () => {
    expect(parseEgmanDeckUrl('https://x/?deck=OP18-060:1,OP18-084:4,OP18-084_p1:1&type=optcg')).toEqual({ leader: 'OP18-060', cards: { 'OP18-084': 5 } })
    expect(parseEgmanDeckUrl('https://x/')).toBeNull()
  })
  it("trouve le leader même quand il n'est pas en tête du lien", () => {
    const url = 'https://x/?deck=OP18-087:4,OP18-060:1,OP18-084:4&type=optcg'
    expect(parseEgmanDeckUrl(url, { leaderHint: 'OP18-060' })).toEqual({ leader: 'OP18-060', cards: { 'OP18-087': 4, 'OP18-084': 4 } })
    expect(parseEgmanDeckUrl(url, { isLeader: (c) => c === 'OP18-060' }).leader).toBe('OP18-060')
    expect(parseEgmanDeckUrl(url, { leaderHint: 'Other', isLeader: (c) => c === 'OP18-060' }).leader).toBe('OP18-060')
  })
  it('garde le top 8 récent, dédoublonne les listes identiques, sans nom de joueur', () => {
    const decks = extractMetaDecks(tournaments, { since: '2026-10-01', maxPlacement: 8 })
    expect(decks).toHaveLength(1)
    const [d] = decks
    expect(d.leader).toBe('OP18-060')
    expect(Object.values(d.cards).reduce((s, n) => s + n, 0)).toBe(50)
    expect(d.results.map((r) => [r.tournament, r.placement])).toEqual([['Cup A', 1], ['Cup B', 4]])
    expect(JSON.stringify(d)).not.toContain('player_name')
    expect(d.colors).toEqual(['Purple', 'Black'])
  })
  it('compte la popularité et le top cut de chaque leader', () => {
    const t = [
      { start_date: '2026-11-25', leader_breakdown: [{ count: 13, deck_type: 'OP17-049' }, { count: 22, deck_type: 'Other' }], top_cut_breakdown: [{ count: 2, deck_type: 'OP17-049' }, { count: 1, deck_type: 'OP09-042' }] },
      { start_date: '2026-11-20', leader_breakdown: [{ count: 3, deck_type: 'OP17-049' }], top_cut_breakdown: [] },
      { start_date: '2026-01-01', leader_breakdown: [{ count: 50, deck_type: 'OP17-049' }] },
    ]
    expect(extractLeaderStats(t, { since: '2026-10-01' })).toEqual({
      'OP17-049': { entries: 16, topCut: 2, events: 2 },
      'OP09-042': { entries: 0, topCut: 1, events: 1 },
    })
  })
  it('reconnaît les grands tournois officiels', () => {
    expect(isMajorEvent({ event_type: 'Large Official Event', tournament_name: 'Osaka CS' })).toBe(true)
    expect(isMajorEvent({ event_type: 'Unofficial Event', tournament_name: 'ChinoizeCup Regional Practice' })).toBe(false)
    expect(isMajorEvent({ tournament_name: "Play!TCG's Oklahoma City Regionals" })).toBe(true)
    expect(isMajorEvent({ tournament_name: 'ChinoizeCup #141' })).toBe(false)
  })
  it('garde le top 32 des régionaux pour les suggestions', () => {
    const t = [
      { tournament_name: 'Alicante Regionals', event_type: 'Large Official Event', start_date: '2026-11-29', tournament_results: [{ placement: 17, deck_list_url: [full('OP18-060')] }] },
      { tournament_name: 'Cup', event_type: 'Unofficial Event', start_date: '2026-11-29', tournament_results: [{ placement: 17, deck_list_url: [full('OP18-079')] }] },
    ]
    expect(extractMetaDecks(t, { since: '2026-10-01', maxPlacement: 8, majorMaxPlacement: 32 }).map((d) => d.leader)).toEqual(['OP18-060'])
  })
  it('résume les régionaux : participation, top cut et listes classées, sans nom de joueur', () => {
    const t = [
      { tournament_name: 'ChinoizeCup #141', event_type: 'Unofficial Event', start_date: '2026-11-25', player_count: 78 },
      {
        tournament_name: "Victory Road's Alicante Regionals", event_type: 'Large Official Event', start_date: '2026-11-29', player_count: 1536, rounds: 11, format: 'OP18', source: 'https://example.org/alicante',
        leader_breakdown: [{ count: 300, deck_type: 'OP17-039' }, { count: 90, deck_type: 'Other' }], top_cut_breakdown: [{ count: 9, deck_type: 'OP17-039' }],
        tournament_results: [
          { placement: 2, deck_type: 'OP18-060', player_name: 'Y', deck_list_url: [full('OP18-060')] },
          { placement: 1, deck_type: 'OP17-039', player_name: 'X', deck_list_url: null },
          { placement: 3, deck_type: 'Other', deck_list_url: null },
        ],
      },
      { tournament_name: 'Vieux Regional', start_date: '2026-01-01' },
    ]
    const [e, ...rest] = extractMajorEvents(t, { since: '2026-10-01' })
    expect(rest).toHaveLength(0)
    expect(e).toMatchObject({ name: "Victory Road's Alicante Regionals", date: '2026-11-29', players: 1536, rounds: 11, url: 'https://example.org/alicante', leaders: { 'OP17-039': 300 }, topCut: { 'OP17-039': 9 } })
    expect(e.results.map((r) => [r.placement, r.leader, r.cards ? 'liste' : null])).toEqual([[1, 'OP17-039', null], [2, 'OP18-060', 'liste']])
    expect(JSON.stringify(e)).not.toContain('player_name')
  })
})
