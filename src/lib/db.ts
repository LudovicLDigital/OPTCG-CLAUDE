import Dexie, { type Table } from 'dexie'
import type { CollectionEntry, Deck, MatchupPlan, Round, Tournament } from './types'
import type { ParsedLine } from './decklist'
import { DB_NAME } from './channel'

/**
 * Base locale (IndexedDB, dans le navigateur). Rien ne sort de l'appareil.
 * Chaque ligne porte `updatedAt` (et `deletedAt` pour les decks supprimés) :
 * une future synchro (Google Drive, par ex.) pourra fusionner par « dernière modification gagnante ».
 */
export class AppDB extends Dexie {
  collection!: Table<CollectionEntry, string>
  decks!: Table<Deck, string>
  tournaments!: Table<Tournament, string>

  constructor(name = DB_NAME) {
    super(name)
    this.version(1).stores({
      collection: 'cardId, updatedAt',
      decks: 'id, updatedAt, name',
    })
    // v2 : suivi des tournois (victoires/défaites par leader). Ajout pur, rien à migrer.
    this.version(2).stores({
      tournaments: 'id, updatedAt, date, leader',
    })
  }
}

export const db = new AppDB()

/** Change la quantité en gardant le reste de la ligne (prix manuel…). */
export async function setQty(cardId: string, qty: number) {
  await db.transaction('rw', db.collection, async () => {
    const cur = await db.collection.get(cardId)
    await db.collection.put({ ...cur, cardId, qty: Math.max(0, qty), updatedAt: Date.now() })
  })
}

/**
 * Prix manuel d'une variante précise (euros). `null` l'efface.
 * Stocké sur la ligne de collection (créée à 0 exemplaire si besoin) : il suit la sauvegarde et la synchro.
 */
export async function setManualPrice(cardId: string, price: number | null) {
  const value = price != null && Number.isFinite(price) && price >= 0 ? Math.round(price * 100) / 100 : null
  await db.transaction('rw', db.collection, async () => {
    const cur = await db.collection.get(cardId)
    await db.collection.put({ ...cur, cardId, qty: cur?.qty ?? 0, manualPrice: value, updatedAt: Date.now() })
  })
}

export async function changeQty(cardId: string, delta: number) {
  await db.transaction('rw', db.collection, async () => {
    const cur = (await db.collection.get(cardId))?.qty ?? 0
    await setQty(cardId, cur + delta)
  })
}

/** Ajoute (ou remplace, si mode 'set') des quantités à la collection. */
export async function importToCollection(entries: ParsedLine[], mode: 'add' | 'set' = 'add') {
  const now = Date.now()
  await db.transaction('rw', db.collection, async () => {
    for (const e of entries) {
      const cur = await db.collection.get(e.cardId)
      const base = mode === 'add' ? (cur?.qty ?? 0) : 0
      await db.collection.put({ ...cur, cardId: e.cardId, qty: base + e.qty, updatedAt: now })
    }
  })
}

export async function saveDeck(deck: Omit<Deck, 'updatedAt' | 'createdAt' | 'id'> & Partial<Pick<Deck, 'id' | 'createdAt'>>) {
  const now = Date.now()
  const full: Deck = { ...deck, id: deck.id ?? crypto.randomUUID(), createdAt: deck.createdAt ?? now, updatedAt: now, deletedAt: null }
  await db.decks.put(full)
  return full.id
}

/** Suppression « douce » : le deck reste en base marqué supprimé, pour que la synchro le propage. */
export async function deleteDeck(id: string) {
  await db.decks.update(id, { deletedAt: Date.now(), updatedAt: Date.now() })
}

// ---- Sauvegarde fichier ----

export interface Backup {
  app: 'optcg-deckbuilder'
  version: 1
  exportedAt: string
  collection: CollectionEntry[]
  decks: Deck[]
  tournaments?: Tournament[]
}

export async function exportBackup(): Promise<Backup> {
  return {
    app: 'optcg-deckbuilder',
    version: 1,
    exportedAt: new Date().toISOString(),
    collection: await db.collection.toArray(),
    decks: await db.decks.toArray(),
    tournaments: await db.tournaments.toArray(),
  }
}

/** Fusionne une sauvegarde : pour chaque ligne, la version la plus récente gagne. */
export async function importBackup(data: Backup) {
  if (data?.app !== 'optcg-deckbuilder') throw new Error("Ce fichier n'est pas une sauvegarde de l'app.")
  await db.transaction('rw', db.collection, db.decks, db.tournaments, async () => {
    for (const c of data.collection) {
      const cur = await db.collection.get(c.cardId)
      if (!cur || cur.updatedAt < c.updatedAt) await db.collection.put(c)
    }
    for (const d of data.decks) {
      const cur = await db.decks.get(d.id)
      if (!cur || cur.updatedAt < d.updatedAt) await db.decks.put(d)
    }
    for (const t of data.tournaments ?? []) {
      const cur = await db.tournaments.get(t.id)
      if (!cur || cur.updatedAt < t.updatedAt) await db.tournaments.put(t)
    }
  })
}

