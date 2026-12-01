// Données de l'onglet Marché : association des produits Cardmarket et TCGplayer aux cartes de l'app,
// historique des prix (un point par jour et par source) et résumé (prix du jour + variations).
// Fonctions pures, testées dans parse-market.test.mjs ; les téléchargements sont dans fetch-market.mjs.

const CM_CODE_IN_NAME = /\(([A-Z]{1,4}\d{0,3}-\d{3})\)\s*$/
const CARD_CODE = /^[A-Z]{1,4}\d{0,3}-\d{3}$/

/**
 * Range des produits par code et les associe aux variantes de l'app, dans l'ordre :
 * version de base d'abord, puis parallèles (_p1, _p2…). `isAlt(p)` repère un produit qui n'est
 * sûrement pas la version de base ; `home(code)` donne le groupe (extension) d'origine du code.
 * Les produits d'autres groupes (réimpressions, promos) passent après ceux du groupe d'origine.
 */
function assign(byCode, cards, groupOf, idOf, isAlt = () => false) {
  // Groupe « d'origine » de chaque préfixe (OP05, EB01…) : celui qui contient le plus de ses cartes.
  const counts = new Map()
  for (const [code, list] of byCode) {
    const prefix = code.split('-')[0]
    for (const p of list) {
      const key = `${prefix}|${groupOf(p)}`
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
  }
  const home = new Map()
  for (const [key, n] of counts) {
    const [prefix, group] = key.split('|')
    if (!home.has(prefix) || n > home.get(prefix).n) home.set(prefix, { group, n })
  }
  for (const [code, list] of byCode) {
    const homeGroup = home.get(code.split('-')[0])?.group
    const rank = (p) => (String(groupOf(p)) === homeGroup ? 0 : 2) + (isAlt(p) ? 1 : 0)
    list.sort((a, b) => rank(a) - rank(b) || idOf(a) - idOf(b))
  }

  const variantsByCode = new Map()
  for (const c of cards) {
    const list = variantsByCode.get(c.code) ?? []
    list.push(c)
    variantsByCode.set(c.code, list)
  }
  const out = new Map()
  for (const [code, variants] of variantsByCode) {
    const prods = byCode.get(code)
    if (!prods) continue
    ;[...variants].sort((a, b) => a.variant - b.variant).forEach((card, i) => prods[i] && out.set(card.id, idOf(prods[i])))
  }
  return out
}

/** Cardmarket : produits « Nom (OP01-016) » → Map cardId → idProduct. */
export function matchCardmarket(products, cards) {
  const byCode = new Map()
  for (const p of products) {
    const code = p.name?.match(CM_CODE_IN_NAME)?.[1]
    if (!code) continue
    byCode.set(code, [...(byCode.get(code) ?? []), p])
  }
  return assign(byCode, cards, (p) => p.idExpansion, (p) => p.idProduct)
}

// Mots qui, dans le nom d'un produit TCGplayer, désignent une version autre que la carte de base.
const TCG_ALT = /\((?:[^)]*\b(?:parallel|alternate|alt art|manga|sp|special|treasure|wanted|full art|jolly roger|gold|silver|textured|box topper|serial|signature|reprint|promo)\b[^)]*)\)/i

/** TCGplayer (TCGCSV) : produits avec extendedData « Number » → Map cardId → productId. */
export function matchTcgplayer(products, cards) {
  const byCode = new Map()
  for (const p of products) {
    const code = p.extendedData?.find((d) => d.name === 'Number')?.value?.trim()
    if (!code || !CARD_CODE.test(code)) continue
    byCode.set(code, [...(byCode.get(code) ?? []), p])
  }
  return assign(byCode, cards, (p) => p.groupId, (p) => p.productId, (p) => TCG_ALT.test(p.name ?? ''))
}

export const round2 = (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v * 100) / 100 : null)

/** Prix Cardmarket du jour par carte : [tendance, plus bas, moyenne ventes, moy. 1 j, moy. 7 j, moy. 30 j]. */
export function cardmarketSnapshot(guides, map) {
  const byId = new Map(guides.map((g) => [g.idProduct, g]))
  const out = {}
  for (const [cardId, idProduct] of map) {
    const g = byId.get(idProduct)
    if (!g) continue
    const row = [g.trend, g.low, g.avg, g.avg1, g.avg7, g.avg30].map(round2)
    if (row.some((v) => v != null)) out[cardId] = row
  }
  return out
}

