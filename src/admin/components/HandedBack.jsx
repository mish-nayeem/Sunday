import { useMemo, useState } from 'react'
import AdminBox from './AdminBox.jsx'
import { imgUrl } from '../lib/images.js'
import { REJECT_REASONS, unsold } from '../lib/admin.js'
import './damaged-pieces.css'

// Products / Inventory → Handed back: pieces customers handed back to the
// rider at the door (✕ on an order's item), by product and by reason — a
// size chart that runs small, or a photo that sells something the piece
// isn't, shows up here first. Read from the orders already loaded.

const RANGES = [
  { key: 'all', label: 'All time' },
  { key: 'month', label: 'This month' },
  { key: '90', label: 'Last 90 days' },
]

const taka = (n) => '৳ ' + Math.round(Number(n || 0)).toLocaleString()
const reasonLabel = (k) => REJECT_REASONS.find((r) => r.key === k)?.label || 'Other'

// Every line with pieces handed back at the door, newest first.
export function handedBackLines(orders) {
  const out = []
  for (const o of orders) {
    if (unsold(o)) continue
    for (const it of o.order_items || []) {
      const qty = Number(it.rejected_qty) || 0
      if (!qty) continue
      out.push({ order: o, item: it, qty, reason: it.reject_reason || 'other', at: o.created_at, value: Number(it.price) * qty })
    }
  }
  return out.sort((a, b) => String(b.at).localeCompare(String(a.at)))
}

export default function HandedBack({ orders, products, onOpenOrder }) {
  const [range, setRange] = useState('all')
  const byId = useMemo(() => new Map(products.map((p) => [String(p.id), p])), [products])
  const lines = useMemo(() => handedBackLines(orders), [orders])

  const shown = useMemo(() => {
    if (range === 'all') return lines
    const now = new Date()
    const since = range === 'month' ? new Date(now.getFullYear(), now.getMonth(), 1).getTime() : Date.now() - 90 * 86400000
    return lines.filter((l) => new Date(l.at).getTime() >= since)
  }, [lines, range])

  const pieces = shown.reduce((n, l) => n + l.qty, 0)
  const value = shown.reduce((n, l) => n + l.value, 0)
  const reasons = REJECT_REASONS.map((r) => ({ ...r, n: shown.filter((l) => l.reason === r.key).reduce((a, l) => a + l.qty, 0) })).filter((r) => r.n)

  // By product: which come back most, and the reasons.
  const byProduct = useMemo(() => {
    const m = new Map()
    for (const l of shown) {
      const k = String(l.item.product_id)
      const e = m.get(k) || { product: byId.get(k), name: l.item.product_name, qty: 0, reasons: new Map(), sizes: new Map() }
      e.qty += l.qty
      e.reasons.set(l.reason, (e.reasons.get(l.reason) || 0) + l.qty)
      e.sizes.set(l.item.size, (e.sizes.get(l.item.size) || 0) + l.qty)
      m.set(k, e)
    }
    return [...m.values()].sort((a, b) => b.qty - a.qty)
  }, [shown, byId])

  return (
    <div className="dmg">
      <div className="dmg-range chips mono">
        {RANGES.map((r) => (
          <button key={r.key} type="button" className={`chip ${range === r.key ? 'on' : ''}`} onClick={() => setRange(r.key)}>{r.label.toUpperCase()}</button>
        ))}
      </div>

      <div className="dmg-kpis">
        <div className="dmg-kpi"><span className="mono">PIECES HANDED BACK</span><b>{pieces}</b></div>
        <div className="dmg-kpi"><span className="mono">SALES LOST</span><b>{taka(value)}</b><em className="mono">what they'd have sold for</em></div>
        <div className="dmg-kpi"><span className="mono">TOP REASON</span><b style={{ fontSize: 16 }}>{reasons.length ? [...reasons].sort((a, b) => b.n - a.n)[0].label : '—'}</b></div>
      </div>

      <AdminBox
        wide
        title="BY PRODUCT"
        tip={
          <>
            <p>Pieces customers handed back to the rider at the door — ✕ on an item in an order, with the reason picked there.</p>
            <p>Many "size didn't fit" on one product: check its size chart. Many "didn't like it": check its photos and description.</p>
          </>
        }
      >
        {byProduct.length === 0 ? (
          <div className="ab-empty mono">Nothing handed back{range === 'all' ? ' yet' : ' in these dates'}.</div>
        ) : (
          <ul className="dmg-list">
            {byProduct.map((e) => (
              <li key={e.name} className="dmg-row">
                <span className="dmg-thumb">{e.product?.images?.[0] && <img src={imgUrl(e.product.images[0], { w: 120 })} alt="" loading="lazy" />}</span>
                <span className="dmg-main">
                  <b>{e.name}</b>
                  <span className="mono dim">{[...e.sizes].map(([s, n]) => `${s} × ${n}`).join(', ')}</span>
                  <span className="mono">{[...e.reasons].sort((a, b) => b[1] - a[1]).map(([r, n]) => `${reasonLabel(r)} ${n}`).join(' · ')}</span>
                </span>
                <span className="dmg-money mono"><b>{e.qty} pc</b></span>
              </li>
            ))}
          </ul>
        )}
      </AdminBox>

      {shown.length > 0 && (
        <AdminBox wide title="EVERY ONE" tip="Each piece handed back, newest first. Tap the order number to open it.">
          <ul className="dmg-list">
            {shown.map((l) => (
              <li key={`${l.order.id}-${l.item.id}`} className="dmg-row">
                <span className="dmg-thumb">
                  {byId.get(String(l.item.product_id))?.images?.[0] && <img src={imgUrl(byId.get(String(l.item.product_id)).images[0], { w: 120 })} alt="" loading="lazy" />}
                </span>
                <span className="dmg-main">
                  <b>{l.item.product_name}</b>
                  <span className="mono dim">size {l.item.size} · × {l.qty} · {reasonLabel(l.reason)}</span>
                  <span className="mono">
                    <button type="button" className="dmg-order" onClick={() => onOpenOrder?.(l.order.id)}>{l.order.id}</button>
                    {l.order.customer_name ? ` · ${l.order.customer_name}` : ''}
                  </span>
                </span>
                <span className="dmg-money mono"><span className="dim">{taka(l.value)}</span></span>
              </li>
            ))}
          </ul>
        </AdminBox>
      )}
    </div>
  )
}
