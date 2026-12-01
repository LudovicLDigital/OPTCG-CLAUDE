import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import type { CardIndex } from '../lib/cards'
import { changeQty } from '../lib/db'
import { useCollection } from '../lib/hooks'
import { variantLabel } from '../lib/deck'
import { closeOcr, getOcr, readText } from '../lib/ocr'
import { CODE_ZONES, cardFrame, findCardCodes, zoneInVideo, type Rect } from '../lib/scanCode'
import type { Card } from '../lib/types'
import { CardImage } from './CardView'

/** Un code doit être lu au moins 2 fois sur les 4 dernières lectures pour être retenu. */
const HITS = 2
const WINDOW = 4
/** Après « Carte suivante », on ignore la même carte quelques secondes (le temps de la retirer). */
const SAME_CARD_COOLDOWN = 3000
/**
 * Largeur visée pour l'image envoyée à l'OCR. Trop agrandi, Tesseract colle les chiffres (« 011 » lu « 01) ») :
 * environ 600 px pour la zone du code donne des caractères de 30 à 50 px, sa taille idéale.
 */
const OCR_WIDTH = 600

type CameraState = 'starting' | 'on' | 'denied' | 'unavailable'

interface Added {
  card: Card
  at: number
}

/**
 * Scan de cartes à la caméra : on cadre toute la carte, l'app lit le code imprimé en bas à droite
 * (ex. OP05-119) avec un OCR local, puis on choisit la version (base ou parallèle) à ajouter.
 */
