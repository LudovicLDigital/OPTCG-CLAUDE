import { useId, useState } from 'react'
import type { CardIndex } from '../lib/cards'
import { leaderLabel } from '../lib/leaders'
import type { Card } from '../lib/types'
import { ColorDot } from './CardView'

/**
 * Champ de saisie d'un leader avec suggestions (liste native du navigateur, légère et utilisable au doigt).
 * On peut taper le code (OP18-060) ou le nom, puis choisir dans la liste.
 */
export function LeaderInput({ value, onChange, leaders, index, placeholder = 'Leader (nom ou code)', label }: { value: string | null; onChange: (code: string | null) => void; leaders: Card[]; index: CardIndex; placeholder?: string; label: string }) {
  const listId = useId()
  const current = value ? index.byCode.get(value) : undefined
  const [text, setText] = useState(current ? leaderLabel(current) : (value ?? ''))

  function resolve(raw: string) {
    setText(raw)
    const t = raw.trim()
    if (!t) return onChange(null)
    const code = t.match(/^([A-Z]{1,4}\d{0,3}-\d{3})/i)?.[1]?.toUpperCase()
    if (code && leaders.some((l) => l.code === code)) return onChange(code)
    const byName = leaders.filter((l) => l.name.toLowerCase() === t.toLowerCase())
    onChange(byName.length === 1 ? byName[0].code : null)
  }

  return (
    <span className="leader-input">
      {current ? <ColorDot colors={current.colors} /> : <span className="dot empty-dot" />}
      <input className="input" list={listId} value={text} placeholder={placeholder} aria-label={label} onChange={(e) => resolve(e.target.value)} onFocus={(e) => e.target.select()} />
      <datalist id={listId}>
        {leaders.map((l) => (
          <option key={l.code} value={leaderLabel(l)} />
        ))}
      </datalist>
    </span>
  )
}
