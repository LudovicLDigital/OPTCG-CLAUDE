import Dexie from 'dexie'
import type { SupabaseClient } from '@supabase/supabase-js'
import { CHANNEL, PREF_PREFIX } from './channel'
import { db } from './db'
import { emptyState, syncOnce, type InRow, type Remote, type SyncState } from './sync'
import { SUPABASE_KEY, SUPABASE_URL, SYNC_CONFIGURED } from './syncConfig'

/**
 * Pilote la synchro dans l'app : connexion par e-mail et mot de passe, synchro au démarrage, au retour sur l'app,
 * toutes les minutes quand l'app est ouverte, et quelques secondes après chaque modification.
 * La bibliothèque Supabase n'est chargée qu'au premier besoin, pour ne pas alourdir l'ouverture de l'app.
 */

export interface SyncStatus {
  configured: boolean
  email: string | null
  state: 'off' | 'idle' | 'syncing' | 'error'
  lastSync: number | null
  error: string | null
  lastResult: { pulled: number; pushed: number } | null
}

let status: SyncStatus = { configured: SYNC_CONFIGURED, email: null, state: 'off', lastSync: null, error: null, lastResult: null }
const listeners = new Set<() => void>()
const set = (patch: Partial<SyncStatus>) => {
  status = { ...status, ...patch }
  listeners.forEach((l) => l())
}
export const subscribeSync = (l: () => void) => (listeners.add(l), () => listeners.delete(l))
export const getSyncStatus = () => status

let clientPromise: Promise<SupabaseClient> | null = null
function client() {
  clientPromise ??= import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true, storageKey: `${PREF_PREFIX}supabase-auth` } }),
  )
  return clientPromise
}

const stateKey = (userId: string) => `${PREF_PREFIX}sync:${userId}`
function loadState(userId: string): SyncState {
  try {
    return { ...emptyState(), ...JSON.parse(localStorage.getItem(stateKey(userId)) ?? '{}') }
  } catch {
    return emptyState()
  }
}

function remoteFor(sb: SupabaseClient, userId: string): Remote {
  return {
    async pull(since) {
      const out: InRow[] = []
      for (let from = 0; ; from += 1000) {
        let q = sb.from('items').select('kind,key,data,updated_at,server_at').eq('channel', CHANNEL).order('server_at').range(from, from + 999)
        if (since) q = q.gt('server_at', since)
        const { data, error } = await q
        if (error) throw new Error(error.message)
        out.push(...(data as InRow[]))
        if (!data || data.length < 1000) return out
      }
    },
    async push(rows) {
      const { error } = await sb.from('items').upsert(
        rows.map((r) => ({ user_id: userId, channel: CHANNEL, kind: r.kind, key: r.key, data: r.data, updated_at: r.updated_at })),
        { onConflict: 'user_id,channel,kind,key', ignoreDuplicates: false },
      )
      if (error) throw new Error(error.message)
    },
  }
}

let running: Promise<void> | null = null
let again = false
let applyingRemote = false

/** Lance une synchro (ou en programme une juste après celle en cours). */
export function syncNow(): Promise<void> {
  if (!SYNC_CONFIGURED) return Promise.resolve()
  if (running) {
    again = true
    return running
  }
  running = (async () => {
    try {
      const sb = await client()
      const { data } = await sb.auth.getSession()
      const user = data.session?.user
      if (!user) return set({ state: 'off', email: null })
      set({ state: 'syncing', email: user.email ?? null })
      const res = await syncOnce(db, remoteFor(sb, user.id), loadState(user.id), { onApply: (a) => (applyingRemote = a) })
      localStorage.setItem(stateKey(user.id), JSON.stringify(res.state))
      set({ state: 'idle', lastSync: Date.now(), error: null, lastResult: { pulled: res.pulled, pushed: res.pushed } })
    } catch (e) {
      set({ state: 'error', error: navigator.onLine ? (e as Error).message : 'hors ligne, la synchro reprendra au retour du réseau.' })
    } finally {
      running = null
      if (again) {
        again = false
        void syncNow()
      }
    }
  })()
  return running
}

let started = false
let debounce: ReturnType<typeof setTimeout> | undefined
/** À appeler une fois au démarrage de l'app. Ne fait rien tant que la synchro n'est pas configurée. */
export function startSync() {
  if (!SYNC_CONFIGURED || started) return
  started = true
  // Session déjà ouverte ? (lue dans le stockage local, sans réseau)
  if (localStorage.getItem(`${PREF_PREFIX}supabase-auth`)) void syncNow()
  const onVisible = () => document.visibilityState === 'visible' && void syncNow()
  document.addEventListener('visibilitychange', onVisible)
  window.addEventListener('online', () => void syncNow())
  setInterval(() => document.visibilityState === 'visible' && status.email && void syncNow(), 60_000)
  // Après une modification locale (pas celles qui viennent du serveur), envoi groupé 3 s plus tard
  Dexie.on('storagemutated', () => {
    if (applyingRemote || !status.email) return
    clearTimeout(debounce)
    debounce = setTimeout(() => void syncNow(), 3000)
  })
}

/** Connexion par e-mail + mot de passe (aucun e-mail envoyé : pas de serveur d'envoi à configurer). */
export async function signIn(email: string, password: string) {
  const sb = await client()
  const { error } = await sb.auth.signInWithPassword({ email, password })
  if (error) throw new Error(error.message)
  await syncNow()
}

export async function signUp(email: string, password: string) {
  const sb = await client()
  const { data, error } = await sb.auth.signUp({ email, password })
  if (error) throw new Error(error.message)
  if (!data.session) throw new Error('Compte créé, mais la confirmation par e-mail est activée dans Supabase : désactive « Confirm email ».')
  await syncNow()
}

export async function signOut() {
  const sb = await client()
  await sb.auth.signOut()
  set({ state: 'off', email: null, lastSync: null, lastResult: null, error: null })
}