export function ScanDialog({ index, onClose }: { index: CardIndex; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const viewRef = useRef<HTMLDivElement>(null)
  const [camera, setCamera] = useState<CameraState>('starting')
  const [engine, setEngine] = useState<'loading' | 'ready' | 'error'>('loading')
  const [frame, setFrame] = useState<Rect | null>(null)
  const [found, setFound] = useState<string | null>(null)
  const [lastRead, setLastRead] = useState('')
  const [added, setAdded] = useState<Added[]>([])
  const [manual, setManual] = useState('')
  const [manualError, setManualError] = useState('')
  const [torch, setTorch] = useState<boolean | null>(null)
  const { byId } = useCollection()

  // Le code trouvé met la lecture en pause ; ces refs sont lues par la boucle d'OCR.
  const foundRef = useRef<string | null>(null)
  const cooldown = useRef<{ code: string; until: number } | null>(null)
  const streamRef = useRef<MediaStream | null>(null)

  const show = useCallback((code: string | null) => {
    foundRef.current = code
    setFound(code)
    if (code && 'vibrate' in navigator) navigator.vibrate?.(60)
  }, [])

  // Caméra arrière, en haute définition pour que le petit code reste lisible.
  useEffect(() => {
    let alive = true
    ;(async () => {
      if (!navigator.mediaDevices?.getUserMedia) return setCamera('unavailable')
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        })
        if (!alive) return stream.getTracks().forEach((t) => t.stop())
        streamRef.current = stream
        const video = videoRef.current
        if (video) {
          video.srcObject = stream
          await video.play().catch(() => {})
        }
        const track = stream.getVideoTracks()[0]
        const caps = (track.getCapabilities?.() ?? {}) as MediaTrackCapabilities & { torch?: boolean; focusMode?: string[] }
        if (caps.focusMode?.includes('continuous')) track.applyConstraints({ advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet] }).catch(() => {})
        if (caps.torch) setTorch(false)
        setCamera('on')
      } catch (e) {
        if (!alive) return
        const name = (e as DOMException).name
        setCamera(name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : 'unavailable')
      }
    })()
    return () => {
      alive = false
      streamRef.current?.getTracks().forEach((t) => t.stop())
      streamRef.current = null
    }
  }, [])

  // Moteur OCR : chargé à l'ouverture, libéré à la fermeture.
  useEffect(() => {
    let alive = true
    getOcr().then(
      () => alive && setEngine('ready'),
      () => alive && setEngine('error'),
    )
    return () => {
      alive = false
      void closeOcr()
    }
  }, [])

  // Cadre de la carte, recalculé quand l'écran change de taille (rotation, fenêtre).
  useEffect(() => {
    const el = viewRef.current
    if (!el) return
    const update = () => setFrame(cardFrame(el.clientWidth, el.clientHeight))
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Boucle de lecture : découpe la zone du code, l'envoie à l'OCR, cherche un code connu.
  useEffect(() => {
    if (camera !== 'on' || engine !== 'ready') return
    let alive = true
    const canvas = document.createElement('canvas')
    const recent: string[][] = []
    let attempt = 0
    const isKnown = (code: string) => index.byCode.has(code)

    ;(async () => {
      while (alive) {
        const video = videoRef.current
        const view = viewRef.current
        if (foundRef.current || !video || !view || !video.videoWidth) {
          await sleep(200)
          continue
        }
        const viewSize = { w: view.clientWidth, h: view.clientHeight }
        const f = cardFrame(viewSize.w, viewSize.h)
        // Alternance : coin du code, coin du code en négatif (texte clair sur fond sombre), bande du bas.
        const step = attempt++ % 3
        const zone = zoneInVideo(step === 2 ? CODE_ZONES[1] : CODE_ZONES[0], f, viewSize, { w: video.videoWidth, h: video.videoHeight })
        if (zone.w < 10 || zone.h < 10) {
          await sleep(200)
          continue
        }
        prepare(canvas, video, zone, step === 1)
        let text = ''
        try {
          text = await readText(canvas)
        } catch {
          await sleep(500)
          continue
        }
        if (!alive) break
        const codes = findCardCodes(text, isKnown)
        setLastRead(text.replace(/\s+/g, ' ').trim().slice(0, 40))
        recent.push(codes)
        if (recent.length > WINDOW) recent.shift()
        const cd = cooldown.current
        const best = codes.find((c) => !(cd && cd.code === c && Date.now() < cd.until) && recent.filter((r) => r.includes(c)).length >= HITS)
        if (best) {
          recent.length = 0
          show(best)
        }
      }
    })()
    return () => {
      alive = false
    }
  }, [camera, engine, index, show])

  function next() {
    if (found) cooldown.current = { code: found, until: Date.now() + SAME_CARD_COOLDOWN }
    show(null)
  }

  async function add(card: Card) {
    await changeQty(card.id, 1)
    setAdded((list) => [{ card, at: Date.now() }, ...list])
  }

  async function undo(item: Added) {
    await changeQty(item.card.id, -1)
    setAdded((list) => list.filter((a) => a !== item))
  }

  function submitManual(e: FormEvent) {
    e.preventDefault()
    const code = findCardCodes(manual, (c) => index.byCode.has(c))[0]
    if (!code) return setManualError('Code inconnu')
    setManualError('')
    setManual('')
    show(code)
  }

  async function toggleTorch() {
    const track = streamRef.current?.getVideoTracks()[0]
    if (!track || torch == null) return
    await track.applyConstraints({ advanced: [{ torch: !torch } as MediaTrackConstraintSet] }).catch(() => {})
    setTorch(!torch)
  }

  const variants = found ? (index.variants.get(found) ?? []) : []
  const base = found ? index.byCode.get(found) : undefined
  const addedCount = (card: Card) => added.filter((a) => a.card.id === card.id).length

  return (
    <div className="scan-screen" role="dialog" aria-modal="true" aria-label="Scanner des cartes">
      <div className="scan-view" ref={viewRef}>
        <video ref={videoRef} playsInline muted autoPlay />
        {frame && camera === 'on' && (
          <div className={`scan-frame ${found ? 'hit' : ''}`} style={{ left: frame.x, top: frame.y, width: frame.w, height: frame.h }}>
            <div className="scan-code-zone" style={zoneStyle(CODE_ZONES[0])}>
              <span>code</span>
            </div>
          </div>
        )}
        {camera !== 'on' && (
          <div className="scan-message">
            {camera === 'starting' && <p>Ouverture de la caméra…</p>}
            {camera === 'denied' && (
              <p>
                Accès à la caméra refusé. Autorise-le dans les réglages du navigateur (iPhone : Réglages › Apps › Safari › Caméra), puis rouvre le scanner. Tu peux aussi taper le code plus bas.
              </p>
            )}
            {camera === 'unavailable' && <p>Pas de caméra disponible sur cet appareil. Tu peux taper le code plus bas.</p>}
          </div>
        )}

        <div className="scan-top">
          <button type="button" className="btn" onClick={onClose}>
            Terminé{added.length > 0 && ` (${added.length} ajoutée${added.length > 1 ? 's' : ''})`}
          </button>
          {torch != null && (
            <button type="button" className={`btn ${torch ? 'on-toggle' : ''}`} aria-pressed={torch} onClick={toggleTorch}>
              Lampe
            </button>
          )}
        </div>

        {!found && camera === 'on' && (
          <div className="scan-hint">
            {engine === 'loading' && 'Chargement du lecteur de code (3 Mo la première fois)…'}
            {engine === 'error' && 'Le lecteur de code n’a pas pu se charger (connexion ?). Tape le code plus bas.'}
            {engine === 'ready' && (
              <>
                Cadre toute la carte, bien à plat et nette. Le code en bas à droite est lu automatiquement.
                {lastRead && <span className="scan-read">Lu : {lastRead}</span>}
              </>
            )}
          </div>
        )}
      </div>

      <div className="scan-panel">
        {found && base ? (
          <div className="scan-result">
            <div className="row between">
              <div>
                <strong>{base.name}</strong> <code className="muted">{found}</code>
              </div>
              <button type="button" className="btn primary" onClick={next}>
                Carte suivante
              </button>
            </div>
            {variants.length > 1 && <p className="muted small">Plusieurs versions existent : touche celle que tu as.</p>}
            <div className="scan-variants">
              {variants.map((v) => (
                <button key={v.id} type="button" className="scan-variant" onClick={() => add(v)} aria-label={`Ajouter ${v.name}, ${variantLabel(v)}`}>
                  <CardImage card={v} zoom={false} />
                  <span className="small">
                    {variantLabel(v)} · {byId[v.id] ?? 0} en coll.
                  </span>
                  <span className={`badge ${addedCount(v) ? 'added' : ''}`}>{addedCount(v) ? `+${addedCount(v)} ajoutée${addedCount(v) > 1 ? 's' : ''}` : '+1'}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <form className="row scan-manual" onSubmit={submitManual}>
            <input className="input grow" value={manual} onChange={(e) => setManual(e.target.value)} placeholder="Ou tape le code (ex. OP05-119)" autoCapitalize="characters" autoCorrect="off" spellCheck={false} aria-label="Code de la carte" />
            <button type="submit" className="btn" disabled={!manual.trim()}>
              OK
            </button>
            {manualError && <span className="warn small">{manualError}</span>}
          </form>
        )}

        {added.length > 0 && (
          <div className="scan-added">
            <p className="muted small">Ajoutées pendant ce scan :</p>
            <ul>
              {added.map((a) => (
                <li key={a.at} className="row between small">
                  <span>
                    <code>{a.card.code}</code> {a.card.name} {a.card.variant > 0 && <span className="badge">{variantLabel(a.card)}</span>}
                  </span>
                  <button type="button" className="link-button" onClick={() => undo(a)}>
                    Annuler
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  )
}

const pct = (n: number) => `${n * 100}%`
function zoneStyle(z: Rect) {
  const left = Math.max(0, z.x)
  const top = Math.max(0, z.y)
  return { left: pct(left), top: pct(top), width: pct(Math.min(1, z.x + z.w) - left), height: pct(Math.min(1, z.y + z.h) - top) }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Découpe la zone, l'agrandit, la passe en niveaux de gris et étire le contraste (option : négatif). */
function prepare(canvas: HTMLCanvasElement, video: HTMLVideoElement, zone: Rect, invert: boolean) {
  const scale = Math.min(3, OCR_WIDTH / zone.w)
  canvas.width = Math.round(zone.w * scale)
  canvas.height = Math.round(zone.h * scale)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(video, zone.x, zone.y, zone.w, zone.h, 0, 0, canvas.width, canvas.height)
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const d = img.data
  const gray = new Uint8ClampedArray(d.length / 4)
  const hist = new Array<number>(256).fill(0)
  for (let i = 0, j = 0; i < d.length; i += 4, j++) {
    const g = (d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000
    gray[j] = g
    hist[gray[j]]++
  }
  // Étirement entre le 2e et le 98e centile : reflets et ombres ne doivent pas écraser le texte.
  const lo = percentile(hist, gray.length * 0.02)
  const hi = percentile(hist, gray.length * 0.98)
  const range = Math.max(1, hi - lo)
  for (let i = 0, j = 0; i < d.length; i += 4, j++) {
    let v = ((gray[j] - lo) * 255) / range
    if (invert) v = 255 - v
    d[i] = d[i + 1] = d[i + 2] = v
  }
  ctx.putImageData(img, 0, 0)
}

function percentile(hist: number[], target: number) {
  let sum = 0
  for (let v = 0; v < 256; v++) {
    sum += hist[v]
    if (sum >= target) return v
  }
  return 255
}
