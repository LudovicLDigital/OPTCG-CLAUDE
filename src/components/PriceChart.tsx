import { useEffect, useRef, useState, type PointerEvent } from 'react'
import type { SeriesStats, Source } from '../lib/market'
import { money } from '../lib/market'

const H = 200
const PAD = { top: 12, right: 12, bottom: 24, left: 52 }

const shortDate = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })
const longDate = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })

/** Bornes « rondes » de l'axe des prix et 4 graduations. */
function niceTicks(min: number, max: number) {
  if (min === max) {
    min = min * 0.9
    max = max * 1.1 || 1
  }
  const raw = (max - min) / 4
  const pow = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? raw
  const lo = Math.max(0, Math.floor(min / step) * step)
  const hi = Math.ceil(max / step) * step
  const ticks: number[] = []
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Math.round(v * 100) / 100)
  return { lo, hi, ticks }
}

/**
 * Courbe de prix d'une source (une seule devise, un seul axe) : prix de référence en trait plein,
 * prix le plus bas en pointillés. Survol / toucher : ligne verticale et valeurs du jour.
 */
export function PriceChart({ stats, source, label }: { stats: SeriesStats; source: Source; label: string }) {
  const wrap = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(600)
  const [hover, setHover] = useState<number | null>(null)

  useEffect(() => {
    const el = wrap.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(260, Math.round(e.contentRect.width))))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const pts = stats.points
  if (pts.length < 2)
    return (
      <div ref={wrap} className="chart-empty muted small">
        {pts.length ? 'Un seul relevé pour le moment : la courbe apparaîtra dès le prochain.' : 'Pas encore d’historique pour cette carte.'}
      </div>
    )

  const values = pts.flatMap((p) => [p.price, p.low]).filter((v): v is number => v != null)
  const { lo, hi, ticks } = niceTicks(Math.min(...values), Math.max(...values))
  const t0 = Date.parse(pts[0].date)
  const t1 = Date.parse(pts[pts.length - 1].date)
  const iw = width - PAD.left - PAD.right
  const ih = H - PAD.top - PAD.bottom
  const x = (d: string) => PAD.left + ((Date.parse(d) - t0) / Math.max(1, t1 - t0)) * iw
  const y = (v: number) => PAD.top + (1 - (v - lo) / Math.max(1e-9, hi - lo)) * ih

  const path = (key: 'price' | 'low') => {
    let d = ''
    let pen = false
    for (const p of pts) {
      const v = p[key]
      if (v == null) {
        pen = false
        continue
      }
      d += `${pen ? 'L' : 'M'}${x(p.date).toFixed(1)},${y(v).toFixed(1)}`
      pen = true
    }
    return d
  }

  // Graduations de dates : 4 environ, réparties sur la période.
  const dateTicks = [0, 1, 2, 3].map((k) => new Date(t0 + (k / 3) * (t1 - t0)).toISOString().slice(0, 10))

  function onMove(e: PointerEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect()
    const px = e.clientX - rect.left
    let best = 0
    let dist = Infinity
    pts.forEach((p, i) => {
      const dx = Math.abs(x(p.date) - px)
      if (dx < dist) {
        dist = dx
        best = i
      }
    })
    setHover(best)
  }

  const h = hover != null ? pts[hover] : null
  const hx = h ? x(h.date) : 0

  return (
    <div className="chart" ref={wrap}>
      <div className="chart-legend small">
        <span>
          <i className="swatch solid" /> {label}
        </span>
        <span>
          <i className="swatch dashed" /> Prix le plus bas
        </span>
      </div>
      <div className="chart-plot">
        <svg width={width} height={H} role="img" aria-label={`Évolution du prix ${label}`} onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={() => setHover(null)}>
          {ticks.map((t) => (
            <g key={t}>
              <line className="grid" x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} />
              <text className="axis" x={PAD.left - 6} y={y(t)} textAnchor="end" dominantBaseline="middle">
                {money(t, source).replace(/,00(?=\D*$)/, '')}
              </text>
            </g>
          ))}
          {dateTicks.map((d, i) => (
            <text key={`${d}-${i}`} className="axis" x={x(d)} y={H - 6} textAnchor={i === 0 ? 'start' : i === 3 ? 'end' : 'middle'}>
              {shortDate(d)}
            </text>
          ))}
          <path className="line-low" d={path('low')} />
          <path className="line-price" d={path('price')} />
          {h && (
            <g>
              <line className="crosshair" x1={hx} x2={hx} y1={PAD.top} y2={H - PAD.bottom} />
              {h.low != null && <circle className="dot-low" cx={hx} cy={y(h.low)} r={4} />}
              {h.price != null && <circle className="dot-price" cx={hx} cy={y(h.price)} r={4.5} />}
            </g>
          )}
        </svg>
        {h && (
          <div className="chart-tip small" style={{ left: Math.min(Math.max(hx, 70), width - 70) }}>
            <strong>{longDate(h.date)}</strong>
            <span>
              {label} : {h.price != null ? money(h.price, source) : '—'}
            </span>
            <span className="muted">Plus bas : {h.low != null ? money(h.low, source) : '—'}</span>
          </div>
        )}
      </div>
    </div>
  )
}
