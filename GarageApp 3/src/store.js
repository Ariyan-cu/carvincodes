// Simple storage layer. For the prototype everything is kept in the browser's
// localStorage. In a real product this would be a database (e.g. Supabase).

const KEY = 'garagelog-data-v3'
const SESSION_KEY = 'garagelog-session'

export const uid = () => Math.random().toString(36).slice(2, 10)

// Local date as YYYY-MM-DD (toISOString would use UTC and can be a day off in Tbilisi).
export const ymd = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const today = () => ymd(new Date())

const daysAgo = (n) => {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return ymd(d)
}

export function demoData() {
  // kind: 'shop' (a repair shop with a team) or 'independent' (one mechanic working alone).
  const shops = [
    { id: 's1', kind: 'shop', name: 'Didube Auto Service', city: 'Tbilisi', address: 'Tsereteli Ave 116', phone: '032 2 11 22 33', createdAt: daysAgo(200) },
    { id: 's2', kind: 'shop', name: 'Batumi Auto Care', city: 'Batumi', address: 'Gorgiladze St 45', phone: '0422 27 45 45', createdAt: daysAgo(400) },
    { id: 's3', kind: 'shop', name: 'Kutaisi Motors', city: 'Kutaisi', address: 'Chavchavadze Ave 12', phone: '0431 24 11 00', createdAt: daysAgo(300) },
  ]
  // People who log in with email and password.
  // role: 'owner' (registered the shop), 'manager' (joined a shop; the owner must approve them),
  //       'independent' (a mechanic working alone; their "shop" is their own workspace).
  // status: 'active' or 'pending' (a manager waiting for the owner's approval).
  const users = [
    { id: 'u1', shopId: 's1', role: 'owner', status: 'active', name: 'Zurab Meladze', email: 'didube@garagelog.ge', password: hashPassword('demo123'), createdAt: daysAgo(200) },
    { id: 'u2', shopId: 's2', role: 'owner', status: 'active', name: 'Tornike Diasamidze', email: 'batumi@garagelog.ge', password: hashPassword('demo123'), createdAt: daysAgo(400) },
    { id: 'u3', shopId: 's3', role: 'owner', status: 'active', name: 'Giga Kiknadze', email: 'kutaisi@garagelog.ge', password: hashPassword('demo123'), createdAt: daysAgo(300) },
  ]
  const mechanics = [
    { id: 'm1', shopId: 's1', name: 'Giorgi Beridze', specialty: 'Engine', pin: '1111' },
    { id: 'm2', shopId: 's1', name: 'Levan Kapanadze', specialty: 'Electrical', pin: '2222' },
    { id: 'm3', shopId: 's1', name: 'Nika Gelashvili', specialty: 'Suspension & brakes', pin: '3333' },
    { id: 'm4', shopId: 's2', name: 'Irakli Shervashidze', specialty: 'Engine & gearbox', pin: '1111' },
    { id: 'm5', shopId: 's2', name: 'Dato Tsintsadze', specialty: 'Body & paint', pin: '2222' },
    { id: 'm6', shopId: 's3', name: 'Beka Japaridze', specialty: 'General repair', pin: '1111' },
  ]
  const job = (o) => ({
    id: uid(),
    shopId: 's1',
    photo: '',
    vin: '',
    year: '',
    ownerPhone: '',
    workDone: '',
    dateDone: '',
    timeIn: '10:00',
    timeDone: '',
    checklist: [],
    beforePhotos: [],
    afterPhotos: [],
    parts: [],
    payments: [],
    ...o,
  })
  const part = (name, cost) => ({ id: uid(), name, cost })
  const pay = (amount, method, date) => ({ id: uid(), amount, method, date })
  const jobs = [
    job({
      plate: 'TB-482-KA', make: 'Toyota', model: 'Prius', year: '2012',
      ownerName: 'Ana Lomidze', ownerPhone: '599 12 34 56',
      vin: 'JTDKN3DU5C5412873', checklist: ['checkEngine', 'scratch'], parts: [part('Hybrid battery cells ×3', 360)], timeIn: '11:20',
      problems: 'Hybrid battery warning light, weak acceleration',
      workDone: 'Replaced 3 hybrid battery cells, balanced the pack',
      mechanicId: 'm2', dateIn: daysAgo(1), status: 'in_progress', total: 650,
      payments: [pay(200, 'cash', daysAgo(1))],
    }),
    job({
      plate: 'AA-001-GE', make: 'Mercedes-Benz', model: 'E 350', year: '2014',
      ownerName: 'Davit Chkheidze', ownerPhone: '555 98 76 54',
      vin: 'WDDHF8JB5EA912345', checklist: ['camera', 'mirror'], parts: [part('Oil pan gasket', 85), part('Wheel bearing (front left)', 160)], timeIn: '09:40', timeDone: '17:15',
      problems: 'Oil leak under the engine, noise from front left wheel',
      workDone: 'Replaced oil pan gasket, new front left wheel bearing, oil change',
      mechanicId: 'm1', dateIn: daysAgo(3), dateDone: daysAgo(2), status: 'done', total: 820,
      payments: [pay(820, 'card', daysAgo(2))],
    }),
    job({
      plate: 'GG-777-TT', make: 'Subaru', model: 'Forester', year: '2010',
      ownerName: 'Mariam Abashidze', ownerPhone: '577 45 67 89',
      vin: 'JF2SH63649H700123', checklist: ['brakes', 'glass'], parts: [part('Front brake pads', 90), part('Front brake discs ×2', 140)], timeIn: '12:05', timeDone: '16:30',
      problems: 'Brakes squeaking, car pulls to the right',
      workDone: 'New front brake pads and discs, wheel alignment',
      mechanicId: 'm3', dateIn: daysAgo(5), dateDone: daysAgo(4), status: 'done', total: 430,
      payments: [pay(200, 'cash', daysAgo(4))],
    }),
    job({
      plate: 'NM-350-OO', make: 'Lexus', model: 'RX 350', year: '2011',
      ownerName: 'Irakli Tsiklauri', ownerPhone: '591 11 22 33',
      vin: '2T2BK1BA5BC098765', checklist: ['checkEngine', 'fuel', 'missing'], timeIn: '09:15',
      problems: 'Engine does not start in the morning',
      workDone: '',
      mechanicId: 'm2', dateIn: daysAgo(0), status: 'in_progress', total: 0,
    }),
    job({
      plate: 'TB-482-KA', make: 'Toyota', model: 'Prius', year: '2012',
      ownerName: 'Ana Lomidze', ownerPhone: '599 12 34 56',
      vin: 'JTDKN3DU5C5412873', parts: [part('Oil filter', 25), part('Air filter', 30)], timeDone: '12:00',
      problems: 'Scheduled service',
      workDone: 'Oil and filter change, air filter, checked brakes',
      mechanicId: 'm1', dateIn: daysAgo(64), dateDone: daysAgo(64), status: 'done', total: 180,
      payments: [pay(180, 'transfer', daysAgo(64))],
    }),
    job({
      plate: 'KK-205-LL', make: 'Honda', model: 'Fit', year: '2008',
      ownerName: 'Tamar Gogoladze', ownerPhone: '568 33 44 55',
      vin: 'JHMGD38438S012345', checklist: ['tires', 'dent'], parts: [part('Stabilizer links ×2', 70), part('Rear shock absorbers ×2', 180)], timeIn: '14:30', timeDone: '18:10',
      problems: 'Suspension knocking on bumpy roads',
      workDone: 'Replaced front stabilizer links and rear shock absorbers',
      mechanicId: 'm3', dateIn: daysAgo(9), dateDone: daysAgo(7), status: 'done', total: 390,
      payments: [pay(390, 'cash', daysAgo(7))],
    }),
    job({
      plate: 'AA-001-GE', make: 'Mercedes-Benz', model: 'E 350', year: '2014',
      ownerName: 'Davit Chkheidze', ownerPhone: '555 98 76 54',
      vin: 'WDDHF8JB5EA912345', timeDone: '15:00',
      problems: 'AC blowing warm air',
      workDone: 'Refilled AC gas, replaced cabin filter',
      mechanicId: 'm2', dateIn: daysAgo(120), dateDone: daysAgo(119), status: 'done', total: 150,
      payments: [pay(150, 'card', daysAgo(119))],
    }),
  ]

  // Earlier repairs of the same cars at other shops (shows the shared VIN history).
  jobs.push(
    job({
      shopId: 's2', plate: 'AA-001-GE', vin: 'WDDHF8JB5EA912345', make: 'Mercedes-Benz', model: 'E 350', year: '2014',
      ownerName: 'Davit Chkheidze', ownerPhone: '555 98 76 54',
      checklist: ['dent', 'scratch', 'lights'],
      problems: 'Front bumper damaged after accident, right headlight broken',
      workDone: 'Repaired and painted front bumper, replaced right headlight',
      parts: [part('Headlight (right)', 420)],
      mechanicId: 'm5', dateIn: daysAgo(310), dateDone: daysAgo(305), timeIn: '11:00', timeDone: '18:00', status: 'done', total: 1100,
      payments: [pay(1100, 'transfer', daysAgo(305))],
    }),
    job({
      shopId: 's2', plate: 'TB-482-KA', vin: 'JTDKN3DU5C5412873', make: 'Toyota', model: 'Prius', year: '2012',
      ownerName: 'Ana Lomidze', ownerPhone: '599 12 34 56',
      checklist: ['checkEngine'],
      problems: 'Inverter coolant pump noisy, check engine light',
      workDone: 'Replaced inverter coolant pump',
      parts: [part('Inverter water pump', 210)],
      mechanicId: 'm4', dateIn: daysAgo(190), dateDone: daysAgo(189), timeIn: '10:30', timeDone: '15:30', status: 'done', total: 320,
      payments: [pay(320, 'cash', daysAgo(189))],
    }),
    job({
      shopId: 's3', plate: 'GG-777-TT', vin: 'JF2SH63649H700123', make: 'Subaru', model: 'Forester', year: '2010',
      ownerName: 'Mariam Abashidze', ownerPhone: '577 45 67 89',
      checklist: ['electrical', 'glass'],
      problems: 'Windshield cracked, power window not working',
      workDone: 'Replaced windshield, fixed driver window motor',
      parts: [part('Windshield', 380), part('Window motor', 95)],
      mechanicId: 'm6', dateIn: daysAgo(240), dateDone: daysAgo(238), timeIn: '09:00', timeDone: '13:00', status: 'done', total: 610,
      payments: [pay(610, 'cash', daysAgo(238))],
    }),
    job({
      shopId: 's2', plate: 'BT-100-BT', vin: '5YJ3E1EA7KF317000', make: 'Tesla', model: 'Model 3', year: '2019',
      ownerName: 'Nino Bolkvadze', ownerPhone: '595 10 20 30',
      checklist: ['camera'],
      problems: 'Rear camera not showing image',
      workDone: '', mechanicId: 'm4', dateIn: daysAgo(1), timeIn: '12:40', status: 'in_progress', total: 250,
    }),
  )

  // Work shifts for the last ~2 months (Mon–Sat, with some days off).
  const shifts = []
  let seed = 7
  const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280 }
  for (let n = 60; n >= 1; n--) {
    const d = new Date(); d.setDate(d.getDate() - n)
    if (d.getDay() === 0) continue
    for (const m of mechanics) {
      if (rnd() < 0.15) continue
      const startH = 8 + Math.floor(rnd() * 3)
      const startM = rnd() < 0.5 ? '00' : '30'
      const endH = startH + 7 + Math.floor(rnd() * 3)
      shifts.push({
        id: uid(), shopId: m.shopId, mechanicId: m.id, date: ymd(d),
        start: `${String(startH).padStart(2, '0')}:${startM}`, end: `${endH}:${startM}`,
      })
    }
  }

  const exp = (mechanicId, n, category, description, amount) =>
    ({ id: uid(), shopId: mechanics.find((m) => m.id === mechanicId).shopId, mechanicId, date: daysAgo(n), category, description, amount })
  const expenses = [
    exp('m1', 1, 'parts', 'Oil pan gasket, wheel bearing', 245),
    exp('m2', 1, 'parts', 'Hybrid battery cells', 360),
    exp('m2', 2, 'taxi', 'Taxi to parts market (Eliava)', 12),
    exp('m3', 4, 'parts', 'Brake pads and discs', 230),
    exp('m3', 4, 'taxi', 'Taxi to Eliava market', 10),
    exp('m1', 6, 'phone', 'Phone balance', 20),
    exp('m3', 7, 'parts', 'Stabilizer links, shock absorbers', 250),
    exp('m2', 9, 'tools', 'OBD diagnostic cable', 45),
    exp('m1', 12, 'food', 'Lunch', 15),
    exp('m2', 14, 'phone', 'Phone balance', 15),
    exp('m4', 2, 'parts', 'Rear camera module', 140),
    exp('m5', 5, 'tools', 'Paint gun', 90),
  ]
  return { shops, users, mechanics, jobs, shifts, expenses }
}

