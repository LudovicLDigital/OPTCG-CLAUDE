import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import type { CardIndex } from '../lib/cards'
import { COLORS, COLOR_FR } from '../lib/cards'
import { deckCompletion, type Completion } from '../lib/completion'
import { saveDeck } from '../lib/db'
import { useCollection, usePref } from '../lib/hooks'
import { SOURCE_LABEL, isMajorResult, leaderShare, rankResults, useSuggestionDecks, type MetaDeck, type MetaResult } from '../lib/meta'
import { useWorldStats } from '../lib/worldStats'
import { CardImage, ColorDot, ProgressBar } from '../components/CardView'

interface Suggestion {
  deck: MetaDeck
  comp: Completion
  /** Part des joueurs qui jouent ce leader (null si inconnue) */
  share: number | null
  /** Meilleur résultat (régionaux et grands tournois d'abord) */
  best: MetaResult
  major: boolean
}

/** En dessous de cette part des joueurs, un leader est considéré hors méta. */
const ROGUE_SHARE = 0.04
const SOURCES = Object.keys(SOURCE_LABEL)

export function SuggestionsPage({ index }: { index: CardIndex }) {
  const { decks, errors, since } = useSuggestionDecks()
  const { data: world } = useWorldStats()
  const { byCode } = useCollection()
  const [threshold, setThreshold] = usePref('sugg.threshold', 50)
  const [color, setColor] = usePref('sugg.color', '')
  const [bestPerLeader, setBestPerLeader] = usePref('sugg.bestPerLeader', true)
  const [source, setSource] = usePref('sugg.source', '')
  const [rogue, setRogue] = usePref('sugg.rogue', false)
  const [majorOnly, setMajorOnly] = usePref('sugg.majorOnly', false)
  const [open, setOpen] = useState<string | null>(null)

  const all: Suggestion[] = useMemo(
    () =>
      (decks ?? []).map((raw) => {
        const deck = fixLeader(raw, index)
        const best = rankResults(deck.results)[0]
        return { deck, comp: deckCompletion(deck, byCode), share: leaderShare(deck.leader, world), best, major: !!best && isMajorResult(best) }
      }),
    [decks, byCode, index, world],
  )

  const shown = useMemo(() => {
    let list = all.filter(
      (s) =>
        s.comp.percent >= threshold &&
        (!color || colorsOf(s.deck, index).includes(color)) &&
        (!source || (s.deck.sources ?? [s.deck.source]).includes(source)) &&
        (!rogue || (s.share !== null && s.share < ROGUE_SHARE)) &&
        (!majorOnly || s.major),
    )
    // À complétion égale : le deck au meilleur résultat (régional avant tournoi de boutique, puis classement relatif)
    list.sort((a, b) => b.comp.percent - a.comp.percent || (rankResults([a.best, b.best])[0] === a.best ? -1 : 1))
    if (bestPerLeader) {
      const seen = new Set<string>()
      list = list.filter((s) => (seen.has(s.deck.leader) ? false : (seen.add(s.deck.leader), true)))
    }
    return list
  }, [all, threshold, color, bestPerLeader, source, rogue, majorOnly, index])

  return (
    <section>
      <header className="page-head">
        <div>
          <h1>Suggestions</h1>
          <p className="muted small">Decks bien classés en tournoi (grands tournois, boutiques, tournois locaux), triés selon ce que tu possèdes déjà.</p>
        </div>
      </header>

      <div className="filters">
        <label className="threshold">
          <span>
            Complétion minimale : <strong>{threshold}%</strong>
          </span>
          <input type="range" min={0} max={100} step={5} value={threshold} onChange={(e) => setThreshold(Number(e.target.value))} />
        </label>
        <select className="input" value={color} onChange={(e) => setColor(e.target.value)} aria-label="Couleur">
          <option value="">Toutes couleurs</option>
          {COLORS.map((c) => (
            <option key={c} value={c}>
              {COLOR_FR[c]}
            </option>
          ))}
        </select>
        <select className="input" value={source} onChange={(e) => setSource(e.target.value)} aria-label="Source">
          <option value="">Toutes sources</option>
          {SOURCES.map((s) => (
            <option key={s} value={s}>
              {SOURCE_LABEL[s]}
            </option>
          ))}
        </select>
        <label className="toggle" title={`Leaders joués par moins de ${ROGUE_SHARE * 100} % des joueurs sur Limitless (30 derniers jours)`}>
          <input type="checkbox" checked={rogue} disabled={!world} onChange={(e) => setRogue(e.target.checked)} /> Hors méta (moins de {ROGUE_SHARE * 100} % des joueurs)
        </label>
        <label className="toggle" title="Régionaux, Championships, Treasure Cups, CS et tournois d'au moins 256 joueurs">
          <input type="checkbox" checked={majorOnly} onChange={(e) => setMajorOnly(e.target.checked)} /> Régionaux et grands tournois uniquement
        </label>
        <label className="toggle">
          <input type="checkbox" checked={bestPerLeader} onChange={(e) => setBestPerLeader(e.target.checked)} /> Meilleur deck par leader
        </label>
      </div>

      {!decks && <p className="muted">Chargement des decks de tournoi…</p>}
      {decks && all.length === 0 && <p className="empty warn">Les decks de tournoi sont indisponibles pour le moment. Ils sont mis à jour chaque nuit.</p>}
      {decks && all.length > 0 && (
        <p className="muted small">
          {shown.length} deck{shown.length > 1 ? 's' : ''} sur {all.length}
          {since && ` · tournois depuis le ${fmtDate(since)}`} · sources : Egman, Limitless, One Piece Top Decks
          {errors.length > 0 && ` · indisponible cette nuit : ${errors.map((e) => e.split(' : ')[0]).join(', ')}`}
        </p>
      )}
      {decks && shown.length === 0 && all.length > 0 && <p className="empty">Aucun deck n'atteint {threshold}% avec ta collection. Baisse le seuil pour en voir plus.</p>}

      <div className="sugg-list">
        {shown.map((s) => (
          <SuggestionCard key={s.deck.id} s={s} index={index} open={open === s.deck.id} onToggle={() => setOpen(open === s.deck.id ? null : s.deck.id)} />
        ))}
      </div>
    </section>
  )
}

function SuggestionCard({ s, index, open, onToggle }: { s: Suggestion; index: CardIndex; open: boolean; onToggle: () => void }) {
  const navigate = useNavigate()
  const leader = index.byCode.get(s.deck.leader)
  const best = s.best
  const rogue = s.share !== null && s.share < ROGUE_SHARE
  const missingCopies = s.comp.missing.reduce((n, l) => n + l.missing, 0)

  async function save() {
    const id = await saveDeck({ name: `${best.name ?? leader?.name ?? s.deck.leader} (${best.tournament})`, leader: s.deck.leader, cards: s.deck.cards, source: s.deck.url })
    navigate(`/decks/${id}`)
  }

  return (
    <div className="sugg-card">
      <button type="button" className="sugg-head" onClick={onToggle} aria-expanded={open}>
        {leader ? <CardImage card={leader} className="deck-leader" zoom={false} /> : <div className="deck-leader placeholder">?</div>}
        <div className="grow">
          <strong>
            {leader?.name ?? s.deck.leader} <ColorDot colors={colorsOf(s.deck, index)} />
            {rogue && <span className="tag rogue">Hors méta</span>}
            {s.major && <span className="tag major">Régional / grand tournoi</span>}
          </strong>
          <div className="muted small">
            {best.placement ? `${best.placement}${best.placement === 1 ? 'er' : 'e'}` : 'Top'} · {best.tournament}
            {best.players ? ` (${best.players} joueurs)` : ''}
            {best.record ? ` · ${best.record[0]}-${best.record[1]}${best.record[2] ? `-${best.record[2]}` : ''}` : ''}
            {best.region ? ` · ${best.region}` : ''} · {fmtDate(best.date)}
            {s.deck.results.length > 1 && ` · +${s.deck.results.length - 1} autre${s.deck.results.length > 2 ? 's' : ''} résultat${s.deck.results.length > 2 ? 's' : ''}`}
          </div>
          {open && s.deck.results.length > 1 && (
            <div className="muted small">
              Aussi :{' '}
              {rankResults(s.deck.results)
                .slice(1, 6)
                .map((r) => `${r.placement ? `${r.placement}${r.placement === 1 ? 'er' : 'e'}` : 'Top'} ${r.tournament}${r.players ? ` (${r.players})` : ''}`)
                .join(' · ')}
            </div>
          )}
          <div className="muted small">
            {(s.deck.sources ?? [s.deck.source]).map(shortSource).join(' + ')}
            {s.share !== null && ` · leader joué par ${fmtShare(s.share)} des joueurs`}
          </div>
          <div className="muted small">
            {s.comp.owned}/{s.comp.needed} cartes · {missingCopies} manquante{missingCopies > 1 ? 's' : ''}
          </div>
          <ProgressBar percent={s.comp.percent} />
        </div>
        <span className="percent">{s.comp.percent}%</span>
      </button>
      {open && (
        <div className="sugg-body">
          {s.comp.missing.length > 0 ? (
            <>
              <p className="small">Il te manque :</p>
              <div className="card-list">
                {s.comp.missing.map((l) => {
                  const c = index.byCode.get(l.code)
                  return (
                    <div className="list-row" key={l.code}>
                      <ColorDot colors={c?.colors ?? []} />
                      <code>{l.code}</code>
                      <span className="grow row-name">{c?.name ?? 'carte inconnue'}</span>
                      <span className="count none">×{l.missing}</span>
                    </div>
                  )
                })}
              </div>
            </>
          ) : (
            <p className="small">Tu as toutes les cartes de ce deck.</p>
          )}
          <div className="row wrap">
            <button type="button" className="btn primary" onClick={save}>
              Enregistrer dans mes decks
            </button>
            <Link className="btn ghost" to={`/leader/${s.deck.leader}`}>
              Stats du leader
            </Link>
            <a className="btn ghost" href={s.deck.url} target="_blank" rel="noreferrer">
              {s.deck.source === 'Egman' ? 'Voir sur Egman' : s.deck.source === 'Limitless' ? 'Voir sur Limitless' : 'Voir sur One Piece Top Decks'}
            </a>
            {best.tournamentUrl && best.tournamentUrl !== s.deck.url && (
              <a className="btn ghost" href={best.tournamentUrl} target="_blank" rel="noreferrer">
                Résultats du tournoi
              </a>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

/** Filet de sécurité : si la carte notée comme leader n'en est pas un, on prend le leader présent dans la liste. */
function fixLeader(deck: MetaDeck, index: CardIndex): MetaDeck {
  if (index.byCode.get(deck.leader)?.category === 'Leader') return deck
  const real = Object.keys(deck.cards).find((c) => index.byCode.get(c)?.category === 'Leader')
  if (!real) return deck
  const cards = { ...deck.cards, [deck.leader]: (deck.cards[deck.leader] ?? 0) + 1 }
  if (cards[real] <= 1) delete cards[real]
  else cards[real] -= 1
  return { ...deck, leader: real, cards }
}

function shortSource(source: string) {
  return source === 'Egman' ? 'Egman' : source === 'Limitless' ? 'Limitless' : 'Tournoi local (One Piece Top Decks)'
}

function fmtShare(x: number) {
  return x < 0.01 ? 'moins de 1 %' : `${Math.round(x * 100)} %`
}

function colorsOf(deck: MetaDeck, index: CardIndex) {
  return deck.colors.length ? deck.colors : (index.byCode.get(deck.leader)?.colors ?? [])
}

function fmtDate(iso: string) {
  return iso ? new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) : ''
}
