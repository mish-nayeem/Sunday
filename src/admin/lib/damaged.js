// The pieces that came back faulty or damaged (Products / Inventory →
// Damaged): from each resolved return request, the resolution's pieces
// marked `damaged: true` by admin_process_return. They're never restocked,
// so what they cost to make is the production loss. As on PAUSE.

export const taka = (n) => '৳ ' + Math.round(Number(n || 0)).toLocaleString()

// returns: the admin's order_returns rows; byId: Map of product id → product;
// orders: the panel's orders, for pieces of a delivery that came back (handed
// back at the door, or the whole order returned) and were received damaged.
export function damagedPieces(returns, byId, orders = []) {
  const out = []
  for (const r of returns) {
    if (r.status !== 'resolved') continue
    const res = r.resolution || {}
    for (const x of Array.isArray(res.items) ? res.items : []) {
      if (!x?.damaged) continue
      const p = byId.get(String(x.product_id))
      const size = x.size || x.from_size || ''
      const qty = Number(x.qty) || 0
      const price = Number(x.price ?? x.from_price ?? p?.price) || 0
      const cost = p?.cost == null || p.cost === '' ? null : Number(p.cost)
      const fresh = res.action === 'exchange' && String(x.to_product_id || x.product_id) === String(x.product_id) && x.to_size === x.from_size
      const outcome = res.action === 'refund'
        ? `Refunded${Number(res.refund) ? ` ${taka(res.refund)}` : ''}`
        : fresh ? 'Fresh copy sent'
          : `Exchanged for ${x.to_product_name && String(x.to_product_id) !== String(x.product_id) ? `${x.to_product_name} ` : ''}${x.to_size || ''}`.trim()
      out.push({
        key: `${r.id}-${x.item_id}-${size}`,
        at: r.resolved_at || res.at || r.created_at,
        orderId: r.order_id,
        customer: r.orders?.customer_name || '',
        reason: r.reason,
        note: r.details || '',
        product: p,
        name: x.product_name || p?.name || 'Product',
        variant: p?.variant || '',
        size, qty, price, cost, outcome,
      })
    }
  }
  for (const o of orders) {
    for (const it of o.order_items || []) {
      const qty = Number(it.back_damaged_qty) || 0
      if (!qty) continue
      const p = byId.get(String(it.product_id))
      out.push({
        key: `o-${o.id}-${it.id}`,
        at: o.created_at,
        orderId: o.id,
        customer: o.customer_name || '',
        reason: o.status === 'returned' ? 'Order returned' : 'Handed back at the door',
        note: '',
        product: p,
        name: it.product_name || p?.name || 'Product',
        variant: p?.variant || '',
        size: it.size,
        qty,
        price: Number(it.price) || 0,
        cost: p?.cost == null || p.cost === '' ? null : Number(p.cost),
        outcome: 'Came back damaged',
      })
    }
  }
  return out.sort((a, b) => String(b.at).localeCompare(String(a.at)))
}
