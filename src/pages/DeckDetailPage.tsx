import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import type { CardIndex } from '../lib/cards'
import { CATEGORY_FR, CATEGORY_ORDER } from '../lib/cards'
import { deckCompletion, type CompletionLine } from '../lib/completion'
import { changeCodeQty, db, deleteDeck, renameDeck, saveDeck } from '../lib/db'
import { formatCardmarketWants, formatDecklist } from '../lib/decklist'
import { useCollection, useDecks, usePref, usageByCode, useTournaments } from '../lib/hooks'
import { useLeaders } from '../lib/leaders'
import { useMetaDecks } from '../lib/meta'
import { leaderRecord } from '../lib/stats'
import { GameDialog } from '../components/GameDialog'
import { MatchupTable } from '../components/MatchupTable'
import type { Deck } from '../lib/types'
import { CardImage, CardName, ColorDot, ProgressBar, QtyStepper } from '../components/CardView'
import { ImportDialog } from '../components/ImportDialog'
import { AddCardDialog } from '../components/AddCardDialog'
import { DeckSummary } from '../components/DeckSummary'
import { entriesToDeck } from '../lib/deck'
import { DeckScopeContext } from '../lib/cardViewer'

export function DeckDetailPage({ index }: { index: CardIndex }) {
  const { id } = useParams()
  const deck = useLiveQuery(() => db.decks.get(id ?? ''), [id])
  const decks = useDecks() ?? []
  const { byCode } = useCollection()
  const [view, setView] = usePref<'grid' | 'list'>('deck.view', 'list')
  const [editing, setEditing] = useState(false)
  const [adding, setAdding] = useState(false)
  const [toast, setToast] = useState('')
  const [logging, setLogging] = useState<{ opponent: string | null } | null>(null)
  const tournaments = useTournaments() ?? []
  const { data: meta } = useMetaDecks()
  const leaders = useLeaders(index, meta?.leaders)
  const navigate = useNavigate()

  if (deck === undefined) return <p className="muted">Chargement…</p>
  if (!deck || deck.deletedAt) return <p className="empty">Deck introuvable.</p>

  const comp = deckCompletion(deck, byCode)
  const mine = deck.leader ? leaderRecord(tournaments, deck.leader) : null
  const others = usageByCode(decks.filter((d) => d.id !== deck.id))
  const name = (code: string) => index.byCode.get(code)?.name
  const category = (code: string) => index.byCode.get(code)?.category ?? 'Inconnue'

  const groups = [...CATEGORY_ORDER, 'Inconnue']
    .map((cat) => ({ cat, lines: comp.lines.filter((l) => category(l.code) === cat).sort(byCost(index)) }))
    .filter((g) => g.lines.length)

  async function copy(text: string, label: string) {
    await navigator.clipboard.writeText(text)
    setToast(`${label} copiée dans le presse-papiers`)
    setTimeout(() => setToast(''), 2500)
  }

  const deckText = () => formatDecklist(comp.lines.map((l) => ({ code: l.code, qty: l.needed })))
  const wantsText = () => formatCardmarketWants(comp.missing.map((l) => ({ code: l.code, qty: l.missing, name: name(l.code) })))

  return (
    <DeckScopeContext.Provider value={deck.id}>
    <section>
      <header className="page-head">
        <div className="grow">
          <DeckTitle deck={deck} />
          <p className="muted small">
            {comp.owned}/{comp.needed} cartes possédées · {comp.missing.reduce((s, l) => s + l.missing, 0)} manquantes
            {comp.needed !== 51 && <span className="warn"> · le deck fait {comp.needed} cartes (51 attendues avec le leader)</span>}
          </p>
          <ProgressBar percent={comp.percent} />
        </div>
        <span className="percent big">{comp.percent}%</span>
      </header>

      <DeckSummary cards={deck.cards} index={index} />

      <div className="row wrap">
        <button className="btn primary" onClick={() => setAdding(true)}>
          {deck.leader ? 'Ajouter des cartes' : 'Choisir un leader'}
        </button>
        {deck.leader && (
          <Link className="btn" to={`/leader/${deck.leader}`}>
            Stats du leader
          </Link>
        )}
        {deck.leader && (
          <a className="btn" href="#matchups">
            Matchups
          </a>
        )}
        <button className="btn" onClick={() => copy(deckText(), 'Decklist')}>
          Copier la decklist
        </button>
        <button className="btn" disabled={!comp.missing.length} onClick={() => copy(wantsText(), 'Liste Cardmarket')}>
          Copier les manquantes (Cardmarket)
        </button>
        <button className="btn ghost" onClick={() => setEditing(true)}>
          Remplacer la liste
        </button>
        <button
          className="btn danger ghost"
          onClick={async () => {
            if (confirm(`Supprimer le deck « ${deck.name} » ?`)) {
              await deleteDeck(deck.id)
              navigate('/decks')
            }
          }}
        >
          Supprimer
        </button>
        <div className="segmented push-right" role="group" aria-label="Affichage">
          <button className={view === 'grid' ? 'on' : ''} onClick={() => setView('grid')}>
            Grille
          </button>
          <button className={view === 'list' ? 'on' : ''} onClick={() => setView('list')}>
            Liste
          </button>
        </div>
      </div>
      {comp.missing.length > 0 && (
        <p className="muted small">
          Sur Cardmarket : Wants → créer une liste → « Ajouter une decklist », puis coller.
        </p>
      )}

      {groups.map((g) => (
        <div key={g.cat}>
          <h2>
            {CATEGORY_FR[g.cat] ?? g.cat} <span className="muted small">({g.lines.reduce((s, l) => s + l.needed, 0)})</span>
          </h2>
          <div className={view === 'grid' ? 'card-grid' : 'card-list'}>
            {g.lines.map((l) => (
              <DeckLine key={l.code} line={l} index={index} view={view} sharedWith={others.get(l.code) ?? []} ownedTotal={byCode[l.code] ?? 0} />
            ))}
          </div>
        </div>
      ))}

      {deck.leader && mine && (
        <>
          <div className="row between wrap" id="matchups">
            <h2>
              Matchups <span className="muted small">· premier ou second ?</span>
            </h2>
            <button className="btn primary" onClick={() => setLogging({ opponent: null })}>
              Noter une partie
            </button>
          </div>
          <p className="muted small">
            D'après tes parties et tournois avec ce leader ({mine.all.games} partie{mine.all.games > 1 ? 's' : ''}). Ton choix et tes notes sont propres à ce deck.
          </p>
          <MatchupTable matchups={mine.matchups} index={index} leaders={leaders} plans={deck.matchupPlans} deckId={deck.id} onLog={(opponent) => setLogging({ opponent })} />
        </>
      )}

      {toast && <div className="toast">{toast}</div>}

      {logging && deck.leader && <GameDialog defaults={{ leader: deck.leader, deckId: deck.id, opponent: logging.opponent }} index={index} leaders={leaders} decks={decks} onClose={() => setLogging(null)} />}

      {adding && <AddCardDialog deck={deck} index={index} onClose={() => setAdding(false)} />}

      {editing && (
        <ImportDialog
          title="Remplacer la liste du deck"
          confirmLabel="Remplacer"
          index={index}
          onClose={() => setEditing(false)}
          onConfirm={async (entries) => {
            const { leader, cards } = entriesToDeck(entries, index)
            await saveDeck({ ...deck, leader, cards })
          }}
        />
      )}
    </section>
    </DeckScopeContext.Provider>
  )
}

