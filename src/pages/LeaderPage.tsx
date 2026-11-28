import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import type { CardIndex } from '../lib/cards'
import { COLOR_FR } from '../lib/cards'
import { deckCompletion } from '../lib/completion'
import { saveDeck } from '../lib/db'
import { useCollection, useDecks, useTournaments } from '../lib/hooks'
import { useMetaDecks } from '../lib/meta'
import { leaderRecord, metaCardStats, typicalList } from '../lib/stats'
import { CardImage, ColorDot, ProgressBar } from '../components/CardView'
import { useLeaders } from '../lib/leaders'
import { MatchupList, OrderTip, StatBox } from '../components/Stats'
import { TournamentDialog } from '../components/TournamentDialog'

const SHOWN = 25

/** Fiche d'un leader : mes résultats avec lui, sa place dans la méta récente et ses cartes les plus jouées. */
export function LeaderPage({ index }: { index: CardIndex }) {
  const { code = '' } = useParams()
  const card = index.byCode.get(code)
  const tournaments = useTournaments() ?? []
  const decks = useDecks() ?? []
  const { byCode } = useCollection()
  const { data: meta, error: metaError } = useMetaDecks()
  const leaders = useLeaders(index, meta?.leaders)
  const [logging, setLogging] = useState(false)
  const [showAll, setShowAll] = useState(false)
  const navigate = useNavigate()

  if (!card) return <p className="empty">Leader introuvable ({code}).</p>

  const mine = leaderRecord(tournaments, code)
  const myDecks = decks.filter((d) => d.leader === code)
  const pop = meta?.leaders?.[code]
  const totalEntries = Object.values(meta?.leaders ?? {}).reduce((s, l) => s + l.entries, 0)
  const cards = meta ? metaCardStats(meta.decks, code) : null
  const typical = cards ? typicalList(cards.cards) : {}
  const typicalSize = Object.values(typical).reduce((s, n) => s + n, 0)
  const typicalComp = typicalSize ? deckCompletion({ leader: code, cards: typical }, byCode) : null
  const since = meta?.since ? new Date(`${meta.since}T12:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }) : null

  return (
    <section>
      <div className="leader-head">
        <CardImage card={card} />
        <div className="grow">
          <h1>{card.name}</h1>
          <p className="muted small row-name">
            <ColorDot colors={card.colors} /> {card.code} · {card.colors.map((c) => COLOR_FR[c] ?? c).join(' / ')}
            {card.life != null && ` · vie ${card.life}`}
            {card.power != null && ` · ${card.power}`}
          </p>
          {card.types.length > 0 && <p className="muted small">{card.types.join(' / ')}</p>}
          <p className="leader-effect">{card.effect}</p>
          <div className="row wrap">
            <button className="btn primary" onClick={() => setLogging(true)}>
              Noter un tournoi
            </button>
            {myDecks.map((d) => (
              <Link key={d.id} className="btn" to={`/decks/${d.id}`}>
                Deck : {d.name}
              </Link>
            ))}
          </div>
        </div>
      </div>

      <h2>Mes résultats</h2>
      {mine.tournaments === 0 ? (
        <p className="muted small">Aucun tournoi noté avec ce leader. « Noter un tournoi » après ta prochaine boutique pour voir tes matchups ici.</p>
      ) : (
        <>
          <div className="stat-grid">
            <StatBox title={`Global · ${mine.tournaments} tournoi${mine.tournaments > 1 ? 's' : ''}`} r={mine.all} />
            <StatBox title="En premier" r={mine.first} />
            <StatBox title="En second" r={mine.second} />
          </div>
          <OrderTip first={mine.first} second={mine.second} />
          <h3 className="small muted">Matchups (du meilleur au pire)</h3>
          <MatchupList matchups={mine.matchups} index={index} />
        </>
      )}

      <h2>Méta récente {since && <span className="muted small">· tournois depuis le {since}</span>}</h2>
      {metaError && <p className="muted small">Données méta indisponibles : {metaError}</p>}
      {meta && (
        <>
          <div className="stat-grid">
            <div className="stat">
              <span className="muted small">Joueurs avec ce leader</span>
              <strong>{pop?.entries ?? 0}</strong>
              <span className="muted small">{pop && totalEntries ? `${((pop.entries / totalEntries) * 100).toFixed(1)}% des joueurs recensés` : 'pas dans les leaders recensés'}</span>
            </div>
            <div className="stat">
              <span className="muted small">Qualifiés en phase finale</span>
              <strong>{pop?.topCut ?? 0}</strong>
              <span className="muted small">{pop?.entries ? `${Math.round((pop.topCut / pop.entries) * 100)}% de conversion` : '—'}</span>
            </div>
            <div className="stat">
              <span className="muted small">Listes classées (top 8)</span>
              <strong>{cards?.placings ?? 0}</strong>
              <span className="muted small">{cards?.lists ?? 0} liste{(cards?.lists ?? 0) > 1 ? 's' : ''} différente{(cards?.lists ?? 0) > 1 ? 's' : ''}</span>
            </div>
          </div>

          {cards && cards.cards.length > 0 ? (
            <>
              <h3 className="small muted">Cartes les plus jouées dans les listes classées</h3>
              <div className="card-list">
                {cards.cards.slice(0, showAll ? undefined : SHOWN).map((s) => {
                  const c = index.byCode.get(s.code)
                  const owned = byCode[s.code] ?? 0
                  const want = Math.min(4, Math.round(s.avg))
                  return (
                    <div key={s.code} className={`list-row ${owned >= want ? 'owned' : ''}`}>
                      <ColorDot colors={c?.colors ?? []} />
                      <code>{s.code}</code>
                      <span className="grow row-text">
                        <span className="row-name">{c?.name ?? s.code}</span>
                        <span className="muted small">
                          {s.share}% des listes · ×{s.avg.toLocaleString('fr-FR')} en moy.
                        </span>
                      </span>
                      <span className={`count ${owned >= want ? 'ok' : owned > 0 ? 'partial' : 'none'}`} title="Possédées / exemplaires joués en moyenne">
                        {owned}/{want}
                      </span>
                    </div>
                  )
                })}
              </div>
              {cards.cards.length > SHOWN && (
                <button className="btn ghost" onClick={() => setShowAll((v) => !v)}>
                  {showAll ? 'Réduire' : `Voir les ${cards.cards.length} cartes`}
                </button>
              )}
              {typicalComp && (
                <div className="set-completion">
                  <div className="row between">
                    <span>
                      Liste type ({typicalSize} cartes jouées par plus de la moitié des decks) : <strong>{typicalComp.percent}%</strong> dans ta collection
                    </span>
                    <button
                      className="btn"
                      onClick={async () => {
                        const id = await saveDeck({ name: `${card.name} (liste type)`, leader: code, cards: typical, source: 'Méta Egman' })
                        navigate(`/decks/${id}`)
                      }}
                    >
                      Créer ce deck
                    </button>
                  </div>
                  <ProgressBar percent={typicalComp.percent} />
                  {typicalSize < 50 && <span className="muted small">Il reste {50 - typicalSize} place{50 - typicalSize > 1 ? 's' : ''} : ce sont les cartes « flex » qui varient d'une liste à l'autre.</span>}
                </div>
              )}
            </>
          ) : (
            <p className="muted small">Aucune liste classée récente pour ce leader.</p>
          )}
          <p className="muted small">Source : {meta.source}, mis à jour chaque nuit.</p>
        </>
      )}

      <h2>Ailleurs</h2>
      <p className="muted small">
        Pour les taux de victoire par matchup et en premier/second sur des centaines de milliers de parties :{' '}
        <a className="link" href="https://oplaytcg.com/en/meta-stats" target="_blank" rel="noreferrer">
          statistiques OPlayTCG
        </a>{' '}
        (onglet « Matchups », données du simulateur).
      </p>

      {logging && <TournamentDialog defaults={{ leader: code, deckId: myDecks[0]?.id ?? null }} index={index} leaders={leaders} decks={decks} onClose={() => setLogging(false)} />}
    </section>
  )
}
