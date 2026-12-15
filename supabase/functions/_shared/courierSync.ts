// The courier clock (courier → sync-all, every 30 minutes) asks the courier
// about a batch of parcels, the ones asked about longest ago first. Kept
// here, apart from the Deno parts, so a unit test can check it.

// Done with: nothing more will happen to these parcels.
export function settled(status: string): boolean {
  return /^(delivered|partial.?deliver\w*|cancelled|pickup.?cancel\w*|returned?|paid.?return)$/i.test(String(status || '').replace(/_approval_pending$/i, '').trim())
}

// Orders whose own status is final are left out of the batch altogether.
export const FINAL_ORDER_STATUSES = ['delivered', 'cancelled', 'returned']

// The batch split: parcels to ask the courier about, and parcels already
// settled — those still get their "asked" time moved on, or they would stay
// at the front of the queue for good and fill every batch, so no newer
// parcel would ever be asked about (orders stuck on "shipped" while the
// courier said delivered, from December 2026).
export function splitBatch<T extends { courier_status?: string | null }>(rows: T[]): { ask: T[]; skip: T[] } {
  const ask: T[] = []
  const skip: T[] = []
  for (const r of rows || []) (r.courier_status && settled(String(r.courier_status)) ? skip : ask).push(r)
  return { ask, skip }
}