// Data saved before accounts existed kept the manager's name, email and password on the shop
// itself. That person becomes the shop's owner account, so their login keeps working.
function ownersFromOldShops(shops) {
  return shops.filter((s) => s.email).map((s) => ({
    id: `u-${s.id}`, shopId: s.id, role: 'owner', status: 'active',
    name: s.managerName || '', email: s.email, password: s.password, createdAt: s.createdAt || today(),
  }))
}
function shopWithoutLogin(s) {
  const shop = { kind: 'shop', ...s }
  delete shop.managerName
  delete shop.email
  delete shop.password
  return shop
}

// Makes sure older or partial records have every field the app expects.
function normalize(d) {
  const oldShops = d.shops || []
  return {
    shops: oldShops.map(shopWithoutLogin),
    users: d.users || ownersFromOldShops(oldShops),
    mechanics: d.mechanics || [],
    shifts: d.shifts || [],
    expenses: d.expenses || [],
    jobs: (d.jobs || []).map((j) => ({
      vin: '', timeIn: '', timeDone: '', checklist: [], beforePhotos: [], afterPhotos: [], parts: [], payments: [],
      ...j,
    })),
  }
}

export function load() {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return normalize(JSON.parse(raw))
  } catch {
    /* ignore broken data */
  }
  return demoData()
}

