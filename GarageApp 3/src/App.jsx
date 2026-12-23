import { useEffect, useMemo, useState } from 'react'
import { strings } from './i18n'
import {
  load, save, demoData, uid, today, paidOf, balanceOf, normPlate, compressImage, sameCar, nowTime,
  loadSession, saveSession, readSetting, writeSetting, CITIES,
} from './store'
import { PublicShell, Landing, Login, Register } from './Auth'
import { cleanVin, isValidVin, readVinFromImage, decodeVin } from './vin'
import TimePage from './TimePage'

export const CHECKLIST = ['scratch', 'dent', 'glass', 'mirror', 'lights', 'camera', 'fuel', 'checkEngine', 'brakes', 'tires', 'missing', 'electrical']

const money = (n) => `${Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })} ₾`

// ---------- tiny hash router ----------
function useRoute() {
  const get = () => window.location.hash.replace(/^#/, '') || '/'
  const [route, setRoute] = useState(get)
  useEffect(() => {
    const on = () => { setRoute(get()); window.scrollTo(0, 0) }
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return route
}
const go = (path) => { window.location.hash = path }

export default function App() {
  const [db, setDb] = useState(load)
  const [session, setSessionState] = useState(loadSession)
  const [lang, setLang] = useState(() => readSetting('garagelog-lang') || 'ka')
  const [storageError, setStorageError] = useState(false)
  const route = useRoute()
  const t = strings[lang]

  useEffect(() => { setStorageError(!save(db)) }, [db])
  useEffect(() => {
    writeSetting('garagelog-lang', lang)
    document.documentElement.lang = lang
  }, [lang])

  const setSession = (s) => { saveSession(s); setSessionState(s) }
  const shop = session && db.shops.find((x) => x.id === session.shopId)
  // A mechanic who works in a shop (logged in with a PIN) ...
  const me = shop && session.role === 'mechanic' ? db.mechanics.find((m) => m.id === session.mechanicId) : null
  // ... or an email account: shop owner, manager or independent mechanic. Sessions saved before
  // accounts existed have no userId; they belong to the shop's owner.
  const user = shop && session.role !== 'mechanic'
    ? db.users.find((u) => u.shopId === shop.id && (session.userId ? u.id === session.userId : u.role === 'owner'))
    : null
  const [, section, param] = route.split('/')

  // ---------- logged out: public pages ----------
  // (also when the account was removed, or a manager is still waiting for approval)
  if (!shop || !(me || user?.status === 'active')) {
    const onLogin = (s) => { setSession(s); go('/') }
    let pub
    if (section === 'login') pub = <Login db={db} t={t} onLogin={onLogin} />
    else if (section === 'register') {
      pub = (
        <Register db={db} t={t} onRegister={({ shop: newShop, user: newUser, mechanic }) => {
          setDb((d) => ({
            ...d,
            shops: newShop ? [...d.shops, newShop] : d.shops,
            users: [...d.users, newUser],
            mechanics: mechanic ? [...d.mechanics, mechanic] : d.mechanics,
          }))
          // Owners and independent mechanics go straight in; a manager waits for the owner.
          if (newUser.status === 'active') {
            setSession({ shopId: newUser.shopId, role: 'user', userId: newUser.id, fresh: true })
            go(newUser.role === 'owner' ? '/mechanics' : '/')
          }
        }} />
      )
    } else pub = <Landing db={db} t={t} />
    return <PublicShell t={t} lang={lang} setLang={setLang}>{pub}</PublicShell>
  }

  // ---------- logged in: this shop's data only ----------
  const sid = shop.id
  const data = {
    mechanics: db.mechanics.filter((m) => m.shopId === sid),
    jobs: db.jobs.filter((j) => j.shopId === sid),
    shifts: db.shifts.filter((x) => x.shopId === sid),
    expenses: db.expenses.filter((x) => x.shopId === sid),
  }
  const mechName = (id) => db.mechanics.find((m) => m.id === id)?.name || '—'
  const shopName = (id) => db.shops.find((x) => x.id === id)

  // Who is using the app:
  //   owner   - everything, including approving managers and the shop profile
  //   manager - the daily work of the shop (jobs, payments, hours, mechanics)
  //   solo    - an independent mechanic: a workspace of their own, no team
  //   me      - a shop mechanic with a PIN: their own jobs and hours
  const isOwner = user?.role === 'owner'
  const solo = shop.kind === 'independent'
  const soloMech = solo ? data.mechanics[0] || null : null // the independent mechanic's own record
  const team = db.users.filter((u) => u.shopId === sid)
  const pendingManagers = team.filter((u) => u.role === 'manager' && u.status === 'pending').length

  const upsertJob = (job) => setDb((d) => {
    const j = { ...job, shopId: job.shopId || sid }
    const exists = d.jobs.some((x) => x.id === j.id)
    return { ...d, jobs: exists ? d.jobs.map((x) => (x.id === j.id ? j : x)) : [j, ...d.jobs] }
  })
  const deleteJob = (id) => setDb((d) => ({ ...d, jobs: d.jobs.filter((j) => j.id !== id) }))
  const addMechanic = (m) => setDb((d) => ({ ...d, mechanics: [...d.mechanics, { ...m, shopId: sid }] }))
  const updateShop = (patch) => setDb((d) => ({ ...d, shops: d.shops.map((x) => (x.id === sid ? { ...x, ...patch } : x)) }))
  // Accounts of this shop only. Approving and removing managers is offered to the owner alone.
  const patchUser = (id, patch) => setDb((d) => ({
    ...d, users: d.users.map((u) => (u.id === id && u.shopId === sid ? { ...u, ...patch } : u)),
  }))
  const removeManager = (id) => setDb((d) => ({
    ...d, users: d.users.filter((u) => !(u.id === id && u.shopId === sid && u.role === 'manager')),
  }))
  // An independent mechanic's name is also the name on their own mechanic record.
  const renameSelf = (name) => {
    patchUser(user.id, { name })
    if (soloMech) setDb((d) => ({ ...d, mechanics: d.mechanics.map((m) => (m.id === soloMech.id ? { ...m, name } : m)) }))
  }
  const upsertIn = (key) => (item) => setDb((d) => {
    const it = { ...item, shopId: sid }
    const exists = d[key].some((x) => x.id === it.id)
    return { ...d, [key]: exists ? d[key].map((x) => (x.id === it.id ? it : x)) : [...d[key], it] }
  })
  const removeIn = (key) => (id) => setDb((d) => ({ ...d, [key]: d[key].filter((x) => x.id !== id) }))

  // The manager can change every job. A mechanic can change only their own jobs:
  // a colleague's job opens as a repair record, without prices, payments, edit or delete.
  const canEdit = (job) => !me || job.mechanicId === me.id

  const ctx = {
    data, t, lang, me, shop, mechName, shopName, allJobs: db.jobs, upsertJob, deleteJob, addMechanic, updateShop, canEdit,
    user, isOwner, solo, soloMech, team, pendingManagers, patchUser, removeManager, renameSelf,
    upsertShift: upsertIn('shifts'), removeShift: removeIn('shifts'),
    upsertExpense: upsertIn('expenses'), removeExpense: removeIn('expenses'),
  }

  // The key gives every job its own fresh form. Without it React reused the form when going
  // from "Edit" straight to "New job", and saving then overwrote the job that had been open.
  const editJob = section === 'edit' ? data.jobs.find((j) => j.id === param) : null
  let page
  if (section === 'jobs') page = <JobList {...ctx} />
  else if (section === 'new') page = <JobForm key="new" {...ctx} />
  else if (section === 'edit' && editJob && !canEdit(editJob)) page = <JobDetail {...ctx} jobId={param} />
  else if (section === 'edit') page = <JobForm key={`edit-${param}`} {...ctx} jobId={param} />
  else if (section === 'job') page = <JobDetail {...ctx} jobId={param} />
  else if (section === 'car') page = <CarHistory {...ctx} plate={decodeURIComponent(param || '')} />
  else if (section === 'mechanics' && solo) page = <ShopProfile {...ctx} />
  else if (section === 'mechanics' && !me) page = <Mechanics {...ctx} />
  // an independent mechanic sees their own hours directly, like a shop mechanic does
  else if (section === 'time') page = <TimePage {...ctx} me={me || soloMech} />
  else page = me ? <MechanicHome {...ctx} /> : <Dashboard {...ctx} />

  const nav = me
    ? [['/', t.myJobs, '☰'], ['/new', t.newJob, '＋'], ['/time', t.workTimeShort, '⏱']]
    : [['/', t.dashboard, '▦'], ['/jobs', t.jobs, '☰'], ['/new', t.newJob, '＋'], ['/time', t.workTimeShort, '⏱'],
      solo ? ['/mechanics', t.profile, '👤'] : ['/mechanics', t.mechanics, '🔧']]
  const active = (p) => (p === '/' ? route === '/' : route.startsWith(p))

  return (
    <div className="app">
      <header className="topbar">
        <a className="brand" href="#/">
          <span className="logo">G</span>
          <span>
            <strong>GarageLog</strong>
            <small>{shop.name}</small>
          </span>
        </a>
        <nav className="topnav">
          {nav.map(([p, label]) => (
            <a key={p} href={`#${p}`} className={active(p) ? 'active' : ''}>{label}</a>
          ))}
        </nav>
        <div className="user">
          <span className="user-name">{me ? `🔧 ${me.name}` : `${solo ? '🔧' : '👔'} ${user.name}`}</span>
          <button className="logout" onClick={() => { setSession(null); go('/') }} title={t.logout}>⎋ <span className="hide-sm">{t.logout}</span></button>
        </div>
        <div className="lang">
          <button className={lang === 'ka' ? 'on' : ''} onClick={() => setLang('ka')}>ქარ</button>
          <button className={lang === 'en' ? 'on' : ''} onClick={() => setLang('en')}>EN</button>
        </div>
      </header>

      {storageError && (
        <div className="banner">Storage is full: delete some photos or old jobs.</div>
      )}
      {session.fresh && !me && (
        <div className="welcome">
          👋 {t.welcome}, {user.name}! {isOwner && t.setupHint}
          <button className="link" onClick={() => setSession({ ...session, fresh: false })}>✕</button>
        </div>
      )}

      <main className="content">{page}</main>

      {/* Resetting replaces the data of every shop, so mechanics who log in with a PIN do not get the link. */}
      {!me && (
        <footer className="footer">
          <ResetDemo t={t} onReset={() => { setDb(demoData()); setSession(null); go('/') }} />
        </footer>
      )}

      <nav className="bottomnav">
        {nav.map(([p, label, icon]) => (
          <a key={p} href={`#${p}`} className={active(p) ? 'active' : ''}>
            <span>{icon}</span>{label}
          </a>
        ))}
      </nav>
    </div>
  )
}

// In-page confirmation (browser confirm() popups are blocked in some previews).
function ResetDemo({ t, onReset }) {
  const [ask, setAsk] = useState(false)
  if (!ask) return <button className="link" onClick={() => setAsk(true)}>{t.resetDemo}</button>
  return (
    <span className="confirm-inline">
      {t.confirmReset}{' '}
      <button className="btn small red-btn" onClick={() => { setAsk(false); onReset() }}>✓</button>{' '}
      <button className="btn small ghost" onClick={() => setAsk(false)}>{t.cancel}</button>
    </span>
  )
}

// Home page for a logged-in mechanic: clock in/out and their own jobs.
function MechanicHome(props) {
  const { data, t, me, upsertShift } = props
  const todayStr = today()
  const open = data.shifts.find((x) => x.mechanicId === me.id && x.date === todayStr && !x.end)
  return (
    <>
      <section className="card clock">
        <div><strong>{t.welcome}, {me.name.split(' ')[0]}!</strong></div>
        {open ? (
          <>
            <div><span className="pulse" /> {t.workingSince} <strong>{open.start}</strong></div>
            <button className="btn big red-btn" onClick={() => upsertShift({ ...open, end: nowTime() })}>■ {t.clockOut}</button>
          </>
        ) : (
          <button className="btn big green-btn"
            onClick={() => upsertShift({ id: uid(), mechanicId: me.id, date: todayStr, start: nowTime(), end: '' })}>
            ▶ {t.clockIn}
          </button>
        )}
      </section>
      <CarFinder t={t} />
      <JobList {...props} />
    </>
  )
}

// ---------- shared bits ----------
function PayBadge({ job, t }) {
  const paid = paidOf(job)
  const total = Number(job.total || 0)
  if (total > 0 && paid >= total) return <span className="badge green">{t.fullyPaid}</span>
  if (paid > 0) return <span className="badge amber">{t.partial}</span>
  if (total > 0) return <span className="badge red">{t.notPaid}</span>
  return null
}

function StatusBadge({ job, t }) {
  return job.status === 'done'
    ? <span className="badge gray">{t.done}</span>
    : <span className="badge blue">{t.inProgress}</span>
}

function CarThumb({ job, size = 56 }) {
  const src = job.photo || job.beforePhotos?.[0]?.src
  return src
    ? <img className="thumb" src={src} alt="" style={{ width: size, height: size }} />
    : <div className="thumb placeholder" style={{ width: size, height: size }}>🚗</div>
}

function IssueChips({ job, t }) {
  if (!job.checklist?.length) return null
  return (
    <div className="badges">
      {job.checklist.map((k) => <span key={k} className="badge issue">⚠ {t.checklist[k]}</span>)}
    </div>
  )
}

// Click a photo to see it full screen.
function Lightbox({ src, onClose }) {
  if (!src) return null
  return (
    <div className="lightbox" onClick={onClose}>
      <img src={src} alt="" />
    </div>
  )
}

function Gallery({ photos, label, tone }) {
  const [open, setOpen] = useState(null)
  if (!photos?.length) return null
  return (
    <div className="gallery-block">
      <div className={`gallery-label ${tone}`}>{label}</div>
      <div className="gallery">
        {photos.map((p) => <img key={p.id} src={p.src} alt="" onClick={() => setOpen(p.src)} />)}
      </div>
      <Lightbox src={open} onClose={() => setOpen(null)} />
    </div>
  )
}

function JobRow({ job, t, mechName }) {
  return (
    <a className="jobrow" href={`#/job/${job.id}`}>
      <CarThumb job={job} />
      <div className="jobrow-main">
        <div className="jobrow-top">
          <span className="plate">{job.plate}</span>
          <span className="muted">{job.make} {job.model}</span>
        </div>
        <div className="muted small ellipsis">{job.problems || '—'}</div>
        <div className="badges">
          <StatusBadge job={job} t={t} />
          <PayBadge job={job} t={t} />
          {job.checklist?.length > 0 && <span className="badge issue">⚠ {job.checklist.length}</span>}
          <span className="muted small">🔧 {mechName(job.mechanicId)} · {job.dateIn}</span>
        </div>
      </div>
      <div className="jobrow-money">
        <strong>{money(job.total)}</strong>
        {balanceOf(job) > 0 && <span className="red small">−{money(balanceOf(job))}</span>}
      </div>
    </a>
  )
}

// ---------- Car finder (VIN or plate) ----------
function CarFinder({ t }) {
  const [q, setQ] = useState('')
  const [scanning, setScanning] = useState(false)
  const [msg, setMsg] = useState('')
  const submit = (e) => {
    e.preventDefault()
    if (q.trim()) go(`/car/${encodeURIComponent(q.trim())}`)
  }
  const onScan = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setScanning(true); setMsg('')
    try {
      const r = await readVinFromImage(file)
      if (r) { setQ(r.vin); if (r.exact) go(`/car/${r.vin}`); else setMsg(t.vinCheck) } else setMsg(t.vinNotFound)
    } catch { setMsg(t.vinNotFound) }
    setScanning(false)
  }
  return (
    <form className="card finder" onSubmit={submit}>
      <h2>🔎 {t.findCar}</h2>
      <div className="finder-row">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t.findPlaceholder} className="mono" />
        <label className={`btn ghost ${scanning ? 'busy' : ''}`} title={t.scanVin}>
          {scanning ? '⏳' : '📷'} <span className="hide-sm">{scanning ? t.scanning : 'VIN'}</span>
          <input type="file" accept="image/*" capture="environment" hidden onChange={onScan} disabled={scanning} />
        </label>
        <button className="btn">{t.find}</button>
      </div>
      {msg && <p className="muted small">{msg}</p>}
    </form>
  )
}

// ---------- Dashboard ----------
function Dashboard({ data, t, mechName, isOwner, pendingManagers }) {
  const month = today().slice(0, 7)
  const stats = useMemo(() => {
    const payments = data.jobs.flatMap((j) => j.payments)
    const monthPayments = payments.filter((p) => p.date?.startsWith(month))
    const byMethod = { cash: 0, card: 0, transfer: 0 }
    monthPayments.forEach((p) => { byMethod[p.method] = (byMethod[p.method] || 0) + Number(p.amount) })
    return {
      active: data.jobs.filter((j) => j.status !== 'done').length,
      jobsMonth: data.jobs.filter((j) => j.dateIn?.startsWith(month)).length,
      revenue: monthPayments.reduce((s, p) => s + Number(p.amount), 0),
      outstanding: data.jobs.reduce((s, j) => s + balanceOf(j), 0),
      spent: data.expenses.filter((x) => x.date?.startsWith(month)).reduce((s, x) => s + Number(x.amount), 0),
      byMethod,
    }
  }, [data, month])
  const maxMethod = Math.max(1, ...Object.values(stats.byMethod))
  const recent = [...data.jobs].sort((a, b) => b.dateIn.localeCompare(a.dateIn)).slice(0, 5)

  return (
    <>
      {isOwner && pendingManagers > 0 && (
        <a className="notice" href="#/mechanics">🔔 {t.managerRequestsWaiting}: {pendingManagers} →</a>
      )}
      <CarFinder t={t} />
      <div className="stats">
        <Stat label={t.activeJobs} value={stats.active} onClick={() => go('/jobs')} />
        <Stat label={t.jobsMonth} value={stats.jobsMonth} />
        <Stat label={t.revenueMonth} value={money(stats.revenue)} accent="green" />
        <Stat label={t.outstanding} value={money(stats.outstanding)} accent="red" />
      </div>

      <div className="grid2">
        <section className="card">
          <div className="card-head">
            <h2>{t.recentJobs}</h2>
            <a href="#/new" className="btn small">＋ {t.newJob}</a>
          </div>
          {recent.map((j) => <JobRow key={j.id} job={j} t={t} mechName={mechName} />)}
        </section>
        <div>
          <section className="card">
            <h2>{t.byMethod}</h2>
            {['cash', 'card', 'transfer'].map((m) => (
              <div key={m} className="bar">
                <div className="bar-label"><span>{t[m]}</span><strong>{money(stats.byMethod[m])}</strong></div>
                <div className="bar-track">
                  <div className={`bar-fill m-${m}`} style={{ width: `${(stats.byMethod[m] / maxMethod) * 100}%` }} />
                </div>
              </div>
            ))}
          </section>
          <section className="card clickable" onClick={() => go('/time')}>
            <span className="muted small">{t.spentMonth}</span>
            <div className="big-num">{money(stats.spent)}</div>
            <span className="link small">{t.workTime} →</span>
          </section>
        </div>
      </div>
    </>
  )
}

function Stat({ label, value, accent, onClick }) {
  return (
    <div className={`stat ${onClick ? 'clickable' : ''}`} onClick={onClick}>
      <span className="muted small">{label}</span>
      <strong className={accent}>{value}</strong>
    </div>
  )
}

// ---------- Job list ----------
function JobList({ data, t, mechName, me, solo }) {
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState('all')
  const [mechSel, setMech] = useState('')
  const mech = me ? me.id : mechSel

  const list = data.jobs
    .filter((j) => {
      const s = q.trim().toLowerCase()
      if (!s) return true
      const n = normPlate(s)
      return (n && (normPlate(j.plate).includes(n) || (j.vin || '').includes(n)))
        || j.ownerName?.toLowerCase().includes(s)
        || (s.replace(/\s/g, '') && j.ownerPhone?.replace(/\s/g, '').includes(s.replace(/\s/g, '')))
        || `${j.make} ${j.model}`.toLowerCase().includes(s)
    })
    .filter((j) => (filter === 'all' ? true
      : filter === 'unpaid' ? balanceOf(j) > 0
        : j.status === filter))
    .filter((j) => (mech ? j.mechanicId === mech : true))
    .sort((a, b) => b.dateIn.localeCompare(a.dateIn))

  return (
    <section className="card">
      <div className="card-head">
        <h2>{me ? t.myJobs : t.jobs} <span className="muted">({list.length})</span></h2>
        <a href="#/new" className="btn small">＋ {t.newJob}</a>
      </div>
      <input className="search" placeholder={`🔍 ${t.search}`} value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="filters">
        {[['all', t.all], ['in_progress', t.inProgress], ['done', t.done], ['unpaid', t.unpaid]].map(([k, l]) => (
          <button key={k} className={`chip ${filter === k ? 'on' : ''}`} onClick={() => setFilter(k)}>{l}</button>
        ))}
        {!me && !solo && (
          <select value={mech} onChange={(e) => setMech(e.target.value)}>
            <option value="">🔧 {t.mechanics}: {t.all}</option>
            {data.mechanics.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        )}
      </div>
      {list.length === 0 && <p className="empty">{t.noJobs}</p>}
      {list.map((j) => <JobRow key={j.id} job={j} t={t} mechName={mechName} />)}
    </section>
  )
}

// ---------- Photo picker (multiple) ----------
function PhotoPicker({ photos, onChange, t, label, tone }) {
  const [open, setOpen] = useState(null)
  const add = async (e) => {
    const files = [...(e.target.files || [])]
    e.target.value = ''
    const added = []
    for (const f of files) added.push({ id: uid(), src: await compressImage(f, 700, 0.6) })
    onChange([...photos, ...added])
  }
  return (
    <div className="gallery-block">
      <div className={`gallery-label ${tone}`}>{label}</div>
      <div className="gallery">
        {photos.map((p) => (
          <div key={p.id} className="gallery-item">
            <img src={p.src} alt="" onClick={() => setOpen(p.src)} />
            <button type="button" onClick={() => onChange(photos.filter((x) => x.id !== p.id))}>✕</button>
          </div>
        ))}
        <label className="gallery-add">
          📷<span>{t.addPhoto}</span>
          <input type="file" accept="image/*" capture="environment" multiple hidden onChange={add} />
        </label>
      </div>
      <Lightbox src={open} onClose={() => setOpen(null)} />
    </div>
  )
}

// ---------- Job form (new + edit) ----------
function JobForm({ data, t, upsertJob, jobId, me, shop, allJobs, solo, soloMech }) {
  const existing = data.jobs.find((j) => j.id === jobId)
  const [job, setJob] = useState(() => existing || {
    id: uid(), photo: '', vin: '', plate: '', make: '', model: '', year: '',
    ownerName: '', ownerPhone: '', problems: '', workDone: '',
    // a new job belongs to the person adding it when that person is a mechanic
    mechanicId: me?.id || soloMech?.id || '', dateIn: today(), timeIn: nowTime(), dateDone: '', timeDone: '', status: 'in_progress',
    total: '', checklist: [], beforePhotos: [], afterPhotos: [], parts: [], payments: [],
  })
  const [error, setError] = useState('')
  const [vinMsg, setVinMsg] = useState('')
  const [vinBusy, setVinBusy] = useState('')
  const [newPay, setNewPay] = useState({ amount: '', method: 'cash', date: today() })
  const [newPart, setNewPart] = useState({ name: '', cost: '' })

  const set = (k) => (e) => setJob({ ...job, [k]: e.target.value })
  const patch = (o) => setJob((j) => ({ ...j, ...o }))

  // Recognise a returning car (same VIN or plate) and offer to pre-fill its details.
  const previous = !existing && (isValidVin(job.vin) || normPlate(job.plate).length >= 5)
    ? data.jobs.find((j) => (isValidVin(job.vin) && j.vin === job.vin)
      || (normPlate(job.plate).length >= 5 && normPlate(j.plate) === normPlate(job.plate)))
    : null
  // Same VIN repaired at other shops on the platform: offer the car details (not the owner).
  const otherShop = !existing && !previous && isValidVin(job.vin)
    ? allJobs.find((j) => j.vin === job.vin && j.shopId !== shop.id)
    : null
  const fillFromPrevious = () => patch({
    plate: job.plate || previous.plate, vin: job.vin || previous.vin,
    make: previous.make, model: previous.model, year: previous.year,
    ownerName: previous.ownerName, ownerPhone: previous.ownerPhone,
    photo: job.photo || previous.photo,
  })

  const lookup = async (vin) => {
    if (!isValidVin(vin)) { setVinMsg(t.vinInvalid); return }
    setVinBusy('lookup'); setVinMsg('')
    try {
      const info = await decodeVin(vin)
      if (info) {
        setJob((j) => ({ ...j, make: j.make || info.make, model: j.model || info.model, year: j.year || info.year }))
        setVinMsg(`✓ ${t.found}: ${info.make} ${info.model} ${info.year}${info.extra ? ` · ${info.extra}` : ''}`)
      } else setVinMsg(t.lookupFailed)
    } catch { setVinMsg(t.lookupFailed) }
    setVinBusy('')
  }

  const onVinPhoto = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setVinBusy('scan'); setVinMsg('')
    try {
      const r = await readVinFromImage(file)
      if (!r) { setVinMsg(t.vinNotFound); setVinBusy(''); return }
      patch({ vin: r.vin })
      if (r.exact) { setVinMsg(`✓ ${t.vinRead}`); setVinBusy(''); await lookup(r.vin); return }
      setVinMsg(t.vinCheck)
    } catch { setVinMsg(t.vinNotFound) }
    setVinBusy('')
  }

  const onPhoto = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    patch({ photo: await compressImage(file) })
  }

  const toggleIssue = (k) => patch({
    checklist: job.checklist.includes(k) ? job.checklist.filter((x) => x !== k) : [...job.checklist, k],
  })

  const addPart = () => {
    if (!newPart.name.trim()) return
    patch({ parts: [...job.parts, { id: uid(), name: newPart.name.trim(), cost: Number(newPart.cost || 0) }] })
    setNewPart({ name: '', cost: '' })
  }

  const addPay = () => {
    if (!Number(newPay.amount)) return
    patch({ payments: [...job.payments, { ...newPay, id: uid(), amount: Number(newPay.amount) }] })
    setNewPay({ amount: '', method: 'cash', date: today() })
  }

  const submit = (e) => {
    e.preventDefault()
    if (!job.plate.trim() && !job.vin.trim()) { setError(t.required); return }
    const pendingPay = Number(newPay.amount) ? [{ ...newPay, id: uid(), amount: Number(newPay.amount) }] : []
    const pendingPart = newPart.name.trim() ? [{ id: uid(), name: newPart.name.trim(), cost: Number(newPart.cost || 0) }] : []
    const isDone = job.status === 'done'
    const final = {
      ...job,
      plate: job.plate.trim().toUpperCase(),
      vin: cleanVin(job.vin),
      total: Number(job.total || 0),
      parts: [...job.parts, ...pendingPart],
      payments: [...job.payments, ...pendingPay],
      dateDone: isDone && !job.dateDone ? today() : job.dateDone,
      timeDone: isDone && !job.timeDone ? nowTime() : job.timeDone,
    }
    upsertJob(final)
    go(`/job/${final.id}`)
  }

  const paid = paidOf(job)
  const partsTotal = job.parts.reduce((s, p) => s + Number(p.cost || 0), 0)

  return (
    <form className="card form" onSubmit={submit}>
      <h2>{existing ? `${t.edit}: ${existing.plate}` : t.newJob}</h2>

      <label className="photo-drop">
        {job.photo
          ? <img src={job.photo} alt="" />
          : <span>📷<br />{t.carPhoto}: {t.takePhoto}</span>}
        <input type="file" accept="image/*" capture="environment" onChange={onPhoto} hidden />
      </label>
      {job.photo && (
        <button type="button" className="link small" onClick={() => patch({ photo: '' })}>{t.remove}</button>
      )}

      <fieldset>
        <legend>{t.vehicle}</legend>
        <Field label={t.vin}>
          <div className="vin-row">
            <input value={job.vin} onChange={(e) => patch({ vin: cleanVin(e.target.value).slice(0, 17) })}
              placeholder="JTDKN3DU5C5412873" className="mono" />
            <label className={`btn ghost small ${vinBusy ? 'busy' : ''}`}>
              {vinBusy === 'scan' ? `⏳ ${t.scanning}` : `📷 ${t.scanVin}`}
              <input type="file" accept="image/*" capture="environment" hidden onChange={onVinPhoto} disabled={!!vinBusy} />
            </label>
            <button type="button" className="btn ghost small" onClick={() => lookup(job.vin)} disabled={!!vinBusy}>
              {vinBusy === 'lookup' ? '⏳' : '🔍'} {t.decodeVin}
            </button>
          </div>
          <span className="vin-count">{job.vin.length}/17</span>
        </Field>
        {vinMsg && <div className="hint">{vinMsg}</div>}
        <div className="row">
          <Field label={`${t.plate} *`}>
            <input value={job.plate} onChange={set('plate')} placeholder="AA-123-BB" className="plate-input" />
          </Field>
          <Field label={t.year}><input value={job.year} onChange={set('year')} inputMode="numeric" /></Field>
        </div>
        {previous && (
          <div className="hint">
            ↺ {t.previousVisits}: {previous.make} {previous.model}, {previous.ownerName}{' '}
            <button type="button" className="btn small ghost" onClick={fillFromPrevious}>✓ {t.fillIn}</button>
          </div>
        )}
        {otherShop && (
          <div className="hint">
            🔎 {t.otherShopHistory}: {otherShop.make} {otherShop.model} {otherShop.year}{' '}
            <span>
              <button type="button" className="btn small ghost"
                onClick={() => patch({ make: otherShop.make, model: otherShop.model, year: otherShop.year, plate: job.plate || otherShop.plate })}>
                ✓ {t.fillIn}
              </button>{' '}
              <a className="btn small ghost" href={`#/car/${job.vin}`}>{t.carHistory}</a>
            </span>
          </div>
        )}
        <div className="row">
          <Field label={t.make}><input value={job.make} onChange={set('make')} placeholder="Toyota" /></Field>
          <Field label={t.model}><input value={job.model} onChange={set('model')} placeholder="Prius" /></Field>
        </div>
      </fieldset>

      <fieldset>
        <legend>{t.customer}</legend>
        <div className="row">
          <Field label={t.owner}><input value={job.ownerName} onChange={set('ownerName')} /></Field>
          <Field label={t.phone}><input value={job.ownerPhone} onChange={set('ownerPhone')} inputMode="tel" placeholder="5XX XX XX XX" /></Field>
        </div>
      </fieldset>

      <fieldset>
        <legend>{t.checklistTitle}</legend>
        <div className="checklist">
          {CHECKLIST.map((k) => (
            <button type="button" key={k} className={`chip ${job.checklist.includes(k) ? 'warn' : ''}`} onClick={() => toggleIssue(k)}>
              {job.checklist.includes(k) ? '⚠ ' : ''}{t.checklist[k]}
            </button>
          ))}
        </div>
        <Field label={t.problems}><textarea rows={3} value={job.problems} onChange={set('problems')} /></Field>
        <PhotoPicker t={t} label={t.beforePhotos} tone="before" photos={job.beforePhotos}
          onChange={(beforePhotos) => patch({ beforePhotos })} />
      </fieldset>

      <fieldset>
        <legend>{t.work}</legend>
        <Field label={t.workDone}><textarea rows={3} value={job.workDone} onChange={set('workDone')} /></Field>
        <div className="sublabel">{t.partsReplaced}</div>
        {job.parts.map((p) => (
          <div key={p.id} className="partline">
            <span>🔩 {p.name}</span><strong>{money(p.cost)}</strong>
            <button type="button" className="link red" onClick={() => patch({ parts: job.parts.filter((x) => x.id !== p.id) })}>✕</button>
          </div>
        ))}
        <div className="row pay-add">
          <input placeholder={t.partName} value={newPart.name} onChange={(e) => setNewPart({ ...newPart, name: e.target.value })} style={{ flex: 3 }} />
          <input type="number" min="0" placeholder={`${t.cost} ₾`} value={newPart.cost} onChange={(e) => setNewPart({ ...newPart, cost: e.target.value })} />
          <button type="button" className="btn small ghost" onClick={addPart}>＋</button>
        </div>
        <PhotoPicker t={t} label={t.afterPhotos} tone="after" photos={job.afterPhotos}
          onChange={(afterPhotos) => patch({ afterPhotos })} />
        <div className="row">
          {/* an independent mechanic is always the mechanic of their own jobs */}
          {!solo && (
            <Field label={t.mechanic}>
              <select value={job.mechanicId} onChange={set('mechanicId')}>
                <option value="">{t.selectMechanic}</option>
                {data.mechanics.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </Field>
          )}
          <Field label={t.status}>
            <select value={job.status} onChange={set('status')}>
              <option value="in_progress">{t.inProgress}</option>
              <option value="done">{t.done}</option>
            </select>
          </Field>
        </div>
        <div className="row">
          <Field label={t.dateIn}><input type="date" value={job.dateIn} onChange={set('dateIn')} /></Field>
          <Field label={t.timeIn}><input type="time" value={job.timeIn} onChange={set('timeIn')} /></Field>
        </div>
        <div className="row">
          <Field label={t.dateDone}><input type="date" value={job.dateDone} onChange={set('dateDone')} /></Field>
          <Field label={t.timeDone}><input type="time" value={job.timeDone} onChange={set('timeDone')} /></Field>
        </div>
      </fieldset>

      <fieldset>
        <legend>{t.payments}</legend>
        <Field label={`${t.total} (₾)`}>
          <input type="number" min="0" step="0.01" value={job.total} onChange={set('total')}
            placeholder={partsTotal ? `${t.partsReplaced}: ${partsTotal} ₾` : ''} />
        </Field>
        {job.payments.map((p) => (
          <div key={p.id} className="payline">
            <span>{p.date}</span><span>{t[p.method]}</span><strong>{money(p.amount)}</strong>
            <button type="button" className="link red" onClick={() => patch({ payments: job.payments.filter((x) => x.id !== p.id) })}>✕</button>
          </div>
        ))}
        <div className="row pay-add">
          <input type="number" min="0" step="0.01" placeholder={t.amount} value={newPay.amount}
            onChange={(e) => setNewPay({ ...newPay, amount: e.target.value })} />
          <select value={newPay.method} onChange={(e) => setNewPay({ ...newPay, method: e.target.value })}>
            <option value="cash">{t.cash}</option>
            <option value="card">{t.card}</option>
            <option value="transfer">{t.transfer}</option>
          </select>
          <input type="date" value={newPay.date} onChange={(e) => setNewPay({ ...newPay, date: e.target.value })} />
          <button type="button" className="btn small ghost" onClick={addPay}>＋</button>
        </div>
        <div className="totals">
          <span>{t.paid}: <strong className="green">{money(paid)}</strong></span>
          <span>{t.balance}: <strong className="red">{money(Math.max(0, Number(job.total || 0) - paid))}</strong></span>
        </div>
      </fieldset>

      {error && <p className="error">{error}</p>}
      <div className="actions">
        <button type="button" className="btn ghost" onClick={() => history.back()}>{t.cancel}</button>
        <button type="submit" className="btn">{t.save}</button>
      </div>
    </form>
  )
}

function Field({ label, children }) {
  return <label className="field"><span>{label}</span>{children}</label>
}

// ---------- Job detail ----------
function JobDetail({ data, t, mechName, upsertJob, deleteJob, jobId, allJobs, canEdit }) {
  const job = data.jobs.find((j) => j.id === jobId)
  const [askDelete, setAskDelete] = useState(false)
  const [pay, setPay] = useState({ amount: '', method: 'cash', date: today() })
  const [open, setOpen] = useState(null)
  if (!job) return <section className="card"><p className="empty">{t.noJobs}</p></section>

  // false for a mechanic looking at a colleague's job: show the repair record only
  const full = canEdit(job)
  const visits = allJobs.filter((j) => sameCar(j, job)).length
  const balance = balanceOf(job)
  const carKey = job.vin || job.plate

  const addPay = () => {
    if (!Number(pay.amount)) return
    upsertJob({ ...job, payments: [...job.payments, { ...pay, id: uid(), amount: Number(pay.amount) }] })
    setPay({ amount: '', method: 'cash', date: today() })
  }

  return (
    <section className="card detail">
      <div className="detail-hero">
        {job.photo
          ? <img src={job.photo} alt="" onClick={() => setOpen(job.photo)} />
          : <div className="placeholder big">🚗</div>}
        <div>
          <span className="plate big">{job.plate || '—'}</span>
          <h2>{job.make} {job.model} {job.year && <span className="muted">({job.year})</span>}</h2>
          {job.vin && <div className="mono small muted">VIN: {job.vin}</div>}
          <div className="badges"><StatusBadge job={job} t={t} />{full && <PayBadge job={job} t={t} />}</div>
          {visits > 1 && (
            <a className="link small" href={`#/car/${encodeURIComponent(carKey)}`}>
              ↺ {t.viewHistory} ({visits} {t.visits})
            </a>
          )}
        </div>
      </div>
      <Lightbox src={open} onClose={() => setOpen(null)} />

      <dl className="info">
        <dt>{t.owner}</dt>
        <dd>{job.ownerName || '—'} {job.ownerPhone && <a href={`tel:${job.ownerPhone.replace(/\s/g, '')}`} className="link">📞 {job.ownerPhone}</a>}</dd>
        <dt>{t.mechanic}</dt><dd>🔧 {mechName(job.mechanicId)}</dd>
        <dt>{t.dateIn}</dt><dd>{job.dateIn} {job.timeIn && <span className="muted">· {job.timeIn}</span>}</dd>
        <dt>{t.dateDone}</dt><dd>{job.dateDone || '—'} {job.timeDone && <span className="muted">· {job.timeDone}</span>}</dd>
        <dt>{t.checklistTitle}</dt><dd>{job.checklist.length ? <IssueChips job={job} t={t} /> : '—'}</dd>
        <dt>{t.problems}</dt><dd className="pre">{job.problems || '—'}</dd>
        <dt>{t.workDone}</dt><dd className="pre">{job.workDone || '—'}</dd>
        <dt>{t.partsReplaced}</dt>
        <dd>
          {job.parts.length === 0 ? '—' : job.parts.map((p) => (
            <div key={p.id} className="partline"><span>🔩 {p.name}</span>{full && <strong>{money(p.cost)}</strong>}</div>
          ))}
        </dd>
      </dl>

      {(job.beforePhotos.length > 0 || job.afterPhotos.length > 0) && (
        <div className="before-after">
          <Gallery photos={job.beforePhotos} label={t.before} tone="before" />
          <Gallery photos={job.afterPhotos} label={t.after} tone="after" />
        </div>
      )}

      {full && (<>
      <h3>{t.payments}</h3>
      {job.payments.length === 0 && <p className="muted small">{t.noPayments}</p>}
      {job.payments.map((p) => (
        <div key={p.id} className="payline">
          <span>{p.date}</span><span>{t[p.method]}</span><strong>{money(p.amount)}</strong>
        </div>
      ))}
      <div className="totals">
        <span>{t.total}: <strong>{money(job.total)}</strong></span>
        <span>{t.paid}: <strong className="green">{money(paidOf(job))}</strong></span>
        <span>{t.balance}: <strong className="red">{money(balance)}</strong></span>
      </div>
      {balance > 0 && (
        <div className="row pay-add">
          <input type="number" min="0" step="0.01" placeholder={t.amount} value={pay.amount}
            onChange={(e) => setPay({ ...pay, amount: e.target.value })} />
          <select value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value })}>
            <option value="cash">{t.cash}</option>
            <option value="card">{t.card}</option>
            <option value="transfer">{t.transfer}</option>
          </select>
          <button type="button" className="btn small" onClick={addPay}>{t.addPayment}</button>
        </div>
      )}

      <div className="actions">
        {askDelete ? (
          <span className="confirm-inline">
            {t.confirmDelete}{' '}
            <button className="btn small red-btn" onClick={() => { deleteJob(job.id); go('/jobs') }}>✓ {t.delete}</button>{' '}
            <button className="btn small ghost" onClick={() => setAskDelete(false)}>{t.cancel}</button>
          </span>
        ) : (
          <button className="btn ghost red" onClick={() => setAskDelete(true)}>{t.delete}</button>
        )}
        {job.status !== 'done' && (
          <button className="btn ghost" onClick={() => upsertJob({ ...job, status: 'done', dateDone: job.dateDone || today(), timeDone: job.timeDone || nowTime() })}>✓ {t.markDone}</button>
        )}
        <a className="btn" href={`#/edit/${job.id}`}>{t.edit}</a>
      </div>
      </>)}
    </section>
  )
}

