import { useMemo, useState } from 'react'
import AdminBox from './AdminBox.jsx'
import { addCash, deleteCash } from '../lib/admin.js'
import './damaged-pieces.css'
import './entry-exit.css'
import './cash-book.css'

// Products / Inventory → Cash in / out: the admin's own cash book, by hand.
// Money in on a day — an amount, what it was (a Steadfast payout, a bKash
// advance…), and the orders it was for, ticked. Money out — an amount and
// what for (a salary…). Only a record: revenue is worked out as before.

const taka = (n) => '৳ ' + Math.round(Number(n || 0)).toLocaleString()
const todayKey = () => new Date().toLocaleDateString('en-CA')
const shiftDay = (key, n) => {
  const d = new Date(`${key}T12:00:00`)
  d.setDate(d.getDate() + n)
  return d.toLocaleDateString('en-CA')
}
const dayLabel = (key) => {
  if (key === todayKey()) return 'Today'
  if (key === shiftDay(todayKey(), -1)) return 'Yesterday'
  return new Date(`${key}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
}
const shortDay = (iso) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })

// What the rider collects on an order: its total less any advance paid.
export const toCollect = (o) => Math.max(0, (Number(o.total ?? o.subtotal) || 0) - (Number(o.advance_amount) || 0))

// Each day's totals, newest first.
export function cashDays(rows) {
  const m = new Map()
  for (const r of rows) {
    const e = m.get(r.day) || { day: r.day, in: 0, out: 0 }
    e[r.direction === 'in' ? 'in' : 'out'] += Number(r.amount) || 0
    m.set(r.day, e)
  }
  return [...m.values()].sort((a, b) => String(b.day).localeCompare(String(a.day)))
}

const matches = (o, q) => {
  const t = q.trim().toLowerCase()
  if (!t) return true
  return [o.id, o.customer_name, o.customer_phone].some((v) => String(v || '').toLowerCase().includes(t))
}

function CashForm({ direction, day, orders, linked, onSaved, onClose }) {
  const [amount, setAmount] = useState('')
  const [description, setDescription] = useState('')
  const [picked, setPicked] = useState(() => new Set())
  const [q, setQ] = useState('')
  const [all, setAll] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const isIn = direction === 'in'

  // Delivered orders whose money hasn't been logged in yet; all of them with
  // the button.
  const list = useMemo(() => {
    if (!isIn) return []
    return orders
      .filter((o) => o.status !== 'cancelled' && (all || (o.status === 'delivered' && !linked.has(o.id))) && matches(o, q))
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
      .slice(0, 300)
  }, [isIn, orders, linked, all, q])
  const chosen = orders.filter((o) => picked.has(o.id))
  const expected = chosen.reduce((n, o) => n + toCollect(o), 0)
  const toggle = (id) => setPicked((prev) => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next })

  async function save() {
    const n = Number(amount)
    if (!(n > 0)) { setError('Type the amount.'); return }
    setBusy(true)
    setError('')
    const { error: e } = await addCash({ direction, amount: n, description, orderIds: isIn ? [...picked] : [], day })
    setBusy(false)
    if (e) { setError(e); return }
    onSaved?.()
  }

  return (
    <div className={`ee-picker cb-form ${direction}`}>
      <div className="ee-picker-head mono">
        <b>{isIn ? '+ MONEY IN' : '− MONEY OUT'} · {dayLabel(day)}</b>
        <button type="button" className="ab-no" onClick={onClose}>Close</button>
      </div>
      <div className="cb-fields">
        <label className="cb-field">
          <span className="mono">AMOUNT (৳)</span>
          <input type="number" inputMode="decimal" min="0" step="any" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" />
        </label>
        <label className="cb-field cb-wide">
          <span className="mono">DESCRIPTION</span>
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={500}
            placeholder={isIn ? 'e.g. Steadfast payment, bKash advance' : 'e.g. Salary — Rahim, packaging, courier'}
          />
        </label>
      </div>

      {isIn && (
        <>
          <div className="ee-picker-tools mono">
            <input className="ee-search" placeholder="Which orders? Search name, phone, order no." value={q} onChange={(e) => setQ(e.target.value)} />
            <button type="button" className={`chip ee-older ${all ? 'on' : ''}`} aria-pressed={all} onClick={() => setAll((v) => !v)}>
              {all ? '✓ ' : ''}Show all orders
            </button>
          </div>
          {list.length === 0 ? (
            <div className="ab-empty mono">{q ? 'No order matches.' : all ? 'No orders.' : 'No delivered order left without money in. Show all orders to pick another.'}</div>
          ) : (
            <ul className="ee-pick-list" data-lenis-prevent>
              {list.map((o) => (
                <li key={o.id}>
                  <button type="button" className={`ee-pick ${picked.has(o.id) ? 'on' : ''}`} aria-pressed={picked.has(o.id)} onClick={() => toggle(o.id)}>
                    <span className="ee-tick" aria-hidden="true">{picked.has(o.id) ? '✓' : ''}</span>
                    <span className="ee-pick-main">
                      <b>{o.customer_name}</b>
                      <span className="mono dim">{o.id} · {o.status} · {shortDay(o.created_at)}{linked.has(o.id) ? ' · money in already' : ''}</span>
                    </span>
                    <span className="mono ee-pick-n">{toCollect(o) ? taka(toCollect(o)) : 'paid'}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {error && <div className="cb-error mono">{error}</div>}
      <div className="ee-picker-foot mono">
        {isIn
          ? chosen.length
            ? `${chosen.length} order${chosen.length === 1 ? '' : 's'} ticked · ${taka(expected)} to collect on them`
            : 'Tick the orders this money is for (optional)'
          : 'What was it spent on? Write it in the description.'}
        <button type="button" className={`cb-save ${direction}`} disabled={busy} onClick={save}>
          {busy ? 'Saving…' : `Save ${amount ? taka(amount) : ''}`}
        </button>
      </div>
    </div>
  )
}

export default function CashBook({ rows, orders = [], error, onChanged, onOpenOrder }) {
  const [day, setDay] = useState(todayKey)
  const [form, setForm] = useState(null) // 'in' | 'out'
  const [removing, setRemoving] = useState(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const shown = rows.filter((r) => r.day === day)
  const ins = shown.filter((r) => r.direction === 'in')
  const outs = shown.filter((r) => r.direction === 'out')
  const sum = (list) => list.reduce((n, r) => n + (Number(r.amount) || 0), 0)
  const linked = useMemo(() => new Set(rows.filter((r) => r.direction === 'in').flatMap((r) => r.order_ids || [])), [rows])
  const byId = useMemo(() => new Map(orders.map((o) => [o.id, o])), [orders])
  const days = useMemo(() => cashDays(rows.filter((r) => r.day >= shiftDay(todayKey(), -29))), [rows])

  async function remove(id) {
    setBusy(true)
    const { error: e } = await deleteCash(id)
    setBusy(false)
    setRemoving(null)
    if (e) setNote(e)
    else await onChanged?.()
  }

  const list = (items, empty) =>
    items.length === 0 ? (
      <div className="ab-empty mono">{empty}</div>
    ) : (
      <ul className="dmg-list">
        {items.map((r) => (
          <li key={r.id} className="dmg-row cb-row">
            <span className="dmg-main">
              <b>{r.description || (r.direction === 'in' ? 'Money in' : 'Money out')}</b>
              {(r.order_ids || []).length > 0 && (
                <span className="mono cb-orders">
                  {r.order_ids.map((id) => (
                    <button key={id} type="button" className="dmg-order" onClick={() => onOpenOrder?.(id)}>
                      {id}{byId.get(id)?.customer_name ? ` · ${byId.get(id).customer_name}` : ''}
                    </button>
                  ))}
                </span>
              )}
            </span>
            <span className={`dmg-money mono cb-amt ${r.direction}`}><b>{r.direction === 'in' ? '+' : '−'} {taka(r.amount)}</b></span>
            {removing === r.id ? (
              <span className="ee-remove-ask mono">
                Remove?
                <button type="button" className="ab-yes" disabled={busy} onClick={() => remove(r.id)}>{busy ? '…' : 'Yes'}</button>
                <button type="button" className="ab-no" onClick={() => setRemoving(null)}>No</button>
              </span>
            ) : (
              <button type="button" className="ee-x" aria-label="Remove this line" title="Logged by mistake — remove" onClick={() => setRemoving(r.id)}>✕</button>
            )}
          </li>
        ))}
      </ul>
    )

  return (
    <div className="dmg sm ee cb">
      <div className="sm-day mono">
        <button type="button" className="chip" onClick={() => setDay((d) => shiftDay(d, -1))} aria-label="Day before">←</button>
        <input type="date" className="sm-date" value={day} max={todayKey()} onChange={(e) => e.target.value && setDay(e.target.value)} />
        <b className="sm-label">{dayLabel(day)}</b>
        <button type="button" className="chip" disabled={day >= todayKey()} onClick={() => setDay((d) => shiftDay(d, 1))} aria-label="Day after">→</button>
      </div>

      {error && <div className="err-banner mono">{error}</div>}

      <div className="ee-actions mono">
        <button type="button" className={`cb-btn in ${form === 'in' ? 'on' : ''}`} onClick={() => { setForm(form === 'in' ? null : 'in'); setNote('') }}>+ Money in</button>
        <button type="button" className={`cb-btn out ${form === 'out' ? 'on' : ''}`} onClick={() => { setForm(form === 'out' ? null : 'out'); setNote('') }}>− Money out</button>
        {day !== todayKey() && <span className="dim">saves on {dayLabel(day)}</span>}
      </div>
      {note && <div className="bulk-note mono ee-note">{note}</div>}

      {form && (
        <CashForm
          key={form}
          direction={form}
          day={day}
          orders={orders}
          linked={linked}
          onClose={() => setForm(null)}
          onSaved={async () => { await onChanged?.(); setNote(form === 'in' ? 'Money in saved.' : 'Money out saved.'); setForm(null) }}
        />
      )}

      <div className="dmg-kpis">
        <div className="dmg-kpi"><span className="mono">MONEY IN</span><b className="cb-in">{taka(sum(ins))}</b><em className="mono">{ins.length} entr{ins.length === 1 ? 'y' : 'ies'}</em></div>
        <div className="dmg-kpi"><span className="mono">MONEY OUT</span><b className="cb-out">{taka(sum(outs))}</b><em className="mono">{outs.length} entr{outs.length === 1 ? 'y' : 'ies'}</em></div>
        <div className="dmg-kpi"><span className="mono">NET</span><b>{sum(ins) - sum(outs) < 0 ? '− ' : ''}{taka(Math.abs(sum(ins) - sum(outs)))}</b></div>
      </div>

      <AdminBox wide title="MONEY IN" tip="Money received this day, as you typed it: the amount, what it was, and the orders it was for. Tap an order number to open it.">
        {list(ins, 'No money in logged this day.')}
      </AdminBox>

      <AdminBox wide title="MONEY OUT" tip="Money spent this day, as you typed it: the amount and what for.">
        {list(outs, 'No money out logged this day.')}
      </AdminBox>

      <AdminBox wide title="LAST 30 DAYS" tip="Each day with money logged. Tap a day to see it above.">
        {days.length === 0 ? (
          <div className="ab-empty mono">Nothing logged yet.</div>
        ) : (
          <table className="ee-days mono">
            <thead>
              <tr><th>Day</th><th>In</th><th>Out</th><th>Net</th></tr>
            </thead>
            <tbody>
              {days.map((d) => (
                <tr key={d.day} className={d.day === day ? 'on' : ''} onClick={() => setDay(d.day)}>
                  <td>{dayLabel(d.day)}</td>
                  <td>{taka(d.in)}</td>
                  <td>{taka(d.out)}</td>
                  <td>{d.in - d.out < 0 ? '− ' : ''}{taka(Math.abs(d.in - d.out))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </AdminBox>
    </div>
  )
}
