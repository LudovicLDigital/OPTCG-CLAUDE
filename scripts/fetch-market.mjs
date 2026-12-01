#!/usr/bin/env node
// Onglet Marché : prix du jour Cardmarket (guide public, euros) et TCGplayer (copie publique TCGCSV, dollars),
// ajoutés à l'historique, puis résumé pour l'app.
//
// Historique : dossier MARKET_HISTORY (un fichier par extension). En production, la GitHub Action le récupère
// depuis la branche `market-data` et l'y renvoie après la mise à jour. Sans MARKET_HISTORY (en local, version de
// test), l'historique part de zéro et seuls les prix du jour sont publiés.
// TCGCSV garde une archive quotidienne des prix TCGplayer depuis février 2024 : chaque nuit, on rattrape quelques
// semaines en arrière (un point par semaine) jusqu'à remonter à cette date.
//
// Écrit public/data/market.json et public/data/market-history/<extension>.json. Un échec n'arrête pas le build.
import { execFile } from 'node:child_process'
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { addPoint, backfillDates, cardmarketSnapshot, emptyHistory, matchCardmarket, matchTcgplayer, stringifyHistory, summarize, tcgplayerSnapshot } from './parse-market.mjs'

const CM = 'https://downloads.s3.cardmarket.com/productCatalog'
const TCGCSV = 'https://tcgcsv.com'
const TCG_CATEGORY = 68 // One Piece Card Game sur TCGplayer
const UA = { 'User-Agent': 'optcg-deckbuilder/0.1 (personal collection app)' }
const DATA = new URL('../public/data/', import.meta.url)
const OUT_HISTORY = new URL('market-history/', DATA)
const HISTORY = process.env.MARKET_HISTORY ? join(process.env.MARKET_HISTORY, 'history') : null
const BACKFILL_PER_RUN = Number(process.env.MARKET_BACKFILL ?? 12)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const run = promisify(execFile)

async function getJson(url) {
  const res = await fetch(url, { headers: UA })
  if (!res.ok) throw new Error(`${url} → HTTP ${res.status}`)
  return res.json()
}

const setKey = (s) => (s || 'autres').replace(/[^A-Za-z0-9-]/g, '_')

if (process.env.MARKET_SKIP) {
  console.log('Marché : prix repris de l’app normale')
  process.exit(0)
}

const errors = []
const db = JSON.parse(await readFile(new URL('cards.json', DATA), 'utf8'))
const setOf = new Map(db.cards.map((c) => [c.id, setKey(c.set)]))
const today = new Date().toISOString().slice(0, 10)

// ---- Prix du jour ----
let cm = {}
let cmDate = null
try {
  const [list, guide] = await Promise.all([getJson(`${CM}/productList/products_singles_18.json`), getJson(`${CM}/priceGuide/price_guide_18.json`)])
  cmDate = guide.createdAt ?? null
  cm = cardmarketSnapshot(guide.priceGuides ?? [], matchCardmarket(list.products ?? [], db.cards))
} catch (e) {
  errors.push(`Cardmarket : ${e.message}`)
}

let tcg = {}
let tcgMap = new Map()
let tcgDate = null
try {
  const stamp = await fetch(`${TCGCSV}/last-updated.txt`, { headers: UA }).then((r) => (r.ok ? r.text() : ''))
  tcgDate = stamp.match(/\d{4}-\d{2}-\d{2}/)?.[0] ?? null
  const groups = (await getJson(`${TCGCSV}/tcgplayer/${TCG_CATEGORY}/groups`)).results ?? []
  const products = []
  const prices = []
  for (const g of groups) {
    products.push(...((await getJson(`${TCGCSV}/tcgplayer/${TCG_CATEGORY}/${g.groupId}/products`)).results ?? []))
    await sleep(250)
    prices.push(...((await getJson(`${TCGCSV}/tcgplayer/${TCG_CATEGORY}/${g.groupId}/prices`)).results ?? []))
    await sleep(250)
  }
  tcgMap = matchTcgplayer(products, db.cards)
  tcg = tcgplayerSnapshot(prices, tcgMap)
} catch (e) {
  errors.push(`TCGplayer : ${e.message}`)
}

// ---- Historique ----
const histories = {}
async function loadHistory(set) {
  if (histories[set]) return histories[set]
  let h = emptyHistory()
  if (HISTORY) {
    try {
      h = JSON.parse(await readFile(join(HISTORY, `${set}.json`), 'utf8'))
    } catch {
      /* nouvelle extension ou premier passage */
    }
  }
  return (histories[set] = h)
}
for (const set of new Set(setOf.values())) await loadHistory(set)

