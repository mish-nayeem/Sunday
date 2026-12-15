// The courier clock's queue: settled parcels must not hold the front of it
// (orders stuck on "shipped" while Steadfast said delivered).
import { describe, it, expect } from 'vitest'
import { settled, splitBatch, FINAL_ORDER_STATUSES } from '../../supabase/functions/_shared/courierSync.ts'

describe('courier sync queue', () => {
  it('knows when a parcel is done with', () => {
    for (const s of ['delivered', 'Delivered', 'delivered_approval_pending', 'partial_delivered', 'partial_delivered_approval_pending', 'cancelled', 'cancelled_approval_pending', 'pickup_cancelled', 'returned', 'paid_return']) {
      expect(settled(s), s).toBe(true)
    }
    for (const s of ['booked', 'in_review', 'pending', 'hold', 'in_transit', 'unknown', '']) {
      expect(settled(s), s).toBe(false)
    }
  })

  it('a batch full of settled parcels still moves them all to the back', () => {
    const rows = [
      ...Array.from({ length: 40 }, (_, i) => ({ id: `D${i}`, courier_status: 'delivered' })),
    ]
    const { ask, skip } = splitBatch(rows)
    expect(ask).toHaveLength(0)
    expect(skip).toHaveLength(40)
  })

  it('splits a mixed batch: asks the open ones, moves the settled ones on', () => {
    const { ask, skip } = splitBatch([
      { id: 'A', courier_status: 'in_review' },
      { id: 'B', courier_status: 'delivered_approval_pending' },
      { id: 'C', courier_status: null },
      { id: 'D', courier_status: 'returned' },
    ])
    expect(ask.map((o) => o.id)).toEqual(['A', 'C'])
    expect(skip.map((o) => o.id)).toEqual(['B', 'D'])
  })

  it('finished orders are left out of the batch', () => {
    expect(FINAL_ORDER_STATUSES).toEqual(['delivered', 'cancelled', 'returned'])
  })
})