// ---------- Car history (by VIN or plate), across all shops ----------
function CarHistory({ t, mechName, shopName, shop, allJobs, plate: query, me, canEdit }) {
  const q = cleanVin(query)
  const p = normPlate(query)
  // Exact VIN, last 6+ characters of a VIN, or plate number.
  const first = allJobs.find((j) => (j.vin && (j.vin === q || (q.length >= 6 && j.vin.endsWith(q))))
    || (p && normPlate(j.plate) === p))
  if (!first) {
    return (
      <>
        <CarFinder t={t} />
        <section className="card"><p className="empty">{t.notFound}: <span className="mono">{query}</span></p></section>
      </>
    )
  }
  const jobs = allJobs
    .filter((j) => sameCar(j, first) || (first.vin && j.vin === first.vin) || (!j.vin && normPlate(j.plate) === normPlate(first.plate)))
    .sort((a, b) => `${b.dateIn} ${b.timeIn}`.localeCompare(`${a.dateIn} ${a.timeIn}`))
  const mine = jobs.filter((j) => j.shopId === shop.id)
  const latest = jobs[0]
  const latestMine = mine[0]
  const spent = mine.reduce((s, j) => s + paidOf(j), 0)
  const shopCount = new Set(jobs.map((j) => j.shopId)).size

  return (
    <section className="card">
      <button className="link small" onClick={() => history.back()}>← {t.back}</button>
      <div className="detail-hero">
        <CarThumb job={mine.find((j) => j.photo) || latestMine || latest} size={96} />
        <div>
          <span className="plate big">{latest.plate || '—'}</span>
          <h2>{latest.make} {latest.model} {latest.year && <span className="muted">({latest.year})</span>}</h2>
          {latest.vin && <div className="mono small muted">VIN: {latest.vin}</div>}
          {latestMine && <p className="muted">{latestMine.ownerName} · {latestMine.ownerPhone}</p>}
          <p>
            {jobs.length} {t.visits} · {shopCount} {t.shopsOnPlatform}
            {mine.length > 0 && !me && <> · {t.totalSpent}: <strong>{money(spent)}</strong></>}
          </p>
        </div>
      </div>
      <h3>{t.carHistory}</h3>
      {jobs.some((j) => j.shopId !== shop.id) && <p className="muted small">🔒 {t.otherShopsNote}</p>}
      <ol className="timeline">
        {jobs.map((j) => {
          const own = j.shopId === shop.id
          const s = shopName(j.shopId)
          const body = (
            <>
              <div className="muted small">
                📅 {j.dateIn} {j.timeIn} · {own
                  ? <>🔧 {mechName(j.mechanicId)}{canEdit(j) && <> · {money(j.total)}</>}</>
                  : s?.kind === 'independent'
                    ? <>🔧 {s.name} ({t.independentShort}), {s.city}</>
                    : <>🏢 {s?.name}, {s?.city}</>}
              </div>
              <IssueChips job={j} t={t} />
              <div><span className="muted small">{t.problems}:</span> <strong>{j.problems || '—'}</strong></div>
              {j.workDone && <div className="small"><span className="muted">{t.workDone}:</span> {j.workDone}</div>}
              {j.parts.length > 0 && <div className="small muted">🔩 {j.parts.map((x) => x.name).join(', ')}</div>}
            </>
          )
          return (
            <li key={j.id} className={own ? '' : 'other-shop'}>
              {own ? <a href={`#/job/${j.id}`}>{body}</a> : <div className="tl-body">{body}</div>}
              {(j.beforePhotos.length > 0 || j.afterPhotos.length > 0) && (
                <div className="before-after compact">
                  <Gallery photos={j.beforePhotos} label={t.before} tone="before" />
                  <Gallery photos={j.afterPhotos} label={t.after} tone="after" />
                </div>
              )}
            </li>
          )
        })}
      </ol>
    </section>
  )
}

