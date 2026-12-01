// Transforme la liste de tournois Egman en decks « méta » compacts pour l'app.
// Séparé du script réseau pour pouvoir le tester.

/**
 * Lit un lien Egman `…?deck=OP18-060:1,OP18-084:4,…` → { leader, cards }.
 * Le leader n'est pas toujours la première carte du lien : on prend `leaderHint` (le deck_type d'Egman)
 * s'il fait partie de la liste, sinon la première carte que `isLeader` reconnaît, sinon la première carte.
 */
export function parseEgmanDeckUrl(url, { leaderHint = null, isLeader = () => false } = {}) {
  const m = String(url).match(/[?&]deck=([^&\s]+)/)
  if (!m) return null
  const parts = decodeURIComponent(m[1]).split(',')
  const entries = []
  for (const p of parts) {
    const mm = p.trim().match(/^([A-Z]{1,4}\d{0,3}-\d{3})(?:_p\d+)?:(\d{1,2})$/i)
    if (mm) entries.push([mm[1].toUpperCase(), Number(mm[2])])
  }
  if (!entries.length) return null
  const hint = typeof leaderHint === 'string' ? leaderHint.toUpperCase() : null
  const leader = (hint && entries.find(([c]) => c === hint)?.[0]) ?? entries.find(([c]) => isLeader(c))?.[0] ?? entries[0][0]
  const cards = {}
  let leaderSkipped = false
  for (const [code, qty] of entries) {
    if (code === leader && !leaderSkipped) {
      leaderSkipped = true
      if (qty <= 1) continue
      cards[code] = (cards[code] ?? 0) + qty - 1
      continue
    }
    cards[code] = (cards[code] ?? 0) + qty
  }
  return { leader, cards }
}

const signature = (d) => `${d.leader}|${Object.entries(d.cards).sort().map(([c, q]) => `${c}:${q}`).join(',')}`

/** Identifiant stable d'une liste (même valeur quelle que soit la source, pour dédoublonner). */
export const deckId = (d) => hash(signature(d))

/**
 * @param tournaments réponse de /api/tournaments/optcg
 * @param opts.since date ISO (AAAA-MM-JJ) : ignore les tournois plus anciens
 * @param opts.maxPlacement garde les N premiers de chaque tournoi
 * @param opts.majorMaxPlacement idem pour les grands tournois officiels (régionaux…), qui publient plus de listes
 * @param opts.isLeader (code) => booléen, d'après la base de cartes
 */
export function extractMetaDecks(tournaments, { since = '', maxPlacement = 8, majorMaxPlacement = maxPlacement, isLeader = () => false } = {}) {
  const byList = new Map()
  for (const t of tournaments ?? []) {
    const date = String(t.start_date ?? '').slice(0, 10)
    if (since && date && date < since) continue
    const max = isMajorEvent(t) ? majorMaxPlacement : maxPlacement
    for (const r of t.tournament_results ?? []) {
      if (!r || (r.placement ?? 99) > max) continue
      const url = Array.isArray(r.deck_list_url) ? r.deck_list_url[0] : r.deck_list_url
      const deck = url && parseEgmanDeckUrl(url, { leaderHint: r.deck_type, isLeader })
      if (!deck) continue
      const total = Object.values(deck.cards).reduce((s, n) => s + n, 0)
      if (total < 40 || total > 60) continue // liste incomplète ou fantaisiste
      const result = {
        tournament: t.tournament_name ?? 'Tournoi',
        date,
        format: t.format ?? t.set_group ?? null,
        players: t.player_count ?? null,
        placement: r.placement ?? null,
        tournamentUrl: typeof t.source === 'string' && /^https?:\/\//.test(t.source) ? t.source : null,
      }
      const key = signature(deck)
      const prev = byList.get(key)
      if (prev) {
        prev.results.push(result)
      } else {
        byList.set(key, { id: hash(key), leader: deck.leader, cards: deck.cards, colors: r.deck_colors ?? [], source: 'Egman', url, results: [result] })
      }
    }
  }
  const decks = [...byList.values()]
  for (const d of decks) d.results.sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '') || (a.placement ?? 99) - (b.placement ?? 99))
  // Les plus récents et les mieux classés d'abord
  decks.sort((a, b) => (b.results[0].date ?? '').localeCompare(a.results[0].date ?? '') || (a.results[0].placement ?? 99) - (b.results[0].placement ?? 99))
  return decks
}

