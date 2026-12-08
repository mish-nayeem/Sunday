import { useEffect, useState } from 'react'
import { fetchMenuOptions, saveMenuOptions } from '../lib/navCategories.js'
import AdminBox from './AdminBox.jsx'
import { IconX } from './Icons.jsx'
import './category-manager.css'

// Admin → Side menu → the rest of the ☰ menu: SHOP's "Shop by collection"
// and the small links under both tabs, each shown or hidden. ✕ removes one:
// hidden on the site and off this list, until Restore brings it back (still
// hidden, to show again with Showing/Hidden).
const ITEMS = [
  { key: 'shopByCollection', label: 'SHOP BY COLLECTION', where: 'SHOP tab · under your rows, lists the drops' },
  { key: 'links.wishlist', label: 'WISHLIST', where: 'Small links at the bottom' },
  { key: 'links.track', label: 'TRACK AN ORDER', where: 'Small links at the bottom' },
  { key: 'links.returns', label: 'RETURNS AND EXCHANGES', where: 'Small links at the bottom' },
]

const read = (o, key) => key.split('.').reduce((v, k) => v?.[k], o) !== false
function write(o, key, on) {
  const [a, b] = key.split('.')
  return b ? { ...o, [a]: { ...o[a], [b]: on } } : { ...o, [a]: on }
}

export default function MenuOptions() {
  const [options, setOptions] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [confirmKey, setConfirmKey] = useState(null)

  useEffect(() => { fetchMenuOptions().then(({ options }) => setOptions(options)) }, [])

  // Read fresh, so a tab marked as customised meanwhile isn't undone.
  async function change(fn) {
    setBusy(true)
    setError('')
    const { options: now } = await fetchMenuOptions()
    const next = fn(now)
    const { error } = await saveMenuOptions(next)
    if (error) setError("Couldn't save that — try again.")
    else setOptions(next)
    setBusy(false)
  }
  const toggle = (key) => change((now) => write(now, key, !read(now, key)))
  // ✕: off the site, and off this list.
  const remove = (key) => change((now) => ({ ...write(now, key, false), removed: [...new Set([...(now.removed || []), key])] }))
  const restore = (key) => change((now) => ({ ...now, removed: (now.removed || []).filter((k) => k !== key) }))

  const removed = new Set(options?.removed || [])
  const kept = ITEMS.filter((i) => !removed.has(i.key))
  const gone = ITEMS.filter((i) => removed.has(i.key))
  const shown = options ? kept.filter((i) => read(options, i.key)).length : 0
  return (
    <AdminBox
      title="MORE IN THE MENU"
      side={options ? `${shown} of ${kept.length} showing` : ''}
      tip={<p>The parts of the ☰ menu that aren’t rows above: SHOP’s “Shop by collection”, and the small links at the bottom of both tabs. Showing/Hidden takes one off the site straight away; ✕ removes it from the site and from this list (Restore, under the list, brings it back). Log in / Sign out always stays.</p>}
    >
      {error && <div className="err-banner mono">{error}</div>}
      {!options ? <div className="ab-empty mono">Loading…</div> : (
        <div className="cm-list">
          {kept.length === 0 && <div className="ab-empty mono">Everything here is removed — restore one below.</div>}
          {kept.map((it, i) => {
            const on = read(options, it.key)
            return (
              <div className={`mm-row ${on ? '' : 'off'}`} key={it.key}>
                <span className="cm-pos mono">{i + 1}</span>
                <span className="cm-name mono">{it.label}</span>
                <span className="mm-link mono dim">{it.where}</span>
                <span className="cm-tools">
                  <button type="button" className={`ab-switch mono ${on ? 'on' : ''}`} onClick={() => toggle(it.key)} disabled={busy}>
                    {on ? 'Showing' : 'Hidden'}
                  </button>
                  {confirmKey === it.key ? (
                    <>
                      <button type="button" className="ab-yes" disabled={busy} onClick={() => { setConfirmKey(null); remove(it.key) }}>Remove</button>
                      <button type="button" className="ab-no" onClick={() => setConfirmKey(null)}>No</button>
                    </>
                  ) : (
                    <button type="button" className="ab-tool danger" onClick={() => setConfirmKey(it.key)} disabled={busy} aria-label={`Remove ${it.label}`}>
                      <IconX width="12" height="12" />
                    </button>
                  )}
                </span>
              </div>
            )
          })}
          {gone.length > 0 && (
            <div className="mm-removed mono">
              <span className="dim">Removed:</span>
              {gone.map((it) => (
                <button key={it.key} type="button" className="ab-tool" disabled={busy} onClick={() => restore(it.key)} aria-label={`Restore ${it.label}`}>
                  ↺ {it.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </AdminBox>
  )
}
