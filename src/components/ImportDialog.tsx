import { useMemo, useState } from 'react'
import { parseDecklist, type ParsedLine } from '../lib/decklist'
import type { CardIndex } from '../lib/cards'

interface Props {
  title: string
  confirmLabel: string
  index: CardIndex
  /** Champ « nom du deck » affiché si fourni */
  withName?: boolean
  onConfirm: (entries: ParsedLine[], extra: { name: string; mode: 'add' | 'set' }) => void | Promise<void>
  onClose: () => void
  allowReplace?: boolean
}

const PLACEHOLDER = `Colle ta liste ici, par exemple :
1xEB05-010
2xEB05-018
4 OP01-001
ou un lien deckbuilder.egmanevents.com/?deck=…`

export function ImportDialog({ title, confirmLabel, index, withName, onConfirm, onClose, allowReplace }: Props) {
  const [text, setText] = useState('')
  const [name, setName] = useState('')
  const [mode, setMode] = useState<'add' | 'set'>('add')
  const [busy, setBusy] = useState(false)

  const parsed = useMemo(() => parseDecklist(text), [text])
  const unknown = parsed.entries.filter((e) => !index.byId.has(e.cardId) && !index.byCode.has(e.code))
  const total = parsed.entries.reduce((s, e) => s + e.qty, 0)

  async function confirm() {
    setBusy(true)
    try {
      await onConfirm(parsed.entries, { name: name.trim(), mode })
      onClose()
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <div className="dialog" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <h2>{title}</h2>
        {withName && <input className="input" placeholder="Nom du deck (facultatif)" value={name} onChange={(e) => setName(e.target.value)} />}
        <textarea className="input" rows={10} placeholder={PLACEHOLDER} value={text} onChange={(e) => setText(e.target.value)} autoFocus />
        {allowReplace && (
          <div className="segmented">
            <button type="button" className={mode === 'add' ? 'on' : ''} onClick={() => setMode('add')}>
              Ajouter aux quantités
            </button>
            <button type="button" className={mode === 'set' ? 'on' : ''} onClick={() => setMode('set')}>
              Remplacer les quantités
            </button>
          </div>
        )}
        {text && (
          <div className="small">
            <p>
              <strong>{parsed.entries.length}</strong> cartes différentes, <strong>{total}</strong> exemplaires reconnus.
            </p>
            {unknown.length > 0 && <p className="warn">Codes absents de la base : {unknown.map((u) => u.cardId).join(', ')}</p>}
            {parsed.errors.length > 0 && <p className="warn">Lignes ignorées : {parsed.errors.join(' | ')}</p>}
          </div>
        )}
        <div className="row end">
          <button type="button" className="btn ghost" onClick={onClose}>
            Annuler
          </button>
          <button type="button" className="btn primary" disabled={!parsed.entries.length || busy} onClick={confirm}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
