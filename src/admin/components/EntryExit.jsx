import { useMemo, useState } from 'react'
import AdminBox from './AdminBox.jsx'
import InfoTip from './InfoTip.jsx'
import { imgUrl } from '../lib/images.js'
import { ENTRY_REASONS, lineLeftOut, lineQty, markEntry, markExit, movesByItem, undoMove } from '../lib/admin.js'
import { backCounts, isPartlyDelivered } from '../lib/backCounts.js'
import './damaged-pieces.css'
import './entry-exit.css'

// Entry / Exit — the admin's own log, by hand, of pieces leaving the shelf
// for the courier (exit) and coming back (entry: partly delivered, returned,
// exchanged). Only a record: stock moves as before, on its own.

const taka = (n) => '৳ ' + Math.round(Number(n || 0)).toLocaleString()
const reasonLabel = (k) => (k === 'courier' ? 'To courier' : ENTRY_REASONS.find((r) => r.key === k)?.label || 'Other')
// What a move says about itself: an exchange's new piece out, its old one back.
const moveLabel = (x) => (x.reason === 'exchange' ? (x.direction === 'exit' ? 'Exchange · new piece' : 'Exchange · old piece') : x.direction === 'entry' ? reasonLabel(x.reason) : '')
// The same, as the short tag on an order's own log line.
const moveTag = (x) => (x.reason === 'exchange' ? (x.direction === 'exit' ? 'new' : 'old') : x.direction === 'entry' ? reasonLabel(x.reason).toLowerCase() : '')
// A long product name cut to its first words, for the one-line summary.
const shortName = (name, words = 2) => {
  const w = String(name || '').trim().split(/\s+/)
  return w.length > words ? `${w.slice(0, words).join(' ')}…` : w.join(' ')
}

// A move's day, in this browser's (Dhaka) time: 'YYYY-MM-DD'.
export const dayKey = (iso) => new Date(iso).toLocaleDateString('en-CA')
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

// Each day's totals: { day, outPcs, outValue, inPcs, inValue }, newest first.
export function dayTotals(moves) {
  const m = new Map()
  for (const x of moves) {
    const k = dayKey(x.at)
    const e = m.get(k) || { day: k, outPcs: 0, outValue: 0, inPcs: 0, inValue: 0 }
    const q = Number(x.qty) || 0
    const v = q * (Number(x.price) || 0)
    if (x.direction === 'exit') { e.outPcs += q; e.outValue += v } else { e.inPcs += q; e.inValue += v }
    m.set(k, e)
  }
  return [...m.values()].sort((a, b) => b.day.localeCompare(a.day))
}

// How many of a line are due back: every piece of a returned parcel; an
// exchange's old piece, pieces handed back at the door or refunded; and,
// when nothing says which (an open order, or partly delivered with no
// piece marked yet), the whole line.
export function owedBack(order, it) {
  if (order.status === 'returned') return lineQty(it)
  const n = Math.max(it.exchanged_from ? 1 : 0, Number(it.rejected_qty) || 0, Number(it.returned_qty) || 0)
  return n > 0 ? Math.min(n, lineQty(it)) : lineQty(it)
}

