import { useEffect, useRef, useState } from 'react'
import AdminBox from './AdminBox.jsx'
import { SOUND_SLOTS, MAX_SOUND_SECONDS, playSound, setCustomSounds } from '../lib/adminSounds.js'
import {
  fetchSoundFiles, uploadSoundFile, deleteSoundFile, saveSoundVolume, tidySoundFiles, playableSounds,
  ADMIN_STORE, SHOP_STORE, MAX_SOUND_BYTES,
} from '../lib/adminSoundFiles.js'
import { fetchSetting, saveSetting } from '../lib/siteSettings.js'
import { SHOP_SOUND_SLOTS, SHOP_SOUNDS_ON_SETTING, loadShopSounds, playShopSound } from '@/lib/shopSounds'
import './admin-sounds-box.css'

// Admin → Website → Settings → Admin sounds / Shop sounds: swap any of the
// admin's click sounds, or give the shop's moments a sound, with a file of
// your own (downloaded from Pixabay, Mixkit, …). Upload = live on every
// device straight away; Delete = the built-in sound again (the shop: no
// sound), and the file is deleted from storage.
const kb = (n) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`)

// What the upload takes, said first in both ⓘ: the formats, the size, and
// how much of it plays (adminSoundFiles.js checkSoundFile, the bucket's limit).
const FILES = (
  <p className="snd-tip-files">
    <b>Files it takes:</b> MP3, WAV, OGG, M4A, AAC or WEBM.<br />
    <b>Size:</b> up to {MAX_SOUND_BYTES / 1024} KB per file (a short click sound is usually 5–50 KB).<br />
    <b>Length:</b> only the first {MAX_SOUND_SECONDS} seconds play.
  </p>
)

const FREE = <p>Free sounds: <b>Pixabay</b> (Sound Effects) and <b>Mixkit</b> — search “UI click”, “soft pop”, “notification chime”. On Freesound, pick ones marked CC0.</p>

const ADMIN = {
  title: 'ADMIN SOUNDS',
  store: ADMIN_STORE,
  slots: SOUND_SLOTS,
  none: 'Built-in sound',
  live: (map) => setCustomSounds(playableSounds(map)),
  play: (name) => playSound(name, { force: true }),
  deleteAsk: 'Delete your sound? The built-in one plays again, and the file is deleted from storage.',
  deleted: 'Deleted — the built-in sound is back, and the file is gone from storage.',
  tip: (
    <>
      {FILES}
      <p>The sounds the admin makes as you click. Each one can be your own: download a sound, then <b>Upload</b> it on its line (or drop the file on the line). It plays straight away, on every device.</p>
      {FREE}
      <p><b>Delete</b> brings the built-in sound back and deletes your file from storage, so nothing is kept that isn’t used.</p>
      <p>The speaker beside the theme turns all sounds on or off.</p>
    </>
  ),
}

const SHOP = {
  title: 'SHOP SOUNDS',
  store: SHOP_STORE,
  slots: SHOP_SOUND_SLOTS,
  none: 'No sound',
  live: (map) => loadShopSounds({ on: true, sounds: playableSounds(map) }),
  play: (name) => playShopSound(name, { force: true }),
  deleteAsk: 'Delete this sound? Customers hear nothing at this moment again, and the file is deleted from storage.',
  deleted: 'Deleted — no sound here now, and the file is gone from storage.',
  master: true,
  tip: (
    <>
      {FILES}
      <p>Sounds customers hear on the shop — only at these moments, and only the ones you give a file. A moment with no file makes no sound.</p>
      <p><b>Sounds on the shop</b> switches them all on or off for every customer. Each customer can also mute them for themselves with the speaker in the menu. On an iPhone in silent mode they don’t play.</p>
      {FREE}
      <p>Keep them short and soft. <b>Delete</b> deletes the file from storage too.</p>
    </>
  ),
}

export default function AdminSoundsBox() {
  return <SoundFilesBox cfg={ADMIN} />
}
export function ShopSoundsBox() {
  return <SoundFilesBox cfg={SHOP} />
}

function SoundFilesBox({ cfg }) {
  const [files, setFiles] = useState(null)
  const [on, setOn] = useState(null)
  const [busy, setBusy] = useState('')
  const [note, setNote] = useState({})
  const [store, setStore] = useState(null)
  const [drop, setDrop] = useState('')
  const inputs = useRef({})
  const volTimer = useRef({})

  const say = (name, text) => setNote((n) => ({ ...n, [name]: text }))
  const tidy = async (map) => setStore(await tidySoundFiles(map, cfg.store))

  useEffect(() => {
    fetchSoundFiles(cfg.store.setting).then(({ files: f }) => { setFiles(f); tidy(f); if (cfg.master) cfg.live(f) })
    if (cfg.master) fetchSetting(SHOP_SOUNDS_ON_SETTING).then(({ value }) => setOn(value === true))
  }, [cfg])

  async function live(map) {
    setFiles(map)
    await cfg.live(map)
  }

  async function switchShop() {
    const next = !on
    setBusy('master')
    const { error } = await saveSetting(SHOP_SOUNDS_ON_SETTING, next)
    setBusy('')
    if (error) return say('master', `Couldn’t save — try again.`)
    setOn(next)
    say('master', next ? 'Saved — customers hear the shop’s sounds now.' : 'Saved — the shop is silent for everyone.')
  }

  async function upload(name, file) {
    if (!file) return
    setBusy(name)
    say(name, '')
    const { files: next, error } = await uploadSoundFile(name, file, files, cfg.store)
    if (error) { setBusy(''); return say(name, error) }
    await live(next)
    setBusy('')
    say(name, 'Saved — this sound plays now, on every device.')
    cfg.play(name)
    tidy(next)
  }

  async function remove(name) {
    if (!window.confirm(cfg.deleteAsk)) return
    setBusy(name)
    const { files: next, error } = await deleteSoundFile(name, files, cfg.store)
    if (next) await live(next)
    setBusy('')
    say(name, error || cfg.deleted)
    if (next) tidy(next)
  }

  function volume(name, v) {
    const next = { ...files, [name]: { ...files[name], volume: v } }
    setFiles(next)
    cfg.live(next)
    clearTimeout(volTimer.current[name])
    volTimer.current[name] = setTimeout(async () => {
      const { error } = await saveSoundVolume(name, v, next, cfg.store)
      if (error) say(name, error)
      cfg.play(name)
    }, 500)
  }

  if (!files || (cfg.master && on === null)) return <div className="ab-empty mono">Loading…</div>

  return (
    <AdminBox
      wide
      className={`snd-box-${cfg.store.setting}`}
      title={cfg.title}
      tip={cfg.tip}
      side={store ? `${store.stored.length} file${store.stored.length === 1 ? '' : 's'} · ${kb(store.bytes)} in storage` : ''}
    >
      {cfg.master && (
        <div className="snd-master">
          <span className="mono">Sounds on the shop</span>
          <button
            type="button"
            className={`snd-switch ${on ? 'on' : ''}`}
            aria-pressed={on}
            aria-label="Sounds on the shop"
            disabled={busy === 'master'}
            onClick={switchShop}
          >
            <span className="mono">{on ? 'ON' : 'OFF'}</span>
          </button>
          {note.master && <p className="snd-note mono" data-no-sound>{note.master}</p>}
        </div>
      )}
      <div className="snd-list">
        {cfg.slots.map((s) => {
          const mine = files[s.key]
          return (
            <div
              key={s.key}
              className={`snd-row ${drop === s.key ? 'drop' : ''}`}
              data-sound={s.key}
              onDragOver={(e) => { e.preventDefault(); setDrop(s.key) }}
              onDragLeave={() => setDrop('')}
              onDrop={(e) => { e.preventDefault(); setDrop(''); upload(s.key, e.dataTransfer.files?.[0]) }}
            >
              <div className="snd-what">
                <b>{s.label}</b>
                <span className="snd-when mono">{s.when}</span>
                <span className="snd-file mono">{mine ? `Your sound: ${mine.file || 'uploaded'}` : cfg.none}</span>
              </div>
              <div className="snd-ctl">
                <button type="button" data-no-sound className="ab-btn ghost mono" aria-label={`Play ${s.label}`} disabled={!mine && cfg.master} onClick={() => cfg.play(s.key)}>▶ Play</button>
                <input
                  ref={(el) => { inputs.current[s.key] = el }}
                  type="file"
                  accept=".mp3,.wav,.ogg,.m4a,.aac,.webm,audio/mpeg,audio/wav,audio/ogg,audio/mp4,audio/aac,audio/webm"
                  hidden
                  aria-label={`${s.label} sound file`}
                  onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; upload(s.key, f) }}
                />
                <button type="button" className="ab-btn mono" disabled={busy === s.key} onClick={() => inputs.current[s.key]?.click()}>
                  {busy === s.key ? 'Saving…' : mine ? 'Replace' : 'Upload'}
                </button>
                {mine && (
                  <>
                    <label className="snd-vol mono">
                      <span>Volume</span>
                      <input
                        type="range" min="0" max="100" step="5"
                        value={Math.round(mine.volume * 100)}
                        aria-label={`${s.label} volume`}
                        onChange={(e) => volume(s.key, Number(e.target.value) / 100)}
                      />
                    </label>
                    <button type="button" className="ab-btn ghost mono snd-del" disabled={busy === s.key} onClick={() => remove(s.key)}>Delete</button>
                  </>
                )}
              </div>
              {note[s.key] && <p className="snd-note mono" data-no-sound>{note[s.key]}</p>}
            </div>
          )
        })}
      </div>
    </AdminBox>
  )
}
