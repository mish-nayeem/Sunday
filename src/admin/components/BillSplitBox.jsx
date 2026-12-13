import { useEffect, useMemo, useState } from 'react'
import AdminBox from './AdminBox.jsx'
import { supabase } from '../lib/supabaseClient.js'
import { splitBill, BILL, SHOPS, SHOP_LABEL, PAYER, monthLabel, thisMonth } from '../lib/billSplit.js'
import './bill-split.css'

// Overview → SUPABASE BILL: PAUSE and SUNDAY share one Supabase Pro
// organization (PAUSE's card pays it). Once a month the admin types both
// shops' egress from Supabase → the organization → Usage; the box works out
// who pays what by rule 5 (src/admin/lib/billSplit.js): half the plan fee
// evenly, half by egress share, each its own server, overage to whoever
// caused it. The same box is in PAUSE's admin, with its own copy of the
// numbers — type the same ones in both.

const usd = (n) => `$${(Number(n) || 0).toFixed(2)}`
const gb = (n) => `${Math.round((Number(n) || 0) * 10) / 10} GB`
const pct = (f) => `${Math.round((f || 0) * 100)}%`
const EMPTY = { pause_egress_gb: '', sunday_egress_gb: '', pause_cached_gb: '', sunday_cached_gb: '', extra_usd: '', extra_shop: '', note: '' }
// A saved row as the form's text boxes: numbers as typed, 0 as empty.
const TEXT = ['extra_shop', 'note']
const toForm = (row) => Object.fromEntries(Object.keys(EMPTY).map((k) => {
  const v = row?.[k]
  if (TEXT.includes(k)) return [k, v || '']
  return [k, v == null || Number(v) === 0 ? '' : String(Number(v))]
}))

