import { describe, expect, it } from 'vitest'
import { formatDecklist, parseDecklist } from './decklist'

describe('parseDecklist', () => {
  it('format des simulateurs 1xEB05-010', () => {
    const r = parseDecklist('1xEB05-010\n2xEB05-018\n')
    expect(r.errors).toEqual([])
    expect(r.entries).toEqual([
      { cardId: 'EB05-010', code: 'EB05-010', qty: 1 },
      { cardId: 'EB05-018', code: 'EB05-018', qty: 2 },
    ])
  })
  it('variantes de formats et noms ignorés', () => {
    const r = parseDecklist('4x OP01-001 Monkey.D.Luffy\n4 x op01-002\n3 OP01-003\nOP01-004 x2\nOP01-005 4\nOP01-006:1\nST01-012\n- 2x PRB01-001\nP-001 x1')
    expect(r.errors).toEqual([])
    expect(r.entries.map((e) => `${e.qty}${e.cardId}`)).toEqual(['4OP01-001', '4OP01-002', '3OP01-003', '2OP01-004', '4OP01-005', '1OP01-006', '1ST01-012', '2PRB01-001', '1P-001'])
  })
  it('lien Egman', () => {
    const r = parseDecklist('https://deckbuilder.egmanevents.com/?deck=OP18-060:1,OP18-084:4,EB05-034:2&type=optcg')
    expect(r.entries.map((e) => `${e.qty}${e.cardId}`)).toEqual(['1OP18-060', '4OP18-084', '2EB05-034'])
  })
  it('parallèles et doublons', () => {
    const r = parseDecklist('1xOP01-001_p1\n1xOP01-001_P1\n2xOP01-001')
    expect(r.entries).toEqual([
      { cardId: 'OP01-001_p1', code: 'OP01-001', qty: 2 },
      { cardId: 'OP01-001', code: 'OP01-001', qty: 2 },
    ])
  })
  it('lignes inconnues signalées', () => {
    const r = parseDecklist('// commentaire\nLeader:\n4xOP01-001\nn\'importe quoi')
    expect(r.entries).toHaveLength(1)
    expect(r.errors).toEqual(['Leader:', "n'importe quoi"])
  })
  it('formatDecklist', () => {
    expect(formatDecklist([{ code: 'OP01-001', qty: 4 }])).toBe('4xOP01-001')
  })
})

import { formatCardmarketWants } from './decklist'
describe('formatCardmarketWants', () => {
  it('quantité, nom puis code sans crochets', () => {
    expect(formatCardmarketWants([{ code: 'OP01-025', qty: 2, name: 'Roronoa Zoro' }, { code: 'P-034', qty: 1 }])).toBe('2x Roronoa Zoro OP01-025\n1x P-034')
  })
})
