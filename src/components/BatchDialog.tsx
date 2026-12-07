import { useState } from 'react'
import type { CardIndex } from '../lib/cards'
import { deleteTournament, saveTournament } from '../lib/db'
import { resolveLeader } from '../lib/leaders'
import { batchRecord, parseBatchText } from '../lib/stats'
import type { BatchLine, Card, Deck, Tournament } from '../lib/types'
import { LeaderInput } from './LeaderInput'

const today = () => new Date().toLocaleDateString('sv-SE') // AAAA-MM-JJ, heure locale
const emptyLine = (): BatchLine => ({ opponent: null, order: null, w: 0, l: 0, d: 0 })

/**
 * Saisie en lot de parties hors tournoi (simulateur, entraînement…) :
 * une ligne par leader adverse avec le nombre de victoires et de défaites, éventuellement par ordre de jeu.
 * Pensé pour rentrer une semaine de parties d'un coup, à la main ou en collant une liste.
 */
export function BatchDialog({ session, defaults, index, leaders, decks, onClose }: { session?: Tournament; defaults?: Partial<Tournament>; index: CardIndex; leaders: Card[]; decks: Deck[]; onClose: () => void }) {
  const start = session ?? defaults
  const [date, setDate] = useState(start?.date ?? today())
  const [name, setName] = useState(start?.name ?? 'Simulateur')
  const [leader, setLeader] = useState<string | null>(start?.leader ?? null)
  const [deckId, setDeckId] = useState<string | null>(start?.deckId ?? null)
  const [lines, setLines] = useState<BatchLine[]>(session?.batch?.length ? session.batch : [emptyLine()])
  const [notes, setNotes] = useState(start?.notes ?? '')
  const [split, setSplit] = useState(() => (session?.batch ?? []).some((b) => b.order))
  const [pasting, setPasting] = useState(false)
  const [pasted, setPasted] = useState('')
  const [pasteErrors, setPasteErrors] = useState<string[]>([])
  // Clés de remontage des champs leader quand une ligne change sans frappe (collage, suppression)
  const [gen, setGen] = useState(0)
  const [leaderKey, setLeaderKey] = useState(0)

  const myDecks = decks.filter((d) => d.leader)
  const setLine = (i: number, patch: Partial<BatchLine>) => setLines((ls) => ls.map((b, j) => (j === i ? { ...b, ...patch } : b)))
  const kept = lines.filter((b) => b.opponent && b.w + b.l + b.d > 0)
  const rec = batchRecord(kept)
  const incomplete = lines.filter((b) => (b.w + b.l + b.d > 0) !== !!b.opponent).length

  function addPasted() {
    const { lines: got, errors } = parseBatchText(pasted, (raw) => resolveLeader(raw, leaders))
    setPasteErrors(errors)
    if (!got.length) return
    setLines((ls) => [...ls.filter((b) => b.opponent || b.w + b.l + b.d > 0), ...got])
    if (got.some((b) => b.order)) setSplit(true)
    setGen((g) => g + 1)
    if (!errors.length) {
      setPasted('')
      setPasting(false)
    }
  }

  async function save() {
    if (!leader || !kept.length) return
    await saveTournament({ id: session?.id, createdAt: session?.createdAt, kind: 'sim', batch: kept.map((b) => ({ ...b, order: split ? b.order : null })), date, name: name.trim() || 'Simulateur', leader, deckId, rounds: [], placement: null, players: null, notes: notes.trim() })
    onClose()
  }

  const num = (v: number, set: (n: number) => void, label: string, cls: string) => (
    <label className={`batch-num ${cls}`}>
      <span className="small">{label}</span>
      <input className="input" inputMode="numeric" pattern="[0-9]*" aria-label={label === 'V' ? 'Victoires' : label === 'D' ? 'Défaites' : 'Nuls'} value={v || ''} placeholder="0" onFocus={(e) => e.target.select()} onChange={(e) => set(Math.max(0, Math.min(999, parseInt(e.target.value.replace(/\D/g, ''), 10) || 0)))} />
    </label>
  )

  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <div className="dialog wide" role="dialog" aria-modal="true" aria-label="Résultats hors tournoi" onClick={(e) => e.stopPropagation()}>
        <div className="row between">
          <h2>{session ? 'Modifier la série' : 'Saisir des résultats'}</h2>
          <span className="muted small">
            {rec.w}V · {rec.l}D{rec.d ? ` · ${rec.d}N` : ''} · {rec.games} partie{rec.games > 1 ? 's' : ''}
          </span>
        </div>
        <p className="muted small">Parties hors tournoi (simulateur, entraînement) : une ligne par leader adverse avec ton nombre de victoires et de défaites. Elles comptent dans tes matchups, à part des tournois si tu filtres.</p>
        <div className="form-grid">
          <label>
            <span className="muted small">Date (ou fin de semaine)</span>
            <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label>
            <span className="muted small">Source</span>
            <input className="input" list="batch-sources" value={name} placeholder="Simulateur" onChange={(e) => setName(e.target.value)} />
            <datalist id="batch-sources">
              <option value="Simulateur" />
              <option value="OPTCGSim" />
              <option value="OPlayTCG" />
              <option value="Entraînement IRL" />
            </datalist>
          </label>
          {myDecks.length > 0 && (
            <label>
              <span className="muted small">Mon deck</span>
              <select
                className="input"
                value={deckId ?? ''}
                onChange={(e) => {
                  const d = myDecks.find((x) => x.id === e.target.value)
                  setDeckId(d?.id ?? null)
                  if (d?.leader) {
                    setLeader(d.leader)
                    setLeaderKey((k) => k + 1)
                  }
                }}
              >
                <option value="">— aucun / autre —</option>
                {myDecks.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            <span className="muted small">Mon leader</span>
            <LeaderInput key={leaderKey} value={leader} onChange={setLeader} leaders={leaders} index={index} label="Mon leader" />
          </label>
        </div>

        <div className="row between wrap">
          <h3 className="small muted">Par leader adverse</h3>
          <label className="muted small row">
            <input type="checkbox" checked={split} onChange={(e) => setSplit(e.target.checked)} /> Séparer premier / second
          </label>
        </div>
        <div className="rounds">
          {lines.map((b, i) => (
            <div key={`${gen}-${i}`} className="round-row batch-row">
              <LeaderInput value={b.opponent} onChange={(opponent) => setLine(i, { opponent })} leaders={leaders} index={index} placeholder="Leader adverse" label={`Leader adverse, ligne ${i + 1}`} />
              {split && (
                <div className="segmented" role="group" aria-label={`Ordre de jeu ligne ${i + 1}`}>
                  <button type="button" title="Parties où j'ai joué en premier" className={b.order === 'first' ? 'on' : ''} onClick={() => setLine(i, { order: b.order === 'first' ? null : 'first' })}>
                    1er
                  </button>
                  <button type="button" title="Parties où j'ai joué en second" className={b.order === 'second' ? 'on' : ''} onClick={() => setLine(i, { order: b.order === 'second' ? null : 'second' })}>
                    2e
                  </button>
                </div>
              )}
              {num(b.w, (w) => setLine(i, { w }), 'V', 'res-W')}
              {num(b.l, (l) => setLine(i, { l }), 'D', 'res-L')}
              {b.d > 0 && num(b.d, (d) => setLine(i, { d }), 'N', '')}
              {split && b.opponent && (
                <button type="button" className="btn ghost small" title="Ajouter une ligne pour le même adversaire avec l'autre ordre de jeu" onClick={() => setLines((ls) => [...ls.slice(0, i + 1), { ...emptyLine(), opponent: b.opponent, order: b.order === 'first' ? 'second' : b.order === 'second' ? 'first' : null }, ...ls.slice(i + 1)])}>
                  + {b.order === 'first' ? '2e' : b.order === 'second' ? '1er' : 'ordre'}
                </button>
              )}
              <button
                type="button"
                className="btn ghost icon"
                aria-label={`Supprimer la ligne ${i + 1}`}
                onClick={() => {
                  setLines((ls) => (ls.length > 1 ? ls.filter((_, j) => j !== i) : [emptyLine()]))
                  setGen((g) => g + 1)
                }}
              >
                ×
              </button>
            </div>
          ))}
        </div>
        <div className="row wrap">
          <button type="button" className="btn" onClick={() => setLines((ls) => [...ls, emptyLine()])}>
            + Ajouter un adversaire
          </button>
          <button type="button" className="btn ghost" onClick={() => setPasting((v) => !v)}>
            {pasting ? 'Fermer le collage' : 'Coller une liste'}
          </button>
        </div>
        {pasting && (
          <div className="batch-paste">
            <textarea className="input" rows={5} value={pasted} onChange={(e) => setPasted(e.target.value)} placeholder={'Une ligne par adversaire, code ou nom du leader puis V-D :\nOP11-041 7-3\nNami 1er 4-1\nOP09-042 4-1 3-2   (en premier puis en second)'} />
            {pasteErrors.length > 0 && (
              <p className="small wr-bad">
                Lignes ignorées : {pasteErrors.join(' · ')}. Corrige-les et clique à nouveau sur Ajouter (les lignes reconnues sont déjà ajoutées, efface-les du texte).
              </p>
            )}
            <button type="button" className="btn" disabled={!pasted.trim()} onClick={addPasted}>
              Ajouter
            </button>
          </div>
        )}
        {incomplete > 0 && <p className="muted small">{incomplete} ligne{incomplete > 1 ? 's' : ''} incomplète{incomplete > 1 ? 's' : ''} (leader ou score manquant) : elle{incomplete > 1 ? 's' : ''} ne ser{incomplete > 1 ? 'ont' : 'a'} pas enregistrée{incomplete > 1 ? 's' : ''}.</p>}

        <label>
          <span className="muted small">Notes</span>
          <textarea className="input" rows={2} value={notes} placeholder="ex. version du deck, changements testés" onChange={(e) => setNotes(e.target.value)} />
        </label>

        <div className="row end wrap">
          {session && (
            <button
              type="button"
              className="btn danger ghost push-right-auto"
              onClick={async () => {
                if (confirm('Supprimer cette série de résultats ?')) {
                  await deleteTournament(session.id)
                  onClose()
                }
              }}
            >
              Supprimer
            </button>
          )}
          <button type="button" className="btn ghost" onClick={onClose}>
            Annuler
          </button>
          <button type="button" className="btn primary" disabled={!leader || !kept.length} onClick={save} title={!leader ? 'Choisis ton leader' : !kept.length ? 'Ajoute au moins un adversaire avec un score' : ''}>
            Enregistrer
          </button>
        </div>
      </div>
    </div>
  )
}
