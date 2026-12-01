import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { CardIndex } from '../lib/cards'
import { useDecks, useTournaments } from '../lib/hooks'
import { useMetaDecks } from '../lib/meta'
import { leaderRecord, record, recordText } from '../lib/stats'
import type { Tournament } from '../lib/types'
import { CardImage, ColorDot } from '../components/CardView'
import { useLeaders } from '../lib/leaders'
import { OrderTip, StatBox, WinRate } from '../components/Stats'
import { TournamentDialog } from '../components/TournamentDialog'
import { MajorEvents } from '../components/MajorEvents'

export function TournamentsPage({ index }: { index: CardIndex }) {
  const tournaments = useTournaments()
  const decks = useDecks() ?? []
  const { data: meta } = useMetaDecks()
  const leaders = useLeaders(index, meta?.leaders)
  const [editing, setEditing] = useState<Tournament | 'new' | null>(null)

  const list = tournaments ?? []
  const all = leaderRecord(list, null)
  const myLeaders = [...new Set(list.map((t) => t.leader))]
    .map((code) => ({ code, rec: leaderRecord(list, code) }))
    .sort((a, b) => b.rec.all.games - a.rec.all.games)

  return (
    <section>
      <header className="page-head">
        <div>
          <h1>Tournois</h1>
          <p className="muted small">Tes résultats en boutique, par leader. Tout reste sur cet appareil (et dans la sauvegarde).</p>
        </div>
        <button className="btn primary" onClick={() => setEditing('new')}>
          Nouveau tournoi
        </button>
      </header>

      {tournaments && list.length === 0 && <p className="empty">Aucun tournoi pour l'instant. Après ta prochaine boutique, note tes rondes : leader adverse, victoire ou défaite, premier ou second.</p>}

      {list.length > 0 && (
        <>
          <div className="stat-grid">
            <StatBox title={`Global · ${list.length} tournoi${list.length > 1 ? 's' : ''}`} r={all.all} />
            <StatBox title="En premier" r={all.first} />
            <StatBox title="En second" r={all.second} />
          </div>
          <OrderTip first={all.first} second={all.second} />

          <h2>Par leader</h2>
          <div className="deck-grid">
            {myLeaders.map(({ code, rec }) => {
              const c = index.byCode.get(code)
              return (
                <Link key={code} to={`/leader/${code}`} className="deck-card">
                  {c ? <CardImage card={c} className="deck-leader" zoom={false} /> : <div className="deck-leader placeholder">?</div>}
                  <div className="grow">
                    <strong>{c?.name ?? code}</strong>
                    <div className="muted small">
                      {code} · {rec.tournaments} tournoi{rec.tournaments > 1 ? 's' : ''} · {recordText(rec.all)}
                    </div>
                    {rec.matchups[0] && (
                      <div className="muted small ellipsis">
                        Meilleur : {index.byCode.get(rec.matchups[0].opponent)?.name ?? rec.matchups[0].opponent}
                        {rec.matchups.length > 1 && ` · Pire : ${index.byCode.get(rec.matchups.at(-1)!.opponent)?.name ?? rec.matchups.at(-1)!.opponent}`}
                      </div>
                    )}
                  </div>
                  <span className="percent">
                    <WinRate r={rec.all} />
                  </span>
                </Link>
              )
            })}
          </div>

          <h2>Historique</h2>
          <div className="card-list">
            {list.map((t) => {
              const c = index.byCode.get(t.leader)
              const r = record(t.rounds)
              return (
                <button key={t.id} type="button" className="list-row owned row-button" onClick={() => setEditing(t)}>
                  <ColorDot colors={c?.colors ?? []} />
                  <span className="grow row-text">
                    <span className="row-name">
                      {t.name} <span className="muted small">· {new Date(`${t.date}T12:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                    </span>
                    <span className="muted small">
                      {c?.name ?? t.leader}
                      {t.placement ? ` · ${t.placement}e${t.players ? `/${t.players}` : ''}` : ''}
                    </span>
                  </span>
                  <strong className="price">{recordText(r)}</strong>
                </button>
              )
            })}
          </div>
        </>
      )}

      <MajorEvents index={index} />

      {editing && <TournamentDialog tournament={editing === 'new' ? undefined : editing} defaults={editing === 'new' ? { leader: list[0]?.leader, deckId: list[0]?.deckId ?? null } : undefined} index={index} leaders={leaders} decks={decks} onClose={() => setEditing(null)} />}
    </section>
  )
}
