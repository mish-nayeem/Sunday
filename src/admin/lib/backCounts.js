// Pieces coming back from a delivery (20261208120000_door_returns_come_back):
// handed back at the door (✕), or the whole order "returned". They're off
// the sale but go into stock only when received — good ones into stock,
// damaged ones not (Products → Damaged). Each line of orders.items counts
// them: back_due (still on the way), back_received_qty, back_damaged_qty.
export function backCounts(it) {
  const coming = Math.max(0, Number(it.back_due) || 0)
  const good = Number(it.back_received_qty) || 0
  const damaged = Number(it.back_damaged_qty) || 0
  return { expected: coming + good + damaged, good, damaged, coming }
}

// How many pieces of an order are still on their way back.
export function comingBackOf(o) {
  return (o.order_items || []).reduce((n, it) => n + backCounts(it).coming, 0)
}

// Delivered, but not all of it: the courier said "partly delivered"
// (partial_check, until the admin says which pieces came back), or a piece
// was handed back at the door.
export function isPartlyDelivered(o) {
  if (o?.status !== 'delivered') return false
  if (o.partial_check || /partial/i.test(String(o.courier_status || ''))) return true
  return (o.order_items || []).some((it) => Number(it.rejected_qty) > 0)
}
