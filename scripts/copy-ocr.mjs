// Copie le moteur OCR (Tesseract, WebAssembly) et le modèle « eng » dans public/ocr/,
// pour que le scan de cartes marche sans CDN et hors ligne une fois chargé.
// Lancé automatiquement avant `npm run dev` et `npm run build`.
import { copyFileSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

const require = createRequire(import.meta.url)
const dir = (pkg) => dirname(require.resolve(`${pkg}/package.json`))
const out = join(import.meta.dirname, '..', 'public', 'ocr')
mkdirSync(out, { recursive: true })

const files = [
  [join(dir('tesseract.js'), 'dist', 'worker.min.js'), 'worker.min.js'],
  // Le worker choisit la variante selon le navigateur (SIMD ou non), en mode LSTM seul.
  ...['tesseract-core-relaxedsimd-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js', 'tesseract-core-lstm.wasm.js'].map((f) => [join(dir('tesseract.js-core'), f), f]),
  [join(dir('@tesseract.js-data/eng'), '4.0.0_best_int', 'eng.traineddata.gz'), 'eng.traineddata.gz'],
]
for (const [from, to] of files) copyFileSync(from, join(out, to))
console.log(`OCR : ${files.length} fichiers copiés dans public/ocr/`)
