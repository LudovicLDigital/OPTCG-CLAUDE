import { Link } from 'react-router-dom'
import type { CardIndex } from '../lib/cards'
import { usePref } from '../lib/hooks'
import { batchRecord, filterResults, isSim, leaderRecord, record, recordText, roundsOf, weeklyRecord, type Matchup, type Record3, type ResultSource } from '../lib/stats'
import type { Tournament } from '../lib/types'
import { ColorDot } from './CardView'
import { OrderTip, StatBox, WinRate } from './Stats'

const SOURCES: { v: ResultSource; label: string }[] = [
  { v: 'all', label: 'Tout' },
  { v: 'tournament', label: 'Tournois' },
  { v: 'sim', label: 'Hors tournoi' },
]
const PERIODS: { v: number | null; label: string }[] = [
  { v: 7, label: '7 j' },
  { v: 30, label: '30 j' },
  { v: 90, label: '3 mois' },
  { v: null, label: 'Tout' },
]
const fmtDay = (d: string) => new Date(`${d}T12:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })
const tone = (wr: number | null) => (wr == null ? 'mid' : wr >= 55 ? 'good' : wr < 45 ? 'bad' : 'mid')
const short = (r: Record3) => (r.games ? `${r.winRate}% (${r.w}-${r.l})` : '—')

/**
 * Mes matchups : tournois et séries hors tournoi (simulateur) réunis, filtrables par source et période.
 * `leader` null = tous mes leaders. `world` : taux de victoire mondial par adversaire, pour comparer.
 */
export function MyMatchups({ tournaments, leader, index, world, onEdit }: { tournaments: Tournament[]; leader: string | null; index: CardIndex; world?: Map<string, number>; onEdit: (t: Tournament) => void }) {
  const [source, setSource] = usePref<ResultSource>('mine.source', 'all')
  const [days, setDays] = usePref<number | null>('mine.days', null)
  const [minGames, setMinGames] = usePref('mine.minGames', 1)

  const mineAll = tournaments.filter((t) => !t.deletedAt && (leader == null || t.leader === leader))
  if (!mineAll.length) return null
  const list = filterResults(mineAll, source, days)
  const rec = leaderRecord(list, leader)
  const weeks = weeklyRecord(filterResults(mineAll, source, null), leader).slice(0, 8)
  const sessions = list.filter(isSim)
  const counts = [rec.tournaments ? `${rec.tournaments} tournoi${rec.tournaments > 1 ? 's' : ''}` : '', rec.sessions ? `${rec.sessions} série${rec.sessions > 1 ? 's' : ''}` : ''].filter(Boolean).join(' + ')
  const shown = rec.matchups.filter((m) => m.games >= minGames)

  return (
    <>
      <div className="row wrap mine-filters">
        <div className="segmented" role="group" aria-label="Source des résultats">
          {SOURCES.map((s) => (
            <button key={s.v} type="button" className={source === s.v ? 'on' : ''} onClick={() => setSource(s.v)}>
              {s.label}
            </button>
          ))}
        </div>
        <div className="segmented" role="group" aria-label="Période">
          {PERIODS.map((p) => (
            <button key={String(p.v)} type="button" className={days === p.v ? 'on' : ''} onClick={() => setDays(p.v)}>
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {rec.all.games === 0 ? (
        <p className="muted small">Aucune partie sur ce filtre.</p>
      ) : (
        <>
          <div className="stat-grid">
            <StatBox title={`Global${counts ? ` · ${counts}` : ''}`} r={rec.all} />
            <StatBox title="En premier" r={rec.first} />
            <StatBox title="En second" r={rec.second} />
          </div>
          <OrderTip first={rec.first} second={rec.second} />

          <div className="row between wrap">
            <h3 className="small muted">Matchups (du meilleur au pire)</h3>
            <label className="muted small">
              Au moins{' '}
              <select className="input mini" value={minGames} onChange={(e) => setMinGames(Number(e.target.value))}>
                {[1, 3, 5, 10, 20].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>{' '}
              parties
            </label>
          </div>
          <MyMatchupBars matchups={shown} index={index} world={world} />
          {shown.length < rec.matchups.length && <p className="muted small">{rec.matchups.length - shown.length} adversaire{rec.matchups.length - shown.length > 1 ? 's' : ''} masqué{rec.matchups.length - shown.length > 1 ? 's' : ''} (pas assez de parties).</p>}
        </>
      )}

      {weeks.length > 1 && (
        <>
          <h3 className="small muted">Semaine par semaine</h3>
          <div className="mu-list">
            {weeks.map((w) => (
              <div key={w.week} className="mu-row week-row">
                <span className="mu-name">Sem. du {fmtDay(w.week)}</span>
                <span className="mu-bar" aria-hidden="true">
                  <span className={`mu-fill ${tone(w.winRate)}`} style={{ width: `${w.winRate ?? 0}%` }} />
                  <span className="mu-mid" />
                </span>
                <strong className="mu-wr">
                  <WinRate r={w} />
                </strong>
                <span className="muted small mu-n">{recordText(w)}</span>
                {source === 'all' && w.tournament.games > 0 && w.sim.games > 0 && (
                  <span className="muted small mu-sub">
                    Tournois {short(w.tournament)} · hors tournoi {short(w.sim)}
                  </span>
                )}
              </div>
            ))}
          </div>
        </>
      )}

      {sessions.length > 0 && (
        <>
          <h3 className="small muted">Séries hors tournoi</h3>
          <div className="card-list">
            {sessions.map((t) => {
              const r = batchRecord(t.batch ?? [])
              const c = leader == null ? index.byCode.get(t.leader) : undefined
              return (
                <button key={t.id} type="button" className="list-row owned row-button" onClick={() => onEdit(t)}>
                  <span className="grow row-text">
                    <span className="row-name">
                      {t.name} <span className="muted small">· {fmtDay(t.date)}</span>
                    </span>
                    <span className="muted small">
                      {c ? `${c.name} · ` : ''}
                      {(t.batch ?? []).length} ligne{(t.batch ?? []).length > 1 ? 's' : ''} · {r.games} partie{r.games > 1 ? 's' : ''}
                    </span>
                  </span>
                  <strong className="price">
                    {recordText(record(roundsOf(t)))} · <WinRate r={r} />
                  </strong>
                </button>
              )
            })}
          </div>
        </>
      )}
    </>
  )
}

/** Mes matchups en barres, avec le détail premier/second et, si connu, le taux de victoire mondial du même matchup. */
export function MyMatchupBars({ matchups, index, world }: { matchups: Matchup[]; index: CardIndex; world?: Map<string, number> }) {
  if (!matchups.length) return <p className="muted small">Indique le leader adverse de tes parties pour voir tes matchups.</p>
  return (
    <div className="mu-list">
      {matchups.map((m) => {
        const c = index.byCode.get(m.opponent)
        const wwr = world?.get(m.opponent)
        const sub = [m.first.games ? `1er ${short(m.first)}` : '', m.second.games ? `2e ${short(m.second)}` : '', wwr != null ? `monde ${wwr}%` : ''].filter(Boolean)
        return (
          <Link key={m.opponent} to={`/leader/${m.opponent}`} className="mu-row">
            <ColorDot colors={c?.colors ?? []} />
            <span className="mu-name">
              {c?.name ?? m.opponent} <code>{m.opponent}</code>
            </span>
            <span className="mu-bar" aria-hidden="true">
              <span className={`mu-fill ${tone(m.winRate)}`} style={{ width: `${m.winRate ?? 0}%` }} />
              <span className="mu-mid" />
            </span>
            <strong className="mu-wr">
              <WinRate r={m} />
            </strong>
            <span className="muted small mu-n">{recordText(m)}</span>
            {sub.length > 0 && <span className="muted small mu-sub">{sub.join(' · ')}</span>}
          </Link>
        )
      })}
    </div>
  )
}