/** Répartit des points { cardId: point } par extension et les ajoute à la série `source` de la date. */
function addDay(source, date, points) {
  const bySet = {}
  for (const [id, point] of Object.entries(points)) {
    const set = setOf.get(id)
    if (set) (bySet[set] ??= {})[id] = point
  }
  for (const [set, h] of Object.entries(histories)) addPoint(h[source], date, bySet[set] ?? {})
}

if (Object.keys(cm).length) addDay('cm', (cmDate ?? today).slice(0, 10), Object.fromEntries(Object.entries(cm).map(([id, r]) => [id, [r[0], r[1]]])))
if (Object.keys(tcg).length) addDay('tcg', (tcgDate ?? today).slice(0, 10), Object.fromEntries(Object.entries(tcg).map(([id, r]) => [id, [r[0], r[1]]])))

// Rattrapage TCGplayer depuis les archives TCGCSV (seulement quand l'historique est conservé d'une nuit à l'autre).
if (HISTORY && tcgMap.size && BACKFILL_PER_RUN > 0) {
  const known = Object.values(histories).flatMap((h) => h.tcg.dates)
  const earliest = known.length ? known.reduce((a, b) => (a < b ? a : b)) : today
  const started = Date.now()
  for (const date of backfillDates(earliest, BACKFILL_PER_RUN)) {
    if (Date.now() - started > 15 * 60_000) break
    try {
      addDay('tcg', date, tcgplayerSnapshot(await archivePrices(date), tcgMap))
      console.log(`Archive TCGplayer du ${date} ajoutée`)
    } catch (e) {
      // Archive absente : on note la date (sans prix) pour passer à la semaine d'avant la nuit suivante.
      if (e.message === 'HTTP 404') addDay('tcg', date, {})
      console.warn(`Archive TCGplayer du ${date} : ${e.message}`)
      if (e.message !== 'HTTP 404') break
    }
  }
}

/** Prix One Piece d'une archive TCGCSV (7z, tous jeux confondus) : on n'en extrait que la catégorie 68. */
async function archivePrices(date) {
  const dir = await mkdtemp(join(tmpdir(), 'tcgcsv-'))
  try {
    const res = await fetch(`${TCGCSV}/archive/tcgplayer/prices-${date}.ppmd.7z`, { headers: UA })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const file = join(dir, 'prices.7z')
    await writeFile(file, Buffer.from(await res.arrayBuffer()))
    await run('7z', ['x', file, `-o${dir}`, '-y', `${date}/${TCG_CATEGORY}/*`, '-r'], { maxBuffer: 1 << 26 })
    const root = join(dir, date, String(TCG_CATEGORY))
    const out = []
    for (const group of await readdir(root)) {
      try {
        out.push(...(JSON.parse(await readFile(join(root, group, 'prices'), 'utf8')).results ?? []))
      } catch {
        /* groupe sans prix ce jour-là */
      }
    }
    if (!out.length) throw new Error('aucun prix One Piece dans l’archive')
    return out
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

// ---- Écriture ----
await rm(OUT_HISTORY, { recursive: true, force: true })
await mkdir(OUT_HISTORY, { recursive: true })
if (HISTORY) await mkdir(HISTORY, { recursive: true })
for (const [set, h] of Object.entries(histories)) {
  if (!Object.keys(h.cm.p).length && !Object.keys(h.tcg.p).length) continue
  const text = stringifyHistory(h)
  await writeFile(new URL(`${set}.json`, OUT_HISTORY), text)
  // On ne réécrit l'historique conservé que si les prix du jour ont pu être lus (sinon on garderait un trou).
  if (HISTORY && (Object.keys(cm).length || Object.keys(tcg).length)) await writeFile(join(HISTORY, `${set}.json`), text)
}

const cards = summarize(cm, tcg, histories, (id) => setOf.get(id))
const error = errors.length ? errors.join(' · ') : null
await writeFile(
  new URL('market.json', DATA),
  JSON.stringify({ updatedAt: new Date().toISOString(), cmDate, tcgDate, history: Boolean(HISTORY), error, cards }),
)
if (error) console.warn(error)
console.log(`Marché : ${Object.keys(cm).length} prix Cardmarket, ${Object.keys(tcg).length} prix TCGplayer`)
