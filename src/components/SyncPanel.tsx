import { useState } from 'react'
import { useSyncStatus } from '../lib/hooks'
import { sendCode, signOut, syncNow, verifyCode } from '../lib/syncController'

/** Messages d'erreur Supabase les plus courants, en français. */
function frError(m: string) {
  if (/fetch|network|load failed/i.test(m)) return 'Impossible de joindre le serveur de synchro. Vérifie ta connexion.'
  if (/expired|invalid/i.test(m)) return 'Code invalide ou expiré : redemande un code.'
  if (/rate limit|security purposes/i.test(m)) return "Trop de codes demandés d'un coup : réessaie dans quelques minutes."
  return m
}

/** Réglages → Synchronisation : connexion par code e-mail, état et synchro manuelle. */
export function SyncPanel() {
  const s = useSyncStatus()
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [step, setStep] = useState<'email' | 'code'>('email')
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

  return (
    <div className="sync-box">
      <p className="muted small">Connecte-toi avec la même adresse sur ton Mac et ton iPhone : collection, decks et tournois se synchronisent automatiquement. Tes données actuelles sont fusionnées avec celles du compte (la modification la plus récente gagne).</p>
      {step === 'email' ? (
        <form
          className="row wrap"
          onSubmit={(e) => {
            e.preventDefault()
            void run(async () => {
              await sendCode(email.trim())
              setStep('code')
            })
          }}
        >
          <input className="input grow" type="email" required autoComplete="email" placeholder="ton@email.fr" value={email} onChange={(e) => setEmail(e.target.value)} />
          <button className="btn primary" disabled={busy || !email.includes('@')}>
            Recevoir un code
          </button>
        </form>
      ) : (
        <form
          className="row wrap"
          onSubmit={(e) => {
            e.preventDefault()
            void run(() => verifyCode(email.trim(), code))
          }}
        >
          <input className="input" inputMode="numeric" autoComplete="one-time-code" placeholder="Code à 6 chiffres" value={code} onChange={(e) => setCode(e.target.value)} />
          <button className="btn primary" disabled={busy || code.trim().length < 6}>
            Se connecter
          </button>
          <button type="button" className="btn ghost" onClick={() => setStep('email')}>
            Changer d'adresse
          </button>
        </form>
      )}
      {step === 'code' && <p className="muted small">Code envoyé à {email}. Regarde aussi tes spams.</p>}
      {msg && <p className="small warn">{msg}</p>}
    </div>
  )
}