/** Petit hash stable (djb2) pour identifier une liste. */
function hash(s) {
  let h = 5381
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0
  return (h >>> 0).toString(36)
}

/**
 * Popularité de chaque leader d'après les résumés Egman de chaque tournoi :
 * `entries` = joueurs inscrits avec ce leader, `topCut` = joueurs qualifiés en phase finale,
 * `events` = tournois où il apparaît. Les leaders regroupés dans « Other » par Egman ne sont pas comptés.
 * @returns {Record<string, {entries:number, topCut:number, events:number}>}
 */
export function extractLeaderStats(tournaments, { since = '' } = {}) {
  const stats = {}
  const get = (code) => (stats[code] ??= { entries: 0, topCut: 0, events: 0 })
  const isCode = (c) => typeof c === 'string' && /^[A-Z]{1,4}\d{0,3}-\d{3}$/.test(c)
  for (const t of tournaments ?? []) {
    const date = String(t.start_date ?? '').slice(0, 10)
    if (since && date && date < since) continue
    const seen = new Set()
    for (const b of t.leader_breakdown ?? []) {
      if (!isCode(b?.deck_type)) continue
      get(b.deck_type).entries += Number(b.count) || 0
      seen.add(b.deck_type)
    }
    for (const b of t.top_cut_breakdown ?? []) {
      if (!isCode(b?.deck_type)) continue
      get(b.deck_type).topCut += Number(b.count) || 0
      seen.add(b.deck_type)
    }
    for (const c of seen) get(c).events++
  }
  return stats
}

const LEADER_CODE = /^[A-Z]{1,4}\d{0,3}-\d{3}$/

/** Régional, Championship, Treasure Cup, CS… : les gros tournois officiels (Egman les marque « Large Official Event »). */
export function isMajorEvent(t) {
  if (/large official/i.test(String(t?.event_type ?? ''))) return true
  if (/unofficial/i.test(String(t?.event_type ?? ''))) return false
  return /regional|championship|treasure cup|world|\bCS\b/i.test(String(t?.tournament_name ?? ''))
}

/**
 * Grands tournois officiels récents (régionaux, championnats…) : participation par leader, top cut et listes classées.
 * Aucun nom de joueur n'est conservé.
 * @returns {{ id, name, date, players, rounds, format, url, leaders, topCut, results: {placement, leader, colors, cards}[] }[]}
 */
export function extractMajorEvents(tournaments, { since = '', isLeader = () => false } = {}) {
  const events = []
  for (const t of tournaments ?? []) {
    const date = String(t.start_date ?? '').slice(0, 10)
    if (!date || (since && date < since) || !isMajorEvent(t)) continue
    const count = (list) => {
      const out = {}
      for (const b of list ?? []) if (LEADER_CODE.test(String(b?.deck_type ?? ''))) out[b.deck_type] = (out[b.deck_type] ?? 0) + (Number(b.count) || 0)
      return out
    }
    const results = []
    for (const r of t.tournament_results ?? []) {
      if (!r?.placement) continue
      const url = Array.isArray(r.deck_list_url) ? r.deck_list_url[0] : r.deck_list_url
      const deck = url && parseEgmanDeckUrl(url, { leaderHint: r.deck_type, isLeader })
      const total = deck ? Object.values(deck.cards).reduce((s, n) => s + n, 0) : 0
      const ok = deck && total >= 40 && total <= 60
      const leader = ok ? deck.leader : LEADER_CODE.test(String(r.deck_type ?? '')) ? r.deck_type : null
      if (!leader) continue
      results.push({ placement: r.placement, leader, colors: r.deck_colors ?? [], cards: ok ? deck.cards : null })
    }
    results.sort((a, b) => a.placement - b.placement)
    const name = String(t.tournament_name ?? 'Tournoi').trim()
    events.push({
      id: hash(`${name}|${date}`),
      name,
      date,
      players: Number(t.player_count) || null,
      rounds: Number(t.rounds) || null,
      format: t.format ?? t.set_group ?? null,
      url: typeof t.source === 'string' && /^https?:\/\//.test(t.source) ? t.source : null,
      leaders: count(t.leader_breakdown),
      topCut: count(t.top_cut_breakdown),
      results,
    })
  }
  events.sort((a, b) => b.date.localeCompare(a.date) || (b.players ?? 0) - (a.players ?? 0))
  return events
}
