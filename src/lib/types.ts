/** Une carte telle que publiée sur le site officiel. `id` inclut la variante (OP18-001_p1), `code` non. */
export interface Card {
  id: string
  code: string
  /** 0 = carte de base, 1+ = parallèle / alt art (_p1, _p2…) */
  variant: number
  name: string
  rarity: string
  category: 'Leader' | 'Character' | 'Event' | 'Stage' | string
  cost: number | null
  life: number | null
  power: number | null
  counter: number | null
  colors: string[]
  attribute: string | null
  types: string[]
  effect: string
  trigger: string | null
  block: string | null
  set: string
  series: string
  image: string
}

export interface CardDatabase {
  updatedAt: string
  cards: Card[]
}

/**
 * Champs communs à tout ce qui est stocké localement : identifiant unique et date de modification.
 * C'est ce qui permettra plus tard de synchroniser entre appareils (dernière modification gagnante).
 */
export interface Syncable {
  updatedAt: number
  deletedAt?: number | null
}

/** Une ligne de collection : combien d'exemplaires d'une variante précise on possède. */
export interface CollectionEntry extends Syncable {
  cardId: string
  qty: number
  /** Prix saisi à la main (euros), prioritaire sur l'estimation Cardmarket. Absent ou null = pas de prix manuel. */
  manualPrice?: number | null
}

/** Quantités par code de carte (variante ignorée) : { 'OP01-001': 4 } */
export type CardCounts = Record<string, number>

export interface Deck extends Syncable {
  id: string
  name: string
  leader: string | null
  /** Cartes du deck hors leader, par code */
  cards: CardCounts
  notes?: string
  source?: string
  /** Plan de jeu par leader adverse (code) : premier ou second choisi à la main, et une note. */
  matchupPlans?: Record<string, MatchupPlan>
  createdAt: number
}

/** Ce que je compte faire contre un leader adverse avec ce deck. */
export interface MatchupPlan {
  /** `null` = pas de choix manuel : le conseil vient de mes parties */
  order: 'first' | 'second' | null
  note: string
}

/** Un match d'un tournoi : adversaire (leader), résultat, et si j'ai commencé ou non. */
export interface Round {
  opponent: string | null
  result: 'W' | 'L' | 'D'
  /** `first` = j'ai joué en premier ; `null` = non renseigné */
  order: 'first' | 'second' | null
}

/** Un tournoi en boutique (ou en ligne) joué avec un leader, ou une partie libre (`kind: 'casual'`, une seule ronde). */
export interface Tournament extends Syncable {
  id: string
  /** Absent = tournoi (lignes créées avant les parties libres) */
  kind?: 'tournament' | 'casual'
  date: string // AAAA-MM-JJ
  name: string
  leader: string
  deckId: string | null
  rounds: Round[]
  placement: number | null
  players: number | null
  notes: string
  createdAt: number
  deletedAt: number | null
}