// Each piece of an order, with ↩ Entry: how many came back, and why.
// run(fn) does the call and reports; it returns true when it went through.
// With `owed`, a piece whose due pieces are all logged back shows a faded
// ✓ Entered instead of the button.
function EntryItems({ order, byItem, day, busy, run, only, showWas = true, owed }) {
  const items = (order.order_items || []).filter((it) => !only || only(it))
  const [asking, setAsking] = useState(null) // order item id
  const [qty, setQty] = useState(1)
  return (
    <ul className="ee-items">
        {items.map((it) => {
          const back = byItem[it.key]?.back || 0
          const canBack = (owed ? owed(it) : lineQty(it)) - back
          return (
            <li key={it.key} className="ee-item">
              <span className="ee-item-name">
                {it.product_name} <span className="mono dim">· {it.size} × {lineQty(it)}</span>
                {showWas && it.exchanged_from && <span className="mono ee-was"> · exchanged, was {it.exchanged_from}</span>}
                {back > 0 && <span className="mono ee-back"> · {back} back</span>}
              </span>
              {it.exchanged_from && canBack > 0 && (
                // The exchange's old piece back: one tap, logged as the old piece.
                <button type="button" className="ee-entry ee-old mono" disabled={busy} onClick={() => run(() => markEntry(order.id, it.id, 1, 'exchange', day))}>
                  ↩ Old {it.exchanged_from} back
                </button>
              )}
              {owed && canBack <= 0 && (
                <button type="button" className="ee-entry ee-entered mono" disabled title="Already logged back">✓ Entered</button>
              )}
              {canBack > 0 && (
                <button type="button" className="ee-entry mono" disabled={busy} onClick={() => { setAsking(asking === it.id ? null : it.id); setQty(1) }}>
                  ↩ Entry
                </button>
              )}
              {asking === it.id && (
                <span className="ee-ask mono">
                  {canBack > 1 && (
                    <label className="ee-qty">
                      how many
                      <input type="number" min={1} max={canBack} value={qty} onChange={(e) => setQty(Math.max(1, Math.min(canBack, Number(e.target.value) || 1)))} />
                    </label>
                  )}
                  <span>why?</span>
                  {ENTRY_REASONS.map((r) => (
                    <button
                      key={r.key}
                      type="button"
                      className="ab-yes"
                      disabled={busy}
                      onClick={async () => { if (await run(() => markEntry(order.id, it.id, qty, r.key, day))) setAsking(null) }}
                    >
                      {r.key === 'exchange' && it.exchanged_from ? `Exchange (old ${it.exchanged_from})` : r.label}
                    </button>
                  ))}
                  <button type="button" className="ab-no" onClick={() => setAsking(null)}>Cancel</button>
                </span>
              )}
            </li>
          )
        })}
    </ul>
  )
}

