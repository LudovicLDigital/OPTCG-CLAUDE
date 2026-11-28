#!/usr/bin/env node
// Télécharge le guide des prix Cardmarket (fichiers publics, mis à jour chaque jour, en euros)
// et écrit public/data/prices.json. Deux requêtes par exécution. En cas d'échec, fichier vide.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { mapPrices } from './parse-prices.mjs'

const GAME = 18 // One Piece sur Cardmarket
const BASE = 'https://downloads.s3.cardmarket.com/productCatalog'
const OUT = new URL('../public/data/prices.json', import.meta.url)
const UA = { 'User-Agent': 'optcg-deckbuilder/0.1 (personal collection app)' }

async function getJson(url) {
  const res = await fetch(url, { headers: UA })
  if (!res.ok) throw new Error(`${url} → HTTP ${res.status}`)
  return res.json()
}

let prices = {}
let error = null
let createdAt = null
try {
  const db = JSON.parse(await readFile(new URL('../public/data/cards.json', import.meta.url), 'utf8'))
  const [list, guide] = await Promise.all([getJson(`${BASE}/productList/products_singles_${GAME}.json`), getJson(`${BASE}/priceGuide/price_guide_${GAME}.json`)])
  createdAt = guide.createdAt ?? null
  prices = mapPrices(list.products ?? [], guide.priceGuides ?? [], db.cards)
} catch (e) {
  error = e.message
  console.warn(`Prix indisponibles : ${error}`)
}

await mkdir(new URL('.', OUT), { recursive: true })
await writeFile(OUT, JSON.stringify({ updatedAt: new Date().toISOString(), priceDate: createdAt, source: 'Cardmarket (guide des prix public)', currency: 'EUR', error, prices }))
console.log(`${Object.keys(prices).length} prix écrits`)
