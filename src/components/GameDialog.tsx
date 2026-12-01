import { useState } from 'react'
import type { CardIndex } from '../lib/cards'
import { deleteTournament, logGame, saveTournament } from '../lib/db'
import type { Card, Deck, Round, Tournament } from '../lib/types'
import { LeaderInput } from './LeaderInput'

const today = () => new Date().toLocaleDateString('sv-SE') // AAAA-MM-JJ, heure locale

const RESULTS: { v: Round['result']; label: string }[] = [
  { v: 'W', label: 'Victoire' },
  { v: 'L', label: 'Défaite' },
  { v: 'D', label: 'Nul' },
]

/** Saisie rapide d'une partie libre (entraînement, simulateur, entre amis) : adversaire, résultat, premier ou second. */
export function GameDialog({ game, defaults, index, leaders, decks, onClose }: { game?: Tournament; defaults?: { leader?: string | null; deckId?: string | null; opponent?: string | null }; index: CardIndex; leaders: Card[]; decks: Deck[]; onClose: () => void }) {
  const r0 = game?.rounds[0]
  const [date, setDate] = useState(game?.date ?? today())
  const [deckId, setDeckId] = useState<string | null>(game?.deckId ?? defaults?.deckId ?? null)
  const [leader, setLeader] = useState<string | null>(game?.leader ?? defaults?.leader ?? null)
  const [opponent, setOpponent] = useState<string | null>(r0?.opponent ?? defaults?.opponent ?? null)
  const [result, setResult] = useState<Round['result'] | null>(r0?.result ?? null)
  const [order, setOrder] = useState<Round['order']>(r0?.order ?? null)
  const [notes, setNotes] = useState(game?.notes ?? '')
  const [leaderKey, setLeaderKey] = useState(0)
  const [saved, setSaved] = useState(0)
  const myDecks = decks.filter((d) => d.leader)
  const ready = leader && opponent && result

  async function save(again: boolean) {
    if (!leader || !opponent || !result) return
    const round: Round = { opponent, result, order }
    if (game) await saveTournament({ ...game, date, leader, deckId, rounds: [round], notes: notes.trim() })
    else await logGame({ date, leader, deckId, round, notes })
    if (!again) return onClose()
    // Partie suivante : même deck et même adversaire, on ne garde pas le résultat
    setResult(null)
    setOrder(null)
    setNotes('')
    setSaved((n) => n + 1)
  }

  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <div className="dialog" role="dialog" aria-modal="true" aria-label="Partie" onClick={(e) => e.stopPropagation()}>
        <div className="row between">
          <h2>{game ? 'Modifier la partie' : 'Noter une partie'}</h2>
          {saved > 0 && <span className="muted small">{saved} partie{saved > 1 ? 's' : ''} enregistrée{saved > 1 ? 's' : ''}</span>}
        </div>
        <div className="form-grid">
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
            <span className="muted small">Leader adverse</span>
            <LeaderInput value={opponent} onChange={setOpponent} leaders={leaders} index={index} placeholder="Leader adverse" label="Leader adverse" />
          </label>
          <label>
            <span className="muted small">Date</span>
            <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
        </div>
        <div className="row wrap">
          <div className="segmented" role="group" aria-label="Résultat">
            {RESULTS.map((x) => (
              <button key={x.v} type="button" className={result === x.v ? `on res-${x.v}` : ''} onClick={() => setResult(x.v)}>
                {x.label}
              </button>
            ))}
          </div>
          <div className="segmented" role="group" aria-label="Ordre de jeu">
            <button type="button" className={order === 'first' ? 'on' : ''} onClick={() => setOrder(order === 'first' ? null : 'first')}>
              J'ai joué 1er
            </button>
            <button type="button" className={order === 'second' ? 'on' : ''} onClick={() => setOrder(order === 'second' ? null : 'second')}>
              J'ai joué 2e
            </button>
          </div>
        </div>
        <label>
          <span className="muted small">Notes</span>
          <input className="input" value={notes} placeholder="facultatif" onChange={(e) => setNotes(e.target.value)} />
        </label>
        <div className="row end wrap">
          {game && (
            <button
              type="button"
              className="btn danger ghost push-right-auto"
              onClick={async () => {
                if (confirm('Supprimer cette partie ?')) {
                  await deleteTournament(game.id)
                  onClose()
                }
              }}
            >
              Supprimer
            </button>
          )}
          <button type="button" className="btn ghost" onClick={onClose}>
            Fermer
          </button>
          {!game && (
            <button type="button" className="btn" disabled={!ready} onClick={() => save(true)}>
              Enregistrer et noter la suivante
            </button>
          )}
          <button type="button" className="btn primary" disabled={!ready} onClick={() => save(false)} title={ready ? '' : 'Choisis ton leader, l’adversaire et le résultat'}>
            Enregistrer
          </button>
        </div>
      </div>
    </div>
  )
}
