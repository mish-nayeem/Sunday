import { describe, expect, it } from 'vitest'
import { cartFollowUp } from '../../src/admin/lib/cartFollowUp.js'

describe('abandoned cart follow-up email', () => {
  it('greets by first name and lists what was left, with sizes', () => {
    const { subject, text } = cartFollowUp({
      customer_name: 'Rafi Ahmed',
      // The checkout saves product_name; an older cart said name.
      items: [{ product_name: 'Oversized Tee', size: 'M', qty: 1 }, { name: 'Wide Pant', size: 'L', qty: 2 }],
    })
    expect(subject).toBe('Your SUNDAY bag is waiting')
    expect(text).toMatch(/^Hi Rafi,/)
    expect(text).toContain('• Oversized Tee (M)')
    expect(text).toContain('• Wide Pant (L) × 2')
    expect(text).toContain('https://sundayclothin.com/cart')
  })

  it('no name: just "Hi,"; one piece: "this"', () => {
    const { text } = cartFollowUp({ items: [{ product_name: 'Tee', qty: 1 }] })
    expect(text).toMatch(/^Hi,/)
    expect(text).toContain('You left this in your bag')
  })
})
