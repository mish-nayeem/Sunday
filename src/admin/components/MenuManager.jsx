import { useEffect, useMemo, useState } from 'react'
import {
  fetchAllNavCategories,
  createNavCategory,
  updateNavCategory,
  deleteNavCategory,
  reorderNavCategories,
  ensureShopCategory,
  seedDefaultRows,
  markMenuCustom,
  fetchMenuOptions,
  saveMenuOptions,
} from '../lib/navCategories.js'
import { linkChoices, rowLink, dropOf, lookbookLink, categoryOptions, categoryKey, DEFAULT_SHOP, SHOP_EXTRAS, arrangeShop, extraOn } from '@/lib/menus'
import { IconX } from './Icons.jsx'
import AdminBox from './AdminBox.jsx'
import InfoTip from './InfoTip.jsx'
import './category-manager.css'

// "Goes to → New category…" in the SHOP tab: makes a product category.
const NEW_CATEGORY = '__new_category'

const TABS = {
  shop: {
    title: 'SHOP TAB',
    intro: 'The SHOP tab of the side menu (☰ at the top left of the site), as one list in this order: your rows (all products, new arrivals, categories…) and the menu’s own items — SHOP BY COLLECTION (lists your drops, each opening that drop’s products), WISHLIST, TRACK AN ORDER and RETURNS AND EXCHANGES. Move any of them up or down; a new row goes to the bottom.',
    empty: `Nothing here yet, so the site shows the default list: ${DEFAULT_SHOP.map((d) => d.label).join(', ')}.`,
  },
  drops: {
    title: 'MEDIA TAB',
    intro: 'The MEDIA tab of the side menu: your drops’ lookbooks — and any other page you add here (About, Size guide, a link…). Each row opens that drop’s lookbook, where tapping a photo shows the products worn in it to shop one by one. A drop you create in Products → Collections appears here by itself. The same drops are listed under SHOP → Shop by collection for drop-wise shopping.',
    empty: 'Nothing here yet, so the site lists every drop a product carries, A to Z.',
  },
}

