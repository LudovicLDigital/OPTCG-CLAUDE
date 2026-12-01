import type { Worker } from 'tesseract.js'

/**
 * Moteur OCR (Tesseract en WebAssembly), chargé seulement à l'ouverture du scanner.
 * Les fichiers sont servis par l'app (public/ocr/, voir scripts/copy-ocr.mjs) : pas de CDN,
 * et le modèle est gardé en cache après le premier chargement (~3 Mo, puis hors ligne).
 */
let pending: Promise<Worker> | null = null

/** Caractères possibles dans un code de carte : on interdit le reste pour limiter les erreurs. */
const WHITELIST = 'ABCDEGIOPRSTZ0123456789-'

export function getOcr(): Promise<Worker> {
  pending ??= (async () => {
    const { createWorker, OEM, PSM } = await import('tesseract.js')
    const base = new URL('ocr/', document.baseURI).href
    const worker = await createWorker('eng', OEM.LSTM_ONLY, {
      workerPath: `${base}worker.min.js`,
      corePath: base,
      langPath: base.replace(/\/$/, ''),
      gzip: true,
    })
    await worker.setParameters({
      tessedit_char_whitelist: WHITELIST,
      // Texte épars : le code est une petite ligne isolée dans la zone découpée.
      tessedit_pageseg_mode: PSM.SPARSE_TEXT,
      // Évite l'estimation de résolution à chaque image (et le message qu'elle écrit dans la console).
      user_defined_dpi: '300',
    })
    return worker
  })().catch((e) => {
    pending = null
    throw e
  })
  return pending
}

export async function readText(image: HTMLCanvasElement): Promise<string> {
  const worker = await getOcr()
  const { data } = await worker.recognize(image)
  return data.text
}

/** Libère le moteur (mémoire) quand le scanner est fermé. */
export async function closeOcr() {
  const p = pending
  pending = null
  if (p) await (await p.catch(() => null))?.terminate()
}
