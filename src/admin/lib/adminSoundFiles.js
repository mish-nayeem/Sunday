import { supabase } from './supabaseClient.js'
import { fetchSetting, saveSetting } from './siteSettings.js'
import { adminUpload } from './images.js'

// Uploaded sound files: the admin's own (Admin → Website → Settings → Admin
// sounds; site_settings 'admin_sounds', files at the bucket's top) and the
// shop's (… → Shop sounds; site_settings 'shop_sounds', files in shop/).
// Files sit in the 'sounds' bucket (supabase/migrations/
// 20261210120000_admin_sounds.sql); which is which, and how loud, sits in
// the setting as { tap: { path, volume, file }, … }.
// A file that's replaced or deleted is deleted from storage too, and a file
// nothing uses (an upload that never got saved) is cleared up — so the
// storage never fills with sounds no one hears.
export const SOUND_BUCKET = 'sounds'
export const SOUND_SETTING = 'admin_sounds'
export const SHOP_SOUND_SETTING = 'shop_sounds'
export const MAX_SOUND_BYTES = 500 * 1024
export const DEFAULT_SOUND_VOLUME = 0.6
const EXTS = ['mp3', 'wav', 'ogg', 'm4a', 'aac', 'webm']

export const soundUrl = (path) => supabase.storage.from(SOUND_BUCKET).getPublicUrl(path).data.publicUrl

function clean(map) {
  const out = {}
  for (const [k, v] of Object.entries(map && typeof map === 'object' ? map : {})) {
    if (typeof v?.path !== 'string' || !v.path) continue
    const volume = Number(v.volume)
    out[k] = { path: v.path, volume: volume >= 0 && volume <= 1 ? volume : DEFAULT_SOUND_VOLUME, file: String(v.file || '') }
  }
  return out
}

export async function fetchSoundFiles(setting = SOUND_SETTING) {
  const { value, error } = await fetchSetting(setting)
  return { files: clean(value), error }
}

// For playing: { name: { url, volume } }.
export const playableSounds = (files) =>
  Object.fromEntries(Object.entries(files).map(([k, v]) => [k, { url: soundUrl(v.path), volume: v.volume }]))

async function removeFiles(paths) {
  const list = paths.filter(Boolean)
  if (!list.length) return { error: null }
  const { error } = await supabase.storage.from(SOUND_BUCKET).remove(list)
  return { error }
}

// Is this an audio file we take? Returns an error to show, or ''.
export function checkSoundFile(file) {
  const ext = (file.name.split('.').pop() || '').toLowerCase()
  // By its ending: the same list the ⓘ gives and the bucket takes.
  if (!EXTS.includes(ext)) return 'That isn’t a sound file it takes — use MP3, WAV, OGG, M4A, AAC or WEBM.'
  if (file.size > MAX_SOUND_BYTES) return `Too big (${Math.round(file.size / 1024)} KB) — a click sound should be under 500 KB. Pick a shorter one.`
  return ''
}

// Where a set of sounds is kept: the admin's (top of the bucket) or the
// shop's (shop/).
export const ADMIN_STORE = { setting: SOUND_SETTING, folder: '' }
export const SHOP_STORE = { setting: SHOP_SOUND_SETTING, folder: 'shop' }

// Uploads `file` as the `name` sound, saves it, then deletes the file it
// replaced. Returns { files } (the new map) or { error }.
export async function uploadSoundFile(name, file, files, store = ADMIN_STORE) {
  const bad = checkSoundFile(file)
  if (bad) return { error: bad }
  const ext = (file.name.split('.').pop() || 'mp3').toLowerCase().replace(/[^a-z0-9]/g, '') || 'mp3'
  const path = `${store.folder ? `${store.folder}/` : ''}${name}-${crypto.randomUUID()}.${ext}`
  try {
    await adminUpload(supabase, SOUND_BUCKET, path, file, {
      contentType: file.type || (ext === 'mp3' ? 'audio/mpeg' : `audio/${ext}`),
      cacheControl: '31536000',
      upsert: false,
    })
  } catch (err) {
    return { error: `Couldn’t upload: ${err.message}` }
  }
  const old = files[name]
  const next = { ...files, [name]: { path, volume: old?.volume ?? DEFAULT_SOUND_VOLUME, file: file.name } }
  const { error } = await saveSetting(store.setting, next)
  if (error) {
    await removeFiles([path]) // not saved: don't leave the file behind
    return { error: `Couldn’t save: ${error.message}` }
  }
  if (old?.path && old.path !== path) await removeFiles([old.path])
  return { files: next }
}

// The built-in sound again: the setting forgets the file, and the file is
// deleted from storage.
export async function deleteSoundFile(name, files, store = ADMIN_STORE) {
  const old = files[name]
  if (!old) return { files }
  const next = { ...files }
  delete next[name]
  const { error } = await saveSetting(store.setting, next)
  if (error) return { error: `Couldn’t delete: ${error.message}` }
  const { error: e2 } = await removeFiles([old.path])
  if (e2) return { files: next, error: `Deleted from the admin, but the file is still in storage: ${e2.message}` }
  return { files: next }
}

export async function saveSoundVolume(name, volume, files, store = ADMIN_STORE) {
  if (!files[name]) return { files }
  const next = { ...files, [name]: { ...files[name], volume: Math.min(1, Math.max(0, volume)) } }
  const { error } = await saveSetting(store.setting, next)
  return error ? { error: `Couldn’t save the volume: ${error.message}` } : { files: next }
}

// Every file of this set in the bucket: { stored: [{ name, size }], bytes }.
// Any file no sound uses is deleted on the way (`files` = the saved map).
// Folders (the shop's shop/) are another set's, never touched here.
export async function tidySoundFiles(files, store = ADMIN_STORE) {
  const { data, error } = await supabase.storage.from(SOUND_BUCKET).list(store.folder, { limit: 1000 })
  if (error || !Array.isArray(data)) return { stored: [], bytes: 0, removed: 0 }
  const at = (n) => (store.folder ? `${store.folder}/${n}` : n)
  const used = new Set(Object.values(files).map((v) => v.path))
  // A folder comes back with no id: not a file.
  const real = data.filter((o) => o?.name && o.id !== null && !o.name.startsWith('.')).map((o) => ({ ...o, name: at(o.name) }))
  const orphans = real.filter((o) => !used.has(o.name)).map((o) => o.name)
  const { error: e2 } = await removeFiles(orphans)
  const stored = e2 ? real : real.filter((o) => used.has(o.name))
  const bytes = stored.reduce((n, o) => n + (Number(o.metadata?.size) || 0), 0)
  return { stored, bytes, removed: e2 ? 0 : orphans.length }
}