/** Nom du deck avec un bouton « Renommer » : Entrée ou « OK » enregistre, Échap ou « Annuler » abandonne. */
function DeckTitle({ deck }: { deck: Deck }) {
  const [draft, setDraft] = useState<string | null>(null)

  if (draft === null) {
    return (
      <div className="deck-title">
        <h1>{deck.name}</h1>
        <button type="button" className="btn ghost icon" title="Renommer le deck" aria-label="Renommer le deck" onClick={() => setDraft(deck.name)}>
          ✏️
        </button>
      </div>
    )
  }

  const save = async () => {
    await renameDeck(deck.id, draft)
    setDraft(null)
  }
  return (
    <form
      className="deck-title"
      onSubmit={(e) => {
        e.preventDefault()
        save()
      }}
    >
      <input
        className="input grow"
        value={draft}
        aria-label="Nom du deck"
        autoFocus
        onFocus={(e) => e.target.select()}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => e.key === 'Escape' && setDraft(null)}
      />
      <button type="submit" className="btn primary" disabled={!draft.trim()}>
        OK
      </button>
      <button type="button" className="btn ghost" onClick={() => setDraft(null)}>
        Annuler
      </button>
    </form>
  )
}

function DeckLine({ line, index, view, sharedWith, ownedTotal }: { line: CompletionLine; index: CardIndex; view: 'grid' | 'list'; sharedWith: Deck[]; ownedTotal: number }) {
  const card = index.byCode.get(line.code)
  const [open, setOpen] = useState(false)
  const status = line.missing === 0 ? 'ok' : line.owned > 0 ? 'partial' : 'none'
  const demand = line.needed + sharedWith.reduce((s, d) => s + (d.leader === line.code ? 1 : (d.cards[line.code] ?? 0)), 0)
  const shared = sharedWith.length > 0 && (
    <button type="button" onClick={() => setOpen((o) => !o)} className={`shared ${demand > ownedTotal ? 'over' : ''}`} title={`Aussi dans : ${sharedWith.map((d) => d.name).join(', ')}${demand > ownedTotal ? ` (${demand} demandées au total, ${ownedTotal} possédées)` : ''}`}>
      !
    </button>
  )
  const count = (
    <span className={`count ${status}`}>
      {line.owned}/{line.needed}
    </span>
  )
  const stepper = <QtyStepper qty={ownedTotal} label={`Exemplaires possédés de ${card?.name ?? line.code}`} onChange={(d) => changeCodeQty(line.code, d > 0 ? 1 : -1)} />

  if (view === 'grid' && card) {
    return (
      <div className={`tile ${status === 'ok' ? 'owned' : 'not-owned'}`}>
        <CardImage card={card} />
        <div className="tile-foot">
          <code className="small">{line.code}</code>
          {shared}
          {count}
          <div className="tile-row">
            <span className="muted small">Possédées</span>
            {stepper}
          </div>
          {open && <div className="muted small">Aussi dans : {sharedWith.map((d) => d.name).join(', ')}</div>}
        </div>
      </div>
    )
  }
  return (
    <div className="list-row">
      <ColorDot colors={card?.colors ?? []} />
      <code>{line.code}</code>
      <span className="grow row-name">{card ? <CardName card={card} /> : <em className="muted">carte inconnue</em>}</span>
      {shared}
      {sharedWith.length > 0 && <span className={`muted small ${open ? '' : 'hide-sm'}`}>{sharedWith.map((d) => d.name).join(', ')}</span>}
      {count}
      {stepper}
    </div>
  )
}

function byCost(index: CardIndex) {
  return (a: CompletionLine, b: CompletionLine) => {
    const ca = index.byCode.get(a.code)?.cost ?? 0
    const cb = index.byCode.get(b.code)?.cost ?? 0
    return ca - cb || a.code.localeCompare(b.code)
  }
}
