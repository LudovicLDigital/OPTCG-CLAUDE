// Analyse le HTML de la liste officielle des cartes. Séparé du script réseau pour pouvoir le tester.
import * as cheerio from 'cheerio'

const clean = (s) => s.replace(/\s+/g, ' ').trim()
const num = (s) => {
  const n = parseInt(s, 10)
  return Number.isNaN(n) ? null : n
}

/** Liste des extensions du menu déroulant : [{ value, label, code }] */
export function parseSeriesOptions(html) {
  const $ = cheerio.load(html)
  return $('select[name=series] option')
    .toArray()
    .map((o) => {
      const value = $(o).attr('value')
      const label = clean($(o).text().replace(/<br[^>]*>/g, ' '))
      const code = label.match(/\[([^\]]+)\]\s*$/)?.[1] ?? null
      return { value, label, code }
    })
    .filter((s) => s.value)
}

/** Sans le titre <h3>, avec les <br> transformés en retours à la ligne. */
function sectionText($, el) {
  if (!el.length) return ''
  const c = el.clone()
  c.find('h3').remove()
  c.find('br').replaceWith('\n')
  return c
    .text()
    .split('\n')
    .map(clean)
    .filter(Boolean)
    .join('\n')
}

export function parseCardListHtml(html, seriesLabel = '') {
  const $ = cheerio.load(html)
  return $('dl.modalCol')
    .toArray()
    .map((dl) => {
      const $dl = $(dl)
      const id = $dl.attr('id')
      const [code, rarity, category] = $dl.find('.infoCol span').toArray().map((s) => clean($(s).text()))
      const variant = Number(id.match(/_p(\d+)$/)?.[1] ?? 0)
      const costEl = $dl.find('.cost')
      const costLabel = clean(costEl.find('h3').text())
      const costVal = num(sectionText($, costEl))
      const dash = (v) => (v === '-' || v === '' ? null : v)
      const types = dash(sectionText($, $dl.find('.feature')))
      const trigger = sectionText($, $dl.find('.trigger')).replace(/^\[Trigger\]\s*/, '')
      return {
        id,
        code,
        variant,
        name: clean($dl.find('.cardName').text()),
        rarity,
        category: category.charAt(0) + category.slice(1).toLowerCase(),
        cost: costLabel === 'Life' ? null : costVal,
        life: costLabel === 'Life' ? costVal : null,
        power: num(sectionText($, $dl.find('.power'))),
        counter: num(sectionText($, $dl.find('.counter'))),
        colors: sectionText($, $dl.find('.color')).split('/').filter(Boolean),
        attribute: dash(clean($dl.find('.attribute i').text())),
        types: types ? types.split('/') : [],
        effect: dash(sectionText($, $dl.find('.text'))) ?? '',
        trigger: trigger || null,
        block: dash(sectionText($, $dl.find('.block'))),
        set: code.split('-')[0],
        series: seriesLabel || clean($dl.find('.getInfo').clone().children().remove().end().text()),
        image: `https://en.onepiece-cardgame.com/images/cardlist/card/${id}.png`,
      }
    })
}
