import { useState } from 'react'
import { useSyncStatus } from '../lib/hooks'
import { signIn, signOut, signUp, syncNow } from '../lib/syncController'

/** Messages d'erreur Supabase les plus courants, en français. */
function frError(m: string) {
  if (/fetch|network|load failed/i.test(m)) return 'Impossible de joindre le serveur de synchro. Vérifie ta connexion.'
  if (/invalid login credentials/i.test(m)) return 'E-mail ou mot de passe incorrect.'
  if (/already registered|already exists/i.test(m)) return 'Un compte existe déjà avec cet e-mail : utilise « Se connecter ».'
  if (/password should be at least|weak password/i.test(m)) return 'Mot de passe trop court (6 caractères minimum).'
  if (/email not confirmed/i.test(m)) return "E-mail non confirmé : désactive « Confirm email » dans Supabase (Authentication → Sign In / Providers → Email)."
  if (/rate limit|security purposes/i.test(m)) return 'Trop de tentatives : réessaie dans quelques minutes.'
  return m
}

/** Réglages → Synchronisation : connexion, état et synchro manuelle. */
export function SyncPanel() {
  const s = useSyncStatus()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  if (!s.configured) return <p className="muted small">La synchronisation n'est pas encore activée sur cette version de l'app.</p>

  async function run(fn: () => Promise<void>) {
    setBusy(true)
    setMsg('')
    try {
      await fn()
    } catch (e) {
      setMsg(frError((e as Error).message))
    } finally {
      setBusy(false)
    }
  }

  if (s.email) {
    return (
      <div className="sync-box">
        <p>
          Connecté : <strong>{s.email}</strong>
        </p>
        <p className={`small ${s.state === 'error' ? 'warn' : 'muted'}`}>
          {s.state === 'syncing' && 'Synchronisation en cours…'}
          {s.state === 'error' && `Problème de synchro : ${s.error}`}
          {s.state === 'idle' && s.lastSync && `Synchronisé à ${new Date(s.lastSync).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}${s.lastResult && (s.lastResult.pulled || s.lastResult.pushed) ? ` (${s.lastResult.pulled} reçue${s.lastResult.pulled > 1 ? 's' : ''}, ${s.lastResult.pushed} envoyée${s.lastResult.pushed > 1 ? 's' : ''})` : ''}`}
        </p>
        <div className="row wrap">
          <button className="btn" disabled={busy || s.state === 'syncing'} onClick={() => run(syncNow)}>
            Synchroniser maintenant
          </button>
          <button className="btn ghost" disabled={busy} onClick={() => run(signOut)}>
            Se déconnecter
          </button>
        </div>
        <p className="muted small">La synchro se fait toute seule à l'ouverture de l'app, quand tu y reviens, et quelques secondes après chaque modification. Se déconnecter garde tes données sur cet appareil.</p>
      </div>
    )
  }

  const ready = email.includes('@') && password.length >= 6
  return (
    <div className="sync-box">
      <p className="muted small">Crée un compte une fois, puis connecte-toi avec les mêmes identifiants sur ton Mac et ton iPhone : collection, decks et tournois se synchronisent automatiquement. Tes données actuelles sont fusionnées avec celles du compte (la modification la plus récente gagne).</p>
      <form
        className="sync-form"
        onSubmit={(e) => {
          e.preventDefault()
          void run(() => signIn(email.trim(), password))
        }}
      >
        <input className="input" type="email" required autoComplete="username" placeholder="ton@email.fr" value={email} onChange={(e) => setEmail(e.target.value)} aria-label="E-mail" />
        <input className="input" type="password" required minLength={6} autoComplete="current-password" placeholder="Mot de passe (6 caractères min.)" value={password} onChange={(e) => setPassword(e.target.value)} aria-label="Mot de passe" />
        <div className="row wrap">
          <button className="btn primary" disabled={busy || !ready}>
            Se connecter
          </button>
          <button type="button" className="btn" disabled={busy || !ready} onClick={() => run(() => signUp(email.trim(), password))}>
            Créer un compte
          </button>
        </div>
      </form>
      {msg && <p className="small warn">{msg}</p>}
    </div>
  )
}