/**
 * +/− par code de carte, depuis la page d'un deck : « + » ajoute un exemplaire de base ;
 * « − » retire d'abord un exemplaire de base, sinon une parallèle.
 */
export async function changeCodeQty(code: string, delta: 1 | -1) {
  if (delta > 0) return changeQty(code, 1)
  await db.transaction('rw', db.collection, async () => {
    const rows = (await db.collection.where('cardId').startsWith(code).toArray()).filter((r) => r.qty > 0 && (r.cardId === code || r.cardId.startsWith(`${code}_`)))
    const target = rows.find((r) => r.cardId === code) ?? rows.sort((a, b) => b.cardId.localeCompare(a.cardId))[0]
    if (target) await setQty(target.cardId, target.qty - 1)
  })
}

/** Ajoute ou retire des exemplaires d'une carte dans un deck (0 = retirée). Quatre exemplaires maximum par carte. */
export async function changeDeckCardQty(deckId: string, code: string, delta: number) {
  await db.transaction('rw', db.decks, async () => {
    const deck = await db.decks.get(deckId)
    if (!deck) return
    const cards = { ...deck.cards }
    const q = Math.max(0, Math.min(4, (cards[code] ?? 0) + delta))
    if (q === 0) delete cards[code]
    else cards[code] = q
    await db.decks.update(deckId, { cards, updatedAt: Date.now() })
  })
}

/** Remplace jusqu'à `qty` exemplaires de `from` par `to` dans un deck (quatre exemplaires maximum de `to`). Renvoie le nombre échangé. */
export async function swapDeckCard(deckId: string, from: string, to: string, qty: number) {
  return db.transaction('rw', db.decks, async () => {
    const deck = await db.decks.get(deckId)
    if (!deck || from === to) return 0
    const cards = { ...deck.cards }
    const n = Math.max(0, Math.min(qty, cards[from] ?? 0, 4 - (cards[to] ?? 0)))
    if (!n) return 0
    cards[to] = (cards[to] ?? 0) + n
    cards[from] -= n
    if (cards[from] <= 0) delete cards[from]
    await db.decks.update(deckId, { cards, updatedAt: Date.now() })
    return n
  })
}

/** Renomme un deck. Un nom vide (espaces compris) est ignoré. */
export async function renameDeck(deckId: string, name: string) {
  const clean = name.trim()
  if (!clean) return
  await db.decks.update(deckId, { name: clean, updatedAt: Date.now() })
}

export async function setDeckLeader(deckId: string, leader: string | null) {
  await db.decks.update(deckId, { leader, updatedAt: Date.now() })
}

// ---- Tournois ----

export async function saveTournament(t: Omit<Tournament, 'updatedAt' | 'createdAt' | 'id' | 'deletedAt'> & Partial<Pick<Tournament, 'id' | 'createdAt'>>) {
  const now = Date.now()
  const full: Tournament = { ...t, id: t.id ?? crypto.randomUUID(), createdAt: t.createdAt ?? now, updatedAt: now, deletedAt: null }
  await db.tournaments.put(full)
  return full.id
}

export async function deleteTournament(id: string) {
  await db.tournaments.update(id, { deletedAt: Date.now(), updatedAt: Date.now() })
}

/** Note une partie libre (hors tournoi) : une ligne de tournoi d'une seule ronde, synchronisée comme les autres. */
export async function logGame(g: { date: string; leader: string; deckId: string | null; round: Round; notes?: string }) {
  return saveTournament({ kind: 'casual', date: g.date, name: 'Partie libre', leader: g.leader, deckId: g.deckId, rounds: [g.round], placement: null, players: null, notes: g.notes?.trim() ?? '' })
}

/** Enregistre le plan de jeu d'un deck contre un leader adverse (`null` le retire de la fiche). */
export async function setMatchupPlan(deckId: string, opponent: string, plan: MatchupPlan | null) {
  await db.transaction('rw', db.decks, async () => {
    const deck = await db.decks.get(deckId)
    if (!deck) return
    const plans = { ...deck.matchupPlans }
    if (!plan) delete plans[opponent]
    else plans[opponent] = { order: plan.order, note: plan.note.trim() }
    await db.decks.update(deckId, { matchupPlans: plans, updatedAt: Date.now() })
  })
}
