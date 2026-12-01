// Associe le guide des prix Cardmarket (fichiers publics quotidiens) aux cartes de l'app.
// Les produits Cardmarket s'appellent « Nom (OP01-016) » ; une même carte a plusieurs produits
// (version de base, parallèles…), du plus ancien au plus récent. On suppose que cet ordre suit
// celui du site officiel (_p1, _p2…) : fiable pour la carte de base, approximatif pour les parallèles.

import { matchCardmarket } from './parse-market.mjs'

/**
 * @param products productList.products (Cardmarket, jeu 18)
 * @param guides priceGuide.priceGuides
 * @param cards cartes de l'app (id, code, variant)
 * @returns { [cardId]: [tendance, prixBas, idProduct] }
 */
export function mapPrices(products, guides, cards) {
  const guideById = new Map(guides.map((g) => [g.idProduct, g]))
  const out = {}
  for (const [cardId, idProduct] of matchCardmarket(products, cards)) {
    const g = guideById.get(idProduct)
    if (!g) continue
    const trend = num(g.trend) ?? num(g.avg7) ?? num(g.avg)
    const low = num(g.low)
    if (trend == null && low == null) continue
    out[cardId] = [trend ?? low, low ?? trend, idProduct]
  }
  return out
}

const num = (v) => (typeof v === 'number' && v > 0 ? Math.round(v * 100) / 100 : null)
