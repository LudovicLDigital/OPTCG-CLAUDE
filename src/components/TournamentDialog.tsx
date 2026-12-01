import { useState } from 'react'
import type { CardIndex } from '../lib/cards'
import { deleteTournament, saveTournament } from '../lib/db'
import { record } from '../lib/stats'
import type { Card, Deck, Round, Tournament } from '../lib/types'
import { LeaderInput } from './LeaderInput'

const today = () => new Date().toLocaleDateString('sv-SE') // AAAA-MM-JJ, heure locale

const RESULTS: { v: Round['result']; label: string; title: string }[] = [
  { v: 'W', label: 'V', title: 'Victoire' },
  { v: 'L', label: 'D', title: 'Défaite' },
  { v: 'D', label: 'N', title: 'Match nul' },
]

/** Saisie (ou modification) d'un tournoi : mon leader, puis une ligne par ronde. */
export function TournamentDialog({ tournament, defaults, index, leaders, decks, onClose }: { tournament?: Tournament; defaults?: Partial<Tournament>; index: CardIndex; leaders: Card[]; decks: Deck[]; onClose: () => void }) {
  const start = tournament ?? defaults
  const [date, setDate] = useState(start?.date ?? today())
  const [name, setName] = useState(start?.name ?? '')
  const [leader, setLeader] = useState<string | null>(start?.leader ?? null)
  const [deckId, setDeckId] = useState<string | null>(start?.deckId ?? null)
  const [rounds, setRounds] = useState<Round[]>(start?.rounds?.length ? start.rounds : [{ opponent: null, result: 'W', order: null }])
  const [placement, setPlacement] = useState(start?.placement?.toString() ?? '')
  const [players, setPlayers] = useState(start?.players?.toString() ?? '')
  const [notes, setNotes] = useState(start?.notes ?? '')
  // Clé de remontage du champ leader quand on le choisit via un deck
  const [leaderKey, setLeaderKey] = useState(0)

  const myDecks = decks.filter((d) => d.leader)
  const setRound = (i: number, patch: Partial<Round>) => setRounds((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)))
  const rec = record(rounds)
  const num = (s: string) => (s.trim() && Number.isFinite(Number(s)) ? Math.max(0, Math.round(Number(s))) : null)

  async function save() {
    if (!leader) return
    await saveTournament({ id: tournament?.id, createdAt: tournament?.createdAt, kind: tournament?.kind, date, name: name.trim() || 'Tournoi', leader, deckId, rounds, placement: num(placement), players: num(players), notes: notes.trim() })
    onClose()
  }

  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <div className="dialog wide" role="dialog" aria-modal="true" aria-label="Tournoi" onClick={(e) => e.stopPropagation()}>
        <div className="row between">
          <h2>{tournament ? 'Modifier le tournoi' : 'Nouveau tournoi'}</h2>
          <span className="muted small">
            {rec.w}V · {rec.l}D{rec.d ? ` · ${rec.d}N` : ''}
          </span>
        </div>
        <div className="form-grid">
          <label>
            <span className="muted small">Date</span>
            <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label>
            <span className="muted small">Nom / boutique</span>
            <input className="input" value={name} placeholder="ex. Store Tournament – Ma boutique" onChange={(e) => setName(e.target.value)} />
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
          <label>
            <span className="muted small">Classement final</span>
            <input className="input" inputMode="numeric" value={placement} placeholder="ex. 3" onChange={(e) => setPlacement(e.target.value)} />
          </label>
          <label>
            <span className="muted small">Joueurs</span>
            <input className="input" inputMode="numeric" value={players} placeholder="ex. 24" onChange={(e) => setPlayers(e.target.value)} />
          </label>
        </div>

        <h3 className="small muted">Rondes</h3>
        <div className="rounds">
          {rounds.map((r, i) => (
            <div key={i} className="round-row">
              <span className="muted small round-num">R{i + 1}</span>
              <LeaderInput value={r.opponent} onChange={(opponent) => setRound(i, { opponent })} leaders={leaders} index={index} placeholder="Leader adverse" label={`Leader adverse, ronde ${i + 1}`} />
              <div className="segmented" role="group" aria-label={`Résultat ronde ${i + 1}`}>
                {RESULTS.map((x) => (
                  <button key={x.v} type="button" title={x.title} className={r.result === x.v ? `on res-${x.v}` : ''} onClick={() => setRound(i, { result: x.v })}>
                    {x.label}
                  </button>
                ))}
              </div>
              <div className="segmented" role="group" aria-label={`Ordre de jeu ronde ${i + 1}`}>
                <button type="button" title="J'ai joué en premier" className={r.order === 'first' ? 'on' : ''} onClick={() => setRound(i, { order: r.order === 'first' ? null : 'first' })}>
                  1er
                </button>
                <button type="button" title="J'ai joué en second" className={r.order === 'second' ? 'on' : ''} onClick={() => setRound(i, { order: r.order === 'second' ? null : 'second' })}>
                  2e
                </button>
              </div>
              <button type="button" className="btn ghost icon" aria-label={`Supprimer la ronde ${i + 1}`} onClick={() => setRounds((rs) => rs.filter((_, j) => j !== i))}>
                ×
              </button>
            </div>
          ))}
        </div>
        <button type="button" className="btn" onClick={() => setRounds((rs) => [...rs, { opponent: null, result: 'W', order: null }])}>
          + Ajouter une ronde
        </button>
        <p className="muted small">V = victoire, D = défaite, N = nul. « 1er / 2e » : si tu as joué en premier ou en second (facultatif).</p>

        <label>
          <span className="muted small">Notes</span>
          <textarea className="input" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </label>

        <div className="row end wrap">
          {tournament && (
            <button
              type="button"
              className="btn danger ghost push-right-auto"
              onClick={async () => {
                if (confirm('Supprimer ce tournoi ?')) {
                  await deleteTournament(tournament.id)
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
          <button type="button" className="btn primary" disabled={!leader} onClick={save} title={leader ? '' : 'Choisis ton leader'}>
            Enregistrer
          </button>
        </div>
      </div>
    </div>
  )
}
