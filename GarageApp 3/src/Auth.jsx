import { useState } from 'react'
import { uid, today, hashPassword, CITIES, normPlate, realShops, emailInUse } from './store'

const go = (path) => { window.location.hash = path }

function LangSwitch({ lang, setLang }) {
  return (
    <div className="lang">
      <button className={lang === 'ka' ? 'on' : ''} onClick={() => setLang('ka')}>ქარ</button>
      <button className={lang === 'en' ? 'on' : ''} onClick={() => setLang('en')}>EN</button>
    </div>
  )
}

export function PublicShell({ t, lang, setLang, children }) {
  return (
    <div className="app public">
      <header className="topbar">
        <a className="brand" href="#/">
          <span className="logo">G</span>
          <span><strong>GarageLog</strong><small>{t.tagline}</small></span>
        </a>
        <div className="grow" />
        <a className="topbar-link" href="#/login">{t.login}</a>
        <a className="btn small" href="#/register">{t.signUp}</a>
        <LangSwitch lang={lang} setLang={setLang} />
      </header>
      {children}
    </div>
  )
}

export function Landing({ db, t }) {
  const cars = new Set(db.jobs.map((j) => j.vin || normPlate(j.plate))).size
  const features = [
    ['📷', t.f1Title, t.f1Text],
    ['🔎', t.f2Title, t.f2Text],
    ['🔧', t.f3Title, t.f3Text],
    ['₾', t.f4Title, t.f4Text],
  ]
  return (
    <>
      <section className="hero">
        <div className="hero-inner">
          <div className="hero-text">
            <h1>{t.heroTitle}</h1>
            <p>{t.heroText}</p>
            <div className="hero-actions">
              <a className="btn big" href="#/register">{t.signUp}</a>
              <a className="btn big ghost-dark" href="#/login">{t.login}</a>
            </div>
            <div className="hero-stats">
              <span><strong>{realShops(db.shops).length}</strong> {t.shopsOnPlatform}</span>
              <span><strong>{cars}</strong> {t.carsRecorded}</span>
              <span><strong>{db.jobs.length}</strong> {t.repairsRecorded}</span>
            </div>
          </div>
          <HeroCard t={t} />
        </div>
      </section>
      <section className="features">
        {features.map(([icon, title, text]) => (
          <div key={title} className="feature">
            <span className="feature-icon">{icon}</span>
            <strong>{title}</strong>
            <p>{text}</p>
          </div>
        ))}
      </section>
    </>
  )
}

// A small mock of a car's history, drawn as the hero picture.
function HeroCard({ t }) {
  const rows = [
    ['2026-12-18', 'Didube Auto Service · Tbilisi', t.checklist.mirror, 'Oil pan gasket, wheel bearing'],
    ['2026-08-23', 'Didube Auto Service · Tbilisi', t.checklist.electrical, 'AC gas refill, cabin filter'],
    ['2026-02-14', 'Batumi Auto Care · Batumi', t.checklist.lights, 'Front bumper paint, headlight'],
  ]
  return (
    <div className="hero-card" aria-hidden="true">
      <div className="hero-card-head">
        <span className="plate big">AA-001-GE</span>
        <div>
          <strong>Mercedes-Benz E 350</strong>
          <div className="mono small">VIN WDDHF8JB5EA912345</div>
        </div>
      </div>
      <ol className="timeline">
        {rows.map(([d, shop, issue, work]) => (
          <li key={d}>
            <div className="small muted">{d} · {shop}</div>
            <span className="badge issue">⚠ {issue}</span>
            <div className="small">→ {work}</div>
          </li>
        ))}
      </ol>
    </div>
  )
}