// ---------- Mechanics ----------
function Mechanics({ data, t, addMechanic, shop, updateShop, user, isOwner, team, patchUser, removeManager, renameSelf }) {
  const [name, setName] = useState('')
  const [specialty, setSpecialty] = useState('')
  const [pin, setPin] = useState('')
  const month = today().slice(0, 7)
  const rows = data.mechanics.map((m) => {
    const jobs = data.jobs.filter((j) => j.mechanicId === m.id)
    return {
      ...m,
      total: jobs.length,
      active: jobs.filter((j) => j.status !== 'done').length,
      value: jobs.reduce((s, j) => s + Number(j.total || 0), 0),
      days: new Set(data.shifts.filter((s) => s.mechanicId === m.id && s.date.startsWith(month)).map((s) => s.date)).size,
    }
  })

  return (
    <>
    <section className="card">
      <h2>{t.mechanics}</h2>
      <div className="mech-list">
        {rows.map((m) => (
          <div key={m.id} className="mech">
            <div className="avatar">{m.name.split(' ').map((w) => w[0]).join('').slice(0, 2)}</div>
            <div className="grow">
              <strong>{m.name}</strong>
              <div className="muted small">{m.specialty}</div>
              <a className="link small" href="#/time" onClick={() => writeSetting('garagelog-mech', m.id, true)}>
                ⏱ {t.daysMonth}: {m.days}
              </a>
            </div>
            <div className="mech-stats">
              <span><strong>{m.total}</strong> {t.jobs.toLowerCase()}</span>
              <span className="blue">{m.active} {t.inProgress.toLowerCase()}</span>
              <span className="muted small">{t.revenue}: {money(m.value)}</span>
            </div>
          </div>
        ))}
      </div>
      <form
        className="row pay-add"
        onSubmit={(e) => {
          e.preventDefault()
          if (!name.trim() || pin.length !== 4) return
          addMechanic({ id: uid(), name: name.trim(), specialty: specialty.trim(), pin })
          setName(''); setSpecialty(''); setPin('')
        }}
      >
        <input placeholder={`${t.name} *`} value={name} onChange={(e) => setName(e.target.value)} />
        <input placeholder={t.specialty} value={specialty} onChange={(e) => setSpecialty(e.target.value)} />
        <input placeholder={`${t.pin} (${t.pinHint}) *`} value={pin} inputMode="numeric" maxLength={4}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} style={{ maxWidth: 160 }} />
        <button className="btn small">＋ {t.addMechanic}</button>
      </form>
      <p className="muted small">{t.mechanicsWithPin}</p>
    </section>
    <Managers t={t} team={team} isOwner={isOwner} patchUser={patchUser} removeManager={removeManager} />
    {/* the shop's own details are the owner's to change */}
    {isOwner && <ShopProfile t={t} shop={shop} user={user} updateShop={updateShop} renameSelf={renameSelf} />}
    </>
  )
}

