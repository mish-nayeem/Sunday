// The admin's sounds: small, soft, "glass" UI sounds made in the browser
// (Web Audio — no audio files), at a low volume. On by default; the speaker
// beside the theme swatches turns them off, remembered per device.
//
//   tap      any button, tab or link        a short glassy tick
//   toggle   a switch or choice, on / off   two quick pips, up or down
//   success  something saved / done        an airy two-note chime
//   remove   ✕ / delete / remove            a soft falling whoosh
//   error    couldn't save                  two gentle low thuds
//   order    a new order came in            a rising three-note chord
//
// Any of them can be swapped for a file the admin uploads (Website →
// Settings → Admin sounds; src/lib/adminSoundFiles.js): setCustomSounds.

export const SOUND_KEY = 'sunday_admin_sound'

export function soundOn() {
  try { return localStorage.getItem(SOUND_KEY) !== 'off' } catch { return true }
}
export function setSoundOn(on) {
  try { localStorage.setItem(SOUND_KEY, on ? 'on' : 'off') } catch { /* not remembered */ }
}

let ctx = null
let master = null
let echo = null
function audio() {
  if (typeof window === 'undefined') return null
  const AC = window.AudioContext || window.webkitAudioContext
  if (!AC) return null
  if (!ctx) {
    ctx = new AC()
    master = ctx.createGain()
    master.gain.value = 0.32
    master.connect(ctx.destination)
    // A short, quiet echo for the chimes: the "air" round them.
    echo = ctx.createDelay(0.5)
    echo.delayTime.value = 0.13
    const fb = ctx.createGain(); fb.gain.value = 0.22
    const wet = ctx.createGain(); wet.gain.value = 0.35
    const tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 3800
    echo.connect(tone); tone.connect(fb); fb.connect(echo); tone.connect(wet); wet.connect(master)
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {})
  return ctx
}

// One soft note: a sine (and a quieter overtone) with a quick rise and a
// smooth fall — never a hard edge.
function note(freq, at, { dur = 0.4, vol = 0.12, type = 'sine', over = 2, overVol = 0.25, wet = false } = {}) {
  const a = ctx
  const g = a.createGain()
  g.gain.setValueAtTime(0.0001, at)
  g.gain.exponentialRampToValueAtTime(vol, at + 0.006)
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur)
  g.connect(master)
  if (wet) g.connect(echo)
  const o = a.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, at); o.connect(g)
  o.start(at); o.stop(at + dur + 0.02)
  if (over) {
    const g2 = a.createGain(); g2.gain.value = overVol; g2.connect(g)
    const o2 = a.createOscillator(); o2.type = 'sine'; o2.frequency.setValueAtTime(freq * over, at); o2.connect(g2)
    o2.start(at); o2.stop(at + dur + 0.02)
  }
}

// Filtered noise sweeping from one pitch to another: the whoosh.
function whoosh(at, from, to, dur, vol) {
  const a = ctx
  const len = Math.floor(a.sampleRate * dur)
  const buf = a.createBuffer(1, len, a.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1
  const src = a.createBufferSource(); src.buffer = buf
  const bp = a.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.2
  bp.frequency.setValueAtTime(from, at); bp.frequency.exponentialRampToValueAtTime(to, at + dur)
  const g = a.createGain()
  g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, at + dur)
  src.connect(bp); bp.connect(g); g.connect(master)
  src.start(at); src.stop(at + dur)
}

const SOUNDS = {
  tap: (t) => note(1760, t, { dur: 0.045, vol: 0.07, over: 1.5, overVol: 0.4 }),
  toggleOn: (t) => { note(988, t, { dur: 0.07, vol: 0.07 }); note(1480, t + 0.055, { dur: 0.09, vol: 0.07 }) },
  toggleOff: (t) => { note(1480, t, { dur: 0.07, vol: 0.06 }); note(988, t + 0.055, { dur: 0.09, vol: 0.06 }) },
  success: (t) => { note(1318.5, t, { dur: 0.5, vol: 0.09, wet: true }); note(1975.5, t + 0.085, { dur: 0.7, vol: 0.08, wet: true }) },
  remove: (t) => whoosh(t, 2400, 380, 0.2, 0.09),
  error: (t) => { note(233, t, { dur: 0.12, vol: 0.13, over: 0 }); note(196, t + 0.13, { dur: 0.16, vol: 0.13, over: 0 }) },
  order: (t) => {
    note(1046.5, t, { dur: 0.7, vol: 0.09, type: 'triangle', wet: true })
    note(1318.5, t + 0.09, { dur: 0.75, vol: 0.09, type: 'triangle', wet: true })
    note(1568, t + 0.18, { dur: 0.9, vol: 0.1, type: 'triangle', wet: true })
  },
}

