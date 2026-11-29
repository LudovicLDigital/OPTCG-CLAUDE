// Statistiques par leader à partir des tournois publics de Limitless (play.limitlesstcg.com, API publique documentée).
// Séparé du script réseau pour pouvoir le tester. Aucun nom de joueur n'est conservé.

const CODE = /^[A-Z]{1,4}\d{0,3}-\d{3}$/

/** Leader joué par un participant : la catégorie Limitless, sinon le leader de sa decklist. */
export function leaderOf(standing) {
  const id = standing?.deck?.id
  if (typeof id === 'string' && CODE.test(id)) return id
  const l = standing?.decklist?.leader
  const code = l && `${l.set}-${l.number}`
  return code && CODE.test(code) ? code : null
}

/** Decklist Limitless → { code: quantité } (leader exclu). */
export function decklistCards(decklist) {
  const cards = {}
  for (const [section, list] of Object.entries(decklist ?? {})) {
    if (section === 'leader' || !Array.isArray(list)) continue
    for (const c of list) {
      const code = `${c.set}-${c.number}`
      if (!CODE.test(code)) continue
      cards[code] = (cards[code] ?? 0) + (Number(c.count) || 0)
    }
  }
  return cards
}

/**
 * @param events [{ tournament: {id,name,date,players}, standings: [...], pairings: [...] }]
 * @returns {{ tournaments:number, players:number, leaders: Record<string, LeaderStat> }}
 */
export function buildLeaderStats(events) {
  const leaders = {}
  const get = (code) =>
    (leaders[code] ??= { players: 0, wins: 0, losses: 0, ties: 0, top: 0, events: 0, decklists: 0, matchups: {}, cards: {}, best: [] })
  let players = 0
  let tournaments = 0

  for (const { tournament: t, standings = [], pairings = [] } of events) {
    const byPlayer = new Map()
    for (const s of standings) {
      const code = leaderOf(s)
      if (code && s.player) byPlayer.set(s.player, code)
    }
    if (!byPlayer.size) continue
    tournaments++
    const size = t.players || standings.length
    const topCut = Math.max(1, Math.ceil(size / 4))
    const seen = new Set()
    for (const s of standings) {
      const code = leaderOf(s)
      if (!code) continue
      players++
      const L = get(code)
      L.players++
      seen.add(code)
      L.wins += s.record?.wins ?? 0
      L.losses += s.record?.losses ?? 0
      L.ties += s.record?.ties ?? 0
      if (s.placing && s.placing <= topCut) L.top++
      const cards = decklistCards(s.decklist)
      if (Object.keys(cards).length) {
        L.decklists++
        for (const [c, q] of Object.entries(cards)) {
          const e = (L.cards[c] ??= [0, 0])
          e[0]++
          e[1] += q
        }
        if (s.placing) {
          L.best.push({ tournament: t.name, date: String(t.date).slice(0, 10), players: size, placing: s.placing, record: [s.record?.wins ?? 0, s.record?.losses ?? 0, s.record?.ties ?? 0], url: `https://play.limitlesstcg.com/tournament/${t.id}/standings`, cards })
        }
      }
    }
    for (const c of seen) leaders[c].events++

    for (const p of pairings) {
      const a = byPlayer.get(p.player1)
      const b = p.player2 && byPlayer.get(p.player2)
      if (!a || !b) continue // bye, ou leader inconnu
      const ra = p.winner === p.player1 ? 0 : p.winner === p.player2 ? 1 : 2 // 0 victoire, 1 défaite, 2 nul
      if (ra === 2 && String(p.winner) === '-1') continue // double défaite : on ignore
      const mA = (get(a).matchups[b] ??= [0, 0, 0])
      mA[ra]++
      if (a !== b) {
        const mB = (get(b).matchups[a] ??= [0, 0, 0])
        mB[ra === 2 ? 2 : 1 - ra]++
      }
    }
  }

  // Meilleurs résultats : classement relatif à la taille du tournoi, on garde 3 entrées.
  for (const L of Object.values(leaders)) {
    L.best.sort((x, y) => x.placing / x.players - y.placing / y.players || y.players - x.players)
    L.best = L.best.slice(0, 3)
  }
  return { tournaments, players, leaders }
}

/**
 * Decks bien classés (premier quart) de tous les leaders, pour l'onglet Suggestions :
 * on garde pour chaque leader les `perLeader` meilleurs résultats (classement relatif à la taille du tournoi),
 * ce qui fait remonter aussi les leaders peu joués. Aucun nom de joueur n'est conservé.
 * @returns MetaDeck[] (même forme que meta-decks.json)
 */
export function extractLimitlessDecks(events, { minPlayers = 12, perLeader = 5, deckId } = {}) {
  const byLeader = new Map()
  for (const { tournament: t, standings = [] } of events) {
    const size = t.players || standings.length
    if (size < minPlayers) continue
    const topCut = Math.max(1, Math.ceil(size / 4))
    for (const s of standings) {
      if (!s.placing || s.placing > topCut) continue
      const leader = leaderOf(s)
      const cards = decklistCards(s.decklist)
      const total = Object.values(cards).reduce((n, q) => n + q, 0)
      if (!leader || total < 40 || total > 60) continue
      const list = byLeader.get(leader) ?? []
      byLeader.set(leader, list)
      list.push({
        leader,
        cards,
        result: {
          tournament: t.name,
          date: String(t.date).slice(0, 10),
          format: null,
          players: size,
          placement: s.placing,
          record: [s.record?.wins ?? 0, s.record?.losses ?? 0, s.record?.ties ?? 0],
          tournamentUrl: `https://play.limitlesstcg.com/tournament/${t.id}/standings`,
        },
      })
    }
  }
  const decks = new Map()
  for (const list of byLeader.values()) {
    list.sort((x, y) => x.result.placement / x.result.players - y.result.placement / y.result.players || y.result.players - x.result.players)
    let kept = 0
    for (const e of list) {
      const id = deckId ? deckId(e) : `${e.leader}-${kept}`
      const prev = decks.get(id)
      if (prev) {
        prev.results.push(e.result)
        continue
      }
      if (kept >= perLeader) continue
      kept++
      decks.set(id, { id, leader: e.leader, cards: e.cards, colors: [], source: 'Limitless', url: e.result.tournamentUrl, results: [e.result] })
    }
  }
  return [...decks.values()]
}