export function save(data) {
  try {
    localStorage.setItem(KEY, JSON.stringify(data))
    return true
  } catch {
    return false // storage full (too many photos)
  }
}

// Real repair shops only (an independent mechanic's workspace is stored as a shop of kind 'independent').
export const realShops = (shops) => shops.filter((s) => s.kind !== 'independent')
export const emailInUse = (users, email) => users.some((u) => u.email.toLowerCase() === email.trim().toLowerCase())

export const paidOf = (job) => job.payments.reduce((s, p) => s + Number(p.amount || 0), 0)
export const balanceOf = (job) => Math.max(0, Number(job.total || 0) - paidOf(job))

export const normPlate = (p = '') => p.toUpperCase().replace(/[^A-Z0-9]/g, '')

// Two jobs belong to the same car if the VIN matches, or (when either has no VIN) the plate matches.
export const sameCar = (a, b) => {
  if (a.vin && b.vin) return a.vin === b.vin
  return normPlate(a.plate) !== '' && normPlate(a.plate) === normPlate(b.plate)
}

// Shift length in minutes (handles shifts that pass midnight).
export const shiftMinutes = (s) => {
  if (!s.start || !s.end) return 0
  const [h1, m1] = s.start.split(':').map(Number)
  const [h2, m2] = s.end.split(':').map(Number)
  let diff = h2 * 60 + m2 - (h1 * 60 + m1)
  if (diff < 0) diff += 24 * 60
  return diff
}

