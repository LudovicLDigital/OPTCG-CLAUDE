import { describe, expect, it } from 'vitest'
import { filterResults, leaderRecord, parseBatchText, roundsOf, weekOf, weeklyRecord } from './stats'
import { resolveLeader } from './leaders'
import type { Card, Tournament } from './types'

const base = { name: 'X', deckId: null, placement: null, players: null, notes: '', createdAt: 0, updatedAt: 0, deletedAt: null }
const tour = (date: string, rounds: Tournament['rounds']): Tournament => ({ ...base, id: Math.random().toString(), date, leader: 'OP18-060', rounds })
const sim = (date: string, batch: Tournament['batch']): Tournament => ({ ...base, id: Math.random().toString(), date, leader: 'OP18-060', rounds: [], kind: 'sim', batch })

describe('résultats en lot', () => {
  it('déplie les lignes en parties et les mêle aux tournois', () => {
    const s = sim('2026-12-06', [
      { opponent: 'OP09-042', order: 'first', w: 3, l: 1, d: 0 },
      { opponent: 'OP09-042', order: 'second', w: 1, l: 2, d: 0 },
      { opponent: 'OP17-039', order: null, w: 0, l: 2, d: 1 },
    ])
    expect(roundsOf(s)).toHaveLength(10)
    const r = leaderRecord([s, tour('2026-11-20', [{ opponent: 'OP09-042', result: 'W', order: 'first' }])], 'OP18-060')
    expect(r).toMatchObject({ tournaments: 1, sessions: 1 })
    expect(r.all).toMatchObject({ w: 5, l: 5, d: 1, games: 11 })
    const mu = r.matchups.find((m) => m.opponent === 'OP09-042')!
    expect(mu).toMatchObject({ w: 5, l: 3, winRate: 63 })
    expect(mu.first).toMatchObject({ w: 4, l: 1 })
    expect(mu.second).toMatchObject({ w: 1, l: 2 })
  })

  it('filtre par source et par période', () => {
    const now = new Date('2026-12-07T10:00')
    const list = [sim('2026-12-06', [{ opponent: 'A', order: null, w: 1, l: 0, d: 0 }]), tour('2026-11-01', []), { ...tour('2026-12-05', []), deletedAt: 1 }]
    expect(filterResults(list, 'all', null, now)).toHaveLength(2)
    expect(filterResults(list, 'sim', null, now)).toHaveLength(1)
    expect(filterResults(list, 'tournament', null, now)).toHaveLength(1)
    expect(filterResults(list, 'all', 7, now)).toHaveLength(1)
  })

  it('regroupe par semaine (lundi), la plus récente d’abord', () => {
    expect(weekOf('2026-12-06')).toBe('2026-11-30') // dimanche
    expect(weekOf('2026-12-07')).toBe('2026-12-07') // lundi
    const weeks = weeklyRecord([sim('2026-12-06', [{ opponent: 'A', order: null, w: 2, l: 1, d: 0 }]), tour('2026-12-01', [{ opponent: 'A', result: 'L', order: null }]), sim('2026-12-08', [{ opponent: 'A', order: null, w: 1, l: 0, d: 0 }])], null)
    expect(weeks.map((w) => [w.week, w.w, w.l])).toEqual([['2026-12-07', 1, 0], ['2026-11-30', 2, 2]])
    expect(weeks[1].sim).toMatchObject({ w: 2, l: 1 })
    expect(weeks[1].tournament).toMatchObject({ w: 0, l: 1 })
  })

  it('lit une liste collée', () => {
    const resolve = (raw: string) => ({ 'op11-041': 'OP11-041', nami: 'OP03-040', 'op09-042 enel': 'OP09-042' } as Record<string, string>)[raw.toLowerCase()] ?? null
    const { lines, errors } = parseBatchText('OP11-041 7-3\nNami 1er 4-1\nOP09-042 Enel 4-1 3-2-1\n\nInconnu 2-2\nOP11-041 sans score', resolve)
    expect(lines).toEqual([
      { opponent: 'OP11-041', order: null, w: 7, l: 3, d: 0 },
      { opponent: 'OP03-040', order: 'first', w: 4, l: 1, d: 0 },
      { opponent: 'OP09-042', order: 'first', w: 4, l: 1, d: 0 },
      { opponent: 'OP09-042', order: 'second', w: 3, l: 2, d: 1 },
    ])
    expect(errors).toHaveLength(2)
    expect(parseBatchText('OP11-041 (2e): 5/5', resolve).lines).toEqual([{ opponent: 'OP11-041', order: 'second', w: 5, l: 5, d: 0 }])
  })

  it('retrouve un leader par code, nom ou morceau de nom unique', () => {
    const L = (code: string, name: string) => ({ code, name }) as Card
    const leaders = [L('OP09-042', 'Enel'), L('OP03-040', 'Nami'), L('OP11-041', 'Nami'), L('OP18-060', 'Monkey.D.Luffy')]
    expect(resolveLeader('OP09-042 · Enel (Violet)', leaders)).toBe('OP09-042')
    expect(resolveLeader('op18-060', leaders)).toBe('OP18-060')
    expect(resolveLeader('enel', leaders)).toBe('OP09-042')
    expect(resolveLeader('Luffy', leaders)).toBe('OP18-060')
    expect(resolveLeader('Nami', leaders)).toBeNull() // ambigu
    expect(resolveLeader('ST99-001', leaders)).toBeNull()
  })
})
