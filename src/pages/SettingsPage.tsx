import { useRef, useState } from 'react'
import type { CardIndex } from '../lib/cards'
import { exportBackup, importBackup } from '../lib/db'
import { SyncPanel } from '../components/SyncPanel'

export function SettingsPage({ index }: { index: CardIndex }) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [msg, setMsg] = useState('')

  async function download() {
    const data = await exportBackup()
    const blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `optcg-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  async function restore(file: File) {
    try {
      await importBackup(JSON.parse(await file.text()))
      setMsg('Sauvegarde fusionnée avec tes données actuelles.')
    } catch (e) {
      setMsg(`Échec : ${(e as Error).message}`)
    }
  }

  return (
    <section className="narrow">
      <h1>Réglages</h1>

      <h2>Synchronisation</h2>
      <SyncPanel />

      <h2>Sauvegarde</h2>
      <p className="muted">
        Sans synchro, tes données restent uniquement sur cet appareil. Exporte une sauvegarde de temps en temps (Safari peut effacer les données d'un site peu utilisé).
      </p>
      <div className="row wrap">
        <button className="btn primary" onClick={download}>
          Exporter une sauvegarde
        </button>
        <button className="btn" onClick={() => fileRef.current?.click()}>
          Importer une sauvegarde
        </button>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && restore(e.target.files[0])} />
      </div>
      {msg && <p className="small">{msg}</p>}
      <p className="muted small">L'import fusionne : pour chaque carte ou deck, la version modifiée le plus récemment est gardée.</p>

      <h2>Base de cartes</h2>
      <p className="muted small">
        {index.all.length} cartes (parallèles comprises), mise à jour le {new Date(index.updatedAt).toLocaleDateString('fr-FR')}. Source : liste officielle des cartes, site anglais de Bandai.
      </p>

      <h2>Mentions</h2>
      <p className="muted small">
        Application personnelle non officielle. ONE PIECE CARD GAME, les noms, textes et images des cartes appartiennent à Eiichiro Oda / Shueisha / Toei Animation / Bandai.
      </p>
    </section>
  )
}
