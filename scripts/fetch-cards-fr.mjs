#!/usr/bin/env node
// Textes français des cartes (nom, effet, déclenchement) depuis le site officiel FR.
// Toutes les cartes n'existent pas en français : l'app garde le texte anglais à défaut.
// Écrit public/data/cards-fr.json : { updatedAt, cards: { CODE: [nom, effet, déclenchement] } }
import { mkdir, writeFile } from 'node:fs/promises'
import { parseCardListHtml, parseSeriesOptions } from './parse-cardlist.mjs'

const BASE = 'https://fr.onepiece-cardgame.com/cardlist/'
const OUT = new URL('../public/data/cards-fr.json', import.meta.url)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function get(url) {
  const res = await fetch(url, { headers: { 'User-Agent': 'optcg-deckbuilder (personal collection app)' } })
  if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`)
  return res.text()
}

const cards = {}
let error = null
try {
  const series = parseSeriesOptions(await get(BASE))
  for (const s of series) {
    for (const c of parseCardListHtml(await get(`${BASE}?series=${s.value}`), s.label)) {
      if (cards[c.code]) continue
      const trigger = c.trigger?.replace(/^\[[^\]]+\]\s*/, '') || null
      cards[c.code] = [c.name, c.effect, trigger]
    }
    await sleep(1500)
  }
} catch (e) {
  error = e.message
  console.warn(`Textes FR indisponibles : ${error}`)
}
await mkdir(new URL('.', OUT), { recursive: true })
await writeFile(OUT, JSON.stringify({ updatedAt: new Date().toISOString(), source: BASE, error, cards }))
console.log(`${Object.keys(cards).length} cartes en français`)
