// The follow-up email to an abandoned cart (Orders → Abandoned cart →
// Email): a ready draft the admin can change before it goes. Sent in the
// SUNDAY letter style by send-customer-email. As on Pause.

const SITE = 'https://sundayclothin.com'

// The checkout saves each piece as product_name; older carts said name.
const pieceName = (it) => it.product_name || it.name || 'A piece'

export function cartFollowUp(cart) {
  const name = String(cart?.customer_name || '').trim().split(/\s+/)[0]
  const items = (cart?.items || [])
    .map((it) => `• ${pieceName(it)}${it.size ? ` (${it.size})` : ''}${Number(it.qty) > 1 ? ` × ${it.qty}` : ''}`)
    .join('\n')
  const subject = 'Your SUNDAY bag is waiting'
  const text = [
    `Hi${name ? ` ${name}` : ''},`,
    `You left ${(cart?.items || []).length === 1 ? 'this' : 'these'} in your bag at SUNDAY:\n${items}`,
    `They're still here, but sizes go fast. Finish your order here: ${SITE}/cart`,
    "A question about the size, the fit or delivery? Just reply to this email and we'll help.",
    '— SUNDAY',
  ].join('\n\n')
  return { subject, text }
}

export { pieceName }
