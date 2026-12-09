import { useEffect, useState } from 'react'
import AdminBox from './AdminBox.jsx'
import { fetchSetting, saveSetting } from '../lib/siteSettings.js'
import { SOCIALS, SOCIAL_KEY, socialLinksOf } from '@/lib/socialLinks'

// Admin → Website → Business details → SOCIAL LINKS: the addresses behind
// the icons above the footer's small print. An empty one leaves its icon
// showing but not a link.
export default function SocialLinksManager() {
  const [draft, setDraft] = useState(null)
  const [saved, setSaved] = useState(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  useEffect(() => {
    fetchSetting(SOCIAL_KEY).then(({ value }) => {
      const links = socialLinksOf(value)
      setDraft(links)
      setSaved(links)
    })
  }, [])

  if (!draft) return <div className="ab-empty mono">Loading…</div>
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved)
  const bad = SOCIALS.filter((s) => draft[s.key].trim() && !/^https?:\/\/\S+$/i.test(draft[s.key].trim()))

  async function save() {
    if (bad.length) return setNote(`${bad.map((s) => s.label).join(', ')}: paste the whole address, starting with https://`)
    setBusy(true)
    const value = Object.fromEntries(SOCIALS.map((s) => [s.key, draft[s.key].trim()]))
    const { error } = await saveSetting(SOCIAL_KEY, value)
    setBusy(false)
    if (error) return setNote(`Couldn't save: ${error.message}`)
    setDraft(value)
    setSaved(value)
    setNote('Saved — the icons on the site use these now.')
  }

  return (
    <AdminBox
      wide
      title="SOCIAL LINKS"
      tip={<p>The small icons above the footer's small print, on every page: Facebook in SUNDAY blue, Instagram in coral, TikTok and Threads in black. Paste each page's full address. All four icons always show; one without an address is just the icon, and becomes a link once you add it.</p>}
    >
      {SOCIALS.map((s) => (
        <label key={s.key} style={{ display: 'block' }}>
          <span className="ab-label">{s.label.toUpperCase()}</span>
          <input
            className="ab-input"
            inputMode="url"
            value={draft[s.key]}
            placeholder={s.placeholder}
            aria-label={`${s.label} link`}
            onChange={(e) => { setDraft({ ...draft, [s.key]: e.target.value }); setNote('') }}
          />
        </label>
      ))}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 16, flexWrap: 'wrap' }}>
        <button type="button" className="ab-btn mono" disabled={busy || !dirty} onClick={save}>{busy ? 'Saving…' : 'Save social links'}</button>
        {note && <span className="mono" style={{ fontSize: 12 }}>{note}</span>}
      </div>
    </AdminBox>
  )
}
