#!/usr/bin/env node
// Récupère les decks des derniers tournois (top cut) publiés par Egman Deck Builder
// et les écrit dans public/data/meta-decks.json. Une seule requête par exécution.
// En cas d'échec, on écrit une liste vide : l'app reste utilisable, l'onglet Suggestions l'indique.
import { mkdir, writeFile } from 'node:fs/promises'
import { extractMetaDecks } from './parse-meta.mjs'

const URL_TOURNAMENTS = 'https://deckbuilder.egmanevents.com/api/tournaments/optcg'
const OUT = new URL('../public/data/meta-decks.json', import.meta.url)
const DAYS = 60

const since = new Date(Date.now() - DAYS * 864e5).toISOString().slice(0, 10)
let decks = []
let error = null
try {
  const res = await fetch(URL_TOURNAMENTS, { headers: { 'User-Agent': 'optcg-deckbuilder (personal collection app)' } })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  decks = extractMetaDecks(await res.json(), { since, maxPlacement: 8 })
} catch (e) {
  error = e.message
  console.warn(`Decks méta indisponibles : ${error}`)
}

await mkdir(new URL('.', OUT), { recursive: true })
await writeFile(OUT, JSON.stringify({ updatedAt: new Date().toISOString(), since, source: 'Egman Deck Builder (deckbuilder.egmanevents.com)', error, decks }))
console.log(`${decks.length} decks méta écrits (tournois depuis le ${since})`)
