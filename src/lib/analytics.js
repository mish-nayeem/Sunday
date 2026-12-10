import { supabase } from '@/lib/supabaseClient'
import { getVisitAttribution } from '@/lib/attribution'

// sessionStorage, not localStorage — a "session" for traffic purposes is
// meant to reset when the tab closes, the way it does in any analytics tool,
// unlike the abandoned-cart id which deliberately persists.
const KEY = 'sunday_visit_session'

function getSessionId() {
  try {
    let id = sessionStorage.getItem(KEY)
    if (!id) {
      id = crypto.randomUUID()
      sessionStorage.setItem(KEY, id)
    }
    return id
  } catch {
    return crypto.randomUUID()
  }
}

// Phone, tablet or computer, by the screen and how it's touched — enough to
// tell where people shop from without a user-agent parser.
function deviceKind() {
  try {
    const touch = window.matchMedia('(pointer: coarse)').matches
    const w = Math.min(window.screen?.width || window.innerWidth, window.screen?.height || window.innerHeight)
    if (touch && w < 600) return 'mobile'
    if (touch) return 'tablet'
    return 'desktop'
  } catch {
    return null
  }
}

// Set when the admin panel opens on a device; from then on that browser's
// visits to the shop aren't counted, signed in or not.
const ADMIN_DEVICE = 'sunday_admin_device'
export function markAdminDevice() {
  try { localStorage.setItem(ADMIN_DEVICE, '1') } catch { /* private mode */ }
}
export function isAdminDevice() {
  try { return localStorage.getItem(ADMIN_DEVICE) === '1' } catch { return false }
}

const BOT_UA = /bot|crawl|spider|slurp|headless|lighthouse|pagespeed|facebookexternalhit|meta-externalagent|whatsapp|telegram|preview|monitor|uptime/i
function isBot() {
  try { return Boolean(navigator.webdriver) || BOT_UA.test(navigator.userAgent || '') } catch { return false }
}

export async function trackPageView(path) {
  // The admin's own browsing while managing the store isn't a customer
  // visit — counting it would inflate traffic and wreck the conversion rate.
  if (path.startsWith('/admin')) return
  // Nor is the team's browsing of the shop itself: a phone or computer that
  // has opened the admin panel is never counted (see markAdminDevice).
  if (isAdminDevice()) return
  // Crawlers, headless browsers and link previewers aren't visitors (the
  // database turns them away too — migration 20261116170000).
  if (isBot()) return

  try {
    // Cut to the sizes the database takes, so a very long address is still
    // counted rather than refused.
    const row = {
      session_id: getSessionId(),
      path: String(path).slice(0, 300),
      referrer: document.referrer ? document.referrer.slice(0, 500) : null,
      device: deviceKind(),
    }
    // A visit that came in through a tracked link (or from inside Instagram,
    // Messenger or Facebook) keeps its source on every page view.
    const utm = getVisitAttribution()
    const withUtm = utm.utm_source
      ? { ...row, utm_source: String(utm.utm_source).slice(0, 100), utm_medium: utm.utm_medium ? String(utm.utm_medium).slice(0, 100) : null, utm_campaign: utm.utm_campaign ? String(utm.utm_campaign).slice(0, 100) : null }
      : row
    const { error } = await supabase.from('page_views').insert(withUtm)
    // Before the columns exist, log the visit anyway.
    if (error && withUtm !== row && /utm_/.test(error.message || '')) {
      await supabase.from('page_views').insert(row)
    }
  } catch (err) {
    console.warn('[Analytics] trackPageView failed:', err.message)
  }
}
