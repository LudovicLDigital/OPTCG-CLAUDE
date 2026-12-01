import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { CardIndex } from '../lib/cards'
import { setMatchupPlan } from '../lib/db'
import { orderAdvice, record, recordText, type Matchup, type Record3 } from '../lib/stats'
import type { Card, MatchupPlan } from '../lib/types'
import { ColorDot } from './CardView'
import { LeaderInput } from './LeaderInput'
import { WinRate } from './Stats'

const EMPTY = record([])
const ORDER_FR = { first: '1er', second: '2e' } as const

const side = (r: Record3) => (r.games ? `${r.w}-${r.l}${r.d ? `-${r.d}` : ''}` : '—')

/** Conseil affiché pour un adversaire : mon choix manuel d'abord, sinon mes stats. */
function Advice({ m, plan, min }: { m: Matchup; plan?: MatchupPlan; min: number }) {
  if (plan?.order) return <span className={`advice ${plan.order}`} title="Ton choix">{plan.order === 'first' ? 'Jouer 1er' : 'Jouer 2e'}</span>
  const a = orderAdvice(m.first, m.second, min)
  if (!a) return <span className="advice none" title={`Au moins ${min} parties en 1er et ${min} en 2e pour un conseil`}>?</span>
  if (a.order === 'even') return <span className="advice even" title={`${a.first}% en 1er, ${a.second}% en 2e`}>Égal</span>
  return (
    <span className={`advice ${a.order}`} title={`${a.first}% en 1er, ${a.second}% en 2e`}>
      {a.order === 'first' ? 'Jouer 1er' : 'Jouer 2e'}
    </span>
  )
}

/**
 * Fiche matchups : pour chaque leader adverse, mon bilan en 1er et en 2e et un conseil.
 * Avec un deck (`deckId`), on peut aussi fixer son choix à la main et écrire une note par adversaire.
 */
export function MatchupTable({ matchups, index, leaders, plans, deckId, min = 3, onLog }: { matchups: Matchup[]; index: CardIndex; leaders?: Card[]; plans?: Record<string, MatchupPlan>; deckId?: string; min?: number; onLog?: (opponent: string) => void }) {
  const [open, setOpen] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const byOpp = new Map(matchups.map((m) => [m.opponent, m]))
  for (const opp of Object.keys(plans ?? {})) if (!byOpp.has(opp)) byOpp.set(opp, { opponent: opp, ...EMPTY, first: EMPTY, second: EMPTY })
  const rows = [...byOpp.values()].sort((a, b) => b.games - a.games || (index.byCode.get(a.opponent)?.name ?? a.opponent).localeCompare(index.byCode.get(b.opponent)?.name ?? b.opponent))
  const editable = !!deckId

  return (
    <>
      {rows.length === 0 ? (
        <p className="muted small">Aucune partie avec le leader adverse renseigné pour l'instant.</p>
      ) : (
        <div className="mt-list">
          <div className="mt-row mt-head muted small" aria-hidden="true">
            <span />
            <span>Adversaire</span>
            <span>Global</span>
            <span>En 1er</span>
            <span>En 2e</span>
            <span>Conseil</span>
          </div>
          {rows.map((m) => {
            const c = index.byCode.get(m.opponent)
            const plan = plans?.[m.opponent]
            const isOpen = open === m.opponent
            return (
              <div key={m.opponent} className={`mt-item ${isOpen ? 'open' : ''}`}>
                <button type="button" className="mt-row" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : m.opponent)}>
                  <ColorDot colors={c?.colors ?? []} />
                  <span className="mt-name">
                    {c?.name ?? m.opponent} <code className="hide-sm">{m.opponent}</code>
                    {plan?.note && <span className="muted small mt-note">{plan.note}</span>}
                  </span>
                  <span className="mt-num">
                    <WinRate r={m} /> <span className="muted small">{m.games ? recordText(m) : ''}</span>
                  </span>
                  <span className="mt-num">
                    <WinRate r={m.first} /> <span className="muted small">{side(m.first)}</span>
                  </span>
                  <span className="mt-num">
                    <WinRate r={m.second} /> <span className="muted small">{side(m.second)}</span>
                  </span>
                  <Advice m={m} plan={plan} min={min} />
                </button>
                {isOpen && <MatchupDetail m={m} plan={plan} deckId={deckId} min={min} onLog={onLog} />}
              </div>
            )
          })}
        </div>
      )}
      {editable && leaders && (
        <div className="row wrap">
          {adding ? (
            <span className="grow">
              <LeaderInput
                value={null}
                leaders={leaders}
                index={index}
                placeholder="Leader adverse à préparer"
                label="Ajouter un leader adverse"
                onChange={(code) => {
                  if (!code) return
                  setAdding(false)
                  setOpen(code)
                  if (deckId && !plans?.[code] && !byOpp.has(code)) setMatchupPlan(deckId, code, { order: null, note: '' })
                }}
              />
            </span>
          ) : (
            <button type="button" className="btn ghost" onClick={() => setAdding(true)}>
              + Préparer un matchup
            </button>
          )}
        </div>
      )}
      <p className="muted small">
        Conseil : ton choix s'il est fixé, sinon le côté où tu gagnes le plus (au moins {min} parties en 1er et {min} en 2e, 5 points d'écart minimum). Touche une ligne pour {editable ? 'fixer ton choix ou écrire une note' : 'le détail'}.
      </p>
    </>
  )
}