export default function BillSplitBox() {
  const [rows, setRows] = useState(null)
  const [error, setError] = useState('')
  const [month, setMonth] = useState(thisMonth())
  const [form, setForm] = useState(EMPTY)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  async function load() {
    const { data, error: e } = await supabase.from('supabase_bill_months').select('*').order('month', { ascending: false })
    if (e) {
      setError(/supabase_bill_months|schema cache|does not exist/i.test(e.message || '') ? 'missing' : 'failed')
      setRows([])
      return []
    }
    setError('')
    setRows(data || [])
    return data || []
  }
  useEffect(() => { load() }, [])

  const saved = useMemo(() => (rows || []).find((r) => r.month === month) || null, [rows, month])
  // The month's saved numbers in the form (again after a save); the "saved"
  // line stays until another month is picked.
  useEffect(() => { setForm(toForm(saved)) }, [saved, month])
  useEffect(() => { setNote('') }, [month])

  const live = splitBill(form)
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const other = SHOPS.find((s) => s !== PAYER)

  async function save() {
    setBusy(true)
    setNote('')
    const row = {
      month,
      pause_egress_gb: Number(form.pause_egress_gb) || 0,
      sunday_egress_gb: Number(form.sunday_egress_gb) || 0,
      pause_cached_gb: Number(form.pause_cached_gb) || 0,
      sunday_cached_gb: Number(form.sunday_cached_gb) || 0,
      extra_usd: Number(form.extra_usd) || 0,
      extra_shop: form.extra_shop || null,
      note: String(form.note || '').slice(0, 300),
      updated_at: new Date().toISOString(),
    }
    const { error: e } = await supabase.from('supabase_bill_months').upsert(row, { onConflict: 'month' })
    setBusy(false)
    if (e) { setNote("Couldn't save — try again."); return }
    await load()
    setNote(`${monthLabel(month)} saved.`)
  }

  async function remove() {
    if (!saved || !window.confirm(`Delete ${monthLabel(month)}'s numbers?`)) return
    setBusy(true)
    const { error: e } = await supabase.from('supabase_bill_months').delete().eq('month', month)
    setBusy(false)
    if (e) { setNote("Couldn't delete — try again."); return }
    await load()
    setNote(`${monthLabel(month)} deleted.`)
  }

  const months = useMemo(() => {
    const list = new Set([thisMonth(), ...(rows || []).map((r) => r.month)])
    return [...list].sort().reverse()
  }, [rows])

  if (rows === null) return null

  return (
    <AdminBox
      wide
      title="SUPABASE BILL · PAUSE + SUNDAY"
      side={<span data-bill-owes>{SHOP_LABEL[other]} → {SHOP_LABEL[PAYER]}: <b>{usd(live[other].total)}</b></span>}
      tip={
        <>
          <p>PAUSE and SUNDAY share one Supabase Pro organization (PAUSE's card pays it): {usd(BILL.plan)} plan + {usd(BILL.compute)} a server each − {usd(BILL.credit)} credit = {usd(BILL.plan + 2 * BILL.compute - BILL.credit)} a month, plus anything past the plan.</p>
          <p><b>Who pays what:</b> each shop its own server ({usd(BILL.compute)}) less half the credit; half the plan fee evenly; the other half by each shop's share of the month's egress; and anything past {BILL.egressGb} GB egress ({BILL.cachedGb} GB cached) by whoever went past their half ({BILL.egressGb / 2} GB).</p>
          <p><b>Once a month:</b> Supabase → the organization → Usage → pick each project → Egress and Cached Egress. Type both shops' GB here (the same in PAUSE's admin). Another extra on the invoice (storage, a bigger disk…) goes in Other extra.</p>
        </>
      }
    >
      {error === 'missing' ? (
        <div className="ab-empty mono">Waiting for the database update (supabase_bill_months) — it goes out with this change.</div>
      ) : (
        <div className="bs">
          <div className="bs-top">
            <label className="bs-month mono">
              MONTH
              <select value={month} onChange={(e) => setMonth(e.target.value)} aria-label="Month">
                {months.map((m) => <option key={m} value={m}>{monthLabel(m)}{(rows || []).some((r) => r.month === m) ? '' : ' (not saved)'}</option>)}
              </select>
            </label>
            <label className="bs-month mono">
              OR PICK
              <input type="month" value={month} max={thisMonth()} onChange={(e) => e.target.value && setMonth(e.target.value)} aria-label="Pick a month" />
            </label>
          </div>

          <div className="bs-inputs">
            {SHOPS.map((s) => (
              <fieldset key={s} className="bs-shop">
                <legend className="mono">{SHOP_LABEL[s]}</legend>
                <label>
                  <span className="mono">Egress (GB)</span>
                  <input inputMode="decimal" value={form[`${s}_egress_gb`]} onChange={set(`${s}_egress_gb`)} placeholder="0" aria-label={`${SHOP_LABEL[s]} egress GB`} />
                </label>
                <label>
                  <span className="mono">Cached egress (GB)</span>
                  <input inputMode="decimal" value={form[`${s}_cached_gb`]} onChange={set(`${s}_cached_gb`)} placeholder="0" aria-label={`${SHOP_LABEL[s]} cached egress GB`} />
                </label>
              </fieldset>
            ))}
            <fieldset className="bs-shop">
              <legend className="mono">OTHER EXTRA ON THE BILL</legend>
              <label>
                <span className="mono">Amount ($)</span>
                <input inputMode="decimal" value={form.extra_usd} onChange={set('extra_usd')} placeholder="0" aria-label="Other extra in dollars" />
              </label>
              <label>
                <span className="mono">Paid by</span>
                <select value={form.extra_shop} onChange={set('extra_shop')} aria-label="Other extra paid by">
                  <option value="">Both, by egress share</option>
                  {SHOPS.map((s) => <option key={s} value={s}>{SHOP_LABEL[s]}</option>)}
                </select>
              </label>
            </fieldset>
          </div>
          <input className="bs-note-in" value={form.note} onChange={set('note')} maxLength={300} placeholder="Note (optional) — e.g. from the December invoice" aria-label="Note" />

          <table className="bs-table" data-bill-table>
            <thead>
              <tr><th /><th className="mono">{SHOP_LABEL.pause}</th><th className="mono">{SHOP_LABEL.sunday}</th></tr>
            </thead>
            <tbody>
              <tr><td>Egress share</td><td>{gb(live.used.pause)} · {pct(live.share.pause)}</td><td>{gb(live.used.sunday)} · {pct(live.share.sunday)}</td></tr>
              <tr><td>Own server, less half the credit</td><td>{usd(live.pause.server)}</td><td>{usd(live.sunday.server)}</td></tr>
              <tr><td>Half the plan, evenly</td><td>{usd(live.pause.fixed)}</td><td>{usd(live.sunday.fixed)}</td></tr>
              <tr><td>Half the plan, by use</td><td>{usd(live.pause.use)}</td><td>{usd(live.sunday.use)}</td></tr>
              {(live.pause.overage > 0 || live.sunday.overage > 0) && (
                <tr><td>Past the plan ({gb(live.overGb.egress + live.overGb.cached)})</td><td>{usd(live.pause.overage)}</td><td>{usd(live.sunday.overage)}</td></tr>
              )}
              {(live.pause.extra > 0 || live.sunday.extra > 0) && (
                <tr><td>Other extra</td><td>{usd(live.pause.extra)}</td><td>{usd(live.sunday.extra)}</td></tr>
              )}
              <tr className="bs-total"><td>Pays · bill {usd(live.bill)}</td><td data-bill-pause>{usd(live.pause.total)}</td><td data-bill-sunday>{usd(live.sunday.total)}</td></tr>
            </tbody>
          </table>
          <div className="bs-owe mono">{SHOP_LABEL[other]} sends {SHOP_LABEL[PAYER]} <b>{usd(live[other].total)}</b> for {monthLabel(month)}{saved ? '' : ' (not saved yet)'}.</div>

          <div className="bs-actions">
            <button type="button" className="bs-save" disabled={busy} onClick={save}>{busy ? 'Saving…' : saved ? 'Save changes' : `Save ${monthLabel(month)}`}</button>
            {saved && <button type="button" className="bs-del" disabled={busy} onClick={remove}>Delete month</button>}
            {note && <span className="bs-msg mono" role="status">{note}</span>}
            {error === 'failed' && <span className="bs-msg mono">Couldn't load the saved months.</span>}
          </div>

          {(rows || []).length > 0 && (
            <div className="bs-history">
              <div className="ub-k mono">EARLIER MONTHS</div>
              <ul>
                {rows.map((r) => {
                  const s = splitBill(r)
                  return (
                    <li key={r.month}>
                      <button type="button" className={r.month === month ? 'on' : ''} onClick={() => setMonth(r.month)}>
                        <span>{monthLabel(r.month)}</span>
                        <span className="mono">{SHOP_LABEL.pause} {usd(s.pause.total)} · {SHOP_LABEL.sunday} {usd(s.sunday.total)} · {pct(s.share.pause)} / {pct(s.share.sunday)}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
        </div>
      )}
    </AdminBox>
  )
}