// The shop's email accounts: its owner and its managers. A manager signs up, picks the shop,
// and can log in only after the owner approves the request here.
function Managers({ t, team, isOwner, patchUser, removeManager }) {
  const [ask, setAsk] = useState('') // id of the manager whose removal is being confirmed
  const owner = team.find((u) => u.role === 'owner')
  const managers = team.filter((u) => u.role === 'manager')
  const initials = (name) => name.split(' ').map((w) => w[0]).join('').slice(0, 2)
  return (
    <section className="card">
      <h2>👔 {t.managers}</h2>
      <div className="mech-list">
        {owner && (
          <div className="member">
            <div className="avatar">{initials(owner.name)}</div>
            <div className="grow"><strong>{owner.name}</strong><div className="muted small">{owner.email}</div></div>
            <span className="badge blue">{t.roleOwner}</span>
          </div>
        )}
        {managers.map((u) => (
          <div key={u.id} className="member">
            <div className="avatar">{initials(u.name)}</div>
            <div className="grow"><strong>{u.name}</strong><div className="muted small">{u.email}</div></div>
            {u.status === 'pending'
              ? <span className="badge amber">{t.pendingBadge}</span>
              : <span className="badge green">{t.managerRole}</span>}
            {isOwner && u.status === 'pending' && (
              <button className="btn small" onClick={() => patchUser(u.id, { status: 'active' })}>✓ {t.approve}</button>
            )}
            {isOwner && (ask === u.id ? (
              <span className="confirm-inline">
                <button className="btn small red-btn" onClick={() => { setAsk(''); removeManager(u.id) }}>✓</button>
                <button className="btn small ghost" onClick={() => setAsk('')}>{t.cancel}</button>
              </span>
            ) : (
              <button className="btn small ghost red" onClick={() => setAsk(u.id)}>{u.status === 'pending' ? t.decline : t.remove}</button>
            ))}
          </div>
        ))}
      </div>
      {managers.length === 0 && <p className="muted small">{t.noManagers}</p>}
      <p className="muted small">{t.managersHint}</p>
    </section>
  )
}