// ---------------------------------------------------------------------------
// In an order: Exit (all its pieces out to the courier) and Entry per piece.
// ---------------------------------------------------------------------------
export function OrderEntryExit({ order, moves, onChanged, onError }) {
  const mine = useMemo(() => moves.filter((x) => x.order_id === order.id), [moves, order.id])
  const byItem = useMemo(() => movesByItem(mine), [mine])
  const items = order.order_items || []
  const leftOut = items.reduce((n, it) => n + lineLeftOut(it, byItem), 0)
  const exchangeOut = items.some((it) => it.exchanged_from && lineLeftOut(it, byItem) > 0)
  const [day, setDay] = useState('')
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(false)
  const log = useMemo(() => [...mine].sort((a, b) => String(a.at).localeCompare(String(b.at))), [mine])
  // Nothing left to do: every piece out, and every piece that was to come
  // back (an exchange's old one, one handed back or returned) logged back.
  // ↩ Entry only on a piece that is to come back (returned, exchanged, partly
  // delivered, handed back at the door) — not one the customer kept, and
  // not before it has gone out (↗ Exit).
  const wentOut = (it) => (byItem[it.key]?.out || 0) + (byItem[it.key]?.outEx || 0) > 0
  const comesBack = (it) => backLines(order).includes(it) && wentOut(it)
  const done = log.length > 0 && leftOut === 0 && !order.partial_check
    && backLines(order).every((it) => (byItem[it.key]?.back || 0) >= owedBack(order, it))

  const run = async (fn) => {
    setBusy(true)
    const { error } = await fn()
    setBusy(false)
    if (error) onError?.(error)
    else onChanged?.()
    return !error
  }

  if (done && !open) {
    // One line: what went out and came back, in order. Details for the rest.
    const steps = log.length <= 3
      ? log.map((x) => `${shortName(x.product_name)} ${x.direction === 'exit' ? 'out' : 'back'} ${shortDay(x.at)}`).join(' → ')
      : `${log.filter((x) => x.direction === 'exit').length} out · ${log.filter((x) => x.direction === 'entry').length} back · last ${shortDay(log[log.length - 1].at)}`
    return (
      <section className="osec ee-sec">
        <div className="osec-label mono">ENTRY / EXIT</div>
        <div className="ee-sum mono">
          <span><span className="ee-done">✓ Done</span> · {steps}</span>
          <button type="button" className="ee-more" onClick={() => setOpen(true)}>Details</button>
        </div>
      </section>
    )
  }

  return (
    <section className="osec ee-sec">
      <div className="osec-label mono">
        ENTRY / EXIT{' '}
        <InfoTip>
          <p>Your own log of what physically left and came back. It doesn't change stock.</p>
          <p><b>Exit</b>: when you hand this order to the courier, tap it once. Every piece on it goes into Products → Entry / Exit under that day, at its price.</p>
          <p><b>Entry</b>: a piece came back (partly delivered, returned, exchanged)? Tap <b>↩ Entry</b> on that piece and pick why.</p>
          <p><b>Exchange</b>: when the new piece goes to the courier, tap Exit again: only the new piece goes out. When the old one comes back, tap <b>↩ Old … back</b>: it's logged as the old size.</p>
          <p>Did it on an earlier day and forgot to tap? Pick that date first. ↺ removes a line logged by mistake.</p>
        </InfoTip>
      </div>

      <div className="ee-row mono">
        {leftOut > 0 && order.status !== 'cancelled' ? (
          <button type="button" className="ee-exit" disabled={busy} onClick={() => run(() => markExit(order.id, day))}>
            ↗ Exit · {leftOut} {exchangeOut ? 'new exchange ' : ''}piece{leftOut === 1 ? '' : 's'} to courier
          </button>
        ) : (
          items.length > 0 && leftOut === 0 && <span className="ee-done">✓ All pieces exited</span>
        )}
        <label className="ee-day">
          <span>date</span>
          <input type="date" value={day || new Date().toLocaleDateString('en-CA')} max={new Date().toLocaleDateString('en-CA')} onChange={(e) => setDay(e.target.value === todayKey() ? '' : e.target.value)} />
        </label>
      </div>

      {/* Only the pieces that can still come back; the Items box above
          already says what each one was exchanged from. */}
      <EntryItems order={order} byItem={byItem} day={day} busy={busy} run={run} showWas={false} only={comesBack} owed={(it) => owedBack(order, it)} />

      {log.length > 0 && (
        // ↗ out, ↙ back — one line each, the date first.
        <ul className="ee-log mono">
          {log.map((x) => (
            <li key={x.id} className={x.direction}>
              <span>
                <b>{x.direction === 'exit' ? '↗' : '↙'}</b> {shortDay(x.at)} · {x.product_name} · {x.size}{x.qty > 1 ? ` ×${x.qty}` : ''}
                {moveTag(x) && <span className="ee-tag"> ({moveTag(x)})</span>}
              </span>
              <button type="button" className="oitem-recv undo" disabled={busy} title="Logged by mistake — remove" aria-label="Remove this line" onClick={() => run(() => undoMove(x.id))}>↺</button>
            </li>
          ))}
        </ul>
      )}
      {done && <button type="button" className="ee-more mono" onClick={() => setOpen(false)}>Hide</button>}
    </section>
  )
}


// ---------------------------------------------------------------------------
// Pickers on the Entry / Exit page: choose orders here, not in Orders.
// ---------------------------------------------------------------------------
const OPEN = ['pending', 'shipped']
const matches = (o, q) => {
  const t = q.trim().toLowerCase()
  if (!t) return true
  return [o.id, o.customer_name, o.customer_phone].some((v) => String(v || '').toLowerCase().includes(t))
}
const newest = (a, b) => String(b.created_at).localeCompare(String(a.created_at))
const piecesLeftOut = (o, byItem) => (o.order_items || []).reduce((n, it) => n + lineLeftOut(it, byItem), 0)
// An exchange's new piece not logged out yet: listed whatever the status.
const exchangeWaiting = (o, byItem) => (o.order_items || []).some((it) => it.exchanged_from && lineLeftOut(it, byItem) > 0)
const itemsLine = (o) => (o.order_items || []).map((it) => `${it.product_name} ${it.size} ×${lineQty(it)}${it.exchanged_from ? ` (was ${it.exchanged_from})` : ''}`).join(', ')

