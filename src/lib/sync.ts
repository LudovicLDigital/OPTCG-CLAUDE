import type { Table } from 'dexie'
import type { AppDB } from './db'

/**
 * Moteur de synchronisation, indépendant du serveur (testé avec un faux serveur).
 * Principe : chaque ligne (carte de la collection, deck, tournoi) porte sa date de modification `updatedAt`.
 *  1. On récupère ce qui est arrivé sur le serveur depuis la dernière fois, et on garde la version la plus récente.
 *  2. On envoie ce qui a changé ici depuis le dernier envoi ; le serveur ignore ce qui est plus ancien que sa version.
 */

export type Kind = 'collection' | 'decks' | 'tournaments'
export const KINDS: Kind[] = ['collection', 'decks', 'tournaments']

export interface OutRow {
  kind: Kind
  key: string
  data: Record<string, unknown> & { updatedAt: number }
  updated_at: number
}
export interface InRow extends OutRow {
  server_at: string
}

export interface Remote {
  /** Lignes arrivées sur le serveur après `since` (toutes les pages), dans l'ordre d'arrivée. */
  pull(since: string | null): Promise<InRow[]>
  push(rows: OutRow[]): Promise<void>
}

export interface SyncState {
  /** Plus grande date de modification locale déjà envoyée */
  lastPush: number
  /** Date serveur de la dernière ligne reçue */
  lastPull: string | null
}

export const emptyState = (): SyncState => ({ lastPush: 0, lastPull: null })

/** Recouvrement du curseur de réception : rattrape une écriture validée juste avant la précédente lecture. */
const OVERLAP_MS = 10_000
const CHUNK = 500

const keyOf = (kind: Kind, row: Record<string, unknown>) => String(kind === 'collection' ? row.cardId : row.id)

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const tableOf = (db: AppDB, kind: Kind) => db[kind] as unknown as Table<any, string>

export async function syncOnce(db: AppDB, remote: Remote, state: SyncState, opts: { onApply?: (applying: boolean) => void } = {}) {
  // 1. Réception
  const incoming = await remote.pull(state.lastPull)
  const pulled = new Map<string, number>()
  let lastPull = state.lastPull
  let applied = 0
  if (incoming.length) {
    opts.onApply?.(true)
    try {
      await db.transaction('rw', db.collection, db.decks, db.tournaments, async () => {
        for (const r of incoming) {
          if (!KINDS.includes(r.kind) || !r.data) continue
          const table = tableOf(db, r.kind)
          const local = await table.get(r.key)
          pulled.set(`${r.kind}:${r.key}`, r.updated_at)
          if (!local || (local.updatedAt ?? 0) < r.updated_at) {
            await table.put({ ...r.data, updatedAt: r.updated_at })
            applied++
          }
        }
      })
    } finally {
      opts.onApply?.(false)
    }
    const max = incoming.reduce((m, r) => (r.server_at > m ? r.server_at : m), incoming[0].server_at)
    lastPull = new Date(new Date(max).getTime() - OVERLAP_MS).toISOString()
  }

  // 2. Envoi
  const out: OutRow[] = []
  for (const kind of KINDS) {
    const rows = await tableOf(db, kind).where('updatedAt').above(state.lastPush).toArray()
    for (const data of rows) {
      const key = keyOf(kind, data)
      if (pulled.get(`${kind}:${key}`) === data.updatedAt) continue // vient du serveur, inutile de le renvoyer
      out.push({ kind, key, data, updated_at: data.updatedAt })
    }
  }
  for (let i = 0; i < out.length; i += CHUNK) await remote.push(out.slice(i, i + CHUNK))
  const lastPush = out.reduce((m, r) => Math.max(m, r.updated_at), state.lastPush)

  return { state: { lastPush, lastPull } as SyncState, pulled: applied, pushed: out.length }
}
