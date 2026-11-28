// Associe le guide des prix Cardmarket (fichiers publics quotidiens) aux cartes de l'app.
// Les produits Cardmarket s'appellent « Nom (OP01-016) » ; une même carte a plusieurs produits
// (version de base, parallèles…), du plus ancien au plus récent. On suppose que cet ordre suit
// celui du site officiel (_p1, _p2…) : fiable pour la carte de base, approximatif pour les parallèles.

const CODE_IN_NAME = /\(([A-Z]{1,4}\d{0,3}-\d{3})\)\s*$/

/**
 * @param products productList.products (Cardmarket, jeu 18)
 * @param guides priceGuide.priceGuides
 * @param cards cartes de l'app (id, code, variant)
 * @returns { [cardId]: [tendance, prixBas, idProduct] }
 */
export function mapPrices(products, guides, cards) {
  const guideById = new Map(guides.map((g) => [g.idProduct, g]))
  const byCode = new Map()
  for (const p of products) {
    const code = p.name.match(CODE_IN_NAME)?.[1]
    if (!code) continue
    const list = byCode.get(code) ?? []
    list.push(p)
    byCode.set(code, list)
  }
  // Extension « d'origine » de chaque préfixe (OP05, EB01…) : celle qui contient le plus de ses cartes.
  // Les réimpressions (Premium Booster, promos…) sont dans d'autres extensions et passent après.
  const counts = new Map()
  for (const [code, list] of byCode) {
    const prefix = code.split('-')[0]
    for (const p of list) {
      const key = `${prefix}|${p.idExpansion}`
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
  }
  const home = new Map()
  for (const [key, n] of counts) {
    const [prefix, exp] = key.split('|')
    if (!home.has(prefix) || n > home.get(prefix).n) home.set(prefix, { exp, n })
  }
  for (const [code, list] of byCode) {
    const homeExp = home.get(code.split('-')[0])?.exp
    const rank = (p) => (String(p.idExpansion) === homeExp ? 0 : 1)
    list.sort((a, b) => rank(a) - rank(b) || a.idProduct - b.idProduct)
  }

  const variantsByCode = new Map()
  for (const c of cards) {
    const list = variantsByCode.get(c.code) ?? []
    list.push(c)
    variantsByCode.set(c.code, list)
  }

  const out = {}
  for (const [code, variants] of variantsByCode) {
    const prods = byCode.get(code)
    if (!prods) continue
    variants.sort((a, b) => a.variant - b.variant)
    variants.forEach((card, i) => {
      const prod = prods[i]
      if (!prod) return
      const g = guideById.get(prod.idProduct)
      if (!g) return
      const trend = num(g.trend) ?? num(g.avg7) ?? num(g.avg)
      const low = num(g.low)
      if (trend == null && low == null) return
      out[card.id] = [trend ?? low, low ?? trend, prod.idProduct]
    })
  }
  return out
}

const num = (v) => (typeof v === 'number' && v > 0 ? Math.round(v * 100) / 100 : null)