// Admin → Side menu. One box per tab of the ☰ menu: add a row (its words
// and where it goes), rename it, point it elsewhere, reorder, hide, delete.
export default function MenuManager({ menu, drops = [], products = [] }) {
  const config = TABS[menu]
  const [rows, setRows] = useState([])
  // Categories made here or in the product form are choices too.
  const choices = useMemo(
    () => linkChoices(drops, menu === 'shop' ? categoryOptions(rows, products.map((p) => p.category)) : []),
    [drops, rows, products, menu]
  )
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [confirmId, setConfirmId] = useState(null)
  const [draft, setDraft] = useState({ label: '', link: menu === 'drops' && drops[0] ? lookbookLink(drops[0]) : '/shop' })
  // SHOP only: the menu's own items and the order of the whole list
  // (site_settings 'menu_options').
  const [options, setOptions] = useState(null)

  async function load() {
    const { categories, error } = await fetchAllNavCategories(menu)
    if (error) setError(`Couldn't load the ${config.title} — has the side-menu migration run in Supabase? (${error.message})`)
    setRows(categories)
    if (menu === 'shop') setOptions((await fetchMenuOptions()).options)
    setLoading(false)
    // Rows of its own: from now on hiding them all leaves the tab empty.
    if (categories.length) markMenuCustom(menu)
  }

  useEffect(() => { load() }, [menu])

  async function run(fn) {
    setBusy(true)
    setError('')
    const { error } = (await fn()) || {}
    if (error) setError("Couldn't save that — try again.")
    await load()
    setBusy(false)
  }

  // The words a link suggests, so picking "Drop · EID 26" fills in EID 26.
  const suggest = (link) => {
    const hit = choices.find(([v]) => v === link)
    return hit ? hit[1].replace(/^Drop · /, '').replace(/ \(all\)$/, '') : ''
  }

  const makingCategory = draft.link === NEW_CATEGORY

  function add(e) {
    e.preventDefault()
    const label = (draft.label.trim() || suggest(draft.link)).toUpperCase()
    // A new category: its own shop page (/shop?type=key), and it shows in the
    // product form's Category list for products to be filed under.
    if (makingCategory) {
      const key = categoryKey(label)
      if (key) run(() => ensureShopCategory(key, label))
      setDraft({ ...draft, label: '' })
      return
    }
    const link = draft.link.trim()
    if (!label || !link) return
    run(() => createNavCategory({ label, link, sortOrder: rows.length, menu }))
    setDraft({ ...draft, label: '' })
  }

  function move(i, dir) {
    const next = [...rows]
    ;[next[i], next[i + dir]] = [next[i + dir], next[i]]
    setRows(next)
    run(() => reorderNavCategories(next))
  }

  // SHOP: rows and the menu's own items in one list, in the saved order.
  const removedExtras = new Set(options?.removed || [])
  const shopEntries = menu === 'shop' && options
    ? arrangeShop((rows.length ? rows.map((r) => `row:${r.id}`) : DEFAULT_SHOP.map((d) => `def:${d.key}`)), options.order)
      .filter((k) => !removedExtras.has(k))
    : []
  const rowById = new Map(rows.map((r) => [`row:${r.id}`, r]))

  // Saves the menu options as they are now in the database with `fn` applied,
  // so two boxes saving close together don't undo each other.
  const changeOptions = (fn) => run(async () => {
    const { options: now, error } = await fetchMenuOptions()
    if (error) return { error }
    return saveMenuOptions(fn(now))
  })

  // ↑ ↓ in SHOP: the new order of the whole list, rows' own order to match.
  function moveEntry(i, dir) {
    run(async () => {
      let keys = [...shopEntries]
      let seeded = null
      // Still the default list: written out as rows first, each default's
      // place taken by its new row.
      if (!rows.length) {
        const { rows: made, error } = await seedDefaultRows(menu, drops)
        if (error) return { error }
        const byLink = new Map(made.map((r) => [r.link, r]))
        keys = keys.map((k) => {
          if (!k.startsWith('def:')) return k
          const d = DEFAULT_SHOP.find((x) => `def:${x.key}` === k)
          const r = d && byLink.get(d.to)
          return r ? `row:${r.id}` : k
        })
        seeded = made
      }
      ;[keys[i], keys[i + dir]] = [keys[i + dir], keys[i]]
      const { options: now, error } = await fetchMenuOptions()
      if (error) return { error }
      // Removed items keep their place at the end, for Restore.
      const order = [...keys, ...[...(now.removed || [])].filter((k) => !keys.includes(k))]
      const saved = await saveMenuOptions({ ...now, order })
      if (saved.error) return saved
      const all = new Map([...(seeded || rows)].map((r) => [`row:${r.id}`, r]))
      return reorderNavCategories(keys.filter((k) => all.has(k)).map((k) => all.get(k)))
    })
  }
  const toggleExtra = (key) => changeOptions((now) => {
    const [a, b] = key.split('.')
    const on = !extraOn(now, key)
    return b ? { ...now, [a]: { ...now[a], [b]: on } } : { ...now, [a]: on }
  })
  const removeExtra = (key) => changeOptions((now) => {
    const [a, b] = key.split('.')
    const off = b ? { ...now, [a]: { ...now[a], [b]: false } } : { ...now, [a]: false }
    return { ...off, removed: [...new Set([...(now.removed || []), key])] }
  })
  const restoreExtra = (key) => changeOptions((now) => ({ ...now, removed: (now.removed || []).filter((k) => k !== key) }))

  // The drops products carry that the EXPLORE tab doesn't list yet.
  const missingDrops = useMemo(() => {
    if (menu !== 'drops') return []
    const listed = new Set(rows.map((r) => dropOf(rowLink(r)).toLowerCase()))
    return drops.filter((d) => !listed.has(d.toLowerCase()))
  }, [menu, rows, drops])

  const counts = useMemo(() => {
    const map = {}
    for (const p of products) if (p.drop_name) map[p.drop_name] = (map[p.drop_name] || 0) + 1
    return map
  }, [products])

  const visible = rows.filter((r) => r.active)

  // While the tab has no rows the site shows a default list. Each default
  // can be hidden too: the first switch writes the list out as rows.
  const defaults = menu === 'shop'
    ? DEFAULT_SHOP.map((d) => ({ label: d.label.toUpperCase(), link: d.to }))
    : drops.map((d) => ({ label: String(d).toUpperCase(), link: lookbookLink(d) }))
  function hideDefault(link) {
    run(async () => {
      const { rows: made, error } = await seedDefaultRows(menu, drops)
      if (error) return { error }
      const row = made.find((r) => r.link === link)
      return row ? updateNavCategory(row.id, { active: false }) : { error: null }
    })
  }
  const linkSelect = (value, onChange, label, allowNew = false) => {
    const known = value === NEW_CATEGORY || choices.some(([v]) => v === value)
    return (
      <select className="ab-input mono" value={known ? value : 'custom'} aria-label={label} disabled={busy}
        onChange={(e) => onChange(e.target.value === 'custom' ? (known ? '' : value) : e.target.value)}>
        {allowNew && <option value={NEW_CATEGORY}>+ New category…</option>}
        {choices.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        <option value="custom">Another link…</option>
      </select>
    )
  }

  // SHOP as a shopper sees it: the shown rows and items, in order.
  const shopPreview = shopEntries.map((k) => {
    if (k.startsWith('row:')) { const r = rowById.get(k); return r?.active ? r.label : null }
    if (k.startsWith('def:')) return DEFAULT_SHOP.find((x) => `def:${x.key}` === k)?.label.toUpperCase() || null
    const e = SHOP_EXTRAS.find((x) => x.key === k)
    return e && extraOn(options, k) ? e.label : null
  }).filter(Boolean)

  // One row of the list: its words, where it goes, ↑ ↓, Showing/Hidden, ✕.
  const rowView = (r, i, count, mover) => {
    const link = rowLink(r)
    return (
      <div className={`mm-row ${r.active ? '' : 'off'}`} key={r.id}>
        <span className="cm-pos mono">{i + 1}</span>
        <input className="cm-name mono" defaultValue={r.label} aria-label="Words on the menu"
          onBlur={(e) => {
            const v = e.target.value.trim().toUpperCase()
            if (v && v !== r.label) run(() => updateNavCategory(r.id, { label: v }))
          }} />
        <span className="mm-link">
          {linkSelect(link, (next) => next && next !== link && run(() => updateNavCategory(r.id, { link: next })), 'Goes to')}
          {!choices.some(([v]) => v === link) && (
            <input className="ab-input mono" defaultValue={link} aria-label="Link"
              onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== link) run(() => updateNavCategory(r.id, { link: v })) }} />
          )}
        </span>
        <span className="cm-tools">
          <button type="button" className="ab-tool" onClick={() => mover(i, -1)} disabled={i === 0 || busy} aria-label="Up">↑</button>
          <button type="button" className="ab-tool" onClick={() => mover(i, 1)} disabled={i === count - 1 || busy} aria-label="Down">↓</button>
          <button type="button" className={`ab-switch mono ${r.active ? 'on' : ''}`} onClick={() => run(() => updateNavCategory(r.id, { active: !r.active }))} disabled={busy}>
            {r.active ? 'Showing' : 'Hidden'}
          </button>
          {confirmId === r.id ? (
            <span className="ab-confirm mono">
              <button type="button" className="ab-yes" onClick={() => { setConfirmId(null); run(() => deleteNavCategory(r.id)) }}>Delete</button>
              <button type="button" className="ab-no" onClick={() => setConfirmId(null)}>No</button>
            </span>
          ) : (
            <button type="button" className="ab-tool danger" onClick={() => setConfirmId(r.id)} aria-label="Delete">
              <IconX width="12" height="12" />
            </button>
          )}
        </span>
      </div>
    )
  }

  return (
    <AdminBox
      title={config.title}
      side={loading ? '' : menu === 'shop' && options ? `${shopPreview.length} of ${shopEntries.length} showing` : rows.length ? `${visible.length} showing${rows.length > visible.length ? ` · ${rows.length - visible.length} hidden` : ''}` : `${defaults.length} showing · default list`}
      tip={
        <>
          <p>{config.intro}</p>
          <p><b>To add:</b> pick where it goes under <b>Goes to</b>, type the words to show (or leave them empty to use the suggested name), then + Add.</p>
          {menu === 'shop' && <p><b>New category:</b> Goes to → + New category…, type its name (e.g. TRACKSUITS), + Add. It gets its own shop page and appears in the product form’s Category list; a category made with + New category in the product form shows up here the same way.</p>}
          <p><b>To change:</b> edit the words in a row (saved when you click away) or pick a new Goes to. ↑ ↓ change the order, Showing/Hidden takes a row off the menu without deleting it, ✕ deletes it.</p>
          <p>Another link… takes a page on the site starting with / (e.g. /product/…) or a full https:// link.</p>
        </>
      }
    >
      {/* What a shopper sees in the ☰ menu. */}
      <div className="mm-preview">
        <div className="mm-preview-tabs mono">
          <span className={menu === 'shop' ? 'on' : ''}>SHOP</span>
          <span className={menu === 'drops' ? 'on' : ''}>MEDIA</span>
        </div>
        <div className={`mm-preview-list mono ${menu === 'drops' ? 'right' : ''}`}>
          {menu === 'shop' && options
            ? (shopPreview.length ? shopPreview.map((l, i) => <span key={`${l}-${i}`}>{l}</span>) : <em>Everything is hidden — this tab shows empty.</em>)
            : rows.length
              ? (visible.length ? visible.map((r) => <span key={r.id}>{r.label}</span>) : <em>Everything is hidden — this tab shows empty.</em>)
              : (defaults.length ? defaults.map((d) => <span key={d.link}>{d.label}</span>) : <em>{config.empty}</em>)}
        </div>
      </div>

      {error && <div className="err-banner mono">{error}</div>}

      <form className="mm-add" onSubmit={add}>
        <label className="mm-field">
          <span className="ab-label">GOES TO</span>
          {linkSelect(draft.link, (link) => setDraft({ ...draft, link }), 'Goes to', menu === 'shop')}
        </label>
        {!makingCategory && !choices.some(([v]) => v === draft.link) && (
          <label className="mm-field">
            <span className="ab-label">LINK</span>
            <input className="ab-input mono" value={draft.link} placeholder="/shop?drop=… or https://…" onChange={(e) => setDraft({ ...draft, link: e.target.value })} />
          </label>
        )}
        <label className="mm-field">
          <span className="ab-label">{makingCategory ? 'NEW CATEGORY NAME' : 'WORDS ON THE MENU'}</span>
          <input className="ab-input mono" value={draft.label} maxLength={40} placeholder={makingCategory ? 'e.g. TRACKSUITS' : suggest(draft.link).toUpperCase() || 'e.g. NEW ARRIVALS'} onChange={(e) => setDraft({ ...draft, label: e.target.value.toUpperCase() })} disabled={busy} />
        </label>
        <button className="ab-btn mono" disabled={busy || !draft.link.trim() || (makingCategory && !categoryKey(draft.label))}>{busy ? 'Working…' : '+ Add'}</button>
      </form>

      {missingDrops.length > 0 && (
        <div className="cm-suggest mono">
          <span className="ab-label">
            DROPS NOT IN MEDIA YET
            <InfoTip>Drops your products carry that this tab doesn’t list. One tap adds it, linked to that drop’s lookbook.</InfoTip>
          </span>
          <div className="cm-chips">
            {missingDrops.map((d) => (
              <button key={d} type="button" disabled={busy} onClick={() => run(() => createNavCategory({ label: d.toUpperCase(), link: lookbookLink(d), sortOrder: rows.length, menu }))}>
                + {d} <b>{counts[d] || 0}</b>
              </button>
            ))}
          </div>
        </div>
      )}

      {loading && <div className="ab-empty mono">Loading…</div>}
      {!loading && rows.length === 0 && menu !== 'shop' && (
        <>
          <div className="ab-empty mono">{config.empty} Switch any of them to Hidden to take it off.</div>
          <div className="cm-list">
            {defaults.map((d, i) => (
              <div className="mm-row" key={d.link}>
                <span className="cm-pos mono">{i + 1}</span>
                <span className="cm-name mono">{d.label}</span>
                <span className="mm-link mono dim">{d.link}</span>
                <span className="cm-tools">
                  <button type="button" className="ab-switch mono on" onClick={() => hideDefault(d.link)} disabled={busy}>Showing</button>
                </span>
              </div>
            ))}
          </div>
        </>
      )}

      {menu === 'shop' ? (
        <div className="cm-list">
          {shopEntries.map((k, i) => {
            const count = shopEntries.length
            if (k.startsWith('row:')) return rowById.has(k) ? rowView(rowById.get(k), i, count, moveEntry) : null
            const arrows = (
              <>
                <button type="button" className="ab-tool" onClick={() => moveEntry(i, -1)} disabled={i === 0 || busy} aria-label="Up">↑</button>
                <button type="button" className="ab-tool" onClick={() => moveEntry(i, 1)} disabled={i === count - 1 || busy} aria-label="Down">↓</button>
              </>
            )
            if (k.startsWith('def:')) {
              const d = DEFAULT_SHOP.find((x) => `def:${x.key}` === k)
              if (!d) return null
              return (
                <div className="mm-row" key={k}>
                  <span className="cm-pos mono">{i + 1}</span>
                  <span className="cm-name mono">{d.label.toUpperCase()}</span>
                  <span className="mm-link mono dim">{d.to}</span>
                  <span className="cm-tools">
                    {arrows}
                    <button type="button" className="ab-switch mono on" onClick={() => hideDefault(d.to)} disabled={busy}>Showing</button>
                  </span>
                </div>
              )
            }
            const extra = SHOP_EXTRAS.find((e) => e.key === k)
            if (!extra) return null
            const on = extraOn(options, k)
            return (
              <div className={`mm-row ${on ? '' : 'off'}`} key={k} data-extra={k}>
                <span className="cm-pos mono">{i + 1}</span>
                <span className="cm-name mono">{extra.label}</span>
                <span className="mm-link mono dim">{extra.where}</span>
                <span className="cm-tools">
                  {arrows}
                  <button type="button" className={`ab-switch mono ${on ? 'on' : ''}`} onClick={() => toggleExtra(k)} disabled={busy}>
                    {on ? 'Showing' : 'Hidden'}
                  </button>
                  {confirmId === k ? (
                    <span className="ab-confirm mono">
                      <button type="button" className="ab-yes" disabled={busy} onClick={() => { setConfirmId(null); removeExtra(k) }}>Remove</button>
                      <button type="button" className="ab-no" onClick={() => setConfirmId(null)}>No</button>
                    </span>
                  ) : (
                    <button type="button" className="ab-tool danger" onClick={() => setConfirmId(k)} disabled={busy} aria-label={`Remove ${extra.label}`}>
                      <IconX width="12" height="12" />
                    </button>
                  )}
                </span>
              </div>
            )
          })}
          {SHOP_EXTRAS.some((e) => removedExtras.has(e.key)) && (
            <div className="mm-removed mono">
              <span className="dim">Removed:</span>
              {SHOP_EXTRAS.filter((e) => removedExtras.has(e.key)).map((e) => (
                <button key={e.key} type="button" className="ab-tool" disabled={busy} onClick={() => restoreExtra(e.key)} aria-label={`Restore ${e.label}`}>
                  ↺ {e.label}
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="cm-list">
          {rows.map((r, i) => rowView(r, i, rows.length, move))}
        </div>
      )}
    </AdminBox>
  )
}