/** Prix TCGplayer du jour par carte, en dollars : [market, plus bas, moyen, plus haut]. Préfère la finition « Normal ». */
export function tcgplayerSnapshot(prices, map) {
  const byId = new Map()
  for (const p of prices) {
    const prev = byId.get(p.productId)
    if (!prev || (prev.marketPrice == null && p.marketPrice != null) || (p.subTypeName === 'Normal' && prev.subTypeName !== 'Normal' && p.marketPrice != null)) byId.set(p.productId, p)
  }
  const out = {}
  for (const [cardId, productId] of map) {
    const p = byId.get(productId)
    if (!p) continue
    const row = [p.marketPrice, p.lowPrice, p.midPrice, p.highPrice].map(round2)
    if (row.some((v) => v != null)) out[cardId] = row
  }
  return out
}

/** Historique vide d'une extension. Chaque source : dates triées + par carte, un point [prix, plus bas] (ou null) par date. */
export const emptyHistory = () => ({ cm: { dates: [], p: {} }, tcg: { dates: [], p: {} } })

/**
 * Ajoute (ou remplace, carte par carte) le point d'une date dans une série. `points` : { cardId: [prix, plus bas] }.
 * Les dates restent triées : on peut insérer des dates anciennes (rattrapage des archives TCGplayer).
 */
export function addPoint(series, date, points) {
  let i = series.dates.indexOf(date)
  if (i === -1) {
    i = series.dates.findIndex((d) => d > date)
    if (i === -1) i = series.dates.length
    series.dates.splice(i, 0, date)
    for (const list of Object.values(series.p)) list.splice(i, 0, null)
  }
  for (const [id, point] of Object.entries(points)) {
    if (!point || point.every((v) => v == null)) continue
    series.p[id] ??= series.dates.map(() => null)
    series.p[id][i] = point
  }
}

/**
 * Variation en % du prix d'une carte sur `days` jours : dernier point connu comparé au dernier point
 * antérieur ou égal à (date du dernier point − days). Le point de comparaison doit dater d'au moins `days`
 * jours et d'au plus `days + tolerance` jours (l'historique rattrapé n'a qu'un point par semaine).
 */
export function change(series, id, days, tolerance = 7) {
  const list = series.p[id]
  if (!list) return null
  let last = -1
  for (let i = list.length - 1; i >= 0; i--)
    if (list[i]?.[0] != null) {
      last = i
      break
    }
  if (last < 0) return null
  const end = Date.parse(series.dates[last])
  for (let i = last - 1; i >= 0; i--) {
    const gap = (end - Date.parse(series.dates[i])) / 864e5
    if (gap < days) continue
    if (gap > days + tolerance) return null
    const before = list[i]?.[0]
    if (before == null) continue
    return Math.round(((list[last][0] - before) / before) * 1000) / 10
  }
  return null
}

/** Résumé pour l'app : { cardId: { cm, tcg, d: [cm 7 j, cm 30 j, tcg 7 j, tcg 30 j] } }. */
export function summarize(cm, tcg, histories, cardSet) {
  const out = {}
  for (const id of new Set([...Object.keys(cm), ...Object.keys(tcg)])) {
    const h = histories[cardSet(id)]
    const d = h ? [change(h.cm, id, 7), change(h.cm, id, 30), change(h.tcg, id, 7), change(h.tcg, id, 30)] : [null, null, null, null]
    out[id] = { cm: cm[id] ?? null, tcg: tcg[id] ?? null, d }
  }
  return out
}

/** JSON d'un historique avec une carte par ligne : lisible, et les diffs git restent petits. */
export function stringifyHistory(h) {
  const series = (s) => {
    const ids = Object.keys(s.p).sort()
    const rows = ids.map((id) => `${JSON.stringify(id)}:${JSON.stringify(s.p[id])}`)
    return `{"dates":${JSON.stringify(s.dates)},"p":{\n${rows.join(',\n')}\n}}`
  }
  return `{"cm":${series(h.cm)},\n"tcg":${series(h.tcg)}}\n`
}

/** Dates (une par semaine, en remontant) des archives TCGCSV à rattraper avant `earliest`, jusqu'au 8 février 2024. */
export function backfillDates(earliest, max, first = '2024-02-08') {
  const out = []
  let t = Date.parse(earliest) - 7 * 864e5
  while (out.length < max && t >= Date.parse(first)) {
    out.push(new Date(t).toISOString().slice(0, 10))
    t -= 7 * 864e5
  }
  return out
}
