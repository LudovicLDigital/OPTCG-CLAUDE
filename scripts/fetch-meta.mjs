#!/usr/bin/env node
// Récupère les decks des derniers tournois (top cut) publiés par Egman Deck Builder
// et les écrit dans public/data/meta-decks.json. Une seule requête par exécution.
// En cas d'échec, on écrit une liste vide : l'app reste utilisable, l'onglet Suggestions l'indique.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { extractLeaderStats, extractMajorEvents, extractMetaDecks } from './parse-meta.mjs'

const URL_TOURNAMENTS = 'https://deckbuilder.egmanevents.com/api/tournaments/optcg'
const OUT = new URL('../public/data/meta-decks.json', import.meta.url)
const OUT_MAJORS = new URL('../public/data/major-events.json', import.meta.url)
const DAYS = 60

// La base de cartes (déjà récupérée par `npm run cards`) sert à reconnaître les leaders.
const leaders = new Set()
try {
  const db = JSON.parse(await readFile(new URL('../public/data/cards.json', import.meta.url), 'utf8'))
  for (const c of db.cards) if (c.category === 'Leader') leaders.add(c.code)
} catch {
  console.warn('Base de cartes absente : leaders détectés via Egman uniquement')
}

const since = new Date(Date.now() - DAYS * 864e5).toISOString().slice(0, 10)
let decks = []
let leaders_ = {}
let majors = []
let error = null
try {
  const res = await fetch(URL_TOURNAMENTS, { headers: { 'User-Agent': 'optcg-deckbuilder (personal collection app)' } })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const tournaments = await res.json()
  decks = extractMetaDecks(tournaments, { since, maxPlacement: 8, majorMaxPlacement: 32, isLeader: (c) => leaders.has(c) })
  majors = extractMajorEvents(tournaments, { since, isLeader: (c) => leaders.has(c) })
  leaders_ = extractLeaderStats(tournaments, { since })
} catch (e) {
  error = e.message
  console.warn(`Decks méta indisponibles : ${error}`)
}

await mkdir(new URL('.', OUT), { recursive: true })
await writeFile(OUT, JSON.stringify({ updatedAt: new Date().toISOString(), since, source: 'Egman Deck Builder (deckbuilder.egmanevents.com)', error, leaders: leaders_, decks }))
// Régionaux et autres grands tournois officiels, même requête (onglet Tournois, fiche leader, tri du bulk).
await writeFile(OUT_MAJORS, JSON.stringify({ updatedAt: new Date().toISOString(), since, source: 'Egman Deck Builder (deckbuilder.egmanevents.com)', error, events: majors }))
console.log(`${decks.length} decks méta écrits (tournois depuis le ${since})`)
console.log(`${majors.length} grands tournois officiels (${majors.reduce((s, e) => s + (e.players ?? 0), 0)} joueurs)`)