// Details of the shop, or of an independent mechanic's own workspace, plus the person's own name.
function ShopProfile({ t, shop, user, solo, updateShop, renameSelf }) {
  const [f, setF] = useState({ name: shop.name, city: shop.city, address: shop.address || '', phone: shop.phone || '', userName: user.name })
  const [saved, setSaved] = useState(false)
  const set = (k) => (e) => { setF({ ...f, [k]: e.target.value }); setSaved(false) }
  const submit = (e) => {
    e.preventDefault()
    const userName = f.userName.trim() || user.name
    // An independent mechanic who gave no garage name is listed under their own name,
    // so when they change their name the listing follows.
    const followsPerson = solo && shop.name === user.name && f.name.trim() === shop.name
    const name = followsPerson ? userName : f.name.trim() || shop.name
    updateShop({ name, city: f.city, address: f.address.trim(), phone: f.phone.trim() })
    renameSelf(userName)
    setF({ ...f, name, userName })
    setSaved(true)
  }
  return (
    <form className="card" onSubmit={submit}>
      <h2>{solo ? `👤 ${t.myProfile}` : `🏢 ${t.shopProfile}`}</h2>
      <div className="row">
        <Field label={solo ? t.garageName : t.shopName}><input value={f.name} onChange={set('name')} /></Field>
        <Field label={t.city}>
          <select value={f.city} onChange={set('city')}>{CITIES.map((c) => <option key={c}>{c}</option>)}</select>
        </Field>
      </div>
      <div className="row">
        <Field label={t.address}><input value={f.address} onChange={set('address')} /></Field>
        <Field label={solo ? t.phone : t.shopPhone}><input value={f.phone} onChange={set('phone')} /></Field>
      </div>
      <div className="row">
        <Field label={t.yourName}><input value={f.userName} onChange={set('userName')} /></Field>
        <Field label={t.email}><input value={user.email} disabled /></Field>
      </div>
      <div className="actions">{saved && <span className="green">✓</span>}<button className="btn">{t.save}</button></div>
    </form>
  )
}
