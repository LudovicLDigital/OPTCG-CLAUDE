import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { extractTopDecks, findDeckPages, parseDeckTokens, parseHost, parsePlacement, parseUsDate } from './parse-topdecks.mjs'

const fixture = (f) => readFileSync(new URL(`./__fixtures__/${f}`, import.meta.url), 'utf8')

describe('parse-topdecks', () => {
  it('lit les champs d’un deck', () => {
    expect(parseDeckTokens('1nOP17-058a3nST34-003a4nOP08-062a2nP-093')).toEqual({ leader: 'OP17-058', cards: { 'ST34-003': 3, 'OP08-062': 4, 'P-093': 2 } })
    expect(parseDeckTokens('')).toBeNull()
    expect(parsePlacement('1st (5-0)')).toBe(1)
    expect(parsePlacement('T8 (4-1)')).toBe(8)
    expect(parsePlacement('Top 16')).toBe(16)
    expect(parsePlacement('2nd Place')).toBe(2)
    expect(parsePlacement('')).toBeNull()
    expect(parseUsDate('10/4/2026')).toBe('2026-10-04')
    expect(parseHost('DXN store(64)')).toEqual({ host: 'DXN store', players: 64 })
    expect(parseHost('Micky Mouse')).toEqual({ host: 'Micky Mouse', players: null })
  })

  it('trouve les pages anglaises dans l’ordre, sans doublon', () => {
    expect(findDeckPages(fixture('topdecks-index.html'))).toEqual([
      'https://onepiecetopdecks.com/deck-list/english-op17-deck-list-the-worlds-strongest-warriors/',
      'https://onepiecetopdecks.com/deck-list/english-eb-01-memorial-set-op-07-500-years-into-the-future-decks',
    ])
  })

  it('extrait les decks récents, dédoublonnés, sans nom de joueur ni parties sur simulateur', () => {
    const decks = extractTopDecks(fixture('topdecks-page.html'), { since: '2026-09-01', pageUrl: 'https://p' })
    expect(decks.map((d) => d.leader)).toEqual(['ST30-001', 'OP17-058'])
    const [shanks, pudding] = decks
    expect(shanks.results[0]).toMatchObject({ tournament: 'DXN store · SB', date: '2026-11-10', players: 64, placement: 2, region: 'NA' })
    expect(pudding.results.map((r) => r.placement)).toEqual([8, 1])
    expect(pudding.results[0]).toMatchObject({ tournament: 'London Regional · Regional', players: 1500 })
    expect(Object.values(pudding.cards).reduce((a, b) => a + b, 0)).toBe(52)
    expect(pudding.source).toBe('OP Top Decks')
    expect(JSON.stringify(decks)).not.toMatch(/MerryTCG|Joueur|au=/)
  })
})
