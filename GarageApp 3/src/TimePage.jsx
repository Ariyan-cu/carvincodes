import { useState } from 'react'
import { uid, today, ymd, nowTime, shiftMinutes, fmtHours, readSetting, writeSetting } from './store'

const money = (n) => `${Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })} ₾`
const CATEGORIES = ['parts', 'taxi', 'phone', 'food', 'tools', 'other']

// Monday of the week containing date d
function weekStart(d) {
  const x = new Date(d)
  const day = (x.getDay() + 6) % 7
  x.setDate(x.getDate() - day)
  return ymd(x)
}

export default function TimePage({ data, t, me, mechName, upsertShift, removeShift, upsertExpense, removeExpense }) {
  const [mechSel, setMech] = useState(() => {
    const saved = readSetting('garagelog-mech', true)
    return data.mechanics.some((m) => m.id === saved) ? saved : 'all'
  })
  const mech = me ? me.id : mechSel
  const now = new Date()
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() })
  const monthKey = `${ym.y}-${String(ym.m + 1).padStart(2, '0')}`
  const todayStr = today()

  const pick = (id) => { setMech(id); writeSetting('garagelog-mech', id, true) }
  const shiftMonth = (delta) => setYm(({ y, m }) => {
    const d = new Date(y, m + delta, 1)
    return { y: d.getFullYear(), m: d.getMonth() }
  })

  return (
    <>
      <section className="card">
        <h2>⏱ {t.workTime}</h2>
        {!me && <div className="filters">
          <button className={`chip ${mech === 'all' ? 'on' : ''}`} onClick={() => pick('all')}>👥 {t.everyone}</button>
          {data.mechanics.map((m) => (
            <button key={m.id} className={`chip ${mech === m.id ? 'on' : ''}`} onClick={() => pick(m.id)}>🔧 {m.name}</button>
          ))}
        </div>}
        <div className="month-nav">
          <button className="btn ghost small" onClick={() => shiftMonth(-1)}>←</button>
          <strong>{t.months[ym.m]} {ym.y}</strong>
          <button className="btn ghost small" onClick={() => shiftMonth(1)}>→</button>
        </div>
      </section>

      {mech === 'all'
        ? <TeamHours data={data} t={t} monthKey={monthKey} todayStr={todayStr} />
        : (
          <MechanicHours
            key={mech} data={data} t={t} mechId={mech} ym={ym} monthKey={monthKey} todayStr={todayStr}
            upsertShift={upsertShift} removeShift={removeShift}
          />
        )}

      <Expenses
        data={data} t={t} mech={mech} monthKey={monthKey} mechName={mechName}
        upsertExpense={upsertExpense} removeExpense={removeExpense}
      />
    </>
  )
}

function summary(shifts, mechId, monthKey, todayStr) {
  const mine = shifts.filter((s) => s.mechanicId === mechId)
  const monthShifts = mine.filter((s) => s.date.startsWith(monthKey))
  const workedDays = new Set(monthShifts.map((s) => s.date))
  const ws = weekStart(new Date())
  const weekDays = new Set(mine.filter((s) => s.date >= ws && s.date <= todayStr).map((s) => s.date))
  // Days of the month counted as "not worked": no shift, not in the future, Monday to Saturday
  // (Sunday is the shop's day off), and not before the mechanic's first recorded shift,
  // so a newly added mechanic does not start with a month of missed days.
  const firstDay = mine.reduce((min, s) => (!min || s.date < min ? s.date : min), '')
  const [y, m] = monthKey.split('-').map(Number)
  const daysInMonth = new Date(y, m, 0).getDate()
  const missedDays = new Set()
  for (let d = 1; d <= daysInMonth; d++) {
    const key = `${monthKey}-${String(d).padStart(2, '0')}`
    const isSunday = new Date(y, m - 1, d).getDay() === 0
    if (key <= todayStr && firstDay && key >= firstDay && !isSunday && !workedDays.has(key)) missedDays.add(key)
  }
  return {
    monthShifts,
    workedDays,
    missedDays,
    weekDays: weekDays.size,
    minutes: monthShifts.reduce((s, x) => s + shiftMinutes(x), 0),
    off: missedDays.size,
  }
}

