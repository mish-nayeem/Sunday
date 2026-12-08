import { useState } from 'react'
import InfoTip from './InfoTip.jsx'
import CodeGate from './CodeGate.jsx'
import { COURIERS } from '../lib/courier.js'
import './order-bulk-bar.css'

const MARKS = [
  { key: 'shipped', label: 'Mark shipped' },
  { key: 'delivered', label: 'Mark delivered' },
  { key: 'returned', label: 'Mark returned' },
  { key: 'cancelled', label: 'Cancel' },
]

// Orders → Select: the bar along the bottom while orders are ticked. Every
// action works on the ticked orders only; changing a status asks first,
// because it emails each customer.
export default function OrderBulkBar({ count, shown, busy, note, onAll, onNone, onMark, onPrint, onCourier, onDelete, onExit, onStockExit }) {
  const [asking, setAsking] = useState(null) // a MARKS key, 'courier' or 'delete'
  const [courier, setCourier] = useState(COURIERS[0].key)

  const label = MARKS.find((m) => m.key === asking)?.label

  return (
    <div className="obulk-bar">
      <div className="obulk-top">
        <span className="obulk-count mono">
          <b>{count}</b> selected
          <InfoTip>
            <p>Tap order cards to tick them, then act on all of them at once.</p>
            <p><b>Mark shipped / delivered / Cancel</b> — changes each one's status and emails the customer, the same as changing it by hand.</p>
            <p><b>Mark returned</b> — the courier brought the parcels back (customer unreachable or refused). The pieces go back into stock; no email.</p>
            <p><b>↗ Exit</b> — Entry / Exit log: every piece on the ticked orders logged out to the courier today (Products → Entry / Exit). Stock doesn't change.</p>
            <p><b>Print slips</b> — one packing slip per order, each on its own page.</p>
            <p><b>Courier</b> — books every ticked order that isn't booked yet. Works once the courier's API keys are added (Orders → Courier setup).</p>
            <p><b>Delete</b> — asks for a code sent to the admin email first. For test orders only: removes them for good, with their return / exchange requests, and puts back what they took from stock. No email.</p>
          </InfoTip>
        </span>
        <span className="obulk-links mono">
          <button type="button" onClick={onAll}>All {shown}</button>
          <button type="button" onClick={onNone} disabled={!count}>None</button>
          <button type="button" onClick={onExit}>Done</button>
        </span>
      </div>

      {note && <div className="obulk-note mono">{note}</div>}

      {asking === 'delete' ? (
        <div className="obulk-ask mono" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
          <span>{`Delete ${count} order${count === 1 ? '' : 's'} for good? Their return / exchange requests go too, and what they took from stock goes back. This can't be undone.`}</span>
          <CodeGate
            action="delete_orders"
            confirmLabel={`Delete ${count}`}
            onCancel={() => setAsking(null)}
            onConfirm={async (code) => {
              const out = await onDelete(code)
              if (!out?.error) setAsking(null)
              return out
            }}
          />
        </div>
      ) : asking ? (
        <div className="obulk-ask mono">
          <span>
            {asking === 'courier'
              ? `Book ${count} order${count === 1 ? '' : 's'} with ${COURIERS.find((c) => c.key === courier)?.label}?`
              : `${label} — ${count} order${count === 1 ? '' : 's'}?${asking === 'returned' ? ' Their pieces go back into stock.' : ' Each customer gets an email.'}`}
          </span>
          <button
            type="button"
            className="ab-yes"
            onClick={() => {
              const what = asking
              setAsking(null)
              if (what === 'courier') onCourier(courier)
              else onMark(what)
            }}
          >
            Yes
          </button>
          <button type="button" className="ab-no" onClick={() => setAsking(null)}>No</button>
        </div>
      ) : (
        <div className="obulk-actions mono">
          {MARKS.map((m) => (
            <button key={m.key} type="button" className={`obulk-btn ${m.key}`} disabled={!count || busy} onClick={() => setAsking(m.key)}>
              {m.label}
            </button>
          ))}
          <button type="button" className="obulk-btn" disabled={!count || busy} onClick={onPrint}>Print slips</button>
          {onStockExit && <button type="button" className="obulk-btn" disabled={!count || busy} onClick={onStockExit}>↗ Exit</button>}
          <span className="obulk-courier">
            <select value={courier} onChange={(e) => setCourier(e.target.value)} disabled={busy}>
              {COURIERS.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
            </select>
            <button type="button" className="obulk-btn" disabled={!count || busy} onClick={() => setAsking('courier')}>
              Send to courier
            </button>
          </span>
          {onDelete && <button type="button" className="obulk-btn cancelled" disabled={!count || busy} onClick={() => setAsking('delete')}>Delete</button>}
        </div>
      )}
      {busy && <div className="obulk-note mono">{busy}</div>}
    </div>
  )
}
