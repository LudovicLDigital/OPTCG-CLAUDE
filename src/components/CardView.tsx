import { useCallback, useState } from 'react'
import type { Card } from '../lib/types'
import { CATEGORY_FR } from '../lib/cards'

const HEX: Record<string, string> = { Red: '#d6453b', Green: '#2f9e5e', Blue: '#2f7fd6', Purple: '#8b4fc7', Black: '#5b616d', Yellow: '#e3c234' }

/** Pastille de couleur ; partagée en deux pour les cartes bicolores. */
export function ColorDot({ colors }: { colors: string[] }) {
  const c = colors.map((x) => HEX[x] ?? '#8d94a5')
  const background = c.length > 1 ? `linear-gradient(135deg, ${c[0]} 50%, ${c[1]} 50%)` : (c[0] ?? '#8d94a5')
  return <span className="dot" style={{ background }} title={colors.join(' / ')} />
}

/** Image officielle ; si elle ne charge pas (hors ligne, pas encore en cache), on affiche nom et code. */
export function CardImage({ card, className = '' }: { card: Card; className?: string }) {
  const [failed, setFailed] = useState(false)
  // Une erreur survenue avant que React n'attache onError passerait inaperçue : on vérifie au montage.
  const ref = useCallback((img: HTMLImageElement | null) => {
    if (img?.complete && img.naturalWidth === 0 && img.currentSrc) setFailed(true)
  }, [])
  if (failed)
    return (
      <div className={`card-img fallback ${className}`}>
        <code>{card.code}</code>
        <span>{card.name}</span>
      </div>
    )
  return <img ref={ref} className={`card-img ${className}`} src={card.image} alt={card.name} loading="lazy" decoding="async" onError={() => setFailed(true)} />
}

export function CardMeta({ card }: { card: Card }) {
  const bits = [CATEGORY_FR[card.category] ?? card.category, card.rarity]
  if (card.cost != null) bits.push(`coût ${card.cost}`)
  if (card.life != null) bits.push(`vie ${card.life}`)
  if (card.power != null) bits.push(`${card.power}`)
  return <span className="muted small">{bits.join(' · ')}</span>
}

export function QtyStepper({ qty, onChange, label, max }: { qty: number; onChange: (delta: number) => void; label: string; max?: number }) {
  return (
    <div className="stepper" role="group" aria-label={label}>
      <button type="button" onClick={() => onChange(-1)} disabled={qty <= 0} aria-label="Retirer un exemplaire">
        −
      </button>
      <span className={qty ? 'qty' : 'qty zero'}>{qty}</span>
      <button type="button" onClick={() => onChange(1)} disabled={max != null && qty >= max} aria-label="Ajouter un exemplaire">
        +
      </button>
    </div>
  )
}

export function ProgressBar({ percent }: { percent: number }) {
  const tone = percent >= 100 ? 'ok' : percent >= 60 ? 'mid' : 'low'
  return (
    <div className={`progress ${tone}`} aria-label={`${percent}% complété`}>
      <div style={{ width: `${Math.min(100, percent)}%` }} />
    </div>
  )
}
