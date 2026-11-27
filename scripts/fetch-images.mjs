#!/usr/bin/env node
// Copie les images officielles dans l'app, réduites en WebP, car le site de Bandai
// interdit de les afficher depuis un autre site (Cross-Origin-Resource-Policy: same-site).
// Les images déjà téléchargées sont gardées dans .image-cache/ (mis en cache par la GitHub Action) :
// chaque nuit, seules les nouvelles cartes sont téléchargées.
import { existsSync } from 'node:fs'
import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import sharp from 'sharp'

const root = new URL('..', import.meta.url)
const CACHE = new URL('.image-cache/', root)
const OUT = new URL('public/cards/', root)
const DATA = new URL('public/data/cards.json', root)
const WIDTH = 300
const CONCURRENCY = 4
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

await mkdir(CACHE, { recursive: true })
await mkdir(OUT, { recursive: true })
const db = JSON.parse(await readFile(DATA, 'utf8'))
const cached = new Set((await readdir(CACHE)).map((f) => f.replace(/\.webp$/, '')))
const todo = db.cards.filter((c) => !cached.has(c.id))
console.log(`${db.cards.length} cartes, ${cached.size} images déjà en cache, ${todo.length} à télécharger`)

let done = 0
let failed = 0
async function worker() {
  while (todo.length) {
    const card = todo.shift()
    const url = `https://en.onepiece-cardgame.com/images/cardlist/card/${card.id}.png`
    try {
      const res = await fetch(url, { headers: { 'User-Agent': 'optcg-deckbuilder (personal collection app)' } })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const buf = Buffer.from(await res.arrayBuffer())
      const webp = await sharp(buf).resize({ width: WIDTH }).webp({ quality: 78 }).toBuffer()
      await writeFile(new URL(`${card.id}.webp`, CACHE), webp)
      cached.add(card.id)
    } catch (e) {
      failed++
      console.warn(`${card.id} : ${e.message}`)
    }
    if (++done % 250 === 0) console.log(`${done} images traitées`)
    await sleep(150)
  }
}
await Promise.all(Array.from({ length: CONCURRENCY }, worker))

// Copie vers public/ et pointe chaque carte vers son image locale quand on l'a.
let local = 0
for (const c of db.cards) {
  if (!cached.has(c.id)) continue
  const dest = new URL(`${c.id}.webp`, OUT)
  if (!existsSync(dest)) await copyFile(new URL(`${c.id}.webp`, CACHE), dest)
  c.image = `cards/${c.id}.webp`
  local++
}
await writeFile(DATA, JSON.stringify(db))
console.log(`${local}/${db.cards.length} images locales, ${failed} échecs`)
if (failed > 200) throw new Error('Trop d’échecs de téléchargement')
