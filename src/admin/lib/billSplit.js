// The Supabase bill for PAUSE and SUNDAY, both projects in PAUSE's Pro
// organization, split by rule 5: half fixed, half by use.
//
//   Each shop:  its own server (compute)          $10
//             − half of the organization's credit  −$5
//             + half of the Pro fee, split evenly   $25 × 50% ÷ 2
//             + the other half, by egress share     $25 × 50% × its share
//             + overage it caused (see below)
//
// Egress share: each shop's egress + cached egress for the month, out of
// both. Overage: past the plan's 250 GB egress (and 250 GB cached egress),
// each GB costs extra; each shop has half the allowance (125 GB) as its
// own, and whoever went past their half pays that GB. Any other extra on
// the invoice (storage, logins, a bigger disk…) the admin types in, split
// by egress share unless a shop is named for it.
//
// The numbers are typed in once a month from Supabase → the organization →
// Usage (Supabase shares egress nowhere else). Prices: Supabase's Pro plan
// as of December 2026 — change them here if Supabase does.

export const BILL = {
  plan: 25, // Pro, per organization a month
  compute: 10, // Micro, per project a month
  credit: 10, // compute credit per organization a month
  fixedShare: 0.5, // of the plan fee, split evenly; the rest by use
  egressGb: 250, // included egress a month (uncached)
  cachedGb: 250, // included cached egress a month
  egressPrice: 0.09, // $ per GB past it
  cachedPrice: 0.03, // $ per GB past it
}

export const SHOPS = ['pause', 'sunday']
export const SHOP_LABEL = { pause: 'PAUSE', sunday: 'SUNDAY' }
// Who pays Supabase's card: the organization is PAUSE's.
export const PAYER = 'pause'

const num = (v) => Math.max(0, Number(v) || 0)
const cents = (v) => Math.round(v * 100) / 100

// An overage of `over` dollars, shared by how far each shop went past its
// half of `allow` GB (if neither did, which can't happen when there is an
// overage, by `share`).
function overageSplit(used, allow, price, share) {
  const total = used.pause + used.sunday
  const overGb = Math.max(0, total - allow)
  if (!overGb) return { pause: 0, sunday: 0, gb: 0 }
  const half = allow / 2
  const past = { pause: Math.max(0, used.pause - half), sunday: Math.max(0, used.sunday - half) }
  const pastSum = past.pause + past.sunday
  const usd = overGb * price
  return {
    gb: overGb,
    pause: usd * (pastSum ? past.pause / pastSum : share.pause),
    sunday: usd * (pastSum ? past.sunday / pastSum : share.sunday),
  }
}

// One month: { pause_egress_gb, sunday_egress_gb, pause_cached_gb,
// sunday_cached_gb, extra_usd, extra_shop ('pause' | 'sunday' | null) }.
export function splitBill(month, cfg = BILL) {
  const egress = { pause: num(month.pause_egress_gb), sunday: num(month.sunday_egress_gb) }
  const cached = { pause: num(month.pause_cached_gb), sunday: num(month.sunday_cached_gb) }
  const used = { pause: egress.pause + cached.pause, sunday: egress.sunday + cached.sunday }
  const usedSum = used.pause + used.sunday
  // No egress typed in yet: half each.
  const share = usedSum ? { pause: used.pause / usedSum, sunday: used.sunday / usedSum } : { pause: 0.5, sunday: 0.5 }

  const overEgress = overageSplit(egress, cfg.egressGb, cfg.egressPrice, share)
  const overCached = overageSplit(cached, cfg.cachedGb, cfg.cachedPrice, share)
  const extra = num(month.extra_usd)
  const extraTo = SHOPS.includes(month.extra_shop) ? month.extra_shop : null

  const lines = {}
  for (const s of SHOPS) {
    const l = {
      server: cfg.compute - cfg.credit / 2,
      fixed: (cfg.plan * cfg.fixedShare) / 2,
      use: cfg.plan * (1 - cfg.fixedShare) * share[s],
      overage: overEgress[s] + overCached[s],
      extra: extraTo ? (extraTo === s ? extra : 0) : extra * share[s],
    }
    l.total = l.server + l.fixed + l.use + l.overage + l.extra
    lines[s] = l
  }
  const bill = cfg.plan + 2 * cfg.compute - cfg.credit + overEgress.pause + overEgress.sunday + overCached.pause + overCached.sunday + extra

  // In cents, adding up to the bill exactly (the payer takes the odd cent).
  const out = {}
  for (const s of SHOPS) out[s] = Object.fromEntries(Object.entries(lines[s]).map(([k, v]) => [k, cents(v)]))
  const other = SHOPS.find((s) => s !== PAYER)
  out[other].total = cents(out[other].server + out[other].fixed + out[other].use + out[other].overage + out[other].extra)
  out[PAYER].total = cents(cents(bill) - out[other].total)
  // The payer's use line takes the rounding, so its lines add up to its total.
  out[PAYER].use = cents(out[PAYER].total - out[PAYER].server - out[PAYER].fixed - out[PAYER].overage - out[PAYER].extra)

  return {
    ...out,
    bill: cents(bill),
    share,
    used,
    overGb: { egress: overEgress.gb, cached: overCached.gb },
  }
}

// "2026-12" → "December 2026".
export function monthLabel(key) {
  const [y, m] = String(key || '').split('-').map(Number)
  if (!y || !m) return String(key || '')
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })
}

export const thisMonth = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' }).slice(0, 7)
