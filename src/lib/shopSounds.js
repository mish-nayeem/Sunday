import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabaseClient'

// One saved setting (site_settings), or null.
async function fetchSetting(key) {
  const { data, error } = await supabase.from('site_settings').select('value').eq('key', key).maybeSingle()
  return { value: error ? null : (data?.value ?? null), error }
}

// The shop's sounds, for customers: a few moments only, each one a file the
// admin uploaded (Admin → Website → Settings → Shop sounds). No file, no
// sound; the admin's master switch off, no sounds at all. A customer can
// mute them for themselves (the speaker in the menu), remembered on their
// device. Files load after the page has, so they never slow it down.
export const SHOP_SOUND_SLOTS = [
  { key: 'size', label: 'Size picked', when: 'A size tapped on a product' },
  { key: 'add', label: 'Added to bag', when: 'Add to bag, or + on a product card' },
  { key: 'remove', label: 'Removed from bag', when: 'A piece taken out of the bag' },
  { key: 'wishlist', label: 'Wishlist', when: 'Saved to the wishlist, or asked to be told when it’s back' },
  { key: 'order', label: 'Order placed', when: 'The order went through' },
  { key: 'error', label: 'Error', when: '“Select a size first”, a checkout field missing' },
]
export const SHOP_SOUND_KEYS = SHOP_SOUND_SLOTS.map((s) => s.key)
export const SHOP_SOUNDS_ON_SETTING = 'shop_sounds_on'
export const SHOP_SOUND_MUTE_KEY = 'pause_shop_sound'
export const MAX_SHOP_SOUND_SECONDS = 2

const files = {} // name → { url, volume, buffer }
let enabled = false
let ctx = null
const listeners = new Set()
const tell = () => listeners.forEach((f) => f())

export function shopSoundMuted() {
  try { return localStorage.getItem(SHOP_SOUND_MUTE_KEY) === 'off' } catch { return false }
}
export function setShopSoundMuted(muted) {
  try { localStorage.setItem(SHOP_SOUND_MUTE_KEY, muted ? 'off' : 'on') } catch { /* not remembered */ }
  tell()
}
// Are there any shop sounds to hear (switched on, at least one file)?
export const shopSoundsLive = () => enabled && Object.keys(files).length > 0

// Decoded away from the page's audio (which can only start on a tap), so a
// file is ready before the first tap that needs it.
async function decode(bytes) {
  const Off = window.OfflineAudioContext || window.webkitOfflineAudioContext
  if (!Off) return null
  const off = new Off(1, 1, 44100)
  return new Promise((resolve) => {
    try {
      const p = off.decodeAudioData(bytes, resolve, () => resolve(null))
      if (p?.then) p.then(resolve, () => resolve(null))
    } catch { resolve(null) }
  })
}

// { enabled, sounds: { name: { url, volume } } } — what's saved, ready to play.
export async function loadShopSounds({ on, sounds }) {
  enabled = Boolean(on)
  for (const k of Object.keys(files)) if (!sounds?.[k]) delete files[k]
  await Promise.all(Object.entries(sounds || {}).map(async ([name, v]) => {
    if (!SHOP_SOUND_KEYS.includes(name) || !v?.url) return
    const volume = Math.min(1, Math.max(0, Number(v.volume ?? 0.6)))
    if (files[name]?.url === v.url) { files[name].volume = volume; return }
    files[name] = { url: v.url, volume, buffer: null }
    try {
      const res = await fetch(v.url)
      if (!res.ok) return
      const buffer = await decode(await res.arrayBuffer())
      if (files[name]?.url === v.url) files[name].buffer = buffer
    } catch { /* that one stays silent */ }
  }))
  // Ready (the browser tests wait for this).
  document.documentElement.dataset.shopSounds = enabled ? 'ready' : 'off'
  tell()
}

let started = false
// Once per page: what the admin saved, after the page itself has loaded.
export function startShopSounds() {
  if (started || typeof window === 'undefined') return
  started = true
  const go = async () => {
    const [on, saved] = await Promise.all([fetchSetting(SHOP_SOUNDS_ON_SETTING), fetchSetting('shop_sounds')])
    if (on.value !== true || !saved.value || typeof saved.value !== 'object') return
    const sounds = {}
    for (const [k, v] of Object.entries(saved.value)) {
      if (typeof v?.path !== 'string' || !v.path) continue
      sounds[k] = { url: supabase.storage.from('sounds').getPublicUrl(v.path).data.publicUrl, volume: v.volume }
    }
    await loadShopSounds({ on: true, sounds })
  }
  const later = () => (window.requestIdleCallback ? window.requestIdleCallback(() => go(), { timeout: 3000 }) : setTimeout(go, 1500))
  if (document.readyState === 'complete') later()
  else window.addEventListener('load', later, { once: true })
}

function audio() {
  const AC = window.AudioContext || window.webkitAudioContext
  if (!AC) return null
  if (!ctx) ctx = new AC()
  if (ctx.state === 'suspended') ctx.resume().catch(() => {})
  return ctx
}

// Play one of the shop's sounds, if the admin gave it a file and this
// customer hasn't muted them. `force`: the admin's ▶ (sounds off or muted).
export function playShopSound(name, { force = false } = {}) {
  if (typeof window === 'undefined') return
  const f = files[name]
  if (!f?.buffer || (!force && (!enabled || shopSoundMuted()))) return
  const a = audio()
  if (!a) return
  try {
    const at = a.currentTime + 0.005
    const src = a.createBufferSource(); src.buffer = f.buffer
    const g = a.createGain()
    const end = at + Math.min(f.buffer.duration, MAX_SHOP_SOUND_SECONDS)
    g.gain.setValueAtTime(f.volume, at)
    if (f.buffer.duration > MAX_SHOP_SOUND_SECONDS) { g.gain.setValueAtTime(f.volume, end - 0.08); g.gain.linearRampToValueAtTime(0, end) }
    src.connect(g); g.connect(a.destination)
    src.start(at); src.stop(end)
    // Said out loud for anything listening (the browser tests count these).
    window.dispatchEvent(new CustomEvent('shop-sound', { detail: name }))
  } catch { /* no sound this time */ }
}

// For the menu's speaker: { live, muted, toggle }.
export function useShopSound() {
  const [, bump] = useState(0)
  useEffect(() => {
    const f = () => bump((n) => n + 1)
    listeners.add(f)
    return () => { listeners.delete(f) }
  }, [])
  return {
    live: shopSoundsLive(),
    muted: shopSoundMuted(),
    toggle: () => setShopSoundMuted(!shopSoundMuted()),
  }
}