// Two ways in: email and password (shop owners, managers, independent mechanics),
// or shop + name + PIN (mechanics who work in a shop).
export function Login({ db, t, onLogin }) {
  const shops = realShops(db.shops)
  const [mode, setMode] = useState('email')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [shopId, setShopId] = useState(shops[0]?.id || '')
  const [mechId, setMechId] = useState('')
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const shopMechs = db.mechanics.filter((m) => m.shopId === shopId)
  const pickMode = (m) => { setMode(m); setError('') }

  const submit = (e) => {
    e.preventDefault()
    setError('')
    if (mode === 'email') {
      const user = db.users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase())
      if (!user || user.password !== hashPassword(password)) { setError(t.wrongLogin); return }
      // a manager can log in only after the shop owner has approved them
      if (user.status !== 'active') { setError(t.pendingLogin); return }
      onLogin({ shopId: user.shopId, role: 'user', userId: user.id })
    } else {
      const m = shopMechs.find((x) => x.id === mechId)
      if (!m || pin.length !== 4 || m.pin !== pin) { setError(t.wrongPin); return }
      onLogin({ shopId, role: 'mechanic', mechanicId: m.id })
    }
  }

  return (
    <div className="auth">
      <form className="card auth-card" onSubmit={submit}>
        <h2>{t.login}</h2>
        <div className="tabs">
          <button type="button" className={mode === 'email' ? 'on' : ''} onClick={() => pickMode('email')}>👔 {t.emailTab}</button>
          <button type="button" className={mode === 'mechanic' ? 'on' : ''} onClick={() => pickMode('mechanic')}>🔧 {t.pinTab}</button>
        </div>
        {mode === 'email' ? (
          <>
            <p className="muted small">{t.emailLoginHint}</p>
            <label className="field"><span>{t.email}</span>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" />
            </label>
            <label className="field"><span>{t.password}</span>
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
            </label>
          </>
        ) : (
          <>
            <label className="field"><span>{t.chooseShop}</span>
              <select value={shopId} onChange={(e) => { setShopId(e.target.value); setMechId('') }}>
                {shops.map((s) => <option key={s.id} value={s.id}>{s.name} · {s.city}</option>)}
              </select>
            </label>
            <label className="field"><span>{t.chooseMechanic}</span>
              <select value={mechId} onChange={(e) => setMechId(e.target.value)}>
                <option value="">—</option>
                {shopMechs.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </label>
            <label className="field"><span>{t.pin}</span>
              <input type="password" inputMode="numeric" maxLength={4} value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} className="pin-input" />
            </label>
          </>
        )}
        {error && <p className="error">{error}</p>}
        <button className="btn full">{t.login}</button>
        <p className="muted small center">{t.noAccount} <a className="link" href="#/register">{t.signUp}</a></p>
      </form>

      <div className="card demo-box">
        <strong>{t.demoLogins}</strong>
        <p className="small">👔 {t.roleOwner}: <span className="mono">didube@garagelog.ge</span> / <span className="mono">demo123</span></p>
        <p className="small">🔧 {t.mechanicRole}: Didube Auto Service → Giorgi Beridze → PIN <span className="mono">1111</span></p>
        <p className="small muted">Batumi: batumi@garagelog.ge · Kutaisi: kutaisi@garagelog.ge (demo123)</p>
      </div>
    </div>
  )
}

// The three kinds of account a person can create. Mechanics who work in a shop do not sign up:
// the shop adds them on the Mechanics page and they log in with a PIN.
const ACCOUNT_TYPES = [
  ['owner', '🏢', 'roleOwner', 'roleOwnerText'],
  ['manager', '👔', 'managerRole', 'roleManagerText'],
  ['independent', '🔧', 'roleIndependent', 'roleIndependentText'],
]