function MatchupDetail({ m, plan, deckId, min, onLog }: { m: Matchup; plan?: MatchupPlan; deckId?: string; min: number; onLog?: (opponent: string) => void }) {
  const [note, setNote] = useState(plan?.note ?? '')
  const order = plan?.order ?? null
  const a = orderAdvice(m.first, m.second, min)
  const save = (patch: Partial<MatchupPlan>) => deckId && setMatchupPlan(deckId, m.opponent, { order, note, ...patch })

  return (
    <div className="mt-detail">
      <p className="small">
        {m.games ? (
          <>
            {m.games} partie{m.games > 1 ? 's' : ''} : {side(m.first)} en 1er, {side(m.second)} en 2e
            {m.games - m.first.games - m.second.games > 0 && `, ${m.games - m.first.games - m.second.games} sans ordre noté`}.{' '}
            {a ? (a.order === 'even' ? 'Pas de vraie différence entre 1er et 2e.' : `Tu gagnes plus souvent en ${a.order === 'first' ? 'premier' : 'second'}.`) : `Encore ${Math.max(0, min - m.first.games)} en 1er et ${Math.max(0, min - m.second.games)} en 2e pour un conseil.`}
          </>
        ) : (
          'Aucune partie notée contre ce leader.'
        )}
      </p>
      {deckId && (
        <div className="row wrap">
          <div className="segmented" role="group" aria-label="Mon choix">
            <button type="button" className={order === null ? 'on' : ''} onClick={() => save({ order: null })}>
              Auto
            </button>
            {(['first', 'second'] as const).map((o) => (
              <button key={o} type="button" className={order === o ? 'on' : ''} onClick={() => save({ order: o })}>
                Jouer {ORDER_FR[o]}
              </button>
            ))}
          </div>
          <input className="input grow" value={note} placeholder="Note (ex. garder les contres pour le tour 5)" aria-label="Note sur ce matchup" onChange={(e) => setNote(e.target.value)} onBlur={() => note !== (plan?.note ?? '') && save({ note })} />
        </div>
      )}
      <div className="row wrap">
        {onLog && (
          <button type="button" className="btn" onClick={() => onLog(m.opponent)}>
            Noter une partie contre lui
          </button>
        )}
        <Link className="btn ghost" to={`/leader/${m.opponent}`}>
          Stats de ce leader
        </Link>
        {deckId && plan && (
          <button type="button" className="btn danger ghost" onClick={() => setMatchupPlan(deckId, m.opponent, null)}>
            Effacer mon choix et ma note
          </button>
        )}
      </div>
    </div>
  )
}