function TeamHours({ data, t, monthKey, todayStr }) {
  return (
    <section className="card">
      <h2>{t.mechanics}</h2>
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr><th>{t.name}</th><th>{t.daysWeek}</th><th>{t.daysMonth}</th><th>{t.hoursMonth}</th><th>{t.daysOff}</th></tr>
          </thead>
          <tbody>
            {data.mechanics.map((m) => {
              const s = summary(data.shifts, m.id, monthKey, todayStr)
              return (
                <tr key={m.id}>
                  <td><strong>{m.name}</strong></td>
                  <td>{s.weekDays}</td>
                  <td className="green">{s.workedDays.size}</td>
                  <td>{fmtHours(s.minutes)}</td>
                  <td className="red">{s.off}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function MechanicHours({ data, t, mechId, ym, monthKey, todayStr, upsertShift, removeShift }) {
  const [form, setForm] = useState({ date: todayStr, start: '09:00', end: '18:00' })
  const s = summary(data.shifts, mechId, monthKey, todayStr)
  const open = data.shifts.find((x) => x.mechanicId === mechId && x.date === todayStr && !x.end)
  const minutesByDay = {}
  s.monthShifts.forEach((x) => { minutesByDay[x.date] = (minutesByDay[x.date] || 0) + shiftMinutes(x) })

  // calendar cells, Monday first
  const first = new Date(ym.y, ym.m, 1)
  const lead = (first.getDay() + 6) % 7
  const daysInMonth = new Date(ym.y, ym.m + 1, 0).getDate()
  const cells = [...Array(lead).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)]

  return (
    <>
      <section className="card clock">
        {open ? (
          <>
            <div><span className="pulse" /> {t.workingSince} <strong>{open.start}</strong></div>
            <button className="btn big red-btn" onClick={() => upsertShift({ ...open, end: nowTime() })}>■ {t.clockOut}</button>
          </>
        ) : (
          <button className="btn big green-btn"
            onClick={() => upsertShift({ id: uid(), mechanicId: mechId, date: todayStr, start: nowTime(), end: '' })}>
            ▶ {t.clockIn}
          </button>
        )}
      </section>

      <div className="stats">
        <div className="stat"><span className="muted small">{t.daysWeek}</span><strong>{s.weekDays}</strong></div>
        <div className="stat"><span className="muted small">{t.daysMonth}</span><strong className="green">{s.workedDays.size}</strong></div>
        <div className="stat"><span className="muted small">{t.hoursMonth}</span><strong>{fmtHours(s.minutes)}</strong></div>
        <div className="stat"><span className="muted small">{t.daysOff}</span><strong className="red">{s.off}</strong></div>
      </div>

      <section className="card">
        <div className="calendar">
          {t.weekdays.map((w) => <div key={w} className="cal-head">{w}</div>)}
          {cells.map((d, i) => {
            if (!d) return <div key={`e${i}`} />
            const key = `${monthKey}-${String(d).padStart(2, '0')}`
            const worked = s.workedDays.has(key)
            const missed = s.missedDays.has(key)
            const past = key <= todayStr
            // past days that do not count (Sundays, days before the first shift) stay neutral
            const cls = worked ? 'worked' : missed ? 'off' : past ? '' : 'future'
            return (
              <div key={key} className={`cal-day ${cls} ${key === todayStr ? 'today' : ''}`}
                title={worked ? t.worked : missed ? t.notWorked : ''}>
                <span>{d}</span>
                {worked && minutesByDay[key] > 0 && <small>{fmtHours(minutesByDay[key]).replace(/ 00m$/, '')}</small>}
              </div>
            )
          })}
        </div>
        <div className="legend">
          <span><i className="worked" /> {t.worked}</span>
          <span><i className="off" /> {t.notWorked}</span>
        </div>
      </section>

      <section className="card">
        <h2>{t.shifts}</h2>
        <form className="row pay-add"
          onSubmit={(e) => {
            e.preventDefault()
            upsertShift({ id: uid(), mechanicId: mechId, ...form })
          }}>
          <input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
          <input type="time" value={form.start} onChange={(e) => setForm({ ...form, start: e.target.value })} />
          <input type="time" value={form.end} onChange={(e) => setForm({ ...form, end: e.target.value })} />
          <button className="btn small ghost">＋ {t.addShift}</button>
        </form>
        <div className="shift-list">
          {[...s.monthShifts].sort((a, b) => b.date.localeCompare(a.date)).map((x) => (
            <div key={x.id} className="payline">
              <span>{x.date}</span>
              <span>{x.start} – {x.end || '…'}</span>
              <strong>{x.end ? fmtHours(shiftMinutes(x)) : ''}</strong>
              <button className="link red" onClick={() => removeShift(x.id)}>✕</button>
            </div>
          ))}
        </div>
      </section>
    </>
  )
}

function Expenses({ data, t, mech, monthKey, mechName, upsertExpense, removeExpense }) {
  const [form, setForm] = useState({ date: today(), category: 'parts', description: '', amount: '' })
  const list = data.expenses
    .filter((x) => x.date.startsWith(monthKey) && (mech === 'all' || x.mechanicId === mech))
    .sort((a, b) => b.date.localeCompare(a.date))
  const total = list.reduce((s, x) => s + Number(x.amount), 0)
  const byCat = Object.fromEntries(CATEGORIES.map((c) => [c, list.filter((x) => x.category === c).reduce((s, x) => s + Number(x.amount), 0)]))
  const max = Math.max(1, ...Object.values(byCat))

  return (
    <section className="card">
      <div className="card-head">
        <h2>💸 {t.expenses}</h2>
        <span>{t.spentMonth}: <strong className="red">{money(total)}</strong></span>
      </div>
      <div className="cat-bars">
        {CATEGORIES.filter((c) => byCat[c] > 0).map((c) => (
          <div key={c} className="bar">
            <div className="bar-label"><span>{t.categories[c]}</span><strong>{money(byCat[c])}</strong></div>
            <div className="bar-track"><div className="bar-fill m-transfer" style={{ width: `${(byCat[c] / max) * 100}%` }} /></div>
          </div>
        ))}
      </div>
      {mech !== 'all' && (
        <form className="row pay-add"
          onSubmit={(e) => {
            e.preventDefault()
            if (!Number(form.amount)) return
            upsertExpense({ id: uid(), mechanicId: mech, ...form, amount: Number(form.amount) })
            setForm({ ...form, description: '', amount: '' })
          }}>
          <input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
          <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
            {CATEGORIES.map((c) => <option key={c} value={c}>{t.categories[c]}</option>)}
          </select>
          <input placeholder={t.description} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} style={{ flex: 2 }} />
          <input type="number" min="0" step="0.01" placeholder={`${t.amount} ₾`} value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
          <button className="btn small ghost">＋ {t.addExpense}</button>
        </form>
      )}
      {list.length === 0 && <p className="muted small">—</p>}
      {list.map((x) => (
        <div key={x.id} className="expline">
          <span className="muted">{x.date}</span>
          <span className="badge gray">{t.categories[x.category]}</span>
          <span className="grow">{x.description}{mech === 'all' && <span className="muted small"> · {mechName(x.mechanicId)}</span>}</span>
          <strong>{money(x.amount)}</strong>
          <button className="link red" onClick={() => removeExpense(x.id)}>✕</button>
        </div>
      ))}
    </section>
  )
}