// Which sounds the admin replaced with their own file, and what each one
// does. The list (in this order) is what the admin's Sounds box shows.
export const SOUND_SLOTS = [
  { key: 'tap', label: 'Tap', when: 'Any button, tab or link' },
  { key: 'toggleOn', label: 'Switch on', when: 'A switch or checkbox turned on' },
  { key: 'toggleOff', label: 'Switch off', when: 'A switch or checkbox turned off' },
  { key: 'remove', label: 'Remove', when: '✕ / delete / remove' },
  { key: 'success', label: 'Saved', when: 'A note saying it’s saved or done' },
  { key: 'error', label: 'Error', when: 'Couldn’t save' },
  { key: 'order', label: 'New order', when: 'A new order came in' },
]
// A file plays for 2 seconds at most: a click sound shouldn't drag on.
export const MAX_SOUND_SECONDS = 2

const custom = {} // name → { url, volume, buffer }
// The admin's own files, { name: { url, volume } }: each is fetched and
// decoded once, and plays instead of the built-in sound. Gone from the map:
// the built-in one again.
export async function setCustomSounds(map) {
  const next = map || {}
  for (const name of Object.keys(custom)) if (!next[name]) delete custom[name]
  await Promise.all(Object.entries(next).map(async ([name, v]) => {
    if (!SOUNDS[name] || !v?.url) return
    const volume = Math.min(1, Math.max(0, Number(v.volume ?? 0.6)))
    if (custom[name]?.url === v.url) { custom[name].volume = volume; return }
    custom[name] = { url: v.url, volume, buffer: null }
    try {
      const a = audio()
      if (!a) return
      const res = await fetch(v.url)
      if (!res.ok) return
      const buffer = await a.decodeAudioData(await res.arrayBuffer())
      if (custom[name]?.url === v.url) custom[name].buffer = buffer
    } catch { /* that file couldn't be played: the built-in sound stays */ }
  }))
}

function playFile(c, at) {
  const src = ctx.createBufferSource(); src.buffer = c.buffer
  const g = ctx.createGain()
  const end = at + Math.min(c.buffer.duration, MAX_SOUND_SECONDS)
  g.gain.setValueAtTime(c.volume, at)
  // A quick fade if it's cut short, so it never ends on a click.
  if (c.buffer.duration > MAX_SOUND_SECONDS) { g.gain.setValueAtTime(c.volume, end - 0.08); g.gain.linearRampToValueAtTime(0, end) }
  src.connect(g); g.connect(ctx.destination)
  src.start(at); src.stop(end)
}

let last = 0
let lastName = ''
// Play one; a burst of the same sound inside 60ms plays once. `force`
// plays it even with sounds off (the Sounds box's ▶).
export function playSound(name, { force = false } = {}) {
  if ((!force && !soundOn()) || !SOUNDS[name]) return
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
  if (name === lastName && now - last < 60) return
  last = now; lastName = name
  // Said out loud for anything listening (the browser tests count these).
  try { window.dispatchEvent(new CustomEvent('admin-sound', { detail: name })) } catch { /* fine */ }
  const a = audio()
  if (!a) return
  try {
    const c = custom[name]
    if (c?.buffer) {
      playFile(c, a.currentTime + 0.005)
      window.dispatchEvent(new CustomEvent('admin-sound-file', { detail: name }))
    } else SOUNDS[name](a.currentTime + 0.005)
  } catch { /* no sound this time */ }
}

// What a click on this element should sound like.
export function soundForClick(target) {
  const el = target?.closest?.('button, a, [role="button"], [role="tab"], [role="radio"], [role="switch"], [role="option"], input[type="checkbox"], input[type="radio"], summary, select')
  if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true' || el.closest('[data-no-sound]')) return null
  const text = (el.getAttribute('aria-label') || el.textContent || '').trim()
  const cls = String(el.className || '')
  if (/(^|\s|-)(danger|x|del|delete|remove)(\s|$|-)/i.test(cls) || /^(✕|×|remove|delete|yes,? delete)/i.test(text)) return 'remove'
  if (el.matches('input[type="checkbox"], [role="switch"], [aria-pressed]')) {
    const on = el.matches('input') ? el.checked : el.getAttribute('aria-pressed') !== 'true' && el.getAttribute('aria-checked') !== 'true'
    return on ? 'toggleOn' : 'toggleOff'
  }
  return 'tap'
}

// What a note or banner that just appeared should sound like: saved and
// done → success; couldn't / failed → error; anything else: nothing.
export function soundForMessage(el) {
  if (!el || el.nodeType !== 1 || el.closest('[data-no-sound]')) return null
  const cls = String(el.className || '')
  const text = (el.textContent || '').trim()
  if (!text) return null
  if (/err|error/i.test(cls) || /couldn['’]t|failed|not saved|try again|wrong/i.test(text)) return /note|banner|err|error|alert/i.test(cls) || el.getAttribute('role') === 'alert' ? 'error' : null
  if (/note|banner|toast|saved/i.test(cls) && /(saved|logged|done|updated|added|sent|deleted|removed|copied|✓)/i.test(text)) return 'success'
  return null
}
