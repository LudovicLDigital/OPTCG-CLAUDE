import { Link } from 'react-router-dom'
import type { CardIndex } from '../lib/cards'
import { recordText, type Matchup, type Record3, type WorldMatchup } from '../lib/stats'
import { ColorDot } from './CardView'

export function WinRate({ r }: { r: Record3 }) {
  if (r.winRate == null) return <span className="muted">—</span>
  const tone = r.winRate >= 55 ? 'wr-good' : r.winRate < 45 ? 'wr-bad' : 'wr-mid'
  return <span className={tone}>{r.winRate}%</span>
}

export function StatBox({ title, r }: { title: string; r: Record3 }) {
  return (
    <div className="stat">
      <span className="muted small">{title}</span>
      <strong>
        <WinRate r={r} />
      </strong>
      <span className="muted small">{r.games ? `${recordText(r)} · ${r.games} match${r.games > 1 ? 's' : ''}` : 'aucun match'}</span>
    </div>
  )
}

/** Conseil premier/second, seulement quand il y a assez de matchs des deux côtés pour que ça veuille dire quelque chose. */
export function OrderTip({ first, second, min = 3 }: { first: Record3; second: Record3; min?: number }) {
  if (first.games < min || second.games < min || first.winRate == null || second.winRate == null) {
    return <p className="muted small">Renseigne « 1er / 2e » sur au moins {min} matchs de chaque côté pour avoir un conseil.</p>
  }
  const diff = first.winRate - second.winRate
  if (Math.abs(diff) < 5) return <p className="tip">Pas de grosse différence entre jouer en premier ({first.winRate}%) et en second ({second.winRate}%).</p>
  return (
    <p className="tip">
      Tu gagnes plus souvent en <strong>{diff > 0 ? 'premier' : 'second'}</strong> ({diff > 0 ? first.winRate : second.winRate}% contre {diff > 0 ? second.winRate : first.winRate}%) : si tu gagnes le choix, {diff > 0 ? 'commence' : 'laisse commencer'}.
    </p>
  )
}

export function MatchupList({ matchups, index }: { matchups: Matchup[]; index: CardIndex }) {
  if (!matchups.length) return <p className="muted small">Indique le leader adverse de tes rondes pour voir tes matchups.</p>
  return (
    <div className="card-list">
      {matchups.map((m) => {
        const c = index.byCode.get(m.opponent)
        return (
          <Link key={m.opponent} to={`/leader/${m.opponent}`} className="list-row owned">
            <ColorDot colors={c?.colors ?? []} />
            <code>{m.opponent}</code>
            <span className="grow row-name">{c?.name ?? m.opponent}</span>
            <span className="muted small">{recordText(m)}</span>
            <strong className="price">
              <WinRate r={m} />
            </strong>
          </Link>
        )
      })}
    </div>
  )
}

/** Matchups mondiaux en barres : vert si favorable, rouge si défavorable, avec la taille d'échantillon. */
export function WorldMatchupBars({ matchups, index, min }: { matchups: WorldMatchup[]; index: CardIndex; min: number }) {
  const shown = matchups.filter((m) => m.games >= min)
  if (!shown.length) return <p className="muted small">Pas assez de matchs enregistrés (au moins {min} par adversaire).</p>
  return (
    <div className="mu-list">
      {shown.map((m) => {
        const c = index.byCode.get(m.opponent)
        const tone = m.winRate >= 55 ? 'good' : m.winRate <= 45 ? 'bad' : 'mid'
        return (
          <Link key={m.opponent} to={`/leader/${m.opponent}`} className="mu-row">
            <ColorDot colors={c?.colors ?? []} />
            <span className="mu-name">
              {c?.name ?? m.opponent} <code>{m.opponent}</code>
            </span>
            <span className="mu-bar" aria-hidden="true">
              <span className={`mu-fill ${tone}`} style={{ width: `${m.winRate}%` }} />
              <span className="mu-mid" />
            </span>
            <strong className={`mu-wr wr-${tone}`}>{m.winRate}%</strong>
            <span className="muted small mu-n">
              {m.w}-{m.l}
              {m.t ? `-${m.t}` : ''}
            </span>
          </Link>
        )
      })}
    </div>
  )
}
