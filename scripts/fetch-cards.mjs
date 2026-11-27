#!/usr/bin/env node
// Récupère la liste officielle des cartes (site Bandai EN) et l'écrit dans public/data/cards.json.
// Lancé par la GitHub Action quotidienne, ou à la main : `npm run cards`.
// Une requête par extension, avec une pause entre chaque, pour rester poli envers le site.
import { writeFile, mkdir } from 'node:fs/promises'
import { parseCardListHtml, parseSeriesOptions } from './parse-cardlist.mjs'

const BASE = 'https://en.onepiece-cardgame.com/cardlist/'
const OUT = new URL('../public/data/cards.json', import.meta.url)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function get(url) {
  const res = await fetch(url, { headers: { 'User-Agent': 'optcg-deckbuilder (personal collection app)' } })
  if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`)
  return res.text()
}

const index = await get(BASE)
const series = parseSeriesOptions(index)
console.log(`${series.length} extensions trouvées`)

const byId = new Map()
for (const s of series) {
  const html = await get(`${BASE}?series=${s.value}`)
  const cards = parseCardListHtml(html, s.label)
  // Une même carte peut apparaître dans plusieurs extensions (réimpressions) : on garde la première.
  for (const c of cards) if (!byId.has(c.id)) byId.set(c.id, c)
  console.log(`${s.label} : ${cards.length} cartes`)
  await sleep(1500)
}

const cards = [...byId.values()].sort((a, b) => a.id.localeCompare(b.id))
if (cards.length < 1000) throw new Error(`Seulement ${cards.length} cartes : le site a sans doute changé, on n'écrase pas les données.`)

await mkdir(new URL('.', OUT), { recursive: true })
await writeFile(OUT, JSON.stringify({ updatedAt: new Date().toISOString(), source: BASE, series, cards }))
console.log(`${cards.length} cartes écrites dans public/data/cards.json`)
