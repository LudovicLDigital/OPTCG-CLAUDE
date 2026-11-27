import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parseCardListHtml, parseSeriesOptions } from './parse-cardlist.mjs'

const html = readFileSync(new URL('./__fixtures__/cardlist-op18.html', import.meta.url), 'utf8')

describe('parse-cardlist', () => {
  it('lit les extensions', () => {
    const s = parseSeriesOptions(html)
    expect(s).toEqual([
      { value: '569118', label: 'BOOSTER PACK -THE DOMINANCE OF GOD- [OP-18]', code: 'OP-18' },
      { value: '569205', label: 'EXTRA BOOSTER -ONE PIECE HEROINES EDITION vol.2- [EB-05]', code: 'EB-05' },
    ])
  })
  it('lit un leader, un event et les parallèles', () => {
    const cards = parseCardListHtml(html, 'OP-18')
    expect(cards).toHaveLength(4)
    const [leader, event, para, loki] = cards
    expect(leader).toMatchObject({ id: 'OP18-001', code: 'OP18-001', variant: 0, name: 'Karoo', rarity: 'L', category: 'Leader', life: 4, cost: null, power: 5000, counter: null, colors: ['Red', 'Blue'], attribute: 'Strike', types: ['Animal', 'Alabasta'], block: '5', set: 'OP18' })
    expect(leader.effect.split('\n')).toHaveLength(2)
    expect(event).toMatchObject({ category: 'Event', cost: 1, power: null, attribute: null, trigger: 'Up to 1 of your Leader or Characters gains +2000 power during this turn.' })
    expect(para).toMatchObject({ id: 'OP18-001_p1', code: 'OP18-001', variant: 1 })
    expect(loki).toMatchObject({ variant: 2, category: 'Character', cost: 6, power: 8000 })
  })
})
