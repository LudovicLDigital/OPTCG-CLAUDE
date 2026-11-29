// Lit les pages « deck list » de One Piece Top Decks (onepiecetopdecks.com) : decks de tournois en boutique,
// de régionaux, etc. Chaque deck y est un lien « deckgen?dn=…&date=…&pl=…&tn=…&hs=…&dg=… ».
// Séparé du script réseau pour pouvoir le tester. Le nom du joueur (paramètre `au`) n'est jamais conservé.
import * as cheerio from 'cheerio'
import { deckId } from './parse-meta.mjs'

export const SITE = 'https://onepiecetopdecks.com'
const CODE = /^[A-Z]{1,4}\d{0,3}-\d{3}$/

/** Pages de decks du format anglais, de la plus récente à la plus ancienne (ordre de la page d'accueil des decks). */
export function findDeckPages(indexHtml) {
  const $ = cheerio.load(indexHtml)
  const urls = []
  $('a[href*="/deck-list/english-"]').each((_, a) => {
    const href = new URL($(a).attr('href'), SITE).href
    if (!urls.includes(href)) urls.push(href)
  })
  return urls
}

/** `1nOP17-058a4nOP17-060a…` → { leader, cards } (le leader est la première carte, en 1 exemplaire). */
export function parseDeckTokens(dg) {
  const entries = [...String(dg ?? '').matchAll(/(\d{1,2})n([A-Z]{1,4}\d{0,3}-\d{3})/gi)].map((m) => [m[2].toUpperCase(), Number(m[1])])
  if (!entries.length) return null
  const [leader, leaderQty] = entries[0]
  const cards = {}
  if (leaderQty > 1) cards[leader] = leaderQty - 1
  for (const [code, qty] of entries.slice(1)) if (CODE.test(code)) cards[code] = (cards[code] ?? 0) + qty
  return { leader, cards }
}

/** « 1st (5-0) » → 1, « T8 (4-1) » → 8, « Top 16 » → 16, « 2nd Place » → 2 */
export function parsePlacement(s) {
  const t = String(s ?? '')
  const top = t.match(/\bT(?:op)?\s*(\d{1,3})\b/i)
  if (top) return Number(top[1])
  const m = t.match(/(\d{1,3})\s*(?:st|nd|rd|th)\b/i)
  return m ? Number(m[1]) : null
}

/** « 10/24/2026 » (M/J/AAAA) → « 2026-10-24 » */
export function parseUsDate(s) {
  const m = String(s ?? '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/)
  return m ? `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}` : ''
}

/** « DXN store(64) » → { host: 'DXN store', players: 64 } */
export function parseHost(s) {
  const t = String(s ?? '').trim()
  const m = t.match(/^(.*?)\s*\((\d+)\)\s*$/)
  return m ? { host: m[1].trim(), players: Number(m[2]) } : { host: t, players: null }
}

/** Les paramètres d'un lien deckgen ; les espaces sont parfois laissés tels quels dans le HTML. */
function params(href) {
  const q = String(href).split('?').slice(1).join('?')
  return new URLSearchParams(q.replace(/ /g, '%20'))
}

/** Type d'événement lisible. SB = Standard Battle, CS = Championship (boutique), EGB = Egman… */
function eventLabel(tn, host) {
  const parts = [host, tn].map((x) => String(x ?? '').trim()).filter(Boolean)
  return parts.length ? [...new Set(parts)].join(' · ') : 'Tournoi'
}

/**
 * @param html page « deck list » d'une extension
 * @param opts.since date ISO (AAAA-MM-JJ) : ignore les decks plus anciens
 * @param opts.pageUrl adresse de la page (lien « résultats »)
 */
export function extractTopDecks(html, { since = '', pageUrl = null } = {}) {
  const $ = cheerio.load(html)
  const byList = new Map()
  $('a[href*="deckgen"]').each((_, a) => {
    const href = $(a).attr('href')
    const p = params(href)
    const deck = parseDeckTokens(p.get('dg'))
    if (!deck) return
    const total = Object.values(deck.cards).reduce((s, n) => s + n, 0)
    if (total < 40 || total > 60) return
    const tn = p.get('tn') ?? ''
    if (/^sim/i.test(tn)) return // parties sur simulateur, pas un vrai tournoi
    const date = parseUsDate(p.get('date'))
    if (since && date && date < since) return
    const { host, players } = parseHost(p.get('hs'))
    const result = {
      tournament: eventLabel(tn, host),
      date,
      format: null,
      players,
      placement: parsePlacement(p.get('pl')),
      tournamentUrl: pageUrl,
      region: p.get('cn')?.trim() || null,
      name: p.get('dn')?.trim() || null,
    }
    const id = deckId(deck)
    const prev = byList.get(id)
    if (prev) {
      prev.results.push(result)
      return
    }
    // Lien vers la fiche du deck sur le site, sans le nom du joueur.
    p.delete('au')
    const url = `${new URL(String(href).split('?')[0], SITE).href}?${p.toString()}`
    byList.set(id, { id, leader: deck.leader, cards: deck.cards, colors: [], source: 'OP Top Decks', url, results: [result] })
  })
  const decks = [...byList.values()]
  for (const d of decks) d.results.sort((a, b) => b.date.localeCompare(a.date) || (a.placement ?? 99) - (b.placement ?? 99))
  decks.sort((a, b) => b.results[0].date.localeCompare(a.results[0].date))
  return decks
}