export function Register({ db, t, onRegister }) {
  const shops = realShops(db.shops)
  const [kind, setKind] = useState('') // '' (choosing), 'owner', 'manager' or 'independent'
  const [f, setF] = useState({ shopName: '', city: 'Tbilisi', address: '', phone: '', shopId: '', name: '', email: '', password: '' })
  const [error, setError] = useState('')
  const [sentTo, setSentTo] = useState(null) // the shop a manager's request was sent to
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const pick = (k) => { setKind(k); setError('') }

  const submit = (e) => {
    e.preventDefault()
    const name = f.name.trim()
    const email = f.email.trim().toLowerCase()
    const missing = !name || !email || !f.password
      || (kind === 'owner' && !f.shopName.trim())
      || (kind === 'manager' && !f.shopId)
    if (missing) { setError(t.fillRequired); return }
    if (f.password.length < 6) { setError(t.passwordShort); return }
    if (emailInUse(db.users, email)) { setError(t.emailTaken); return }
    const user = {
      id: uid(), role: kind, status: kind === 'manager' ? 'pending' : 'active',
      name, email, password: hashPassword(f.password), createdAt: today(),
    }

    // A manager joins an existing shop and waits for its owner to approve them.
    if (kind === 'manager') {
      onRegister({ user: { ...user, shopId: f.shopId } })
      setSentTo(shops.find((s) => s.id === f.shopId))
      return
    }

    // An owner creates the shop. An independent mechanic gets a workspace of their own, stored
    // like a one-person shop, and is its only mechanic, so jobs and hours have someone to belong to.
    const shop = {
      id: uid(), kind: kind === 'owner' ? 'shop' : 'independent',
      name: f.shopName.trim() || name, city: f.city, address: f.address.trim(), phone: f.phone.trim(), createdAt: today(),
    }
    const mechanic = kind === 'independent' ? { id: uid(), shopId: shop.id, name, specialty: '', pin: '' } : null
    onRegister({ shop, user: { ...user, shopId: shop.id }, mechanic })
  }

  if (sentTo) {
    return (
      <div className="auth">
        <div className="card auth-card center">
          <h2>✓ {t.requestSent}</h2>
          <p><strong>{sentTo.name}</strong> · {sentTo.city}</p>
          <p className="muted">{t.requestSentText}</p>
          <a className="btn full" href="#/login">{t.login}</a>
        </div>
      </div>
    )
  }

  if (!kind) {
    return (
      <div className="auth">
        <div className="card auth-card">
          <h2>{t.signUp}</h2>
          <p className="muted">{t.whoAreYou}</p>
          <div className="role-list">
            {ACCOUNT_TYPES.map(([k, icon, title, text]) => (
              <button key={k} type="button" className="role-card" onClick={() => pick(k)}>
                <span className="role-icon">{icon}</span>
                <span className="grow"><strong>{t[title]}</strong><small>{t[text]}</small></span>
                <span className="muted">→</span>
              </button>
            ))}
          </div>
          <p className="muted small">{t.mechanicsWithPin}</p>
          <p className="muted small center">{t.haveAccount} <a className="link" href="#/login">{t.login}</a></p>
        </div>
      </div>
    )
  }

  const [, icon, title] = ACCOUNT_TYPES.find((a) => a[0] === kind)
  return (
    <div className="auth">
      <form className="card auth-card wide" onSubmit={submit}>
        <button type="button" className="link small" onClick={() => pick('')}>← {t.back}</button>
        <h2 className="role-title">{icon} {t[title]}</h2>

        {kind === 'owner' && (
          <>
            <div className="row">
              <label className="field"><span>{t.shopName} *</span><input value={f.shopName} onChange={set('shopName')} placeholder="Auto Service" /></label>
              <label className="field"><span>{t.city}</span>
                <select value={f.city} onChange={set('city')}>{CITIES.map((c) => <option key={c}>{c}</option>)}</select>
              </label>
            </div>
            <div className="row">
              <label className="field"><span>{t.address}</span><input value={f.address} onChange={set('address')} /></label>
              <label className="field"><span>{t.shopPhone}</span><input value={f.phone} onChange={set('phone')} inputMode="tel" /></label>
            </div>
          </>
        )}

        {kind === 'manager' && (
          <label className="field"><span>{t.whichShop} *</span>
            <select value={f.shopId} onChange={set('shopId')}>
              <option value="">—</option>
              {shops.map((s) => <option key={s.id} value={s.id}>{s.name} · {s.city}</option>)}
            </select>
          </label>
        )}

        {kind === 'independent' && (
          <>
            <div className="row">
              <label className="field"><span>{t.city}</span>
                <select value={f.city} onChange={set('city')}>{CITIES.map((c) => <option key={c}>{c}</option>)}</select>
              </label>
              <label className="field"><span>{t.phone}</span><input value={f.phone} onChange={set('phone')} inputMode="tel" /></label>
            </div>
            <label className="field"><span>{t.garageName} ({t.optional})</span><input value={f.shopName} onChange={set('shopName')} /></label>
          </>
        )}

        <label className="field"><span>{t.yourName} *</span><input value={f.name} onChange={set('name')} autoComplete="name" /></label>
        <div className="row">
          <label className="field"><span>{t.email} *</span><input type="email" value={f.email} onChange={set('email')} autoComplete="username" /></label>
          <label className="field"><span>{t.password} *</span><input type="password" value={f.password} onChange={set('password')} autoComplete="new-password" /></label>
        </div>
        {kind === 'manager' && <p className="muted small">{t.managerApprovalNote}</p>}
        {kind === 'owner' && <p className="muted small">{t.mechanicsWithPin}</p>}
        {error && <p className="error">{error}</p>}
        <button className="btn full">{kind === 'manager' ? t.sendRequest : t.createAccount}</button>
        <p className="muted small center">{t.haveAccount} <a className="link" href="#/login">{t.login}</a></p>
      </form>
    </div>
  )
}

export { go }
