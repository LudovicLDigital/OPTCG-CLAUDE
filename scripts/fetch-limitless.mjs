#!/usr/bin/env node
// Statistiques mondiales par leader : tournois One Piece publics de Limitless (API publique, sans clé, limitée à 50 requêtes / 5 min).
// Les tournois terminés ne changent plus : on les garde en cache (dossier LIMITLESS_CACHE) pour ne télécharger que les nouveaux.
// Écrit public/data/leader-stats.json. En cas d'échec, l'app affiche simplement « indisponible ».
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { buildLeaderStats, extractLimitlessDecks } from './parse-limitless.mjs'
import { deckId } from './parse-meta.mjs'

const API = 'https://play.limitlesstcg.com/api'
const DAYS = 30
const MIN_PLAYERS = 8
const OUT = new URL('../public/data/leader-stats.json', import.meta.url)
const OUT_DECKS = new URL('../public/data/limitless-decks.json', import.meta.url)
const CACHE = new URL(`${process.env.LIMITLESS_CACHE ?? new URL('../.limitless-cache', import.meta.url).pathname}/`, 'file://')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const started = Date.now()

async function get(path) {
  const res = await fetch(`${API}${path}`, { headers: { 'User-Agent': 'optcg-deckbuilder (personal collection app)' } })
  if (res.status === 429) {
    await sleep(60_000)
    return get(path)
  }
  if (!res.ok) throw new Error(`${path} -> HTTP ${res.status}`)
  // Respecte la limite : s'il ne reste presque plus de requêtes, on attend la fin de la fenêtre.
  const m = (res.headers.get('ratelimit') ?? '').match(/r=(\d+);\s*t=(\d+)/)
  if (m && Number(m[1]) <= 2) await sleep((Number(m[2]) + 2) * 1000)
  return res.json()
}

const since = new Date(Date.now() - DAYS * 864e5).toISOString().slice(0, 10)
let error = null
const events = []
try {
  await mkdir(CACHE, { recursive: true })
  const list = []
  for (let page = 1; page <= 5; page++) {
    const batch = await get(`/tournaments?game=OP&limit=100&page=${page}`)
    list.push(...batch)
    if (!batch.length || String(batch.at(-1).date).slice(0, 10) < since) break
  }
  const todo = list.filter((t) => String(t.date).slice(0, 10) >= since && (t.players ?? 0) >= MIN_PLAYERS && new Date(t.date) < new Date(Date.now() - 864e5))
  console.log(`${todo.length} tournois depuis le ${since}`)
  for (const t of todo) {
    const file = new URL(`${t.id}.json`, CACHE)
    let ev = null
    try {
      ev = JSON.parse(await readFile(file, 'utf8'))
    } catch {
      if (Date.now() - started > 15 * 60_000) continue // on finira à la prochaine exécution
      const [standings, pairings] = [await get(`/tournaments/${t.id}/standings`), await get(`/tournaments/${t.id}/pairings`)]
      // On ne garde que ce qui sert : leader, decklist, classement, bilan, appariements.
      ev = {
        tournament: { id: t.id, name: t.name, date: t.date, players: t.players },
        standings: standings.map((s) => ({ player: s.player, placing: s.placing, record: s.record, deck: s.deck, decklist: s.decklist })),
        pairings: pairings.map((p) => ({ player1: p.player1, player2: p.player2, winner: p.winner })),
      }
      await writeFile(file, JSON.stringify(ev))
    }
    events.push(ev)
  }
} catch (e) {
  error = e.message
  console.warn(`Statistiques Limitless indisponibles : ${error}`)
}

const stats = buildLeaderStats(events)
await mkdir(new URL('.', OUT), { recursive: true })
await writeFile(OUT, JSON.stringify({ updatedAt: new Date().toISOString(), since, days: DAYS, minPlayers: MIN_PLAYERS, source: 'Limitless (play.limitlesstcg.com)', error, ...stats }))
// Decks bien classés de chaque leader (y compris les moins joués) pour l'onglet Suggestions, sans requête de plus.
const decks = extractLimitlessDecks(events, { deckId })
await writeFile(OUT_DECKS, JSON.stringify({ updatedAt: new Date().toISOString(), since, source: 'Limitless (play.limitlesstcg.com)', error, decks }))
console.log(`${decks.length} decks Limitless écrits pour les suggestions`)
console.log(`${stats.tournaments} tournois, ${stats.players} joueurs, ${Object.keys(stats.leaders).length} leaders`)
