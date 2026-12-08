import { useEffect, useMemo, useState } from 'react'
import AdminBox from './AdminBox.jsx'
import { imgUrl } from '../lib/images.js'
import { fetchStockMoves } from '../lib/admin.js'
import './damaged-pieces.css'

// Products / Inventory → Stock in / out: day by day, which pieces left stock
// and which came back into it, and why. Read from the stock log the
// database keeps on every change (stock_moves).

const REASONS = {
  sold: { out: 'Sold', in: 'Sold (back)' },
  // A status change: an order delivered under the old rule (manual orders)
  // or back on takes its pieces; cancelled puts them back.
  status: { out: 'Order out', in: 'Order cancelled' },
  came_back: { out: 'Came back (fix)', in: 'Came back' },
  undo_back: { out: 'Undo came back', in: 'Undo came back' },
  order_deleted: { out: 'Order deleted', in: 'Order deleted' },
  exchange: { out: 'Exchange / return', in: 'Exchange / return' },
  edit: { out: 'Edited by hand', in: 'Added by hand' },
  new: { out: 'New product', in: 'New product' },
  other: { out: 'Other', in: 'Other' },
}

export const reasonText = (reason, delta) => (REASONS[reason] || REASONS.other)[delta < 0 ? 'out' : 'in']

const dayStart = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x }
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x }
const dayLabel = (d) => {
  const today = dayStart(new Date())
  if (d.getTime() === today.getTime()) return 'Today'
  if (d.getTime() === addDays(today, -1).getTime()) return 'Yesterday'
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
}
const time = (iso) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })

// One row per product, size and reason, with the pieces added up.
export function groupMoves(rows) {
  const m = new Map()
  for (const r of rows) {
    const dir = r.delta < 0 ? 'out' : 'in'
    const k = `${dir}|${r.product_id}|${r.size}|${r.reason}`
    const e = m.get(k) || { dir, product_id: r.product_id, name: r.product_name, size: r.size, reason: r.reason, qty: 0, last: r.at }
    e.qty += Math.abs(r.delta)
    if (r.at > e.last) e.last = r.at
    m.set(k, e)
  }
  const all = [...m.values()].sort((a, b) => b.qty - a.qty || String(b.last).localeCompare(String(a.last)))
  return { out: all.filter((e) => e.dir === 'out'), in: all.filter((e) => e.dir === 'in') }
}

export default function StockMoves({ products }) {
  const [day, setDay] = useState(() => dayStart(new Date()))
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const byId = useMemo(() => new Map(products.map((p) => [String(p.id), p])), [products])

  useEffect(() => {
    let live = true
    setLoading(true)
    fetchStockMoves(day.toISOString(), addDays(day, 1).toISOString()).then(({ rows: r, error: e }) => {
      if (!live) return
      setRows(r)
      setError(e || '')
      setLoading(false)
    })
    return () => { live = false }
  }, [day])

  const groups = useMemo(() => groupMoves(rows), [rows])
  const outN = groups.out.reduce((n, e) => n + e.qty, 0)
  const inN = groups.in.reduce((n, e) => n + e.qty, 0)
  const isToday = day.getTime() === dayStart(new Date()).getTime()

  const list = (items, empty) =>
    items.length === 0 ? (
      <div className="ab-empty mono">{loading ? 'Loading…' : empty}</div>
    ) : (
      <ul className="dmg-list">
        {items.map((e) => {
          const p = byId.get(String(e.product_id))
          return (
            <li key={`${e.dir}-${e.product_id}-${e.size}-${e.reason}`} className="dmg-row">
              <span className="dmg-thumb">{p?.images?.[0] && <img src={imgUrl(p.images[0], { w: 120 })} alt="" loading="lazy" />}</span>
              <span className="dmg-main">
                <b>{p?.name || e.name || e.product_id}</b>
                <span className="mono dim">size {e.size} · {reasonText(e.reason, e.dir === 'out' ? -1 : 1)} · last {time(e.last)}</span>
              </span>
              <span className={`dmg-money mono sm-qty ${e.dir}`}><b>{e.dir === 'out' ? '−' : '+'}{e.qty}</b></span>
            </li>
          )
        })}
      </ul>
    )

  return (
    <div className="dmg sm">
      <div className="sm-day mono">
        <button type="button" className="chip" onClick={() => setDay((d) => addDays(d, -1))} aria-label="Day before">←</button>
        <input
          type="date"
          className="sm-date"
          value={`${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`}
          max={new Date().toLocaleDateString('en-CA')}
          onChange={(e) => { if (e.target.value) setDay(dayStart(new Date(`${e.target.value}T00:00:00`))) }}
        />
        <b className="sm-label">{dayLabel(day)}</b>
        <button type="button" className="chip" disabled={isToday} onClick={() => setDay((d) => addDays(d, 1))} aria-label="Day after">→</button>
      </div>

      {error && <div className="err-banner mono">{error}</div>}

      <div className="dmg-kpis">
        <div className="dmg-kpi"><span className="mono">OUT OF STOCK</span><b>{outN} pc</b><em className="mono">sold, orders back on, taken off by hand</em></div>
        <div className="dmg-kpi"><span className="mono">INTO STOCK</span><b>{inN} pc</b><em className="mono">came back, cancelled, restocked</em></div>
        <div className="dmg-kpi"><span className="mono">NET</span><b>{inN - outN > 0 ? '+' : ''}{inN - outN} pc</b></div>
      </div>

      <AdminBox
        wide
        title="WENT OUT"
        tip={
          <>
            <p>Pieces that left stock this day: sold on an order (website or manual), an order set back on after being cancelled, or stock lowered by hand.</p>
            <p>Each line adds up one product, one size, one reason.</p>
          </>
        }
      >
        {list(groups.out, 'Nothing went out of stock this day.')}
      </AdminBox>

      <AdminBox
        wide
        title="CAME IN"
        tip={
          <>
            <p>Pieces that went back into stock this day: <b>Came back</b> (received back from the courier with +1 in stock), <b>Order cancelled</b>, an exchange, or stock added by hand.</p>
            <p>Pieces still on their way back aren't here yet. They show under Orders → COMING BACK until they're received.</p>
          </>
        }
      >
        {list(groups.in, 'Nothing came into stock this day.')}
      </AdminBox>
    </div>
  )
}
