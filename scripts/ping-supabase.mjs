#!/usr/bin/env node
// Garde le projet Supabase gratuit actif : il se met en pause après 7 jours sans activité.
// Lancé chaque nuit par la GitHub Action. Une requête de lecture, sans conséquence ; n'échoue jamais.
import { readFile } from 'node:fs/promises'

const src = await readFile(new URL('../src/lib/syncConfig.ts', import.meta.url), 'utf8')
const url = src.match(/SUPABASE_URL = '([^']*)'/)?.[1]
const key = src.match(/SUPABASE_KEY = '([^']*)'/)?.[1]
if (!url || !key) {
  console.log('Synchro non configurée : rien à faire')
} else {
  try {
    const res = await fetch(`${url}/rest/v1/items?select=key&limit=1`, { headers: { apikey: key, Authorization: `Bearer ${key}` } })
    console.log(`Supabase : HTTP ${res.status}`)
  } catch (e) {
    console.warn(`Supabase injoignable : ${e.message}`)
  }
}
