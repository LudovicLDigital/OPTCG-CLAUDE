#!/usr/bin/env node
// Decks de tournois locaux (boutiques, Standard Battle, championnats, régionaux) publiés par One Piece Top Decks.
// Trois requêtes au plus par exécution : la page des decks, puis les deux extensions anglaises les plus récentes.
// Écrit public/data/topdecks-decks.json. En cas d'échec, liste vide : l'onglet Suggestions garde les autres sources.
import { mkdir, writeFile } from 'node:fs/promises'
import { SITE, extractTopDecks, findDeckPages } from './parse-topdecks.mjs'

const OUT = new URL('../public/data/topdecks-decks.json', import.meta.url)
const DAYS = 60
const PAGES = 2

async function get(url) {
  const res = await fetch(url, { headers: { 'User-Agent': 'optcg-deckbuilder (personal collection app)' } })
  if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`)
  return res.text()
}

const since = new Date(Date.now() - DAYS * 864e5).toISOString().slice(0, 10)
const byId = new Map()
let error = null
try {
  const pages = findDeckPages(await get(`${SITE}/deck-list/`)).slice(0, PAGES)
  if (!pages.length) throw new Error('aucune page de decks trouvée')
  for (const page of pages) {
    for (const d of extractTopDecks(await get(page), { since, pageUrl: page })) {
      const prev = byId.get(d.id)
      if (prev) prev.results.push(...d.results)
      else byId.set(d.id, d)
    }
    await new Promise((r) => setTimeout(r, 2000)) // on reste discret
  }
} catch (e) {
  error = e.message
  console.warn(`Decks One Piece Top Decks indisponibles : ${error}`)
}

const decks = [...byId.values()]
await mkdir(new URL('.', OUT), { recursive: true })
await writeFile(OUT, JSON.stringify({ updatedAt: new Date().toISOString(), since, source: 'One Piece Top Decks (onepiecetopdecks.com)', error, decks }))
console.log(`${decks.length} decks One Piece Top Decks écrits (depuis le ${since})`)