export const nowTime = () => new Date().toTimeString().slice(0, 5)

export const fmtHours = (min) => `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, '0')}m`

// Shrinks a photo so it fits in browser storage (~50-100 KB each).
export function compressImage(file, maxSize = 800, quality = 0.65) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      const scale = Math.min(1, maxSize / Math.max(img.width, img.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(img.width * scale)
      canvas.height = Math.round(img.height * scale)
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
      URL.revokeObjectURL(url)
      resolve(canvas.toDataURL('image/jpeg', quality))
    }
    img.onerror = reject
    img.src = url
  })
}

// Prototype only: a simple non-reversible hash so passwords are not stored as plain text.
// A real version would use a proper auth service.
export function hashPassword(pw = '') {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57
  for (let i = 0; i < pw.length; i++) {
    const c = pw.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 2654435761)
    h2 = Math.imul(h2 ^ c, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (h2 >>> 0).toString(16) + (h1 >>> 0).toString(16)
}

export function loadSession() {
  try { return JSON.parse(localStorage.getItem(SESSION_KEY)) || null } catch { return null }
}
export function saveSession(s) {
  try {
    if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s))
    else localStorage.removeItem(SESSION_KEY)
  } catch { /* ignore */ }
}

// Small settings (language, last selected mechanic). Browser storage can be blocked
// (private mode, embedded previews), and that must never crash the app.
export const readSetting = (key, session = false) => {
  try { return (session ? sessionStorage : localStorage).getItem(key) } catch { return null }
}
export const writeSetting = (key, value, session = false) => {
  try { (session ? sessionStorage : localStorage).setItem(key, value) } catch { /* storage blocked */ }
}

export const CITIES = ['Tbilisi', 'Batumi', 'Kutaisi', 'Rustavi', 'Gori', 'Zugdidi', 'Poti', 'Telavi', 'Khashuri', 'Samtredia', 'Zestaponi', 'Marneuli', 'Akhaltsikhe', 'Ozurgeti', 'Kobuleti', 'Other']