// The order's product photos (up to 3), so the right parcel is easy to spot.
function Thumbs({ order, byId }) {
  const srcs = (order.order_items || [])
    .map((it) => byId?.get(String(it.product_id))?.images?.[0])
    .filter(Boolean)
    .slice(0, 3)
  if (!srcs.length) return <span className="ee-thumbs empty" aria-hidden="true" />
  return (
    <span className="ee-thumbs" aria-hidden="true">
      {srcs.map((src, i) => <img key={i} src={imgUrl(src, { w: 100 })} alt="" loading="lazy" />)}
    </span>
  )
}

// Exit: tick the orders handed to the courier, then one tap.
export function ExitPicker({ orders, byItem, byId, day, onDone, onError, onClose }) {
  const [q, setQ] = useState('')
  const [all, setAll] = useState(false)
  const [picked, setPicked] = useState(() => new Set())
  const [busy, setBusy] = useState('')
  const list = useMemo(
    () => orders
      .filter((o) => o.status !== 'cancelled' && (all || OPEN.includes(o.status) || exchangeWaiting(o, byItem)) && piecesLeftOut(o, byItem) > 0 && matches(o, q))
      .sort(newest),
    [orders, byItem, all, q],
  )
  // How many delivered / returned orders the button would add.
  const olderCount = useMemo(
    () => orders.filter((o) => ['delivered', 'returned'].includes(o.status) && !exchangeWaiting(o, byItem) && piecesLeftOut(o, byItem) > 0 && matches(o, q)).length,
    [orders, byItem, q],
  )
  const chosen = list.filter((o) => picked.has(o.id))
  const pcs = chosen.reduce((n, o) => n + piecesLeftOut(o, byItem), 0)
  const toggle = (id) => setPicked((prev) => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next })

  async function go() {
    let done = 0
    let n = 0
    for (const o of chosen) {
      setBusy(`Logging ${done + 1} of ${chosen.length}…`)
      const out = await markExit(o.id, day)
      if (out.error) { onError?.(`${o.id}: ${out.error}`); break }
      n += out.n
      done++
    }
    setBusy('')
    onDone?.(done ? `Exit logged: ${n} piece${n === 1 ? '' : 's'} from ${done} order${done === 1 ? '' : 's'}.` : '')
  }

  return (
    <div className="ee-picker">
      <div className="ee-picker-head mono">
        <b>↗ EXIT · pick the orders handed to the courier</b>
        <button type="button" className="ab-no" onClick={onClose}>Close</button>
      </div>
      <div className="ee-picker-tools mono">
        <input className="ee-search" placeholder="Search name, phone, order no." value={q} onChange={(e) => setQ(e.target.value)} />
        <button type="button" className={`chip ee-older ${all ? 'on' : ''}`} aria-pressed={all} onClick={() => setAll((v) => !v)}>
          {all ? '✓ ' : ''}Show delivered ones too · {olderCount}
        </button>
        <button type="button" className="chip" onClick={() => setPicked(new Set(list.map((o) => o.id)))} disabled={!list.length}>All {list.length}</button>
        <button type="button" className="chip" onClick={() => setPicked(new Set())} disabled={!picked.size}>None</button>
      </div>
      {list.length === 0 ? (
        <div className="ab-empty mono">{q ? 'No order matches.' : all ? 'Every order is logged out.' : 'No pending or shipped order left to log out. Older ones: Show delivered ones too.'}</div>
      ) : (
        <ul className="ee-pick-list" data-lenis-prevent>
          {list.map((o) => (
            <li key={o.id}>
              <button type="button" className={`ee-pick ${picked.has(o.id) ? 'on' : ''}`} aria-pressed={picked.has(o.id)} onClick={() => toggle(o.id)}>
                <span className="ee-tick" aria-hidden="true">{picked.has(o.id) ? '✓' : ''}</span>
                <Thumbs order={o} byId={byId} />
                <span className="ee-pick-main">
                  <b>{o.customer_name}</b>
                  <span className="mono dim">{o.id} · {o.status} · {shortDay(o.created_at)}{exchangeWaiting(o, byItem) ? ' · exchange' : ''}</span>
                  <span className="mono ee-pick-items">{itemsLine(o)}</span>
                </span>
                <span className="mono ee-pick-n">{piecesLeftOut(o, byItem)} pc</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="ee-picker-foot mono">
        {busy || (chosen.length ? `${chosen.length} order${chosen.length === 1 ? '' : 's'} · ${pcs} piece${pcs === 1 ? '' : 's'}` : 'Tap orders to tick them')}
        <button type="button" className="ee-exit" disabled={!chosen.length || Boolean(busy)} onClick={go}>
          ↗ Exit{chosen.length ? ` ${pcs} pc` : ''}
        </button>
      </div>
    </div>
  )
}

// Entry: find the order, open it, tap ↩ Entry on the piece that came back.
// The pieces of an order that can come back: an exchange's old piece, one
// handed back at the door, or every piece of a returned parcel. A partly
// delivered order not yet told which piece: all of them.
export function backLines(o) {
  const items = o.order_items || []
  if (o.status === 'returned') return items
  const some = items.filter((it) => it.exchanged_from || Number(it.rejected_qty) > 0 || backCounts(it, o.status).expected > 0)
  if (some.length) return some
  return isPartlyDelivered(o) ? items : []
}

// Entry: only orders with an exchange, a return, or partly delivered — and
// in each, only the pieces that come back.
export function EntryPicker({ orders, byItem, byId, day, onChanged, onError, onClose }) {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(null)
  const [busy, setBusy] = useState(false)
  const list = useMemo(() => {
    const out = orders.filter((o) => {
      if (o.status === 'cancelled') return false
      const lines = backLines(o)
      // Something left to log back on them.
      if (!lines.some((it) => lineQty(it) - (byItem[it.key]?.back || 0) > 0)) return false
      return matches(o, q)
    })
    return out.sort(newest).slice(0, 300)
  }, [orders, byItem, q])
  const kind = (o) => (o.status === 'returned' ? 'returned' : (o.order_items || []).some((it) => it.exchanged_from) ? 'exchange' : 'partly delivered')

  const run = async (fn) => {
    setBusy(true)
    const { error } = await fn()
    setBusy(false)
    if (error) onError?.(error)
    else onChanged?.()
    return !error
  }

  return (
    <div className="ee-picker">
      <div className="ee-picker-head mono">
        <b>↩ ENTRY · which order did pieces come back from?</b>
        <button type="button" className="ab-no" onClick={onClose}>Close</button>
      </div>
      <div className="ee-picker-tools mono">
        <input className="ee-search" placeholder="Search name, phone, order no." value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {list.length === 0 ? (
        <div className="ab-empty mono">{q ? 'No exchange, return or partly delivered order matches.' : 'No exchange, return or partly delivered order with a piece to log back.'}</div>
      ) : (
        <ul className="ee-pick-list" data-lenis-prevent>
          {list.map((o) => (
            <li key={o.id}>
              <button type="button" className={`ee-pick ${open === o.id ? 'on' : ''}`} aria-expanded={open === o.id} onClick={() => setOpen(open === o.id ? null : o.id)}>
                <Thumbs order={{ order_items: backLines(o) }} byId={byId} />
                <span className="ee-pick-main">
                  <b>{o.customer_name}</b>
                  <span className="mono dim">{o.id} · <b className="ee-kind">{kind(o)}</b> · {shortDay(o.created_at)}</span>
                  <span className="mono ee-pick-items">{itemsLine({ order_items: backLines(o) })}</span>
                </span>
                <span className="mono ee-pick-n">{open === o.id ? '▴' : '▾'}</span>
              </button>
              {open === o.id && (
                <div className="ee-pick-open">
                  <EntryItems order={o} byItem={byItem} day={day} busy={busy} run={run} only={(it) => backLines(o).includes(it)} />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Products → Entry / Exit: one day's exits and entries, in pieces and taka,
// and the last 30 days at a glance.
// ---------------------------------------------------------------------------
export default function EntryExitReport({ moves, products, orders = [], error, onOpenOrder, onChanged, onError }) {
  const [day, setDay] = useState(todayKey)
  const [picking, setPicking] = useState(null) // 'exit' | 'entry'
  const [note, setNote] = useState('')
  const allByItem = useMemo(() => movesByItem(moves), [moves])
  // A day before today picked above: what's logged now goes on that day.
  const logDay = day === todayKey() ? '' : day
  const byId = useMemo(() => new Map(products.map((p) => [String(p.id), p])), [products])
  const shown = useMemo(() => moves.filter((x) => dayKey(x.at) === day), [moves, day])
  const outs = shown.filter((x) => x.direction === 'exit')
  const ins = shown.filter((x) => x.direction === 'entry')
  const sum = (list, f) => list.reduce((n, x) => n + f(x), 0)
  const pcs = (list) => sum(list, (x) => Number(x.qty) || 0)
  const value = (list) => sum(list, (x) => (Number(x.qty) || 0) * (Number(x.price) || 0))
  const orderCount = (list) => new Set(list.map((x) => x.order_id)).size
  const days = useMemo(() => dayTotals(moves.filter((x) => dayKey(x.at) >= shiftDay(todayKey(), -29))), [moves])

  // One line per order: who and which order, then its pieces.
  const ordersById = useMemo(() => new Map(orders.map((o) => [o.id, o])), [orders])
  const byOrder = (rows) => {
    const m = new Map()
    for (const x of rows) {
      const g = m.get(x.order_id) || { order_id: x.order_id, moves: [] }
      g.moves.push(x)
      m.set(x.order_id, g)
    }
    return [...m.values()]
  }

  // ✕ on an order's line: asks once, then removes all of its lines there.
  const [removing, setRemoving] = useState(null) // `${list}:${order_id}` asked about
  const [removeBusy, setRemoveBusy] = useState(false)
  async function remove(moves) {
    setRemoveBusy(true)
    let failed = null
    for (const x of moves) {
      const { error } = await undoMove(x.id)
      if (error) { failed = error; break }
    }
    setRemoveBusy(false)
    setRemoving(null)
    if (failed) onError?.(failed)
    await onChanged?.()
  }

  const list = (rows, empty, key) =>
    rows.length === 0 ? (
      <div className="ab-empty mono">{empty}</div>
    ) : (
      <ul className="dmg-list">
        {byOrder(rows).map((g) => {
          const o = ordersById.get(g.order_id)
          const srcs = g.moves.map((x) => byId.get(String(x.product_id))?.images?.[0]).filter(Boolean).slice(0, 3)
          const value = g.moves.reduce((n, x) => n + (Number(x.qty) || 0) * (Number(x.price) || 0), 0)
          const ask = `${key}:${g.order_id}`
          return (
            <li key={ask} className="dmg-row ee-order-row">
              <span className="ee-thumbs" aria-hidden="true">
                {srcs.length ? srcs.map((src, i) => <img key={i} src={imgUrl(src, { w: 100 })} alt="" loading="lazy" />) : <span className="ee-thumbs empty" />}
              </span>
              <span className="dmg-main">
                <span className="ee-who">
                  <b>{o?.customer_name || 'Order'}</b>
                  <button type="button" className="dmg-order mono" onClick={() => onOpenOrder?.(g.order_id)}>{g.order_id}</button>
                </span>
                <span className="mono dim ee-what">
                  {g.moves.map((x) => `${x.product_name} ${x.size} ×${x.qty}${moveLabel(x) ? ` (${moveLabel(x)})` : ''}`).join(', ')}
                </span>
              </span>
              <span className="dmg-money mono"><b>{taka(value)}</b></span>
              {removing === ask ? (
                <span className="ee-remove-ask mono">
                  Remove {g.moves.length > 1 ? `these ${g.moves.length}` : 'it'}?
                  <button type="button" className="ab-yes" disabled={removeBusy} onClick={() => remove(g.moves)}>{removeBusy ? '…' : 'Yes'}</button>
                  <button type="button" className="ab-no" onClick={() => setRemoving(null)}>No</button>
                </span>
              ) : (
                <button type="button" className="ee-x" aria-label={`Remove ${g.order_id}`} title="Logged by mistake — remove" onClick={() => setRemoving(ask)}>✕</button>
              )}
            </li>
          )
        })}
      </ul>
    )

  return (
    <div className="dmg sm ee">
      <div className="sm-day mono">
        <button type="button" className="chip" onClick={() => setDay((d) => shiftDay(d, -1))} aria-label="Day before">←</button>
        <input type="date" className="sm-date" value={day} max={todayKey()} onChange={(e) => e.target.value && setDay(e.target.value)} />
        <b className="sm-label">{dayLabel(day)}</b>
        <button type="button" className="chip" disabled={day >= todayKey()} onClick={() => setDay((d) => shiftDay(d, 1))} aria-label="Day after">→</button>
      </div>

      {error && <div className="err-banner mono">{error}</div>}

      <div className="ee-actions mono">
        <button type="button" className={`ee-exit ${picking === 'exit' ? 'on' : ''}`} onClick={() => { setPicking(picking === 'exit' ? null : 'exit'); setNote('') }}>↗ Exit</button>
        <button type="button" className={`ee-entry-big ${picking === 'entry' ? 'on' : ''}`} onClick={() => { setPicking(picking === 'entry' ? null : 'entry'); setNote('') }}>↩ Entry</button>
        {logDay && <span className="dim">logs on {dayLabel(day)}</span>}
      </div>
      {note && <div className="bulk-note mono ee-note">{note}</div>}

      {picking === 'exit' && (
        <ExitPicker
          orders={orders}
          byItem={allByItem}
          byId={byId}
          day={logDay}
          onError={onError}
          onClose={() => setPicking(null)}
          onDone={async (msg) => { await onChanged?.(); setNote(msg); setPicking(null) }}
        />
      )}
      {picking === 'entry' && (
        <EntryPicker orders={orders} byItem={allByItem} byId={byId} day={logDay} onChanged={onChanged} onError={onError} onClose={() => setPicking(null)} />
      )}

      <div className="dmg-kpis">
        <div className="dmg-kpi"><span className="mono">EXIT</span><b>{pcs(outs)} pc</b><em className="mono">{taka(value(outs))} · {orderCount(outs)} order{orderCount(outs) === 1 ? '' : 's'}</em></div>
        <div className="dmg-kpi"><span className="mono">ENTRY</span><b>{pcs(ins)} pc</b><em className="mono">{taka(value(ins))} · {orderCount(ins)} order{orderCount(ins) === 1 ? '' : 's'}</em></div>
      </div>

      <AdminBox wide title="EXIT · TO COURIER" tip="Pieces you logged out this day: Exit on an order (or on ticked orders in Orders → Select). Tap an order number to open it.">
        {list(outs, 'Nothing logged out this day.', 'out')}
      </AdminBox>

      <AdminBox wide title="ENTRY · CAME BACK" tip="Pieces you logged back this day: ↩ Entry on a piece in an order — partly delivered, returned or exchanged.">
        {list(ins, 'Nothing logged back this day.', 'in')}
      </AdminBox>

      <AdminBox wide title="LAST 30 DAYS" tip="Each day with something logged. Tap a day to see it above.">
        {days.length === 0 ? (
          <div className="ab-empty mono">Nothing logged yet.</div>
        ) : (
          <table className="ee-days mono">
            <thead>
              <tr><th>Day</th><th>Exit</th><th>৳ out</th><th>Entry</th><th>৳ back</th></tr>
            </thead>
            <tbody>
              {days.map((d) => (
                <tr key={d.day} className={d.day === day ? 'on' : ''} onClick={() => setDay(d.day)}>
                  <td>{dayLabel(d.day)}</td>
                  <td>{d.outPcs}</td>
                  <td>{taka(d.outValue)}</td>
                  <td>{d.inPcs}</td>
                  <td>{taka(d.inValue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </AdminBox>
    </div>
  )
}
