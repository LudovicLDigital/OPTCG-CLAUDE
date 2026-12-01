import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import type { CardIndex } from '../lib/cards'
import { deckCompletion } from '../lib/completion'
import { saveDeck } from '../lib/db'
import { useCollection } from '../lib/hooks'
import { eventLeaderShares, useMajorEvents, type MajorEvent } from '../lib/majors'
import { ColorDot } from './CardView'

const fmtDate = (d: string) => new Date(`${d.slice(0, 10)}T12:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })
const SHOWN = 8

/** Régionaux, championnats et autres grands tournois officiels récents : répartition des leaders et listes classées. */
export function MajorEvents({ index }: { index: CardIndex }) {
  const { data, error } = useMajorEvents()
  const [open, setOpen] = useState<string | null>(null)
  const [all, setAll] = useState(false)
  const events = data?.events ?? []

  return (
    <>
      <h2>Régionaux et grands tournois</h2>
      <p className="muted small">
        Résultats des tournois officiels (régionaux, Championships, Treasure Cups…){data?.since ? ` depuis le ${fmtDate(data.since)}` : ''}, d'après {data?.source ?? 'Egman Deck Builder'}. Touche un tournoi pour voir ses leaders et ses decks classés.
      </p>
      {error && <p className="muted small">Grands tournois indisponibles : {error}</p>}
      {data && !events.length && !error && <p className="muted small">Aucun grand tournoi recensé sur la période.</p>}
      <div className="card-list">
        {events.slice(0, all ? undefined : SHOWN).map((e) => {
          const winner = e.results[0]
          const w = winner && index.byCode.get(winner.leader)
          const isOpen = open === e.id
          return (
            <div key={e.id}>
              <button type="button" className={`list-row row-button ${isOpen ? 'active' : ''}`} aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : e.id)}>
                <ColorDot colors={w?.colors ?? winner?.colors ?? []} />
                <span className="grow row-text">
                  <span className="row-name">{e.name}</span>
                  <span className="muted small">
                    {fmtDate(e.date)}
                    {e.players ? ` · ${e.players} joueurs` : ''}
                    {winner?.placement === 1 ? ` · vainqueur : ${w?.name ?? winner.leader}` : ''}
                  </span>
                </span>
                <span className="muted small">{isOpen ? '▲' : '▼'}</span>
              </button>
              {isOpen && <EventDetail event={e} index={index} />}
            </div>
          )
        })}
      </div>
      {events.length > SHOWN && (
        <button className="btn ghost" onClick={() => setAll((v) => !v)}>
          {all ? 'Réduire' : `Voir les ${events.length} tournois`}
        </button>
      )}
    </>
  )
}

function EventDetail({ event: e, index }: { event: MajorEvent; index: CardIndex }) {
  const { byCode } = useCollection()
  const navigate = useNavigate()
  const shares = eventLeaderShares(e)
  const max = shares[0]?.share ?? 0

  async function create(leader: string, cards: Record<string, number>, placement: number) {
    const name = index.byCode.get(leader)?.name ?? leader
    const id = await saveDeck({ name: `${name} (${placement}e ${e.name})`, leader, cards, source: e.url ?? e.name })
    navigate(`/decks/${id}`)
  }

  return (
    <div className="event-detail">
      {shares.length > 0 && (
        <>
          <h3 className="small muted">Leaders les plus joués</h3>
          <div className="mu-list">
            {shares.map((s) => {
              const c = index.byCode.get(s.code)
              return (
                <Link key={s.code} to={`/leader/${s.code}`} className="mu-row">
                  <ColorDot colors={c?.colors ?? []} />
                  <span className="mu-name">
                    {c?.name ?? s.code} <code>{s.code}</code>
                  </span>
                  <span className="mu-bar" aria-hidden="true">
                    <span className="mu-fill mid" style={{ width: `${max ? (s.share / max) * 100 : 0}%` }} />
                  </span>
                  <strong className="mu-wr">{s.share.toLocaleString('fr-FR')}%</strong>
                  <span className="muted small mu-n" title="Joueurs qualifiés en phase finale">
                    {s.topCut ? `${s.topCut} en top` : ''}
                  </span>
                </Link>
              )
            })}
          </div>
        </>
      )}

      {e.results.length > 0 && (
        <>
          <h3 className="small muted">Classement publié</h3>
          <div className="best-list">
            {e.results.map((r, i) => {
              const c = index.byCode.get(r.leader)
              const comp = r.cards ? deckCompletion({ leader: r.leader, cards: r.cards }, byCode) : null
              return (
                <div key={i} className="best-row">
                  <span className="place">
                    {r.placement}
                    {r.placement === 1 ? 'er' : 'e'}
                  </span>
                  <span className="grow row-text">
                    <Link className="row-name link" to={`/leader/${r.leader}`}>
                      <ColorDot colors={c?.colors ?? r.colors} /> {c?.name ?? r.leader}
                    </Link>
                    <span className="muted small">{comp ? `${comp.percent}% dans ta collection` : 'liste non publiée'}</span>
                  </span>
                  {r.cards && (
                    <button className="btn" onClick={() => create(r.leader, r.cards!, r.placement)}>
                      Créer ce deck
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        </>
      )}
      {e.url && (
        <a className="btn ghost" href={e.url} target="_blank" rel="noreferrer">
          Voir le tournoi sur le site source
        </a>
      )}
    </div>
  )
}
