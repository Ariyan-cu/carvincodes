// VIN helpers: read a VIN from a photo (barcode first, then text recognition)
// and decode it into make / model / year using the free NHTSA vPIC service.

// VINs never contain I, O or Q, so OCR mistakes are mapped to the right digit.
export const cleanVin = (s = '') =>
  s.toUpperCase()
    .replace(/[IOQ]/g, (c) => ({ I: '1', O: '0', Q: '0' }[c]))
    .replace(/[^A-HJ-NPR-Z0-9]/g, '')

export const isValidVin = (v) => /^[A-HJ-NPR-Z0-9]{17}$/.test(v || '')

// Check digit (position 9) used by North American VINs. Other VINs may not follow it,
// so it only ranks candidates, it never rejects them.
const VAL = { A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8, J: 1, K: 2, L: 3, M: 4, N: 5, P: 7, R: 9, S: 2, T: 3, U: 4, V: 5, W: 6, X: 7, Y: 8, Z: 9 }
const WEIGHTS = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2]
function checkDigitOk(v) {
  const sum = [...v].reduce((s, c, i) => s + (/\d/.test(c) ? Number(c) : VAL[c] || 0) * WEIGHTS[i], 0)
  const r = sum % 11
  return v[8] === (r === 10 ? 'X' : String(r))
}

function score(v) {
  const digits = (v.match(/\d/g) || []).length
  let s = 0
  if (/\d{4}$/.test(v)) s += 3 // serial number ends in digits
  if (digits >= 5) s += 2
  if (/[A-Z]/.test(v)) s += 1
  if (checkDigitOk(v)) s += 4
  return s
}

function findVin(text = '') {
  const upper = text.toUpperCase()
  const candidates = []
  // 1) single words that are exactly a VIN (most reliable)
  for (const w of upper.split(/[\s:;,.]+/)) {
    const c = cleanVin(w)
    if (c.length === 17) candidates.push({ v: c, bonus: 3 })
  }
  // 2) any 17-character window inside a line with spaces removed
  for (const line of upper.split('\n')) {
    const c = cleanVin(line.replace(/\s+/g, ''))
    for (let i = 0; i + 17 <= c.length; i++) candidates.push({ v: c.slice(i, i + 17), bonus: 0 })
  }
  if (candidates.length) {
    candidates.sort((a, b) => score(b.v) + b.bonus - (score(a.v) + a.bonus))
    const best = candidates[0]
    if (score(best.v) + best.bonus >= 5) return { vin: best.v, exact: true }
  }
  // Nothing convincing: return the longest word so the user can correct it.
  const words = upper.split(/\s+/).map((w) => cleanVin(w)).sort((a, b) => b.length - a.length)
  if (words[0] && words[0].length >= 8) return { vin: words[0].slice(0, 17), exact: false }
  return null
}

async function readBarcode(file) {
  if (!('BarcodeDetector' in window)) return null
  try {
    const detector = new window.BarcodeDetector({
      formats: ['code_39', 'code_128', 'data_matrix', 'qr_code', 'pdf417'],
    })
    const bitmap = await createImageBitmap(file)
    const codes = await detector.detect(bitmap)
    for (const c of codes) {
      const hit = findVin(c.rawValue)
      if (hit?.exact) return hit
    }
  } catch {
    /* barcode reading not supported for this image */
  }
  return null
}

let workerPromise = null
async function getWorker() {
  if (!workerPromise) {
    workerPromise = (async () => {
      const { createWorker } = await import('tesseract.js')
      const base = new URL('./tesseract', window.location.href).href.replace(/\/$/, '')
      // Without an errorHandler, createWorker never finishes when one of its files fails to
      // download (bad connection), which left the scan button stuck on "Reading VIN…".
      // Reject instead, so the form shows its normal "could not read" message.
      const worker = await new Promise((resolve, reject) => {
        createWorker('eng', 1, {
          workerPath: `${base}/worker.min.js`,
          corePath: base,
          langPath: `${base}/lang`,
          errorHandler: (err) => reject(err instanceof Error ? err : new Error(String(err))),
        }).then(resolve, reject)
      })
      await worker.setParameters({
        tessedit_char_whitelist: 'ABCDEFGHJKLMNPRSTUVWXYZ0123456789',
      })
      return worker
    })()
    workerPromise.catch(() => { workerPromise = null })
  }
  return workerPromise
}

export async function readVinFromImage(file) {
  const fromBarcode = await readBarcode(file)
  if (fromBarcode) return { ...fromBarcode, source: 'barcode' }
  const worker = await getWorker()
  const { data } = await worker.recognize(file)
  const hit = findVin(data.text)
  return hit ? { ...hit, source: 'text' } : null
}

const titleCase = (s = '') => s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())

export async function decodeVin(vin) {
  const res = await fetch(
    `https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/${encodeURIComponent(vin)}?format=json`,
  )
  if (!res.ok) throw new Error('lookup failed')
  const r = (await res.json()).Results?.[0]
  if (!r || !r.Make) return null
  return {
    make: titleCase(r.Make),
    model: r.Model || '',
    year: r.ModelYear || '',
    extra: [r.DisplacementL && `${Number(r.DisplacementL).toFixed(1)} L`, r.FuelTypePrimary, r.BodyClass]
      .filter(Boolean).join(' · '),
  }
}
