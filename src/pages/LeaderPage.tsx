import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import type { CardIndex } from '../lib/cards'
import { COLOR_FR } from '../lib/cards'
import { deckCompletion } from '../lib/completion'
import { saveDeck } from '../lib/db'
import { useCollection, useDecks, useTournaments, usePref } from '../lib/hooks'
import { useLeaders } from '../lib/leaders'
import { useMetaDecks } from '../lib/meta'
import { addLists, majorLeaderStats, useMajorEvents } from '../lib/majors'
import { metaCardStats, typicalList, worldCardStats, worldMatchups, type MetaCardStat } from '../lib/stats'
import type { CardCounts, Tournament } from '../lib/types'
import { useFrenchTexts, useWorldStats, winRate } from '../lib/worldStats'
import { CardImage, ColorDot, ProgressBar } from '../components/CardView'
import { WorldMatchupBars } from '../components/Stats'
import { TournamentDialog } from '../components/TournamentDialog'
import { BatchDialog } from '../components/BatchDialog'
import { MyMatchups } from '../components/MyMatchups'
import { Section } from '../components/Section'

const SHOWN = 20
const fmtDate = (d: string) => new Date(`${d.slice(0, 10)}T12:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })

/** Stats d'un leader : tournois mondiaux récents (stats, matchups), grands tournois, cartes jouées et mes résultats ; sections repliables. */
export function LeaderPage({ index }: { index: CardIndex }) {
  const { code = '' } = useParams()
  const card = index.byCode.get(code)
  const tournaments = useTournaments() ?? []
  const decks = useDecks() ?? []
  const { byCode } = useCollection()
  const { data: meta } = useMetaDecks()
  const { data: world, error: worldError } = useWorldStats()
  const { data: fr } = useFrenchTexts()
  const { data: majors } = useMajorEvents()
  const leaders = useLeaders(index, meta?.leaders)
  const [logging, setLogging] = useState(false)
  const [batch, setBatch] = useState<Tournament | 'new' | null>(null)
  const [showAll, setShowAll] = useState(false)
  const [minGames, setMinGames] = usePref('leader.minGames', 5)
  const [cardsView, setCardsView] = usePref<'grid' | 'list'>('leader.cardsView', 'grid')
  // Sections rangées (mémorisé sur l'appareil, valable pour tous les leaders)
  const [collapsed, setCollapsed] = usePref<string[]>('leader.collapsed', [])
  const isOpen = (id: string) => !collapsed.includes(id)
  const toggle = (id: string) => setCollapsed((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]))
  const navigate = useNavigate()

  if (!card) return <p className="empty">Leader introuvable ({code}).</p>

  const [nameFr, effectFr] = fr?.cards[code] ?? []
  const mine = tournaments.filter((t) => t.leader === code)
  const myDecks = decks.filter((d) => d.leader === code)

  // Tournois mondiaux (Limitless)
  const w = world?.leaders[code]
  const rank = world && w ? Object.values(world.leaders).filter((x) => x.players > w.players).length + 1 : null
  const wr = w ? winRate(w.wins, w.losses) : null
  const matchups = w ? worldMatchups(w.matchups, code) : []
  // Régionaux et autres grands tournois officiels (Egman)
  const major = majors ? majorLeaderStats(majors.events, code) : null
  // Cartes : decklists Limitless + listes classées des régionaux, sinon listes du top 8 Egman
  const egman = meta ? metaCardStats(meta.decks, code) : null
  const merged = addLists(w?.cards, w?.decklists ?? 0, major?.lists ?? [])
  const cards: MetaCardStat[] = merged.decklists ? worldCardStats(merged.cards, merged.decklists) : (egman?.cards ?? [])
  const cardsSource = merged.decklists
    ? [w?.decklists ? `${w.decklists} decklists en ligne` : '', major?.lists.length ? `${major.lists.length} des régionaux` : ''].filter(Boolean).join(' + ')
    : egman?.placings
      ? `${egman.placings} listes du top 8 (grands tournois)`
      : null
  const typical = typicalList(cards)
  const typicalSize = Object.values(typical).reduce((s, n) => s + n, 0)
  const typicalComp = typicalSize ? deckCompletion({ leader: code, cards: typical }, byCode) : null
  const pop = meta?.leaders?.[code]

  async function createDeck(name: string, list: CardCounts, source: string) {
    const id = await saveDeck({ name, leader: code, cards: list, source })
    navigate(`/decks/${id}`)
  }

  return (
    <section>
      <div className="leader-head">
        <CardImage card={card} />
        <div className="grow">
          <h1>{nameFr || card.name}</h1>
          <p className="muted small row-name">
            <ColorDot colors={card.colors} /> {card.code} · {card.colors.map((c) => COLOR_FR[c] ?? c).join(' / ')}
            {card.life != null && ` · vie ${card.life}`}
            {card.power != null && ` · ${card.power}`}
          </p>
          {card.types.length > 0 && <p className="muted small">{card.types.join(' / ')}</p>}
          <p className="leader-effect">{effectFr || card.effect}</p>
          {!effectFr && fr && <p className="muted small">Texte officiel anglais : cette carte n'a pas (encore) de version française sur le site Bandai.</p>}
          <div className="row wrap">
            <button className="btn primary" onClick={() => setLogging(true)}>
              Noter un tournoi
            </button>
            <button className="btn" onClick={() => setBatch('new')}>
              Saisir des résultats
            </button>
            {mine.length > 0 && (
              <button className="btn ghost" onClick={() => {
                  setCollapsed((c) => c.filter((x) => x !== 'mes-matchups'))
                  requestAnimationFrame(() => document.getElementById('mes-matchups')?.scrollIntoView({ behavior: 'smooth' }))
                }}>
                Mes matchups
              </button>
            )}
            {myDecks.map((d) => (
              <Link key={d.id} className="btn" to={`/decks/${d.id}`}>
                Deck : {d.name}
              </Link>
            ))}
          </div>
        </div>
      </div>

      <Section id="tournois-mondiaux" title="Tournois mondiaux" extra={world && `${world.days} derniers jours`} open={isOpen('tournois-mondiaux')} onToggle={() => toggle('tournois-mondiaux')}>
        {worldError && <p className="muted small">Statistiques mondiales indisponibles : {worldError}</p>}
        {world && !w && <p className="muted small">Ce leader n'apparaît dans aucun des {world.tournaments} tournois recensés sur la période.</p>}
        {world && w && (
          <div className="stat-grid four">
            <div className="stat">
              <span className="muted small">Part de méta</span>
              <strong>{((w.players / world.players) * 100).toFixed(1)}%</strong>
              <span className="muted small">
                {w.players} joueurs{rank ? ` · n°${rank} le plus joué` : ''}
              </span>
            </div>
            <div className="stat">
              <span className="muted small">Taux de victoire</span>
              <strong className={wr == null ? '' : wr >= 52 ? 'wr-good' : wr <= 48 ? 'wr-bad' : 'wr-mid'}>{wr == null ? '—' : `${wr.toLocaleString('fr-FR')}%`}</strong>
              <span className="muted small">
                {w.wins}V-{w.losses}D · {w.wins + w.losses + w.ties} matchs
              </span>
            </div>
            <div className="stat">
              <span className="muted small">Dans le top 25 %</span>
              <strong className={w.top / w.players >= 0.27 ? 'wr-good' : w.top / w.players <= 0.23 ? 'wr-bad' : 'wr-mid'}>{Math.round((w.top / w.players) * 100)}%</strong>
              <span className="muted small">{w.top} joueurs (25 % attendus)</span>
            </div>
            <div className="stat">
              <span className="muted small">Tournois</span>
              <strong>{w.events}</strong>
              <span className="muted small">sur {world.tournaments} recensés</span>
            </div>
          </div>
        )}
      </Section>

      {world && w && (
        <Section
          id="matchups-mondiaux"
          title="Matchups en tournoi, tous joueurs"
          extra="du meilleur au pire"
          open={isOpen('matchups-mondiaux')}
          onToggle={() => toggle('matchups-mondiaux')}
          aside={
            <label className="muted small">
              Au moins{' '}
              <select className="input mini" value={minGames} onChange={(e) => setMinGames(Number(e.target.value))}>
                {[1, 3, 5, 10, 20].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>{' '}
              matchs
            </label>
          }
        >
          <p className="muted small">Résultats de tous les joueurs de ce leader dans les tournois mondiaux recensés (pas tes propres parties, elles sont dans « Mes matchups » en bas de page).</p>
          <WorldMatchupBars matchups={matchups} index={index} min={minGames} />
          <p className="muted small">Victoires sur les matchs gagnés ou perdus (nuls exclus), d'après les rondes des tournois. Petits échantillons : à prendre avec prudence.</p>
        </Section>
      )}

      <Section id="grands-tournois" title="Régionaux et grands tournois officiels" extra={majors?.since && `depuis le ${fmtDate(majors.since)}`} open={isOpen('grands-tournois')} onToggle={() => toggle('grands-tournois')}>
        {major && major.allEvents > 0 ? (
          major.events === 0 ? (
            <p className="muted small">Ce leader n'apparaît dans aucun des {major.allEvents} grands tournois recensés sur la période.</p>
          ) : (
            <>
              <div className="stat-grid four">
                <div className="stat">
                  <span className="muted small">Part de méta</span>
                  <strong>{major.total ? `${((major.entries / major.total) * 100).toFixed(1)}%` : '—'}</strong>
                  <span className="muted small">{major.entries} joueurs</span>
                </div>
                <div className="stat">
                  <span className="muted small">Phase finale</span>
                  <strong>{major.topCut}</strong>
                  <span className="muted small">{major.entries ? `${Math.round((major.topCut / major.entries) * 100)}% de conversion` : 'qualifiés'}</span>
                </div>
                <div className="stat">
                  <span className="muted small">Tournois</span>
                  <strong>{major.events}</strong>
                  <span className="muted small">sur {major.allEvents} recensés</span>
                </div>
                <div className="stat">
                  <span className="muted small">Listes classées</span>
                  <strong>{major.lists.length}</strong>
                  <span className="muted small">publiées</span>
                </div>
              </div>
              {major.best.length > 0 && (
                <>
                  <h3 className="sub-title">Ses meilleurs classements</h3>
                  <div className="best-list">
                    {major.best.map((b, i) => (
                      <div key={i} className="best-row">
                        <span className="place">
                          {b.placement}
                          {b.placement === 1 ? 'er' : 'e'}
                          {b.event.players ? `/${b.event.players}` : ''}
                        </span>
                        <span className="grow row-text">
                          <span className="row-name">{b.event.name}</span>
                          <span className="muted small">{fmtDate(b.event.date)}</span>
                        </span>
                        {b.event.url && (
                          <a className="btn ghost" href={b.event.url} target="_blank" rel="noreferrer">
                            Tournoi
                          </a>
                        )}
                        {b.cards && (
                          <button className="btn" onClick={() => createDeck(`${nameFr || card.name} (${b.placement}e ${b.event.name})`, b.cards!, b.event.url ?? b.event.name)}>
                            Créer ce deck
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </>
              )}
            </>
          )
        ) : (
          meta && (
            <p className="small">
              {pop
                ? `${pop.entries} joueurs sur ${pop.events} tournoi${pop.events > 1 ? 's' : ''}, ${pop.topCut} qualifiés en phase finale${pop.entries ? ` (${Math.round((pop.topCut / pop.entries) * 100)}% de conversion)` : ''}.`
                : 'Pas dans les leaders recensés par Egman sur la période.'}
            </p>
          )
        )}
      </Section>

      {cards.length > 0 && (
        <Section
          id="cartes-jouees"
          title="Cartes les plus jouées"
          extra={cardsSource}
          open={isOpen('cartes-jouees')}
          onToggle={() => toggle('cartes-jouees')}
          aside={
            <div className="segmented" role="group" aria-label="Affichage">
              <button className={cardsView === 'grid' ? 'on' : ''} onClick={() => setCardsView('grid')}>
                Cartes
              </button>
              <button className={cardsView === 'list' ? 'on' : ''} onClick={() => setCardsView('list')}>
                Liste
              </button>
            </div>
          }
        >
          {typicalComp && (
            <div className="set-completion">
              <div className="row between">
                <span>
                  Liste type ({typicalSize} cartes jouées par plus de la moitié des decks) : <strong>{typicalComp.percent}%</strong> dans ta collection
                </span>
                <button className="btn" onClick={() => createDeck(`${nameFr || card.name} (liste type)`, typical, 'Liste type')}>
                  Créer ce deck
                </button>
              </div>
              <ProgressBar percent={typicalComp.percent} />
              {typicalSize < 50 && (
                <span className="muted small">
                  Il reste {50 - typicalSize} place{50 - typicalSize > 1 ? 's' : ''} : ce sont les cartes « flex » qui varient d'une liste à l'autre.
                </span>
              )}
            </div>
          )}
          <div className={cardsView === 'grid' ? 'card-grid played-grid' : 'card-list'}>
            {cards.slice(0, showAll ? undefined : SHOWN).map((s) => {
              const c = index.byCode.get(s.code)
              const owned = byCode[s.code] ?? 0
              const want = Math.min(4, Math.round(s.avg))
              const name = fr?.cards[s.code]?.[0] || c?.name || s.code
              const count = (
                <span className={`count ${owned >= want ? 'ok' : owned > 0 ? 'partial' : 'none'}`} title="Possédées / exemplaires joués en moyenne">
                  {owned}/{want}
                </span>
              )
              if (cardsView === 'grid')
                return (
                  <div key={s.code} className={`tile ${owned >= want ? 'owned' : 'not-owned'}`}>
                    {c ? <CardImage card={c} /> : <div className="card-img fallback"><code>{s.code}</code></div>}
                    <div className="tile-foot">
                      <span className="small muted" title={`${s.share}% des decks · ×${s.avg.toLocaleString('fr-FR')} en moyenne`}>
                        {s.share}% · ×{s.avg.toLocaleString('fr-FR')}
                      </span>
                      {count}
                    </div>
                  </div>
                )
              return (
                <div key={s.code} className={`list-row ${owned >= want ? 'owned' : ''}`}>
                  {c ? <CardImage card={c} className="thumb" /> : <ColorDot colors={[]} />}
                  <span className="grow row-text">
                    <span className="row-name">{name}</span>
                    <span className="muted small" title="Part des decks qui la jouent · exemplaires en moyenne">
                      <code>{s.code}</code> · {s.share}% des decks · ×{s.avg.toLocaleString('fr-FR')}
                    </span>
                  </span>
                  {count}
                </div>
              )
            })}
          </div>
          {cards.length > SHOWN && (
            <button className="btn ghost more-btn" onClick={() => setShowAll((v) => !v)}>
              {showAll ? 'Réduire' : `Voir les ${cards.length} cartes`}
            </button>
          )}
        </Section>
      )}

      <Section id="mes-matchups" title="Mes matchups" extra="mes parties saisies dans l'app" open={isOpen('mes-matchups')} onToggle={() => toggle('mes-matchups')}>
        {mine.length === 0 ? (
          <p className="muted small">Aucun résultat avec ce leader. « Noter un tournoi » après une boutique, ou « Saisir des résultats » pour rentrer d'un coup tes parties au simulateur : tes matchups s'afficheront ici.</p>
        ) : (
          <MyMatchups tournaments={mine} leader={code} index={index} world={new Map(matchups.map((m) => [m.opponent, m.winRate]))} onEdit={setBatch} />
        )}
      </Section>

      <p className="muted small sources">
        Sources : {world?.source ?? 'Limitless'} (tournois en ligne et en boutique de {world?.minPlayers ?? 8} joueurs ou plus), Egman Deck Builder (régionaux, championnats et autres grands tournois), mises à jour chaque nuit. Premier ou second : aucune donnée de tournoi publique ne l'enregistre ; tes propres stats ci-dessus, ou les{' '}
        <a className="link" href="https://oplaytcg.com/en/meta-stats" target="_blank" rel="noreferrer">
          stats du simulateur OPlayTCG
        </a>
        .
      </p>

      {batch && <BatchDialog session={batch === 'new' ? undefined : batch} defaults={{ leader: code, deckId: myDecks[0]?.id ?? null }} index={index} leaders={leaders} decks={decks} onClose={() => setBatch(null)} />}
      {logging && <TournamentDialog defaults={{ leader: code, deckId: myDecks[0]?.id ?? null }} index={index} leaders={leaders} decks={decks} onClose={() => setLogging(false)} />}
    </section>
  )
}
