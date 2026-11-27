import { describe, expect, it } from 'vitest'
import { decodeOplayDeck } from './oplaytcg'
import { parseDecklist } from './decklist'

const LINK = 'https://oplaytcg.com/deck-builder?d=2kFAosIICRDpEFAwghwSYZcNGG_DjhygGBKAGhQRxgDhsY7IB4RgCILMF2E1G3jkgJBQA1&s=copy'

describe('OPlayTCG', () => {
  it('décode un lien v2 (deck Nico Robin, 50 cartes)', () => {
    const d = decodeOplayDeck(LINK)!
    expect(d.leader).toBe('EB05-010')
    expect(d.entries.reduce((s, e) => s + e.qty, 0)).toBe(50)
    expect(d.entries[0]).toEqual({ code: 'EB04-018', qty: 1 })
    expect(d.entries).toContainEqual({ code: 'OP17-109', qty: 4 })
  })
  it('refuse un lien altéré (caractère de contrôle)', () => {
    expect(decodeOplayDeck(LINK.replace('2kFAos', '2kFAot'))).toBeNull()
  })
  it('décode un code v1', () => {
    const v1 = '1' + btoa('EB05-010|4xOP01-001,2xst01-012').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
    expect(decodeOplayDeck(v1)).toEqual({ leader: 'EB05-010', entries: [{ code: 'OP01-001', qty: 4 }, { code: 'ST01-012', qty: 2 }] })
  })
  it("s'intègre à l'import de decklist", () => {
    const r = parseDecklist(LINK)
    expect(r.errors).toEqual([])
    expect(r.entries[0]).toEqual({ cardId: 'EB05-010', code: 'EB05-010', qty: 1 })
    expect(r.entries.reduce((s, e) => s + e.qty, 0)).toBe(51)
  })
  it('signale un lien OPlayTCG illisible', () => {
    expect(parseDecklist('https://oplaytcg.com/deck-builder?d=2zzzz').errors).toEqual(['Lien OPlayTCG illisible'])
  })
})
