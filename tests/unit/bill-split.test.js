import { describe, it, expect } from 'vitest'
import { splitBill, BILL, monthLabel } from '../../src/admin/lib/billSplit.js'

const m = (pause, sunday, more = {}) => ({ pause_egress_gb: pause, sunday_egress_gb: sunday, ...more })

describe('the Supabase bill, rule 5', () => {
  it('PAUSE 120 GB, SUNDAY 40 GB: $20.62 and $14.38, $35 in all', () => {
    const s = splitBill(m(120, 40))
    expect(s.bill).toBe(35)
    expect(s.pause.server).toBe(5)
    expect(s.pause.fixed).toBe(6.25)
    expect(s.pause.use).toBe(9.37)
    expect(s.sunday.use).toBe(3.13)
    expect(s.sunday.total).toBe(14.38)
    expect(s.pause.total).toBe(20.62)
    expect(s.pause.total + s.sunday.total).toBeCloseTo(35, 2)
    // Each shop's lines add up to its total.
    for (const k of ['pause', 'sunday']) expect(s[k].server + s[k].fixed + s[k].use + s[k].overage + s[k].extra).toBeCloseTo(s[k].total, 2)
  })

  it('the same use: $17.50 each; nothing typed in yet: half each too', () => {
    expect(splitBill(m(80, 80)).pause.total).toBe(17.5)
    expect(splitBill(m(80, 80)).sunday.total).toBe(17.5)
    expect(splitBill(m(0, 0)).sunday.total).toBe(17.5)
  })

  it('never under $11.25 or over $23.75 inside the plan', () => {
    expect(splitBill(m(100, 0)).pause.total).toBe(23.75)
    expect(splitBill(m(100, 0)).sunday.total).toBe(11.25)
  })

  it('past 250 GB: whoever went past their 125 GB pays the extra', () => {
    const s = splitBill(m(220, 80))
    expect(s.overGb.egress).toBe(50)
    expect(s.pause.overage).toBeCloseTo(50 * BILL.egressPrice, 2)
    expect(s.sunday.overage).toBe(0)
    expect(s.bill).toBeCloseTo(35 + 4.5, 2)
    expect(s.pause.total + s.sunday.total).toBeCloseTo(s.bill, 2)
  })

  it('both past their half: the extra by how far each went', () => {
    const s = splitBill(m(160, 140))
    expect(s.pause.overage).toBeCloseTo(4.5 * 35 / 50, 2)
    expect(s.sunday.overage).toBeCloseTo(4.5 * 15 / 50, 2)
  })

  it('cached egress counts towards the share and has its own allowance', () => {
    const s = splitBill(m(40, 40, { pause_cached_gb: 300, sunday_cached_gb: 0 }))
    expect(s.share.pause).toBeCloseTo(340 / 380, 5)
    expect(s.overGb.cached).toBe(50)
    expect(s.pause.overage).toBeCloseTo(50 * BILL.cachedPrice, 2)
    expect(s.sunday.overage).toBe(0)
  })

  it('another extra on the bill: by share, or all to the shop named', () => {
    expect(splitBill(m(120, 40, { extra_usd: 4 })).sunday.extra).toBe(1)
    const named = splitBill(m(120, 40, { extra_usd: 4, extra_shop: 'sunday' }))
    expect(named.sunday.extra).toBe(4)
    expect(named.pause.extra).toBe(0)
    expect(named.bill).toBe(39)
  })

  it('month names', () => {
    expect(monthLabel('2026-12')).toBe('December 2026')
  })
})
