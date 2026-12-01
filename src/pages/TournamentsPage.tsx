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
import { GameDialog } from '../components/GameDialog'

export function TournamentsPage({ index }: { index: CardIndex }) {
  const tournaments = useTournaments()
  const decks = useDecks() ?? []
  const { data: meta } = useMetaDecks()
  const leaders = useLeaders(index, meta?.leaders)
  const [editing, setEditing] = useState<Tournament | 'new' | null>(null)
  const [game, setGame] = useState<Tournament | 'new' | null>(null)
  const open = (t: Tournament) => (t.kind === 'casual' ? setGame(t) : setEditing(t))

  const list = tournaments ?? []
  const all = leaderRecord(list, null)
  const events = list.filter((t) => t.kind !== 'casual')
  const games = list.filter((t) => t.kind === 'casual')
  const myLeaders = [...new Set(list.map((t) => t.leader))]
    .map((code) => ({ code, rec: leaderRecord(list, code) }))
    .sort((a, b) => b.rec.all.games - a.rec.all.games)

  return (
    <section>
      <header className="page-head">
        <div>
          <h1>Tournois</h1>
          <p className="muted small">Tes résultats en boutique et tes parties libres, par leader. Tout reste sur cet appareil (et dans la sauvegarde).</p>
        </div>
        <div className="row wrap">
          <button className="btn" onClick={() => setGame('new')}>
            Noter une partie
          </button>
          <button className="btn primary" onClick={() => setEditing('new')}>
            Nouveau tournoi
          </button>
        </div>
      </header>

      {tournaments && list.length === 0 && <p className="empty">Aucun tournoi ni partie pour l'instant. Après ta prochaine boutique, note tes rondes ; après un match libre, note la partie : leader adverse, victoire ou défaite, premier ou second.</p>}

      {list.length > 0 && (
        <>
          <div className="stat-grid">
            <StatBox title={`Global · ${[events.length && `${events.length} tournoi${events.length > 1 ? 's' : ''}`, games.length && `${games.length} partie${games.length > 1 ? 's' : ''}`].filter(Boolean).join(', ')}`} r={all.all} />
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
                      {code} · {rec.all.games} match{rec.all.games > 1 ? 's' : ''} · {recordText(rec.all)}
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

          {events.length > 0 && <h2>Historique des tournois</h2>}
          <div className="card-list">
            {events.map((t) => {
              const c = index.byCode.get(t.leader)
              const r = record(t.rounds)
              return (
                <button key={t.id} type="button" className="list-row owned row-button" onClick={() => open(t)}>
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

      {games.length > 0 && (
        <>
          <h2>Parties libres</h2>
          <div className="card-list">
            {games.slice(0, 50).map((t) => {
              const r = t.rounds[0]
              const c = index.byCode.get(t.leader)
              const o = r?.opponent ? index.byCode.get(r.opponent) : undefined
              return (
                <button key={t.id} type="button" className="list-row owned row-button" onClick={() => open(t)}>
                  <ColorDot colors={c?.colors ?? []} />
                  <span className="grow row-text">
                    <span className="row-name">
                      {c?.name ?? t.leader} contre {o?.name ?? r?.opponent ?? '?'}
                    </span>
                    <span className="muted small">
                      {new Date(`${t.date}T12:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}
                      {r?.order ? ` · en ${r.order === 'first' ? '1er' : '2e'}` : ''}
                      {t.notes ? ` · ${t.notes}` : ''}
                    </span>
                  </span>
                  <strong className={`price ${r?.result === 'W' ? 'wr-good' : r?.result === 'L' ? 'wr-bad' : ''}`}>{r?.result === 'W' ? 'V' : r?.result === 'L' ? 'D' : 'N'}</strong>
                </button>
              )
            })}
          </div>
        </>
      )}

      {game && <GameDialog game={game === 'new' ? undefined : game} defaults={game === 'new' ? { leader: list[0]?.leader, deckId: list[0]?.deckId ?? null } : undefined} index={index} leaders={leaders} decks={decks} onClose={() => setGame(null)} />}
      {editing && <TournamentDialog tournament={editing === 'new' ? undefined : editing} defaults={editing === 'new' ? { leader: list[0]?.leader, deckId: list[0]?.deckId ?? null } : undefined} index={index} leaders={leaders} decks={decks} onClose={() => setEditing(null)} />}
    </section>
  )
}
