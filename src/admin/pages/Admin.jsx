import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import {
  loadAdminLogin,
  signOut,
  fetchOrders,
  fetchAdminProducts,
  deleteProducts,
  updateOrderStatus,
  computeStats,
  orderMoney,
  courierReturned,
  setReturnFeePaid,
  rejectOrderItem,
  REJECT_REASONS,
  backCounts,
  comingBackOf,
  isPartlyDelivered,
  receiveBack,
  undoReceiveBack,
  clearPartial,
  fetchManualMoves,
  fetchCash,
  markExit,
  movesByItem,
  orderExited,
  COD_FEE_RATE,
  dailySeries,
  monthlySeries,
  salesByAttribution,
  topProducts,
  customerIndex,
  lookupCustomer,
  fetchReturns,
  fetchAbandonedCarts,
  clearAbandonedCarts,
  fetchBlockedAttempts,
  repeatVsNew,
  costAndMargin,
  fetchAllReviews,
  setReviewApproved,
  deleteReview,
  adSpendApi,
  emailCampaignsApi,
  socialStatsApi,
} from '../lib/admin.js'
import { sendStatusUpdate, sendRestockAlert, sendOrderConfirmation } from '../lib/email.js'
import { imgUrl } from '../lib/images.js'
import ImageMigration from '../components/ImageMigration.jsx'
import BkashCheck from '../components/BkashCheck.jsx'
import CouponManager from '../components/CouponManager.jsx'
import SaleManager from '../components/SaleManager.jsx'
import ProductForm from '../components/ProductForm.jsx'
import { collectLabels, lastLabels } from '../lib/details.js'
import HeroManager from '../components/HeroManager.jsx'
import MenuManager from '../components/MenuManager.jsx'
import AccountsManager from '../components/AccountsManager.jsx'
import TodayPanel from '../components/TodayPanel.jsx'
import UsageBox, { UsageWarning } from '../components/UsageBox.jsx'
import CommandSearch from '../components/CommandSearch.jsx'
import ShopTilesManager from '../components/ShopTilesManager.jsx'
import LookbookManager from '../components/LookbookManager.jsx'
import CollectionManager from '../components/CollectionManager.jsx'
import DropReport from '../components/DropReport.jsx'
import AboutManager from '../components/AboutManager.jsx'
import BusinessDetailsManager from '../components/BusinessDetailsManager.jsx'
import SocialLinksManager from '../components/SocialLinksManager.jsx'
import BkashPaymentManager from '../components/BkashPaymentManager.jsx'
import DamagedPieces from '../components/DamagedPieces.jsx'
import HandedBack from '../components/HandedBack.jsx'
import StockMoves from '../components/StockMoves.jsx'
import EntryExitReport, { OrderEntryExit } from '../components/EntryExit.jsx'
import CashBook from '../components/CashBook.jsx'
import PromoManager from '../components/PromoManager.jsx'
import LinkGenerator from '../components/LinkGenerator.jsx'
import AudienceManager from '../components/AudienceManager.jsx'
import ManualOrderForm from '../components/ManualOrderForm.jsx'
import useDragList from '../lib/useDragList.js'
import useAdminHistory from '../lib/useAdminHistory.js'
import { supabase } from '../lib/supabaseClient.js'
import { queueOrder, saveQueueOrder } from '../lib/products.js'
import { fetchAllNavCategories, DROPS_MENU, SHOP_MENU, ensureShopCategory } from '../lib/navCategories.js'
import { categoryOptions, categoryKey } from '@/lib/menus'
import { dropKey } from '../lib/lookbook.js'
import { isScheduled, launchLabel } from '../lib/schedule.js'
import { stockMap, totalStock, LOW_STOCK_AT, starSizes } from '../lib/stock.js'
import RestockStar from '../components/RestockStar.jsx'
import { fetchWishlist, groupDemand, deleteWishlistRows } from '../lib/wishlist.js'
import { COURIERS, courierLabel, sendToCourier, syncCourierStatus } from '../lib/courier.js'
import { whatsappLink, shopToCustomerMessage } from '../lib/whatsapp.js'
import {
  IconTag,
  IconBox,
  IconTruck,
  IconCheck,
  IconX,
  IconCash,
  IconSearch,
  IconChevron,
  IconExternal,
  IconLogout,
  IconTrend,
  IconStar,
  IconClock,
  IconChat,
  IconImage,
  IconGrid,
  IconBag,
  IconUser,
} from '../components/Icons.jsx'
import { SupportPages, SupportPortal } from '../components/SupportManager.jsx'
import ReturnsManager from '../components/ReturnsManager.jsx'
import AnalyticsManager from '../components/AnalyticsManager.jsx'
import InvestorReport from '../components/InvestorReport.jsx'
import DropProfit from '../components/DropProfit.jsx'
import InstallAppButton from '../components/InstallAppButton.jsx'
import NotifyButton from '../components/NotifyButton.jsx'
import { startAdminApp } from '../lib/adminApp.js'
import SecurityManager from '../components/SecurityManager.jsx'
import CourierSetup from '../components/CourierSetup.jsx'
import { fetchBlockList, blockCustomer, unblockCustomer, isBlockedPhone } from '../lib/safety.js'
import { bdPhone } from '../../lib/phone.js'
import AdsRoas from '../components/AdsRoas.jsx'
import EmailCampaigns from '../components/EmailCampaigns.jsx'
import SocialTracking from '../components/SocialTracking.jsx'
import MarketingGuide from '../components/MarketingGuide.jsx'
import { isNewRequest, exchangeDiff, exchangeIsFree, EXCHANGE_FEE, emailCart } from '../lib/support.js'
import { cartFollowUp, pieceName } from '../lib/cartFollowUp.js'
import NoticeCenter from '../components/NoticeCenter.jsx'
import InfoTip from '../components/InfoTip.jsx'
import EyeToggle from '../components/EyeToggle.jsx'
import OrderBulkBar from '../components/OrderBulkBar.jsx'
import CodeGate from '../components/CodeGate.jsx'
import { isAdminEmail } from '@/lib/adminEmail'
import ImagePeek from '../components/ImagePeek.jsx'
import SettingsManager from '../components/SettingsManager.jsx'
import { playSound, soundForClick, soundForMessage, soundOn, setSoundOn, setCustomSounds } from '../lib/adminSounds.js'
import { fetchSoundFiles, playableSounds } from '../lib/adminSoundFiles.js'
import { hasDraft } from '../lib/useDraft.js'
import { markAdminDevice } from '@/lib/analytics'
import { pageHelp, PANEL_HELP } from '../lib/help.js'
import '../styles/base.css'
import './admin.css'
import './admin-theme.css'
import './admin-mobile.css'

const STATUSES = ['pending', 'shipped', 'delivered', 'returned', 'cancelled']

// Order sheet → send (or resend) the order confirmation email, showing
// Brevo's own answer when it fails — a missing secret, an unverified sender.
function ConfirmationMail({ orderId }) {
  const [state, setState] = useState(null) // null | 'busy' | { ok, text }
  return (
    <div className="orow">
      <span className="dim">Confirmation</span>
      <span className="mono">
        <button
          type="button"
          style={{ background: "none", border: 0, padding: 0, textDecoration: "underline", cursor: "pointer", color: "inherit", font: "inherit" }}
          disabled={state === 'busy'}
          onClick={async () => {
            setState('busy')
            const r = await sendOrderConfirmation(orderId)
            setState(r.sent.customer ? { ok: true, text: 'Sent ✓' } : { ok: false, text: r.error || "Couldn't send" })
          }}
        >
          {state === 'busy' ? 'Sending…' : 'Send email again'}
        </button>
        {state && state !== 'busy' && (
          <span style={{ display: 'block', marginTop: 4, color: state.ok ? 'var(--green, #1baf7a)' : 'var(--red, #d33)', whiteSpace: 'normal' }}>{state.text}</span>
        )}
      </span>
    </div>
  )
}

// The storefront's own pages, grouped under one sidebar entry ("Website")
// with a tab each — every one works exactly as it did on its own.
const SITE_TABS = [
  { key: 'hero', label: 'Homepage' },
  { key: 'lookbook', label: 'Lookbook' },
  { key: 'menu', label: 'Side menu' },
  { key: 'about', label: 'About us' },
  { key: 'banners', label: 'Banners' },
  { key: 'business', label: 'Business details' },
  { key: 'payment', label: 'bKash payment' },
  { key: 'settings', label: 'Settings' },
]
const SITE_KEYS = SITE_TABS.map((t) => t.key)

const TAB_LABELS = {
  overview: 'Overview',
  orders: 'Orders',
  products: 'Products / Inventory',
  customers: 'Customers',
  marketing: 'Marketing',
  analytics: 'Analytics',
  hero: 'Homepage hero',
  lookbook: 'Lookbook',
  menu: 'Side menu',
  about: 'About us page',
  banners: 'Banners',
  business: 'Business details',
  payment: 'bKash payment',
  settings: 'Settings',
  support: 'Support',
}

// One accent per section in the dark theme, so the sidebar reads as a set of
// distinct areas rather than one long list; the lighter themes use a single
// accent instead (see admin-theme.css).
const SECTION_COLORS = {
  overview: '#3FC1FF',
  orders: '#FF5E7E',
  products: '#3DDC97',
  customers: '#FFC14D',
  marketing: '#7C6CFF',
  analytics: '#3FC1FF',
  hero: '#3DDC97',
  lookbook: '#7C6CFF',
  menu: '#FFC14D',
  about: '#FF5E7E',
  site: '#3DDC97',
  support: '#FF5E7E',
}

const OVERVIEW_SUBS = [
  { key: 'today', label: 'Today' },
  { key: 'stats', label: 'Key stats' },
  { key: 'trend', label: 'Sales trend' },
  { key: 'recent', label: 'Order sources' },
]

const ORDERS_SUBS = [
  { key: 'list', label: 'Order list' },
  { key: 'bkash', label: 'bKash check' },
  { key: 'abandoned', label: 'Abandoned cart' },
  { key: 'security', label: 'Security' },
  { key: 'courier', label: 'Courier setup' },
]

const PRODUCTS_SUBS = [
  { key: 'catalog', label: 'Product catalog' },
  { key: 'stock', label: 'Stock levels' },
  { key: 'best', label: 'Best sellers' },
  { key: 'drops', label: 'Stock & sales' },
  { key: 'margin', label: 'Cost & margin' },
  { key: 'damaged', label: 'Damaged' },
  { key: 'handed', label: 'Handed back' },
  { key: 'moves', label: 'Stock in / out' },
  { key: 'entryexit', label: 'Entry / Exit' },
  { key: 'cash', label: 'Cash in / out' },
  { key: 'collections', label: 'Collections' },
]

const CUSTOMERS_SUBS = [
  { key: 'accounts', label: 'Accounts' },
  { key: 'repeat', label: 'Repeat vs new' },
  { key: 'reviews', label: 'Reviews' },
  { key: 'wishlist', label: 'Wishlist' },
]

const MARKETING_SUBS = [
  { key: 'audience', label: 'Customers & emails' },
  { key: 'adspend', label: 'Ad spend / ROAS' },
  { key: 'email', label: 'Email campaigns' },
  { key: 'social', label: 'Social tracking' },
  { key: 'sales', label: 'Sales' },
  { key: 'coupons', label: 'Coupons' },
  { key: 'links', label: 'Tracked links' },
  { key: 'setup', label: 'Setup guide' },
]

const SUPPORT_SUBS = [
  { key: 'requests', label: 'Returns & exchanges' },
  { key: 'pages', label: 'Support pages' },
  { key: 'portal', label: 'Return portal' },
]

const ANALYTICS_SUBS = [
  { key: 'summary', label: 'Summary' },
  { key: 'products', label: 'Products' },
  { key: 'sources', label: 'Where from' },
  { key: 'timing', label: 'Best times' },
  { key: 'location', label: 'Districts' },
  { key: 'pages', label: 'Pages' },
  { key: 'report', label: 'Investor report' },
]

// The three looks the panel can wear — see admin-theme.css. The pick is kept in
// this browser, so it survives a reload without touching the database.
const THEMES = [
  { key: 'burgundy', label: 'Burgundy & white' },
  { key: 'sun', label: 'Orange & cream' },
]

const THEME_KEY = 'sunday_admin_theme'

// The sidebar folded down to its icons (computer), remembered like the theme.
const MINI_KEY = 'sunday_admin_side_mini'

function savedMini() {
  try { return localStorage.getItem(MINI_KEY) === '1' } catch { return false }
}

// Shown when the sidebar is folded (the open sidebar keeps its dots).
const NAV_ICONS = {
  overview: IconGrid,
  orders: IconBag,
  products: IconTag,
  customers: IconUser,
  support: IconChat,
  marketing: IconStar,
  analytics: IconTrend,
  site: IconImage,
}

function savedTheme() {
  try {
    const saved = localStorage.getItem(THEME_KEY)
    return THEMES.some((t) => t.key === saved) ? saved : 'burgundy'
  } catch {
    return 'burgundy'
  }
}

// The panel's typefaces, linked once when it opens. A plain <link> rather
// than a CSS @import, so a blocked font server only costs the fonts.
const ADMIN_FONTS =
  'https://fonts.googleapis.com/css2?family=Anton&family=JetBrains+Mono:wght@400;500;700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap'

function useAdminFonts() {
  useEffect(() => {
    if (document.querySelector(`link[href="${ADMIN_FONTS}"]`)) return
    const link = document.createElement('link')
    link.rel = 'stylesheet'
    link.href = ADMIN_FONTS
    document.head.appendChild(link)
  }, [])
}

function taka(n) {
  return '৳ ' + Number(n).toLocaleString()
}

function shortDate(iso) {
  return new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })
}

// "09:24 pm · 19 Oct" — an order card's time and date.
function orderWhen(iso) {
  const d = new Date(iso)
  return `${d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: true })} · ${shortDate(iso)}`
}

// An order's details open over the list — a panel from the right on a
// desktop, a sheet from the bottom on a phone — so the orders under it don't
// get pushed down the page. Esc or a tap outside closes it.
function OrderSheetFrame({ onClose, children }) {
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    function onKey(e) {
      if (e.key === 'Escape') close.current()
    }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [])

  return (
    <div className="osheet-overlay" onClick={onClose}>
      <aside className="osheet" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} data-lenis-prevent>
        {children}
      </aside>
    </div>
  )
}

// Inline sparkline — avoids pulling in a charting library for one graph.
function Sparkline({ series }) {
  const w = 620
  const h = 150
  const pad = 6
  const max = Math.max(1, ...series.map((d) => d.value))

  const pts = series.map((d, i) => {
    const x = pad + (i / Math.max(1, series.length - 1)) * (w - pad * 2)
    const y = h - pad - (d.value / max) * (h - pad * 2)
    return [x, y]
  })

  const line = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ')
  const area = `${line} L ${pts[pts.length - 1][0].toFixed(1)} ${h - pad} L ${pts[0][0].toFixed(1)} ${h - pad} Z`

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="spark" preserveAspectRatio="none">
      <path d={area} fill="var(--cobalt)" fillOpacity="0.08" />
      <path d={line} fill="none" stroke="var(--cobalt)" strokeWidth="1.8" />
      {pts.map((p, i) => (
        <circle key={i} cx={p[0]} cy={p[1]} r="2.2" fill="var(--cobalt)" />
      ))}
    </svg>
  )
}

// Vertical bars, one measure at a time — the toggle swaps which measure is
// drawn rather than adding a second axis, so the heights stay comparable.
function MonthBars({ series, metric, format }) {
  const max = Math.max(1, ...series.map((d) => d[metric]))

  return (
    <div className="bars">
      <div className="bars-max mono">{format(max)}</div>
      <div className="bars-plot">
        {series.map((d) => {
          const value = d[metric]
          // A month that sold something keeps a visible stub even when it is
          // dwarfed by the best month; a month with nothing stays empty.
          const height = value > 0 ? Math.max(2, (value / max) * 100) : 0

          return (
            <div className="bar-col" key={d.key}>
              <div className="bar-track">
                {/* The read-out hangs off the top of the bar itself, so it
                    always points at the value it belongs to. */}
                <div className="bar-fill" style={{ height: `${height}%` }}>
                  <div className="bar-tip mono">
                    {d.label} {d.year} · {format(value)}
                    <span className="dim"> · {d.orders} order{d.orders === 1 ? '' : 's'}</span>
                  </div>
                </div>
              </div>
              <div className="bar-x mono">{d.label}</div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// Horizontal bars for named buckets (drops, categories) — those labels are
// words, not dates, so each gets its own line instead of a cramped column head.
function RankBars({ rows, empty, accent, countKey = 'units', countLabel = 'pcs' }) {
  if (rows.length === 0) return <div className="empty mono">{empty}</div>

  const max = Math.max(1, ...rows.map((r) => r[countKey]))

  return (
    <div className={`hbars ${accent || ''}`}>
      {rows.map((r) => (
        <div className="hbar" key={r.name}>
          <div className="hbar-top">
            <span className="hbar-name">{r.name}</span>
            <span className="hbar-val mono">
              {r[countKey]} {countLabel}<span className="dim"> · {taka(r.value)}</span>
            </span>
          </div>
          <div className="hbar-track">
            <div className="hbar-fill" style={{ width: `${Math.max(2, (r[countKey] / max) * 100)}%` }} />
          </div>
        </div>
      ))}
    </div>
  )
}

// A headline number that doubles as the way into the list it counts.
function StatCard({ icon, tone, label, value, note, onClick, cta }) {
  const body = (
    <>
      <div className="stat-top">
        <span className={`stat-ico ${tone || ''}`}>{icon}</span>
        <div className="stat-label mono">{label}</div>
      </div>
      <div className="stat-value display">{value}</div>
      {note && <div className="stat-note mono">{note}</div>}
      {onClick && <div className="stat-cta mono">{cta || 'View list'} →</div>}
    </>
  )

  if (!onClick) return <div className="stat">{body}</div>

  return (
    <button type="button" className="stat stat-click" onClick={onClick}>
      {body}
    </button>
  )
}

// What goes in the bag with the parcel. Hidden on screen and the only thing
// on the page when it prints, so no stylesheet juggling and no popup window
// for the browser to block.
function PackingSlip({ order }) {
  const items = order.order_items || []
  const total = Number(order.total ?? order.subtotal)
  const advance = Number(order.advance_amount) || 0
  const due = total - advance

  return (
      <div className="slip">
        <div className="slip-head">
          <div>
            <div className="display slip-brand">SUNDAY</div>
            <div className="mono slip-sub">CASH ON DELIVERY</div>
          </div>
          <div className="slip-id mono">
            <div className="slip-id-big">{order.id}</div>
            <div>{new Date(order.created_at).toLocaleDateString('en-GB')}</div>
          </div>
        </div>

        <div className="slip-to">
          <div className="mono slip-label">DELIVER TO</div>
          <div className="slip-name">{order.customer_name}</div>
          <div className="slip-phone mono">{order.customer_phone}</div>
          <div className="slip-addr">{order.customer_address}</div>
          <div className="slip-addr">{order.customer_area}</div>
          {order.customer_note && <div className="slip-note">Note: {order.customer_note}</div>}
        </div>

        <table className="slip-items">
          <tbody>
            {items.map((it) => (
              <tr key={it.id}>
                <td>{it.product_name} · {it.size} × {it.qty}</td>
                <td className="mono right">{taka(it.price * it.qty)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <table className="slip-money mono">
          <tbody>
            <tr><td>Items</td><td className="right">{taka(order.subtotal)}</td></tr>
            {Number(order.discount_amount) > 0 && (
              <tr>
                <td>Discount · {order.coupon_code}</td>
                <td className="right">− {taka(order.discount_amount)}</td>
              </tr>
            )}
            {order.delivery_zone && (
              <tr>
                <td>Delivery · {order.delivery_zone === 'inside' ? 'Inside' : 'Outside'} Dhaka</td>
                <td className="right">{taka(order.delivery_fee ?? 0)}</td>
              </tr>
            )}
            {advance > 0 && (
              <tr>
                <td>Advance paid · bKash {order.advance_trx_id || ''}</td>
                <td className="right">− {taka(advance)}</td>
              </tr>
            )}
          </tbody>
        </table>

        {/* The one number the rider needs, big enough to read at the door. */}
        <div className="slip-due">
          <span className="mono">COLLECT</span>
          <span className="display slip-due-amount">{taka(due)}</span>
        </div>

        <div className="slip-foot mono">
          Check the parcel in front of the rider · support@sundayclothin.com
        </div>
      </div>
  )
}

// Where the panel was (section, sub-tabs, open collection), kept for this
// browser session so a reload lands back there.
const PLACE_KEY = 'sunday_admin_place'
// `options`: the tabs it can be — a saved one that's gone falls back.
function savedPlace(key, fallback, options) {
  try {
    const v = JSON.parse(sessionStorage.getItem(PLACE_KEY) || '{}')[key]
    if (v === undefined || (options && !options.some((o) => o.key === v))) return fallback
    return v
  } catch {
    return fallback
  }
}

export default function Admin() {
  // Installable as SUNDAY Admin while this page is open (lib/adminApp.js).
  useEffect(() => startAdminApp(), [])
  useAdminFonts()
  const [session, setSession] = useState(null)
  // A product photo opened big from an order's thumbnail (ImagePeek).
  const [peek, setPeek] = useState(null)
  const closePeek = useCallback(() => setPeek(null), [])
  const [theme, setTheme] = useState(savedTheme)
  // Sounds (lib/adminSounds.js, as on PAUSE): on unless turned off beside
  // the theme.
  const [sound, setSound] = useState(soundOn)
  useEffect(() => {
    // A click: a tick, a pip for a switch, a whoosh for ✕ / delete.
    let lastClick = 0
    const onClick = (e) => {
      lastClick = Date.now()
      const name = soundForClick(e.target)
      if (name) playSound(name)
    }
    // Soon after a click, a note saying it's saved chimes and an error thuds
    // (only then, so opening the admin or a quiet refresh stays silent).
    const heard = new WeakMap() // element → the text it last sounded for
    const check = (el) => {
      if (!el || el.nodeType !== 1 || heard.get(el) === el.textContent) return
      const name = soundForMessage(el)
      if (name) { heard.set(el, el.textContent); playSound(name) }
    }
    const mo = new MutationObserver((list) => {
      if (Date.now() - lastClick > 4000) return
      for (const m of list) {
        if (m.type === 'characterData') check(m.target.parentElement)
        for (const n of m.addedNodes) {
          if (n.nodeType !== 1) { check(n.parentElement); continue }
          check(n)
          n.querySelectorAll?.('[class*="note"], [class*="banner"], [class*="err"], [role="alert"]').forEach(check)
        }
      }
    })
    document.addEventListener('click', onClick, true)
    mo.observe(document.body, { childList: true, subtree: true, characterData: true })
    return () => { document.removeEventListener('click', onClick, true); mo.disconnect() }
  }, [])
  // Sounds the admin uploaded (Website → Settings → Admin sounds) play
  // instead of the built-in ones.
  useEffect(() => {
    if (!session) return
    fetchSoundFiles().then(({ files }) => setCustomSounds(playableSounds(files))).catch(() => {})
  }, [session])
  const [mini, setMini] = useState(savedMini)
  function toggleMini() {
    setMini((v) => {
      try { localStorage.setItem(MINI_KEY, v ? '0' : '1') } catch { /* not remembered */ }
      return !v
    })
  }
  const [checkingAuth, setCheckingAuth] = useState(true)

  const [tab, setTab] = useState(() => savedPlace('tab', 'overview', Object.keys(TAB_LABELS).map((key) => ({ key }))))
  const [orders, setOrders] = useState([])
  const [products, setProducts] = useState([])
  // 👁 in Product catalog: hide a product from the shop without deleting it.
  const [hidingId, setHidingId] = useState(null)
  async function toggleHidden(p) {
    const next = !p.hidden
    setHidingId(p.id)
    setQueueError('')
    const { error } = await supabase.from('products').update({ hidden: next }).eq('id', p.id)
    setHidingId(null)
    if (error) return setQueueError(`Couldn't ${next ? 'hide' : 'show'} ${p.name} — try again.`)
    setProducts((prev) => prev.map((x) => (x.id === p.id ? { ...x, hidden: next } : x)))
  }
  const [navCategories, setNavCategories] = useState([])
  const [wishRows, setWishRows] = useState([])
  const [notifying, setNotifying] = useState(null)
  const [courierBusy, setCourierBusy] = useState(null)
  const [courierPick, setCourierPick] = useState({})
  // The orders whose packing slips are printing — one, or several from
  // Orders → Select, each on its own page.
  const [slips, setSlips] = useState(null)
  const setSlipOrder = (o) => setSlips(o ? [o] : null)
  // Orders → Select: tick order cards, then act on them all at once.
  const [orderSelecting, setOrderSelecting] = useState(false)
  const [orderPicked, setOrderPicked] = useState(() => new Set())
  const [orderBulkBusy, setOrderBulkBusy] = useState('')
  const [orderBulkNote, setOrderBulkNote] = useState('')
  // ✕ on an order line: which one is asking, and which is saving.
  const [rejectAsk, setRejectAsk] = useState(null)
  const [rejectBusy, setRejectBusy] = useState(null)
  // Entry / Exit: the admin's own log of pieces out and back.
  const [manualMoves, setManualMoves] = useState([])
  const [movesError, setMovesError] = useState('')
  const reloadMoves = useCallback(async () => {
    const { moves, error } = await fetchManualMoves()
    setManualMoves(moves)
    setMovesError(error || '')
  }, [])
  const movesItem = useMemo(() => movesByItem(manualMoves), [manualMoves])
  // Cash in / out: the admin's own cash book.
  const [cashRows, setCashRows] = useState([])
  const [cashError, setCashError] = useState('')
  const reloadCash = useCallback(async () => {
    const { rows, error } = await fetchCash()
    setCashRows(rows)
    setCashError(error || '')
  }, [])
  // Receiving pieces that came back (`orderId:line` while it saves).
  const [backBusy, setBackBusy] = useState(null)
  async function onReceive(orderId, line, good, damaged) {
    setBackBusy(`${orderId}:${line}`)
    const { error } = good < 0 ? await undoReceiveBack(orderId, line) : await receiveBack(orderId, line, good, damaged)
    setBackBusy(null)
    if (error) setLoadError(error)
    else reload()
  }
  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [savingId, setSavingId] = useState(null)
  const [expanded, setExpanded] = useState(null)
  const [search, setSearch] = useState('')
  // Header → Search (Ctrl+K / ⌘K, or /): orders, customers, products.
  const [searchOpen, setSearchOpen] = useState(false)
  useEffect(() => {
    function onKey(e) {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable
      if ((e.key === 'k' || e.key === 'K') && (e.ctrlKey || e.metaKey)) {
        e.preventDefault()
        setSearchOpen((v) => !v)
      } else if (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey) {
        e.preventDefault()
        setSearchOpen(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  const [statusFilter, setStatusFilter] = useState('all')
  const [monthMetric, setMonthMetric] = useState('units')
  const [editing, setEditing] = useState(null) // null | 'new' | product row
  // "+ Add another colour": the product the new colour is copied from.
  const [copyFrom, setCopyFrom] = useState(null)
  // Products → Collections: the collection open, and the one a new product
  // is being added to (prefills its Drop).
  const [openCollection, setOpenCollection] = useState(() => savedPlace('openCollection', null))
  const [newProductDrop, setNewProductDrop] = useState('')
  // A product added to a collection whose launch is scheduled starts with
  // the same launch time.
  const [newProductLaunch, setNewProductLaunch] = useState('')
  const [addingOrder, setAddingOrder] = useState(false)
  // Products → Product catalog: rows ticked for Delete selected.
  const [picked, setPicked] = useState(() => new Set())
  const [confirmBulk, setConfirmBulk] = useState(false)
  const [bulkBusy, setBulkBusy] = useState(false)
  const [selecting, setSelecting] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [overviewSub, setOverviewSub] = useState(() => savedPlace('overviewSub', 'today', OVERVIEW_SUBS))
  const [ordersSub, setOrdersSub] = useState(() => savedPlace('ordersSub', 'list', ORDERS_SUBS))
  const [returns, setReturns] = useState([])
  const [abandonedCarts, setAbandonedCarts] = useState([])
  // Writing to an abandoned cart's customer: { id, subject, text } while open.
  const [cartMail, setCartMail] = useState(null)
  const [cartMailBusy, setCartMailBusy] = useState(false)
  const [cartsNote, setCartsNote] = useState('')
  const [clearingCarts, setClearingCarts] = useState(false)
  // Orders → Security → Block list (phones and IPs that can't order).
  const [blockList, setBlockList] = useState([])
  const [blockListError, setBlockListError] = useState('')
  const [blockedAttempts, setBlockedAttempts] = useState([])
  const [analyticsSub, setAnalyticsSub] = useState(() => savedPlace('analyticsSub', 'summary', ANALYTICS_SUBS))
  const [supportSub, setSupportSub] = useState(() => savedPlace('supportSub', 'requests', SUPPORT_SUBS))
  const [productsSub, setProductsSub] = useState(() => savedPlace('productsSub', 'catalog', PRODUCTS_SUBS))
  const [customersSub, setCustomersSub] = useState(() => savedPlace('customersSub', 'accounts', CUSTOMERS_SUBS))
  const [allReviews, setAllReviews] = useState([])
  const [reviewBusy, setReviewBusy] = useState(null)
  const pendingReviews = allReviews.filter((r) => r.status === 'pending').length

  // Customers → Reviews: approve / hide / delete, kept in the list at once.
  async function handleReview(r, action) {
    if (action === 'delete' && !window.confirm('Delete this review for good?')) return
    setReviewBusy(r.id)
    const { error } = action === 'delete' ? await deleteReview(r.id) : await setReviewApproved(r.id, action === 'approved')
    setReviewBusy(null)
    if (error) return window.alert(`Couldn't save: ${error.message}`)
    setAllReviews((list) => action === 'delete'
      ? list.filter((x) => x.id !== r.id)
      : list.map((x) => (x.id === r.id ? { ...x, is_approved: action === 'approved', status: action === 'approved' ? 'approved' : 'pending' } : x)))
  }
  const [marketingSub, setMarketingSub] = useState(() => savedPlace('marketingSub', 'audience', MARKETING_SUBS))
  const [lastSiteTab, setLastSiteTab] = useState(() => savedPlace('lastSiteTab', 'hero', SITE_TABS))
  const [marginView, setMarginView] = useState(() => savedPlace('marginView', 'product'))
  const [adSpend, setAdSpend] = useState([])
  const [emailCampaigns, setEmailCampaigns] = useState([])
  const [socialStats, setSocialStats] = useState([])

  // Every section, sub-tab and open form is a step in the browser history, so
  // the phone's Back button walks back through the panel instead of leaving it.
  const panelHistory = useAdminHistory(
    {
      tab,
      overviewSub,
      ordersSub,
      productsSub,
      customersSub,
      marketingSub,
      analyticsSub,
      supportSub,
      editing: editing === 'new' ? 'new' : editing?.id ?? null,
      addingOrder,
      openCollection,
      expanded,
    },
    (v) => {
      setTab(v.tab)
      setOverviewSub(v.overviewSub)
      setOrdersSub(v.ordersSub)
      setProductsSub(v.productsSub)
      setCustomersSub(v.customersSub)
      setMarketingSub(v.marketingSub)
      setAnalyticsSub(v.analyticsSub)
      setSupportSub(v.supportSub)
      setEditing(v.editing === 'new' ? 'new' : v.editing ? products.find((p) => p.id === v.editing) || null : null)
      setAddingOrder(v.addingOrder)
      setOpenCollection(v.openCollection)
      setExpanded(v.expanded ?? null)
      // The drawer isn't a step of its own; going back just closes it.
      setMobileMenuOpen(false)
    }
  )

  // A reload (or the app reopened in the same session) comes back to the same
  // section and sub-tab instead of Overview.
  useEffect(() => {
    try {
      sessionStorage.setItem(PLACE_KEY, JSON.stringify({ tab, lastSiteTab, overviewSub, ordersSub, analyticsSub, supportSub, productsSub, marginView, customersSub, marketingSub, openCollection }))
    } catch { /* storage blocked — it just opens on Overview */ }
  }, [tab, lastSiteTab, overviewSub, ordersSub, analyticsSub, supportSub, productsSub, marginView, customersSub, marketingSub, openCollection])

  // Opening: signed in, signed out — or a saved login waiting for the network
  // (see loadAdminLogin), which stays on "Reconnecting…" and keeps trying
  // instead of showing the sign-in page.
  const [reconnecting, setReconnecting] = useState(false)
  useEffect(() => {
    let alive = true
    let finished = false
    let timer = null
    const check = async () => {
      if (finished) return true
      clearTimeout(timer)
      const { session: s, waiting } = await loadAdminLogin()
      if (!alive || finished) return true
      if (s || !waiting) {
        finished = true
        window.removeEventListener('online', check)
        document.removeEventListener('visibilitychange', again)
        setSession(s)
        setReconnecting(false)
        setCheckingAuth(false)
        return true
      }
      setReconnecting(true)
      timer = setTimeout(check, 10000)
      return false
    }
    const again = () => { if (document.visibilityState === 'visible') check() }
    check().then((done) => {
      if (done || !alive) return
      window.addEventListener('online', check)
      document.addEventListener('visibilitychange', again)
    })
    return () => {
      alive = false
      clearTimeout(timer)
      window.removeEventListener('online', check)
      document.removeEventListener('visibilitychange', again)
    }
  }, [])

  // A login stays until Sign out — Supabase renews it by itself. If a
  // renewal is ever refused (the login ended on the server), this page must
  // know: it goes to the sign-in page then, instead of staying open looking
  // signed in while every save and upload is turned away. Unsaved forms keep
  // their drafts in this browser. (Renewals themselves don't touch `session`
  // here, so the lists aren't reloaded every hour.)
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'SIGNED_OUT') setSession(null)
      // A login renewed late (the phone's network came back): straight in.
      else if (s && (event === 'TOKEN_REFRESHED' || event === 'SIGNED_IN') && isAdminEmail(s.user?.email)) {
        setSession((prev) => prev || s)
      }
    })
    return () => data.subscription.unsubscribe()
  }, [])

  // Pulled out of the effect so the product form can refresh the list after a
  // save or delete without duplicating the fetch logic.
  const knownOrderIds = useRef(null)
  const reload = useCallback(async () => {
    setLoading(true)
    setLoadError('')
    reloadMoves()
    reloadCash()

    const [o, p, c, w, r, ac, rv, as, ec, ss, ba] = await Promise.all([
      fetchOrders(),
      fetchAdminProducts(),
      fetchAllNavCategories(),
      fetchWishlist(),
      fetchReturns(),
      fetchAbandonedCarts(),
      fetchAllReviews(),
      adSpendApi.fetch(),
      emailCampaignsApi.fetch(),
      socialStatsApi.fetch(),
      fetchBlockedAttempts(),
    ])

    if (o.error) {
      setLoadError(
        "Couldn't load orders. Make sure you ran the admin SQL policies in Supabase."
      )
    } else {
      // Orders only load for the admin: this device's shop visits stop counting.
      markAdminDevice()
      // The orders seen so far, so a refresh can tell when a new one came in.
      knownOrderIds.current = new Set(o.orders.map((x) => x.id))
    }

    setOrders(o.orders)
    setProducts(p.products)
    setNavCategories(c.categories)
    setWishRows(w.rows)
    setReturns(r.returns)
    setAbandonedCarts(ac.carts)
    setAllReviews(rv.reviews)
    setAdSpend(as.rows)
    setEmailCampaigns(ec.rows)
    setSocialStats(ss.rows)
    setBlockedAttempts(ba.attempts)
    setLoading(false)
    fetchBlockList().then(({ rows, error }) => { setBlockList(rows); setBlockListError(error || '') })
  }, [reloadMoves, reloadCash])

  useEffect(() => {
    if (!session) return
    reload()
  }, [session, reload])

  // New orders without a reload: the lists that change on their own
  // (orders, returns, abandoned carts) are fetched again quietly — no
  // loading screen — every minute while the admin is on screen, the moment
  // it's opened again (the installed app has no refresh), and when a
  // notification arrives. Products and the rest only change from here.
  const [refreshing, setRefreshing] = useState(false)
  const lastRefresh = useRef(0)
  const refreshLive = useCallback(async () => {
    lastRefresh.current = Date.now()
    setRefreshing(true)
    const [o, r, ac] = await Promise.all([fetchOrders(), fetchReturns(), fetchAbandonedCarts()])
    setRefreshing(false)
    if (!o.error) {
      // A new order since the last look: its own chord.
      const known = knownOrderIds.current
      if (known && o.orders.some((x) => !known.has(x.id))) playSound('order')
      knownOrderIds.current = new Set(o.orders.map((x) => x.id))
      setOrders(o.orders)
    }
    if (!r.error) setReturns(r.returns)
    if (!ac.error) setAbandonedCarts(ac.carts)
  }, [])

  useEffect(() => {
    if (!session) return
    lastRefresh.current = Date.now()
    const soon = () => { if (document.visibilityState === 'visible' && Date.now() - lastRefresh.current > 10_000) refreshLive() }
    const timer = setInterval(() => { if (document.visibilityState === 'visible') refreshLive() }, 60_000)
    document.addEventListener('visibilitychange', soon)
    window.addEventListener('focus', soon)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', soon)
      window.removeEventListener('focus', soon)
    }
  }, [session, refreshLive])


  const stats = useMemo(() => computeStats(orders), [orders])
  const series = useMemo(() => dailySeries(orders, 14), [orders])
  const months = useMemo(() => monthlySeries(orders, 6), [orders])
  const byAttribution = useMemo(() => salesByAttribution(orders), [orders])
  const top = useMemo(() => topProducts(orders, 5), [orders])
  const demand = useMemo(() => groupDemand(wishRows), [wishRows])
  const customers = useMemo(() => customerIndex(orders), [orders])
  const custSplit = useMemo(() => repeatVsNew(orders), [orders])
  const margins = useMemo(() => costAndMargin(products), [products])

  // One row per product, every size's count sitting side by side — same
  // stock-chips a product's catalog row already shows, just without the rest
  // of the columns. An untracked product (no stock map at all) has no
  // quantity to show, so it's left out rather than shown blank.
  const trackedProducts = useMemo(() => products.filter((p) => stockMap(p) !== null), [products])

  // The names already in use plus the ones on the shop menu, so a product can
  // be filed under a menu category that has nothing in it yet — the spellings
  // have to match exactly for the menu to find the product.
  // Collection (drop) names for the product form: the DROPS menu's rows plus
  // any drop a product already carries, one per name however it's spelt.
  const [menuDrops, setMenuDrops] = useState([])
  useEffect(() => {
    if (!editing) return
    // EXPLORE rows that open a drop; a lookbook or custom link isn't a drop name.
    fetchAllNavCategories(DROPS_MENU).then(({ categories }) => setMenuDrops(
      categories.filter((c) => !c.link || c.link.startsWith('/shop?drop=')).map((c) => (c.link ? decodeURIComponent(c.link.slice('/shop?drop='.length)) : c.label))
    ))
  }, [editing])
  const collectionNames = useMemo(() => {
    const seen = new Map()
    for (const n of [...menuDrops, ...products.map((p) => p.drop_name)]) {
      if (n && n.trim() && !seen.has(dropKey(n))) seen.set(dropKey(n), n.trim())
    }
    return [...seen.values()]
  }, [menuDrops, products])

  // Product categories: SUNDAY's own plus any added in the product form or
  // under Side menu → SHOP — one list, so a new category shows in both.
  const [shopRows, setShopRows] = useState([])
  const loadShopRows = () => fetchAllNavCategories(SHOP_MENU).then(({ categories }) => setShopRows(categories))
  useEffect(() => { if (editing && tab === 'products') loadShopRows() }, [editing, tab]) // eslint-disable-line react-hooks/exhaustive-deps
  const categoryList = useMemo(
    () => categoryOptions(shopRows, products.map((p) => p.category)),
    [shopRows, products]
  )
  const productCategories = useMemo(() => categoryList.map((c) => c.key), [categoryList])
  const categoryLabels = useMemo(() => Object.fromEntries(categoryList.map((c) => [c.key, c.label])), [categoryList])

  // "+ New category" in the product form: the category goes on the SHOP tab
  // of the side menu straight away. Returns its key, or throws.
  async function addCategory(label) {
    const key = categoryKey(label)
    if (!key) throw new Error('Give the category a name.')
    const { error } = await ensureShopCategory(key, label)
    if (error) throw new Error("Couldn't add it to the side menu — has the side-menu migration run?")
    await loadShopRows()
    return key
  }

  // Product catalog = the shop's ALL page, top to bottom. Dragging a row by
  // its handle changes that order; categories stay newest upload first.
  const queue = useMemo(() => queueOrder(products), [products])
  const [queueError, setQueueError] = useState('')
  const drag = useDragList(queue, async (ids) => {
    setQueueError('')
    const at = new Map(ids.map((id, i) => [id, i + 1]))
    setProducts((prev) => prev.map((p) => ({ ...p, shop_position: at.get(p.id) ?? p.shop_position })))
    const { error } = await saveQueueOrder(ids)
    if (error) {
      setQueueError("Couldn't save the order — has supabase-migration-shop-order.sql been run?")
      reload()
    }
  })

  const productsById = useMemo(() => new Map(products.map((p) => [String(p.id), p])), [products])
  const expandedOrder = useMemo(() => orders.find((o) => o.id === expanded) || null, [orders, expanded])

  // The open order's details, in sections: the pieces, the money, who and
  // where, this number's history, courier, and what to do next.
  // Delivered: where the money went — the courier's cut and what's ours.
  // Returned: the delivery charge, Paid / Unpaid.
  function renderMoneySplit(o) {
    const m = orderMoney(o)
    // Paid in full by bKash and the TrxID verified: already in Revenue.
    if (m.paidUpFront && o.status !== 'delivered') {
      return (
        <div className="osplit">
          <div className="osplit-head mono">
            PAID IN FULL · BKASH ✓
            <InfoTip>
              <p>The customer paid the whole order by bKash and the TrxID was verified in bKash check, so the product price is in Revenue now — it doesn't wait for delivery.</p>
              <p>The rider collects nothing at the door, so there is no courier {Math.round(COD_FEE_RATE * 100)}%. The delivery charge the customer paid goes to the courier.</p>
            </InfoTip>
          </div>
          <div className="orow dim"><span>Courier · delivery (customer paid)</span><span className="mono">− {taka(m.delivery)}</span></div>
          <div className="orow dim"><span>Courier · rider collects</span><span className="mono">{taka(0)}</span></div>
          <div className="orow osplit-you">
            <span>Your revenue · in revenue</span>
            <span className="mono">{taka(m.toShop)}</span>
          </div>
        </div>
      )
    }
    if (o.status === 'delivered' || m.expected) {
      return (
        <div className="osplit">
          <div className="osplit-head mono">
            AFTER THE COURIER
            <InfoTip>
              <p>The courier keeps the delivery charge and {Math.round(COD_FEE_RATE * 100)}% of the product price it collects.</p>
              <p><b>Receivable amount</b> = product price − {Math.round(COD_FEE_RATE * 100)}%: what reaches you. {m.awaitingCheck ? 'Paid in full by bKash: verify its TrxID in bKash check and it goes into Revenue right away.' : m.expected ? 'It is added to Revenue once this order is delivered.' : 'This order is delivered, so it is in Revenue.'}</p>
            </InfoTip>
          </div>
          <div className="orow dim"><span>Courier · delivery</span><span className="mono">− {taka(m.delivery)}</span></div>
          <div className="orow dim"><span>Courier · {Math.round(COD_FEE_RATE * 100)}% of {taka(m.collected ?? m.items)}</span><span className="mono">− {taka(m.codFee)}</span></div>
          {m.exchange > 0 && (
            <div className="orow dim">
              <span title="The exchange parcel or the return pickup">Courier · 2nd parcel {taka(m.exchange)} · {m.exchangeUnpaid ? 'paid by us' : 'customer paid'}</span>
              <span className="mono">− {taka(m.exchangeUnpaid)}</span>
            </div>
          )}
          <div className="orow osplit-you">
            <span>Receivable amount{m.awaitingCheck ? ' · after the bKash check' : m.expected ? ' · after delivery' : ' · in revenue'}</span>
            <span className="mono">{m.receivable < 0 ? `− ${taka(-m.receivable)}` : taka(m.receivable)}</span>
          </div>
        </div>
      )
    }
    if (courierReturned(o)) {
      const paid = m.returnFeePaid
      return (
        <div className="osplit">
          <div className="osplit-head mono">
            RETURN DELIVERY CHARGE · {taka(m.delivery)}
            <InfoTip>
              <p>The courier charges the delivery even when the parcel comes back.</p>
              <p><b>Paid</b> — the customer paid it (or the bKash advance covered it): nothing comes off your revenue.</p>
              <p><b>Unpaid</b> — they didn't: {taka(m.delivery)} comes off your revenue.</p>
            </InfoTip>
          </div>
          <div className="osplit-pick mono" role="radiogroup" aria-label="Return delivery charge">
            {[true, false].map((v) => (
              <button
                key={String(v)}
                type="button"
                role="radio"
                aria-checked={paid === v}
                className={`osplit-opt ${paid === v ? 'on' : ''} ${v ? 'paid' : 'unpaid'}`}
                disabled={savingId === o.id}
                onClick={async () => {
                  if (paid === v) return
                  setSavingId(o.id)
                  const { error } = await setReturnFeePaid(o.id, v)
                  setSavingId(null)
                  if (error) setLoadError(error)
                  else setOrders((prev) => prev.map((x) => (x.id === o.id ? { ...x, return_fee_paid: v } : x)))
                }}
              >
                {v ? 'Paid' : 'Unpaid'}
              </button>
            ))}
          </div>
          <div className="orow osplit-you">
            <span>Your revenue</span>
            <span className="mono">{m.toShop < 0 ? `− ${taka(-m.toShop)}` : taka(0)}</span>
          </div>
        </div>
      )
    }
    return null
  }

  function renderOrderSheet(o) {
    const h = lookupCustomer(customers, o.customer_phone)
    const history = returns.filter((r) => r.order_id === o.id && r.resolution && r.resolution.action !== 'reject')
    // An exchange or refund asked for and not done yet.
    const asked = returns.filter((r) => r.order_id === o.id && (r.status === 'open' || r.status === 'approved'))
    const advance = Number(o.advance_amount) || 0
    return (
      <>
        <header className="osheet-head">
          <div>
            <div className="osheet-id mono">{o.id}</div>
            <div className="osheet-name">{o.customer_name}</div>
            <div className="osheet-when mono">{orderWhen(o.created_at)}</div>
          </div>
          <div className="osheet-head-right">
            <select
              className={`status-select ${o.status}${isPartlyDelivered(o) ? ' partly' : ''} mono`}
              value={o.status}
              disabled={savingId === o.id}
              onChange={(e) => handleStatusChange(o.id, e.target.value)}
            >
              {STATUSES.map((st) => (
                <option key={st} value={st}>{st === 'delivered' && isPartlyDelivered(o) ? 'partly delivered' : st}</option>
              ))}
            </select>
            <button type="button" className="osheet-close" onClick={() => setExpanded(null)} aria-label="Close">✕</button>
          </div>
        </header>

        <section className="osec">
          <div className="osec-label mono">
            ITEMS · {(o.order_items || []).reduce((n, it) => n + Number(it.ordered_qty ?? it.qty), 0)} pcs{' '}
            <InfoTip>
              <p><b>✕ on an item</b> — the customer kept the rest but handed this one back to the rider, and why. It comes off the cash to collect and stops counting as sold, and shows as <b>coming back</b>. Then set the order to <b>delivered</b> for the rest.</p>
              <p>Whole parcel came back (couldn't reach the customer, or refused)? Set the status to <b>returned</b> instead — every piece shows as coming back.</p>
              <p>Coming-back pieces go into stock only when the parcel is in your hands: <b>+1 in stock</b> for each piece in good shape, <b>+1 damaged</b> for one that can't be sold (it shows in Products → Damaged). Until then the size isn't sold twice. ↺ undoes it.</p>
              <p>Tap ✕ again (Undo) if it was a mistake.</p>
            </InfoTip>
          </div>
          {(o.order_items || []).map((it) => {
            const ordered = it.ordered_qty ?? it.qty
            const door = Number(it.rejected_qty) || 0
            const refundedBack = Number(it.returned_qty) || 0
            const src = productsById.get(String(it.product_id))?.images?.[0]
            const canCross = !['cancelled', 'returned'].includes(o.status)
            return (
              <div className={`oitem ${door ? 'crossed' : ''}`} key={it.id}>
                <span className="oitem-thumb">
                  {src && (
                    <button
                      type="button"
                      className="peek-btn"
                      aria-label={`See ${it.product_name} bigger`}
                      onClick={(e) => { e.stopPropagation(); setPeek({ src, title: `${it.product_name} · ${it.size}` }) }}
                    >
                      <img src={imgUrl(src, { w: 100 })} alt="" />
                    </button>
                  )}
                </span>
                <span className="oitem-name">
                  {it.product_name}
                  <span className="mono dim">
                    {' '}· {it.size} × {ordered}
                    {it.exchanged_from && <span className="ditem-swap"> · exchanged from {it.exchanged_from}</span>}
                    {refundedBack > 0 && <span className="ditem-back"> · {refundedBack} refunded</span>}
                    {door > 0 && <span className="ditem-back"> · {door} handed back at the door{it.reject_reason && it.reject_reason !== 'other' ? ` (${(REJECT_REASONS.find((r) => r.key === it.reject_reason)?.label || '').toLowerCase()})` : ''}</span>}
                  </span>
                  {(() => {
                    // Pieces coming back from the delivery: into stock once in hand.
                    const bc = backCounts(it)
                    if (!bc.expected) return null
                    const busy = backBusy === `${o.id}:${it.id}`
                    return (
                      <span className="oitem-back mono">
                        {bc.coming > 0 && (
                          <>
                            <span className="oitem-coming">{bc.coming} coming back</span>
                            <button type="button" className="oitem-recv good" disabled={busy} onClick={() => onReceive(o.id, it.id, 1, 0)} title="Arrived in good shape — into stock">+1 in stock</button>
                            <button type="button" className="oitem-recv bad" disabled={busy} onClick={() => onReceive(o.id, it.id, 0, 1)} title="Arrived damaged — not for sale">+1 damaged</button>
                          </>
                        )}
                        {(bc.good > 0 || bc.damaged > 0) && (
                          <span className="oitem-got">
                            received{bc.good > 0 && ` · ${bc.good} in stock`}{bc.damaged > 0 && ` · ${bc.damaged} damaged`}
                            <button type="button" className="oitem-recv undo" disabled={busy} onClick={() => onReceive(o.id, it.id, -1, 0)} title="Undo — not received after all" aria-label={`Undo receiving ${it.product_name}`}>↺</button>
                          </span>
                        )}
                      </span>
                    )
                  })()}
                  {rejectAsk === it.id && (
                    <span className="oitem-ask mono">
                      {door ? 'Undo — this piece was delivered after all?' : 'Handed back to the rider — why?'}
                      {(door ? [{ key: null, label: 'Yes' }] : REJECT_REASONS).map((r) => (
                        <button
                          key={r.key || 'yes'}
                          type="button"
                          className="ab-yes"
                          disabled={rejectBusy === it.id}
                          onClick={async () => {
                            setRejectBusy(it.id)
                            const { error } = await rejectOrderItem(o.id, it.id, door > 0, r.key)
                            setRejectBusy(null)
                            setRejectAsk(null)
                            if (error) setLoadError(error)
                            else reload()
                          }}
                        >
                          {rejectBusy === it.id ? '…' : r.label}
                        </button>
                      ))}
                      <button type="button" className="ab-no" onClick={() => setRejectAsk(null)}>{door ? 'No' : 'Cancel'}</button>
                    </span>
                  )}
                </span>
                <span className="mono oitem-price">{taka(it.price * ordered)}</span>
                {canCross && (
                  <button
                    type="button"
                    className={`oitem-x ${door ? 'on' : ''}`}
                    title={door ? 'Undo — put it back on the order' : 'Handed back at the door — coming back'}
                    aria-label={door ? `Undo return of ${it.product_name}` : `${it.product_name} returned at the door`}
                    onClick={() => setRejectAsk(rejectAsk === it.id ? null : it.id)}
                  >
                    {door ? '↺' : '✕'}
                  </button>
                )}
              </div>
            )
          })}
          {o.partial_check && (
            // The courier says "partly delivered": which pieces came back?
            <div className="oitem-partial mono">
              The courier says <b>partly delivered</b>. Tap ✕ on each piece the customer handed back.
              <button
                type="button"
                className="oitem-recv"
                disabled={backBusy !== null}
                onClick={async () => {
                  setBackBusy(o.id)
                  const { error } = await clearPartial(o.id)
                  setBackBusy(null)
                  if (error) setLoadError(error)
                  else reload()
                }}
              >
                Nothing came back
              </button>
            </div>
          )}
          {(!o.order_items || o.order_items.length === 0) && <div className="mono dim">No line items recorded.</div>}
          {comingBackOf(o) > 1 && (
            <button
              type="button"
              className="oitem-recv good all mono"
              disabled={backBusy !== null}
              onClick={async () => {
                for (const it of o.order_items || []) {
                  const { coming } = backCounts(it)
                  if (!coming) continue
                  setBackBusy(`${o.id}:${it.id}`)
                  const { error } = await receiveBack(o.id, it.id, coming, 0)
                  if (error) { setLoadError(error); break }
                }
                setBackBusy(null)
                reload()
              }}
            >
              All {comingBackOf(o)} pieces arrived in good shape — into stock
            </button>
          )}
          {/* An exchange or refund asked for and not done yet: what, and the money it means. */}
          {asked.map((r) => {
            const diff = r.kind === 'exchange' ? exchangeDiff(r.items) : 0
            const fee = r.kind === 'exchange' && !exchangeIsFree(r.reason) ? (o.delivery_zone === 'outside' ? EXCHANGE_FEE.outside : EXCHANGE_FEE.inside) : 0
            const refund = r.kind === 'refund' ? (r.items || []).reduce((n, x) => n + Number(x.price || 0) * (Number(x.qty) || 1), 0) : 0
            return (
              <div className="ditem-history ditem-asked mono" key={`ask-${r.id}`}>
                {r.status === 'approved' ? 'Accepted' : 'Requested'} {r.kind === 'refund' ? 'refund' : 'exchange'} · {r.reason}
                {(r.items || []).map((x, i) => (
                  <div key={i}>
                    {x.product_name} {x.size} ×{x.qty}
                    {(x.exchange_product_name || x.exchange_size) && ` → ${x.exchange_product_name || x.product_name} ${x.exchange_size || ''}`}
                  </div>
                ))}
                {r.kind === 'exchange' && diff > 0 && <div>Rider to collect {taka(diff + fee)} (difference {taka(diff)}{fee ? ` + delivery ${taka(fee)}` : ''})</div>}
                {r.kind === 'exchange' && diff < 0 && <div>We refund {taka(-diff)} by bKash to {r.refund_to || '—'}{fee ? ` · rider collects delivery ${taka(fee)}` : ''}</div>}
                {r.kind === 'exchange' && diff === 0 && <div>{fee ? `Rider collects delivery ${taka(fee)}` : 'Nothing to collect — delivery on us'}</div>}
                {r.kind === 'refund' && <div>Refund about {taka(refund)} by bKash to {r.refund_to || '—'}</div>}
              </div>
            )
          })}
          {/* Every exchange and refund on this order: what changed, and its money. */}
          {history.map((r) => {
            const res = r.resolution
            const swap = (x) => x.to_product_name && String(x.to_product_id) !== String(x.product_id)
              ? `${x.product_name} ${x.from_size} → ${x.to_product_name} ${x.to_size}`
              : `${x.product_name} ${x.from_size} → ${x.to_size}`
            return (
              <div className="ditem-history mono" key={r.id}>
                {res.action === 'exchange'
                  ? `Exchanged ${(res.items || []).map((x) => `${swap(x)} ×${x.qty}`).join(', ')}`
                  : `Refunded ${taka(res.refund)} · ${(res.items || []).map((x) => `${x.product_name} ${x.size} ×${x.qty}`).join(', ')} back in stock`}
                {' · '}{shortDate(res.at || r.processed_at)}
                {res.action === 'exchange' && Number(res.extra_due) > 0 && <div>Price difference + {taka(res.extra_due)} · collected by the rider with the new piece</div>}
                {res.action === 'exchange' && Number(res.refund_due) > 0 && (
                  <div>
                    Price difference − {taka(res.refund_due)} · refund by bKash to {res.refund_to || '—'}
                    {res.refund_sent_at ? ` · sent ${shortDate(res.refund_sent_at)}${res.refund_trx ? ` (${res.refund_trx})` : ''}` : ' · NOT SENT YET'}
                  </div>
                )}
                {Number(res.fee) > 0 && <div>Second parcel {taka(res.fee)} · {res.fee_paid === false ? 'paid by us' : 'paid by the customer'}</div>}
              </div>
            )
          })}
        </section>

        <OrderEntryExit order={o} moves={manualMoves} onChanged={reloadMoves} onError={setLoadError} />

        <section className="osec">
          <div className="osec-label mono">PAYMENT</div>
          <div className="orow"><span>Items</span><span className="mono">{taka(o.paid_subtotal ?? o.subtotal)}</span></div>
          {Number(o.discount_amount) > 0 && (
            <div className="orow">
              <span>Discount · <span className="mono">{o.coupon_code}</span></span>
              <span className="mono">− {taka(o.discount_amount)}</span>
            </div>
          )}
          {/* Keyed off the zone, not the fee: orders from before delivery
              charges carry a 0 fee and would show a free delivery line. */}
          {o.delivery_zone && (
            <div className="orow">
              <span>Delivery · {o.delivery_zone === 'inside' ? 'Inside' : 'Outside'} Dhaka</span>
              <span className="mono">{taka(o.delivery_fee ?? 0)}</span>
            </div>
          )}
          {advance > 0 && (
            <div className="orow">
              <span>Advance · bKash <span className="mono trx">{o.advance_trx_id}</span></span>
              <span className="mono">− {taka(advance)}</span>
            </div>
          )}
          {o.refunded > 0 && (
            <div className="orow ditem-refund"><span>Refunded</span><span className="mono">− {taka(o.refunded)}</span></div>
          )}
          {o.rejected_value > 0 && (
            <div className="orow ditem-refund"><span>Handed back at the door</span><span className="mono">− {taka(o.rejected_value)}</span></div>
          )}
          {o.exchange_extra > 0 && (
            <div className="orow"><span>Exchange price difference (collected)</span><span className="mono">+ {taka(o.exchange_extra)}</span></div>
          )}
          <div className="orow ototal">
            <span>{advance > 0 ? 'Cash to collect' : 'Total (COD)'}</span>
            <span className="mono">{taka((o.paid_total ?? o.total ?? o.subtotal) - (o.rejected_value || 0) - advance)}</span>
          </div>
          {renderMoneySplit(o)}
        </section>

        <section className="osec">
          <div className="osec-label mono">CUSTOMER &amp; DELIVERY</div>
          <div className="orow"><span className="dim">Name</span><span>{o.customer_name}</span></div>
          <div className="orow">
            <span className="dim">Phone</span>
            <span className="mono">
              <a href={`tel:${o.customer_phone}`}>{o.customer_phone}</a>
            </span>
          </div>
          {o.customer_email && <div className="orow"><span className="dim">Email</span><span className="mono oemail">{o.customer_email}</span></div>}
          {o.customer_email && <ConfirmationMail orderId={o.id} />}
          <div className="oaddr">
            <span className="dim">Address</span>
            <span>{o.customer_address}</span>
            <span className="mono dim">{o.customer_area}</span>
          </div>
          {o.customer_note && (
            <div className="oaddr">
              <span className="dim">Note</span>
              <span>{o.customer_note}</span>
            </div>
          )}
        </section>

        {/* Everything this phone number has done with us, so the confirmation
            call can be made knowing whether the last parcels came back. */}
        <section className="osec">
          <div className="osec-label mono">THIS NUMBER</div>
          {h.level === 'new' ? (
            <div className="hist mono">First order from this number.</div>
          ) : (
            <>
              <div className={`hist ${h.level} mono`}>
                <span className="hist-dot" />
                {h.total} orders · {h.delivered} delivered · {h.cancelled} cancelled
                {h.open > 1 && ` · ${h.open} open`}
              </div>
              <div className="hist-note mono">
                {h.level === 'risk'
                  ? 'Refused before — worth confirming by phone before it ships.'
                  : h.level === 'watch'
                    ? 'One refusal on record.'
                    : `${taka(h.collected)} collected from this customer.`}
              </div>
            </>
          )}
          {bdPhone(o.customer_phone) && (() => {
            const entry = blockList.find((b) => b.kind === 'phone' && b.value === bdPhone(o.customer_phone))
            return (
              <div className="orow" style={{ marginTop: '8px' }}>
                <span className="dim">
                  {entry ? 'Blocked' : 'Block list'}
                  <InfoTip>A blocked number can't place orders on the website (they're asked to call or message you instead). Orders you type in yourself still work. Manage the list in Orders → Security.</InfoTip>
                </span>
                <button
                  type="button"
                  className="mono"
                  style={{ background: 'none', border: 0, padding: 0, textDecoration: 'underline', cursor: 'pointer', color: entry ? 'inherit' : 'var(--signal, #c0392b)', font: 'inherit' }}
                  onClick={async () => {
                    if (entry) {
                      const { error } = await unblockCustomer(entry.id)
                      if (!error) setBlockList((list) => list.filter((b) => b.id !== entry.id))
                      return
                    }
                    if (!window.confirm(`Block ${bdPhone(o.customer_phone)}? It won't be able to order on the website.`)) return
                    const { row } = await blockCustomer('phone', o.customer_phone, `From order ${o.id}`)
                    if (row) setBlockList((list) => [row, ...list])
                  }}
                >
                  {entry ? 'Unblock' : 'Block this number'}
                </button>
              </div>
            )
          })()}
          {o.utm_source && (
            <div className="orow" style={{ marginTop: '8px' }}>
              <span className="dim">Came from</span>
              <span className="mono">{[o.utm_source, o.utm_medium, o.utm_campaign].filter(Boolean).join(' · ')}</span>
            </div>
          )}
        </section>

        <section className="osec">
          <div className="osec-label mono">COURIER</div>
          {o.consignment_id ? (
            <>
              <div className="orow">
                <span>{courierLabel(o.courier)}</span>
                <span className="mono">{o.consignment_id}</span>
              </div>
              <div className="courier-row">
                <span className="mono dim">
                  {o.courier_status || 'booked'}
                  {o.courier_synced_at && ` · synced ${shortDate(o.courier_synced_at)}`}
                </span>
                <button className="courier-btn ghost mono" disabled={courierBusy === o.id} onClick={() => handleCourierSync(o)}>
                  {courierBusy === o.id ? 'Checking…' : 'Sync status'}
                </button>
              </div>
            </>
          ) : (
            <div className="courier-row">
              <select
                className="courier-select mono"
                value={courierPick[o.id] || COURIERS[0].key}
                onChange={(e) => setCourierPick({ ...courierPick, [o.id]: e.target.value })}
              >
                {COURIERS.map((c) => (
                  <option key={c.key} value={c.key}>{c.label}</option>
                ))}
              </select>
              <button className="courier-btn mono" disabled={courierBusy === o.id} onClick={() => handleCourierSend(o)}>
                {courierBusy === o.id ? 'Sending…' : 'Send to courier'}
              </button>
            </div>
          )}
        </section>

        <div className="osheet-actions">
          <a className="wa-btn" href={whatsappLink(o.customer_phone, shopToCustomerMessage(o))} target="_blank" rel="noreferrer">
            <IconChat width="15" height="15" />
            WhatsApp customer
          </a>
          <button className="courier-btn ghost mono" onClick={() => setSlipOrder(o)}>Print packing slip</button>
        </div>
      </>
    )
  }

  // A return or exchange on an order — asked for, or done in Support →
  // Returns — shows on its card. The order's own status stays as it is
  // (delivered): the refund, the stock and the second parcel are already
  // counted from the request itself, and "returned" means a parcel that
  // never reached the customer.
  const returnTags = useMemo(() => {
    const m = new Map()
    for (const r of returns) {
      if (!r.order_id || r.status === 'rejected') continue
      const list = m.get(r.order_id) || []
      list.push(r)
      m.set(r.order_id, list)
    }
    const tags = new Map()
    for (const o of orders) {
      const list = m.get(o.id)
      if (!list) continue
      const open = list.find((r) => r.status === 'open' || r.status === 'approved')
      const done = list.filter((r) => r.status === 'resolved')
      const did = (kind) => done.some((r) => (r.resolution?.action || r.kind) === kind)
      const items = o.order_items || []
      const back = items.reduce((a, it) => a + Number(it.returned_qty || 0), 0)
      const all = back > 0 && items.every((it) => Number(it.returned_qty || 0) + Number(it.rejected_qty || 0) >= Number(it.ordered_qty ?? it.qty ?? 0)) // qty is what's left once loaded
      let label = ''
      if (did('refund')) label = all ? 'RETURNED' : 'PART RETURNED'
      if (did('exchange')) label = label ? `${label} · EXCHANGED` : 'EXCHANGED'
      if (open) label = label ? `${label} · ${open.kind === 'refund' ? 'RETURN' : 'EXCHANGE'} ASKED` : `${open.kind === 'refund' ? 'RETURN' : 'EXCHANGE'} ASKED`
      if (label) tags.set(o.id, { label, open: Boolean(open) })
    }
    return tags
  }, [returns, orders])

  const filteredOrders = useMemo(() => {
    const byStatus =
      statusFilter === 'all' ? orders
        : statusFilter === 'coming' ? orders.filter((o) => comingBackOf(o) > 0 || o.partial_check)
          : statusFilter === 'partly' ? orders.filter(isPartlyDelivered)
            : statusFilter === 'returns' ? orders.filter((o) => returnTags.has(o.id))
            : orders.filter((o) => o.status === statusFilter)

    if (!search.trim()) return byStatus

    const q = search.trim().toLowerCase()
    return byStatus.filter(
      (o) =>
        o.id.toLowerCase().includes(q) ||
        o.customer_name.toLowerCase().includes(q) ||
        o.customer_phone.includes(q)
    )
  }, [orders, search, statusFilter, returnTags])

  // The sidebar drawer only exists on a phone width, but this runs on every
  // width rather than checking — closing a drawer that isn't open is a no-op.
  function goTab(key) {
    if (SITE_KEYS.includes(key)) setLastSiteTab(key)
    setTab(key)
    setMobileMenuOpen(false)
  }

  // Every counter on the overview is a way into the orders behind it — the
  // click lands on the orders tab with that status already filtered.
  function openOrders(status) {
    setOrdersSub('list')
    setStatusFilter(status)
    setSearch('')
    setExpanded(null)
    setTab('orders')
  }

  async function handleStatusChange(orderId, status) {
    setSavingId(orderId)
    const { error } = await updateOrderStatus(orderId, status)

    if (error) {
      setSavingId(null)
      setLoadError(/already received back/.test(error.message || '') ? error.message : "Couldn't update that order's status. Try again.")
      return
    }

    const before = orders.find((o) => o.id === orderId)?.status
    setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, status } : o)))
    // Returned (or back from it): its pieces' coming-back counts changed.
    if (status === 'returned' || before === 'returned') reload()

    // Emails the customer if the new status is one worth telling them about.
    // The status change is already saved, so a mail failure is logged and
    // otherwise ignored rather than shown as a failed update.
    // A parcel the courier brought back isn't news for the customer.
    if (status !== 'returned') await sendStatusUpdate(orderId, status)

    setSavingId(null)
  }

  // Deletes an old typed row (ad spend, email, social), then reloads.
  async function handleMarketingDelete(api, id) {
    await api.remove(id)
    reload()
  }

  // Rendered, printed, then dropped once the dialog closes. Waiting for
  // afterprint rather than clearing straight away keeps the slip on the page
  // for the browsers that print asynchronously.
  useEffect(() => {
    if (!slips?.length) return

    // Chrome names a "Save as PDF" file after the document title, so the slip
    // saves as SND-….pdf rather than whatever the admin tab was called.
    const previousTitle = document.title
    document.title = slips.length === 1 ? `${slips[0].id} · SUNDAY packing slip` : `SUNDAY packing slips · ${slips.length} orders`

    const done = () => setSlips(null)
    window.addEventListener('afterprint', done)
    window.print()

    return () => {
      window.removeEventListener('afterprint', done)
      document.title = previousTitle
    }
  }, [slips])

  async function handleCourierSend(order) {
    const courier = courierPick[order.id] || COURIERS[0].key

    setCourierBusy(order.id)
    setLoadError('')

    const { error } = await sendToCourier(order.id, courier)

    setCourierBusy(null)
    if (error) setLoadError(error)
    else reload()
  }

  async function handleCourierSync(order) {
    setCourierBusy(order.id)
    setLoadError('')

    const { error } = await syncCourierStatus(order.id)

    setCourierBusy(null)
    if (error) setLoadError(error)
    else reload()
  }

  // The mail itself is sent by the edge function, which reads the addresses
  // and marks them notified — no customer email passes through this page.
  // Takes requests off the restock list — one email, or a whole line.
  const [unwishing, setUnwishing] = useState(null)
  async function handleUnwish(key, rows, what) {
    if (!window.confirm(`Remove ${what} from the restock list? They won't get the back-in-stock email.`)) return
    setUnwishing(key)
    const { error } = await deleteWishlistRows(rows.map((r) => r.id))
    setUnwishing(null)
    if (error) return setLoadError("Couldn't remove that from the restock list — try again.")
    const gone = new Set(rows.map((r) => r.id))
    setWishRows((list) => list.filter((w) => !gone.has(w.id)))
  }

  async function handleNotify(group) {
    setNotifying(group.key)
    const result = await sendRestockAlert(group.productId, group.size || null)

    if (result?.error) {
      setLoadError(
        "Couldn't send that restock email. The send-restock-alert function may " +
        'not be deployed yet — the list is still saved.'
      )
    }

    setNotifying(null)
    reload()
  }

  function togglePick(id) {
    setConfirmBulk(false)
    setPicked((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function pickOnly(ids) {
    setConfirmBulk(false)
    setPicked(new Set(ids))
  }

  async function handleBulkDelete() {
    setBulkBusy(true)
    setLoadError('')
    const { error } = await deleteProducts([...picked])
    setBulkBusy(false)
    setConfirmBulk(false)
    if (error) {
      setLoadError("Couldn't delete those products. Try again.")
      return
    }
    setPicked(new Set())
    setSelecting(false)
    reload()
  }

  function toggleOrderPick(id) {
    setOrderPicked((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function stopOrderSelecting() {
    setOrderSelecting(false)
    setOrderPicked(new Set())
    setOrderBulkNote('')
  }

  const pickedOrders = orders.filter((o) => orderPicked.has(o.id))

  // One at a time, so each customer's status email goes out like a manual
  // change would, and a failure stops on the order it failed on.
  async function bulkMark(status) {
    const list = pickedOrders.filter((o) => o.status !== status)
    let done = 0
    for (const o of list) {
      setOrderBulkBusy(`Updating ${done + 1} of ${list.length}…`)
      await handleStatusChange(o.id, status)
      done++
    }
    setOrderBulkBusy('')
    const skipped = pickedOrders.length - list.length
    setOrderBulkNote(`${done} marked ${status}${skipped ? ` · ${skipped} already were` : ''}.`)
  }

  // Delete for good (test orders), with the code emailed to the admin.
  // Returns { error } for CodeGate to show.
  async function bulkDelete(code) {
    const ids = pickedOrders.map((o) => o.id)
    setOrderBulkBusy(`Deleting ${ids.length}…`)
    const { data, error } = await supabase.rpc('admin_delete_orders', { p_ids: ids, p_code: code })
    setOrderBulkBusy('')
    if (error || data?.error) return { error: data?.error || error }
    const gone = new Set(ids)
    setOrders((prev) => prev.filter((o) => !gone.has(o.id)))
    setOrderPicked(new Set())
    setOrderBulkNote(`${Number(data?.deleted || 0)} deleted.`)
    return { error: null }
  }

  // Entry / Exit: every ticked order's pieces logged out to the courier.
  async function bulkStockExit() {
    const list = pickedOrders.filter((o) => o.status !== 'cancelled' && !orderExited(o, movesItem))
    let pieces = 0
    let done = 0
    for (const o of list) {
      setOrderBulkBusy(`Logging exit ${done + 1} of ${list.length}…`)
      const { n, error } = await markExit(o.id)
      if (error) { setOrderBulkNote(`${o.id}: ${error}`); break }
      pieces += n
      done++
    }
    setOrderBulkBusy('')
    await reloadMoves()
    const skipped = pickedOrders.length - list.length
    if (done === list.length) setOrderBulkNote(`Exit logged: ${pieces} piece${pieces === 1 ? '' : 's'} from ${done} order${done === 1 ? '' : 's'}${skipped ? ` · ${skipped} skipped (already out or cancelled)` : ''}.`)
  }

  async function bulkCourier(courier) {
    const list = pickedOrders.filter((o) => !o.consignment_id && o.status !== 'cancelled')
    const failed = []
    let booked = 0
    for (const o of list) {
      setOrderBulkBusy(`Booking ${booked + failed.length + 1} of ${list.length}…`)
      const { error } = await sendToCourier(o.id, courier)
      if (error) {
        failed.push(`${o.id}: ${error}`)
        // No keys / not deployed is the same for every order — stop early.
        if (/isn.t connected|no API keys/.test(error)) break
      } else booked++
    }
    setOrderBulkBusy('')
    const skipped = pickedOrders.length - list.length
    setOrderBulkNote(
      [
        `${booked} booked with ${courierLabel(courier)}`,
        skipped ? `${skipped} skipped (already booked or cancelled)` : '',
        failed.length ? `${failed.length} failed:\n${failed.slice(0, 5).join('\n')}` : '',
      ].filter(Boolean).join(' · ')
    )
    if (booked) reload()
  }


  function stopSelecting() {
    setSelecting(false)
    pickOnly([])
  }

  async function handleSignOut() {
    await signOut()
    setSession(null)
    setOrders([])
    setProducts([])
  }

  // A tapped "New order" notification: /admin?order=SND… when the app opens
  // on it, or a message from the service worker when the admin is already
  // open. (Set to openOrder further down, once it exists.)
  const openOrderRef = useRef(null)
  const openRequestsRef = useRef(null)
  const openBkashRef = useRef(null)
  const refreshLiveRef = useRef(refreshLive)
  refreshLiveRef.current = refreshLive
  useEffect(() => {
    if (loading || !session) return
    const q = new URLSearchParams(window.location.search)
    const id = q.get('order')
    if (id) openOrderRef.current?.(id)
    else if (q.get('show') === 'requests') openRequestsRef.current?.()
    else if (q.get('show') === 'bkash') openBkashRef.current?.()
    if (id || q.get('show')) window.history.replaceState(window.history.state, '', '/admin')
  }, [loading, session])
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    const onMsg = (e) => {
      if (e.data?.type === 'refresh') return refreshLiveRef.current?.()
      if (e.data?.type !== 'open') return
      const q = new URL(e.data.url, window.location.origin).searchParams
      const id = q.get('order')
      if (id) openOrderRef.current?.(id)
      else if (q.get('show') === 'requests') openRequestsRef.current?.()
      else if (q.get('show') === 'bkash') openBkashRef.current?.()
    }
    navigator.serviceWorker.addEventListener('message', onMsg)
    return () => navigator.serviceWorker.removeEventListener('message', onMsg)
  }, [])

  if (checkingAuth) {
    return <div className="admin-boot mono">{reconnecting ? 'Reconnecting… (waiting for the network)' : 'Checking access…'}</div>
  }

  if (!session) {
    return <Navigate to="/login?next=/admin" replace />
  }

  const windowValue = series.reduce((s, d) => s + d.value, 0)
  const windowOrders = series.reduce((s, d) => s + d.orders, 0)

  const statusCounts = {
    all: orders.length,
    pending: stats.pending,
    shipped: stats.shipped,
    delivered: stats.delivered,
    returned: stats.returned,
    cancelled: stats.cancelled,
    partly: orders.filter(isPartlyDelivered).length,
    returns: returnTags.size,
    coming: orders.filter((o) => comingBackOf(o) > 0 || o.partial_check).length,
  }

  // Refund / exchange requests customers sent from the Support page that the
  // admin hasn't opened yet — the Support badge and the Overview notice.
  const newRequests = returns.filter(isNewRequest).length

  // A notification's "Open": that order in the order list, opened up. One
  // placed since the panel loaded isn't in the list yet, so reload first.
  function openOrder(id) {
    if (!orders.some((o) => o.id === id)) reload()
    setOrdersSub('list')
    setStatusFilter('all')
    setSearch(id)
    setExpanded(id)
    setTab('orders')
  }

  openOrderRef.current = openOrder

  function openRequests() {
    setSupportSub('requests')
    goTab('support')
  }

  openRequestsRef.current = openRequests

  // A tapped "bKash to check" notification: Orders → bKash check.
  openBkashRef.current = () => {
    setOrdersSub('bkash')
    goTab('orders')
  }

  const navItems = [
    { key: 'overview', label: 'Overview', badge: null },
    { key: 'orders', label: 'Orders', badge: stats.open > 0 ? stats.open : null },
    { key: 'products', label: 'Products / Inventory', badge: null },
    { key: 'customers', label: 'Customers', badge: demand.length > 0 ? wishRows.length : null },
    { key: 'support', label: 'Support', badge: newRequests > 0 ? newRequests : null },
    { key: 'marketing', label: 'Marketing', badge: null },
    { key: 'analytics', label: 'Analytics', badge: null },
    // Homepage, Lookbook, Side menu and About us — as tabs inside.
    { key: 'site', label: 'Website', badge: null },
  ]

  const currentSub = {
    overview: overviewSub, orders: ordersSub, products: productsSub, customers: customersSub,
    marketing: marketingSub, analytics: analyticsSub, support: supportSub,
  }[tab]
  const currentHelp = pageHelp(tab, currentSub)

  return (
    // Black & orange is the dark theme with its own colours (data-accent), so
    // every rule written for the dark theme holds for it too.
    <div className={`admin ${mini ? 'mini' : ''}`} data-theme={theme === 'orange' ? 'dark' : theme} data-accent={theme === 'orange' ? 'orange' : undefined} data-tab={tab}>
      <ImagePeek peek={peek} onClose={closePeek} />
      <div className="admin-topbar">
        {/* Phones: one step back inside the panel, like the phone's own Back. */}
        {panelHistory.depth > 0 && (
          <button type="button" className="admin-back" onClick={panelHistory.back} aria-label="Back">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M15 18l-6-6 6-6" />
            </svg>
          </button>
        )}
        <button
          type="button"
          className="admin-burger"
          onClick={() => setMobileMenuOpen(true)}
          aria-label="Open menu"
        >
          <span /><span /><span />
        </button>
        <span className="display admin-topbar-brand">SUNDAY ADMIN</span>
      </div>

      {mobileMenuOpen && (
        <div className="admin-overlay" onClick={() => setMobileMenuOpen(false)} />
      )}

      <aside className={`side ${mobileMenuOpen ? 'open' : ''}`}>
        <button type="button" className="side-fold" onClick={toggleMini} aria-label={mini ? 'Open the menu wide' : 'Fold the menu to icons'} title={mini ? 'Open wide' : 'Fold'}>
          <IconChevron width="13" height="13" />
        </button>
        <div className="side-brand">
          <span className="display">SUNDAY</span>
          <span className="mono side-sub">ADMIN</span>
        </div>

        {/* data-lenis-prevent: the wheel scrolls the menu, not the page, while the pointer is over it. */}
        <nav className="side-nav mono" data-lenis-prevent>
          {navItems.map((item) => (
            <button
              key={item.key}
              className={tab === item.key || (item.key === 'site' && SITE_KEYS.includes(tab)) ? 'on' : ''}
              style={{ '--item-color': SECTION_COLORS[item.key] }}
              onClick={() => goTab(item.key === 'site' ? lastSiteTab : item.key)}
              title={mini ? item.label : undefined}
            >
              <span className="nav-left">
                <span className="nav-dot" />
                {(() => { const Icon = NAV_ICONS[item.key]; return Icon ? <Icon className="nav-icon" width="16" height="16" /> : null })()}
                <span className="nav-label">{item.label}</span>
              </span>
              {item.badge != null && <span className="badge">{item.badge}</span>}
            </button>
          ))}
        </nav>

        <div className="side-foot mono">
          <NotifyButton />
          <InstallAppButton />
          <Link to="/"><IconExternal width="13" height="13" />View storefront</Link>
          <button onClick={handleSignOut} className="signout">
            <IconLogout width="13" height="13" />Sign out
          </button>
        </div>
      </aside>

      <main className="main">
      <div className="tab-wrap" key={tab}>
        <header className="top">
          <div>
            <div className="admin-crumb mono">
              ADMIN / {SITE_KEYS.includes(tab) ? `WEBSITE / ${TAB_LABELS[tab].toUpperCase()}` : TAB_LABELS[tab].toUpperCase()}
              {tab === 'overview' &&
                ` / ${OVERVIEW_SUBS.find((s) => s.key === overviewSub).label.toUpperCase()}`}
              {tab === 'orders' &&
                ` / ${ORDERS_SUBS.find((s) => s.key === ordersSub).label.toUpperCase()}`}
              {tab === 'products' &&
                ` / ${PRODUCTS_SUBS.find((s) => s.key === productsSub).label.toUpperCase()}`}
              {tab === 'customers' &&
                ` / ${CUSTOMERS_SUBS.find((s) => s.key === customersSub).label.toUpperCase()}`}
              {tab === 'marketing' &&
                ` / ${MARKETING_SUBS.find((s) => s.key === marketingSub).label.toUpperCase()}`}
              {tab === 'analytics' &&
                ` / ${ANALYTICS_SUBS.find((s) => s.key === analyticsSub).label.toUpperCase()}`}
              {tab === 'support' &&
                ` / ${SUPPORT_SUBS.find((s) => s.key === supportSub).label.toUpperCase()}`}
            </div>
            <h1 className="display">
              {SITE_KEYS.includes(tab) ? 'Website' : TAB_LABELS[tab]}
              {currentHelp && <InfoTip label={`About ${TAB_LABELS[tab]}`}>{currentHelp}</InfoTip>}
            </h1>
            <div className="top-sub mono">{session.user?.email}</div>
          </div>
          <div className="top-right">
            <div className="top-actions">
            <button type="button" className="top-refresh mono" onClick={refreshLive} disabled={refreshing} title="Check for new orders">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true" className={refreshing ? 'spin' : ''}><path d="M21 12a9 9 0 1 1-2.6-6.4M21 4v5h-5" /></svg>
              {refreshing ? 'Checking…' : 'Refresh'}
            </button>
            <button type="button" className="top-search mono" onClick={() => setSearchOpen(true)} title="Search orders, customers and products (Ctrl+K)">
              <IconSearch width="13" height="13" />
              Search
              <kbd>Ctrl K</kbd>
            </button>
            </div>
            <div className="theme-row">
            {THEMES.length > 1 && (
            <div className="theme-picker" role="radiogroup" aria-label="Dashboard theme">
              <span className="theme-picker-label">Theme</span>
              {THEMES.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  role="radio"
                  aria-checked={theme === t.key}
                  aria-label={t.label}
                  title={t.label}
                  data-swatch={t.key}
                  className={`theme-swatch ${theme === t.key ? 'on' : ''}`}
                  onClick={() => {
                    setTheme(t.key)
                    try { localStorage.setItem(THEME_KEY, t.key) } catch { /* not remembered */ }
                  }}
                />
              ))}
            </div>
            )}
            {/* Sounds on / off (remembered on this device); a chime when turned on. */}
            <button
              type="button"
              data-no-sound
              className={`sound-toggle ${sound ? 'on' : ''}`}
              aria-pressed={sound}
              aria-label={sound ? 'Sound on — turn off' : 'Sound off — turn on'}
              title={sound ? 'Sound on' : 'Sound off'}
              onClick={() => {
                const next = !sound
                setSoundOn(next)
                setSound(next)
                if (next) playSound('success')
              }}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M11 5 6 9H3v6h3l5 4V5z" />
                {sound ? <><path d="M15.5 8.5a5 5 0 0 1 0 7" /><path d="M18.5 5.5a9 9 0 0 1 0 13" /></> : <><path d="m16 9 5 6" /><path d="m21 9-5 6" /></>}
              </svg>
            </button>
            </div>
            <div className="top-date mono">
              {new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
            </div>
          </div>
        </header>

        {loadError && <div className="err-banner mono">{loadError}</div>}
        {loading && <div className="loading mono">Loading…</div>}

        {!loading && tab === 'overview' && (
          <div>
            <NoticeCenter
              orders={orders}
              returns={returns}
              onOpenOrder={openOrder}
              onOpenRequests={openRequests}
            />
            <UsageWarning onOpen={() => setOverviewSub('today')} />
            <div className="subtabs mono">
              {OVERVIEW_SUBS.map((s) => (
                <button
                  key={s.key}
                  className={`subtab ${overviewSub === s.key ? 'active' : ''}`}
                  onClick={() => setOverviewSub(s.key)}
                >
                  {s.label}
                </button>
              ))}
            </div>

            {overviewSub === 'today' && (
              <TodayPanel
                orders={orders}
                products={products}
                returns={returns}
                newRequests={newRequests}
                onOpenOrders={openOrders}
                onOpenOrder={openOrder}
                onOpenRequests={openRequests}
                onOpenStock={() => { setProductsSub('stock'); goTab('products') }}
              />
            )}
            {overviewSub === 'today' && <div style={{ marginTop: 'var(--gap)' }}><UsageBox /></div>}

            {overviewSub === 'stats' && (
              <>
            <div className="stat-row three">
              <StatCard
                icon={<IconBox />}
                label="TOTAL ORDERS"
                value={stats.totalOrders}
                onClick={() => openOrders('all')}
                cta="All orders"
              />
              <StatCard
                icon={<IconTag />}
                label="PIECES SOLD"
                value={stats.unitsSold}
                note="Units across every order that wasn't cancelled"
              />
              <StatCard
                icon={<IconCash />}
                tone="good"
                label="REVENUE"
                value={taka(stats.revenue)}
                note={`After the courier's ${Math.round(COD_FEE_RATE * 100)}%${stats.returnLoss ? ` and ${taka(stats.returnLoss)} of unpaid return charges` : ''} · ${taka(stats.openValue)} still to come in`}
              />
            </div>

            <div className="stat-row four">
              <StatCard
                icon={<IconClock />}
                tone="warn"
                label="PENDING"
                value={stats.pending}
                onClick={() => openOrders('pending')}
              />
              <StatCard
                icon={<IconTruck />}
                tone="warn"
                label="SHIPPED"
                value={stats.shipped}
                onClick={() => openOrders('shipped')}
              />
              <StatCard
                icon={<IconCheck />}
                tone="good"
                label="DELIVERED"
                value={stats.delivered}
                onClick={() => openOrders('delivered')}
              />
              <StatCard
                icon={<IconX />}
                tone="bad"
                label="CANCELLED"
                value={stats.cancelled}
                onClick={() => openOrders('cancelled')}
              />
            </div>
              </>
            )}

            {overviewSub === 'trend' && (
              <>
            <section className="panel">
              <div className="panel-head">
                <div>
                  <div className="panel-label mono"><IconTrend width="13" height="13" />SALES BY MONTH<InfoTip>{PANEL_HELP['SALES BY MONTH']}</InfoTip></div>
                  <div className="panel-note" style={{ marginTop: '6px' }}>
                    {monthMetric === 'units'
                      ? 'Pieces sold each month, last 6 months.'
                      : 'Value of the orders placed each month, last 6 months.'}
                  </div>
                </div>
                <div className="toggle mono">
                  <button
                    className={monthMetric === 'units' ? 'on' : ''}
                    onClick={() => setMonthMetric('units')}
                  >
                    PIECES
                  </button>
                  <button
                    className={monthMetric === 'value' ? 'on' : ''}
                    onClick={() => setMonthMetric('value')}
                  >
                    REVENUE
                  </button>
                </div>
              </div>
              <MonthBars
                series={months}
                metric={monthMetric}
                format={(v) => (monthMetric === 'value' ? taka(v) : `${v} pcs`)}
              />
            </section>
              </>
            )}

            {overviewSub === 'recent' && (
            <section className="panel">
              <div className="panel-label mono" style={{ marginBottom: '6px' }}>
                <IconTrend width="13" height="13" />ORDERS BY SOURCE
              <InfoTip>{PANEL_HELP['ORDERS BY SOURCE']}</InfoTip></div>
              <div className="panel-note" style={{ marginBottom: '18px' }}>
                Where each order's link came from — reel, story or bio, tagged with
                ?utm_source. Orders with no tag were typed in or bookmarked directly.
              </div>
              <RankBars
                rows={byAttribution}
                empty="No orders yet."
                accent="cobalt"
                countKey="orders"
                countLabel="orders"
              />
            </section>
            )}

            {overviewSub === 'trend' && (
            <section className="panel">
              <div className="panel-head">
                <div>
                  <div className="panel-label mono"><IconCash width="13" height="13" />DAILY MOMENTUM<InfoTip>{PANEL_HELP['DAILY MOMENTUM']}</InfoTip></div>
                  <div className="panel-note" style={{ marginTop: '6px' }}>
                    {windowOrders} order{windowOrders === 1 ? '' : 's'} placed in the last 14 days ·{' '}
                    {taka(windowValue)}
                  </div>
                </div>
                <div className="panel-tag mono"><IconTrend width="13" height="13" />14 DAYS</div>
              </div>
              <Sparkline series={series} />
              <div className="spark-axis mono">
                <span>{shortDate(series[0].date.toISOString())}</span>
                <span>{shortDate(series[series.length - 1].date.toISOString())}</span>
              </div>
            </section>
            )}

          </div>
        )}

        {!loading && tab === 'orders' && addingOrder && (
          <ManualOrderForm
            products={products}
            onCancel={() => setAddingOrder(false)}
            onDone={() => {
              setAddingOrder(false)
              reload()
            }}
          />
        )}

        {!loading && tab === 'orders' && !addingOrder && (
          <>
          <div className="subtabs mono">
            {ORDERS_SUBS.map((s) => (
              <button
                key={s.key}
                className={`subtab ${ordersSub === s.key ? 'active' : ''}`}
                onClick={() => setOrdersSub(s.key)}
              >
                {s.label}
              </button>
            ))}
          </div>

          {ordersSub === 'list' && (
          <section className="panel">
            <div className="chips mono">
              {['all', ...STATUSES, 'partly', 'returns', 'coming'].map((s) => (
                <button
                  key={s}
                  title={s === 'returns' ? 'Orders with a return or exchange — asked for, or done in Support → Returns' : s === 'coming' ? 'Pieces on their way back from a delivery — receive them when the parcel is in hand' : undefined}
                  className={`chip ${s} ${statusFilter === s ? 'on' : ''}`}
                  onClick={() => {
                    setStatusFilter(s)
                    setExpanded(null)
                  }}
                >
                  {s === 'all' ? 'ALL' : s === 'returns' ? 'RETURN / EXCHANGE' : s === 'coming' ? 'COMING BACK' : s === 'partly' ? 'PARTLY DELIVERED' : s.toUpperCase()}
                  <span className="chip-count">{statusCounts[s]}</span>
                </button>
              ))}
            </div>

            <div className="orders-head">
              <div className="search-wrap">
                <IconSearch width="14" height="14" />
                <input
                  className="search mono"
                  placeholder="Search order ID, name or phone…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <div className="orders-head-right">
                <div className="mono dim">{filteredOrders.length} of {orders.length}</div>
                <button
                  className={`add-product select-toggle mono ${orderSelecting ? 'on' : ''}`}
                  onClick={() => (orderSelecting ? stopOrderSelecting() : setOrderSelecting(true))}
                >
                  {orderSelecting ? 'Done' : 'Select'}
                </button>
                <InfoTip>
                  <p><b>Select</b> — tap order cards to tick them, then mark them shipped, delivered or returned, print all their packing slips, or book them with a courier, in one go.</p>
                  <p>Tip: filter PENDING first, then “All” to tick every pending order.</p>
                </InfoTip>
                <button className="add-product mono" onClick={() => setAddingOrder(true)}>
                  + New order
                </button>
              </div>
            </div>

            {filteredOrders.length === 0 && <div className="empty mono">No matching orders.</div>}

            <div className={`olist ${orderSelecting ? 'selecting' : ''}`}>
              {filteredOrders.map((o) => {
                const items = o.order_items || []
                const first = items[0]
                const risk = lookupCustomer(customers, o.customer_phone)
                return (
                  <div
                    className={`ocard ${o.status} ${expanded === o.id ? 'on' : ''} ${orderPicked.has(o.id) ? 'picked' : ''}`}
                    key={o.id}
                    role="button"
                    tabIndex={0}
                    aria-pressed={orderSelecting ? orderPicked.has(o.id) : undefined}
                    onClick={() => (orderSelecting ? toggleOrderPick(o.id) : setExpanded(o.id))}
                    onKeyDown={(e) => { if (e.key === 'Enter') (orderSelecting ? toggleOrderPick(o.id) : setExpanded(o.id)) }}
                  >
                    {orderSelecting && <span className="ocard-tick" aria-hidden="true">{orderPicked.has(o.id) ? '✓' : ''}</span>}
                    <div className="ocard-name">
                      {/* A long name steps down a size so it still fits in a line or two. */}
                      <span
                        className={`ocard-name-text ${
                          (o.customer_name || '').length > 30 ? 'xlong' : (o.customer_name || '').length > 20 ? 'long' : ''
                        }`}
                      >
                        {o.customer_name}
                      </span>
                      {isBlockedPhone(blockList, o.customer_phone) ? (
                        <span className="risk-tag mono" title="On the block list (Orders → Security)">BLOCKED</span>
                      ) : risk.level === 'risk' && (
                        <span className="risk-tag mono" title="Refused or cancelled before — this number pays Tk 200 first on new orders">{risk.cancelled} CANCELLED</span>
                      )}
                      {returnTags.has(o.id) && (
                        <span className={`ret-tag mono ${returnTags.get(o.id).open ? 'open' : ''}`}>{returnTags.get(o.id).label}</span>
                      )}
                      {comingBackOf(o) > 0 && (
                        <span className="ret-tag open mono">{comingBackOf(o)} COMING BACK</span>
                      )}
                      {o.partial_check && (
                        <span className="ret-tag open mono">MARK WHAT CAME BACK</span>
                      )}
                      {orderExited(o, movesItem) && (
                        <span className="ret-tag exited mono">EXITED</span>
                      )}
                    </div>

                    <div className="ocard-meta">
                      <span className="mono ocard-when">
                        <span>{o.id}</span>
                        <span>{orderWhen(o.created_at)}</span>
                      </span>
                      <select
                        className={`status-select ${o.status}${isPartlyDelivered(o) ? ' partly' : ''} mono`}
                        value={o.status}
                        disabled={savingId === o.id}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => handleStatusChange(o.id, e.target.value)}
                      >
                        {STATUSES.map((st) => (
                          <option key={st} value={st}>{st === 'delivered' && isPartlyDelivered(o) ? 'partly delivered' : st}</option>
                        ))}
                      </select>
                    </div>

                    <div className="ocard-items">
                      <span className="ocard-thumbs">
                        {items.slice(0, 3).map((it) => {
                          const src = productsById.get(String(it.product_id))?.images?.[0]
                          return (
                            <span className="ocard-thumb" key={it.id}>
                              {src && (
                                <button
                                  type="button"
                                  className="peek-btn"
                                  aria-label={`See ${it.product_name} bigger`}
                                  onClick={(e) => { e.stopPropagation(); setPeek({ src, title: `${it.product_name} · ${it.size}` }) }}
                                >
                                  <img src={imgUrl(src, { w: 80 })} alt="" loading="lazy" />
                                </button>
                              )}
                            </span>
                          )
                        })}
                      </span>
                      <span className="ocard-what">
                        {first ? `${first.product_name} · ${first.size} × ${first.ordered_qty ?? first.qty}` : 'No items'}
                        {items.length > 1 && <span className="dim"> + {items.length - 1} more</span>}
                      </span>
                    </div>

                    <div className="ocard-bottom">
                      <span className="mono ocard-phone">
                        {o.customer_phone}
                        <a
                          className="wa-mini"
                          href={whatsappLink(o.customer_phone, shopToCustomerMessage(o))}
                          target="_blank"
                          rel="noreferrer"
                          title="Message on WhatsApp"
                          aria-label={`Message ${o.customer_name} on WhatsApp`}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <IconChat width="14" height="14" />
                        </a>
                      </span>
                      <span className="ocard-total mono">
                        {Number(o.advance_amount) > 0 && <span className="adv-tag">ADV</span>}
                        {taka(o.total ?? o.subtotal)}
                      </span>
                    </div>
                  </div>
                )
              })}
            </div>

            {orderSelecting && (
              <OrderBulkBar
                count={orderPicked.size}
                shown={filteredOrders.length}
                busy={orderBulkBusy}
                note={orderBulkNote}
                onAll={() => setOrderPicked(new Set(filteredOrders.map((o) => o.id)))}
                onNone={() => setOrderPicked(new Set())}
                onMark={bulkMark}
                onPrint={() => setSlips(pickedOrders)}
                onCourier={bulkCourier}
                onStockExit={bulkStockExit}
                onDelete={bulkDelete}
                onExit={stopOrderSelecting}
              />
            )}

            {expandedOrder && !orderSelecting && (
              <OrderSheetFrame onClose={() => setExpanded(null)}>
                {renderOrderSheet(expandedOrder)}
              </OrderSheetFrame>
            )}
          </section>
          )}


          {ordersSub === 'abandoned' && (
            <section className="panel">
              <div className="panel-label mono" style={{ marginBottom: '6px' }}>
                ABANDONED CART
              <InfoTip>{PANEL_HELP['ABANDONED CART']}</InfoTip></div>
              <div className="panel-note" style={{ marginBottom: '18px' }}>
                Checkouts the storefront saw items reach but never turned into an
                order. Clears itself the moment that same browser's order goes through.
                Typed an email at checkout? <b>Email</b> sends them a ready reminder you can change first.
              </div>
              {cartsNote && <div className="bulk-note mono" style={{ marginBottom: '12px' }}>{cartsNote}</div>}
              {abandonedCarts.length > 0 && (
                <div style={{ marginBottom: '14px' }}>
                  {clearingCarts ? (
                    <CodeGate
                      action="clear_abandoned"
                      confirmLabel={`Clear ${abandonedCarts.length}`}
                      onCancel={() => setClearingCarts(false)}
                      onConfirm={async (code) => {
                        const out = await clearAbandonedCarts(code)
                        if (out.error) return out
                        setAbandonedCarts([])
                        setClearingCarts(false)
                        return {}
                      }}
                    />
                  ) : (
                    <button type="button" className="cg-btn" onClick={() => setClearingCarts(true)}>Clear all</button>
                  )}
                </div>
              )}
              {abandonedCarts.length === 0 && <div className="empty mono">Nothing abandoned right now.</div>}
              {abandonedCarts.map((c) => (
                <div className="ac-cart" key={c.session_id}>
                  <div className="mini-row">
                    <div>
                      <div className="mini-name">{c.customer_name || 'Anonymous'}</div>
                      <div className="mini-id mono" style={{ marginTop: '3px' }}>
                        {(c.items || []).map((it) => `${pieceName(it)}${it.size ? ` ${it.size}` : ''} × ${it.qty}`).join(', ')}
                      </div>
                      {(c.customer_phone || c.customer_email) && (
                        <div className="mini-id mono ac-contact">
                          {c.customer_phone && <a href={`tel:${c.customer_phone}`}>{c.customer_phone}</a>}
                          {c.customer_phone && c.customer_email && ' · '}
                          {c.customer_email}
                        </div>
                      )}
                    </div>
                    <div className="mini-right">
                      <div className="mono">{taka(c.cart_value)}</div>
                      <div className="mono dim">{shortDate(c.last_active)}</div>
                      {c.customer_email && cartMail?.id !== c.session_id && (
                        <button
                          type="button"
                          className="ac-mail mono"
                          onClick={() => { setCartMail({ id: c.session_id, ...cartFollowUp(c) }); setCartsNote('') }}
                        >
                          {c.emailed_at ? 'Email again' : 'Email'}
                        </button>
                      )}
                      {c.emailed_at && <div className="mono dim ac-sent">emailed {shortDate(c.emailed_at)}{c.email_count > 1 ? ` · ${c.email_count}×` : ''}</div>}
                    </div>
                  </div>
                  {cartMail?.id === c.session_id && (
                    // The follow-up, ready to send — change anything first.
                    <div className="ac-compose">
                      <div className="mono">To {c.customer_email}</div>
                      <input
                        className="ab-input"
                        value={cartMail.subject}
                        onChange={(e) => setCartMail({ ...cartMail, subject: e.target.value })}
                        aria-label="Subject"
                      />
                      <textarea
                        className="ab-input"
                        rows={9}
                        value={cartMail.text}
                        onChange={(e) => setCartMail({ ...cartMail, text: e.target.value })}
                        aria-label="Message"
                      />
                      <div className="ac-compose-actions">
                        <button
                          type="button"
                          className="ab-btn mono"
                          disabled={cartMailBusy || !cartMail.subject.trim() || !cartMail.text.trim()}
                          onClick={async () => {
                            setCartMailBusy(true)
                            const out = await emailCart(c.session_id, cartMail.subject, cartMail.text)
                            setCartMailBusy(false)
                            if (out.error) return setCartsNote(`Couldn't send: ${out.error}`)
                            setCartMail(null)
                            setCartsNote(`Sent to ${out.to || c.customer_email}.`)
                            setAbandonedCarts((prev) => prev.map((x) => (x.session_id === c.session_id
                              ? { ...x, emailed_at: new Date().toISOString(), email_count: (Number(x.email_count) || 0) + 1 }
                              : x)))
                          }}
                        >
                          {cartMailBusy ? 'Sending…' : 'Send email'}
                        </button>
                        <button type="button" className="ab-btn ghost mono" disabled={cartMailBusy} onClick={() => setCartMail(null)}>Cancel</button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </section>
          )}

          {ordersSub === 'bkash' && (
            <BkashCheck
              orders={orders}
              onChange={(id, patch) =>
                setOrders((prev) => prev.map((o) => (o.id === id ? { ...o, ...patch } : o)))
              }
            />
          )}

          {ordersSub === 'security' && (
            <SecurityManager
              orders={orders}
              blockList={blockList}
              setBlockList={setBlockList}
              attempts={blockedAttempts}
              listError={blockListError}
            />
          )}

          {ordersSub === 'courier' && <CourierSetup />}
          </>
        )}

        {!loading && tab === 'products' && editing && (
          <ProductForm
            key={copyFrom ? `copy-${copyFrom.id}` : editing === 'new' ? 'new' : editing.id}
            existing={editing === 'new' ? null : editing}
            copyFrom={editing === 'new' ? copyFrom : null}
            allProducts={products}
            existingIds={products.map((p) => p.id)}
            categories={productCategories}
            categoryLabels={categoryLabels}
            onNewCategory={addCategory}
            drops={collectionNames}
            initialDrop={newProductDrop}
            initialPublishAt={newProductLaunch}
            detailLabels={collectLabels(products)}
            startLabels={lastLabels(products)}
            onCancel={() => { setEditing(null); setCopyFrom(null) }}
            onDone={() => {
              setEditing(null)
              setCopyFrom(null)
              reload()
            }}
          />
        )}

        {!loading && tab === 'products' && !editing && (
          <>
          <div className="subtabs mono">
            {PRODUCTS_SUBS.map((s) => (
              <button
                key={s.key}
                className={`subtab ${productsSub === s.key ? 'active' : ''}`}
                onClick={() => setProductsSub(s.key)}
              >
                {s.label}
              </button>
            ))}
          </div>

          {productsSub === 'catalog' && (
          <section className="panel">
            <div className="orders-head">
              <div className="panel-note mono">
                Click a product to edit it. Images upload straight to Supabase Storage.
              </div>
              <button className="add-product mono" onClick={() => { setCopyFrom(null); setNewProductDrop(''); setNewProductLaunch(''); setEditing('new') }}>
                + Add product
              </button>
            </div>

            <ImageMigration onDone={reload} />

            {products.length > 1 && (
              <div className="queue-note mono">
                This is the order products show in the shop (<strong>Featured</strong>, the
                default sort) on Shop all and inside each category. Drag a product by the{' '}
                <span className="queue-grip-inline">⠿</span> handle to move it up or down. A
                new upload starts at the top.
              </div>
            )}
            {queueError && <div className="err-banner mono">{queueError}</div>}

            {products.length === 0 && <div className="empty mono">No products in the catalog.</div>}

            {/* A new product left half done is still here, as it was. */}
            {hasDraft('product:new') && (
              <div className="draft-note mono" role="status">
                <span>↺ A new product you started isn't saved yet.</span>
                <button type="button" onClick={() => { setCopyFrom(null); setNewProductDrop(''); setNewProductLaunch(''); setEditing('new') }}>
                  Continue it
                </button>
              </div>
            )}

            {products.length > 0 && (
              <div className="bulk-bar mono">
                {!selecting ? (
                  <>
                    <button type="button" className="bulk-delete" onClick={() => setSelecting(true)}>
                      Select to delete
                    </button>
                    <InfoTip>
                      Select to delete puts a small box beside every product. Tick the ones to remove (or
                      Select all), then Delete selected. Orders already placed keep their items and totals.
                    </InfoTip>
                  </>
                ) : (
                <>
                <label className="bulk-all">
                  <input
                    type="checkbox"
                    checked={picked.size > 0 && picked.size === products.length}
                    ref={(el) => { if (el) el.indeterminate = picked.size > 0 && picked.size < products.length }}
                    onChange={(e) => pickOnly(e.target.checked ? products.map((p) => p.id) : [])}
                  />
                  Select all
                </label>
                {products.some((p) => String(p.sku || '').startsWith('DEMO-')) && (
                  <button
                    type="button"
                    className="bulk-link"
                    onClick={() => pickOnly(products.filter((p) => String(p.sku || '').startsWith('DEMO-')).map((p) => p.id))}
                  >
                    Select demo products
                  </button>
                )}
                <InfoTip>
                  Tick the small box beside a product's name to select it, or Select all. Then Delete selected
                  removes them from the shop for good. Select demo products picks the sample catalog
                  (SKU DEMO-…) in one go. Done hides the boxes again.
                </InfoTip>
                {picked.size > 0 && (
                  <span className="bulk-actions">
                    <span>{picked.size} selected</span>
                    <button type="button" className="bulk-link" onClick={() => pickOnly([])}>Clear</button>
                    {confirmBulk ? (
                      <>
                        <span className="bulk-warn">Delete {picked.size} product{picked.size === 1 ? '' : 's'} for good?</span>
                        <button type="button" className="bulk-delete" disabled={bulkBusy} onClick={handleBulkDelete}>
                          {bulkBusy ? 'Deleting…' : 'Yes, delete'}
                        </button>
                        <button type="button" className="bulk-link" onClick={() => setConfirmBulk(false)}>Cancel</button>
                      </>
                    ) : (
                      <button type="button" className="bulk-delete" onClick={() => setConfirmBulk(true)}>
                        Delete selected
                      </button>
                    )}
                  </span>
                )}
                <button type="button" className="bulk-link" onClick={stopSelecting}>Done</button>
                </>
                )}
              </div>
            )}

            <div className="table">
              {drag.list.map((p) => (
                <div
                  className={`trow prow clickable queue ${drag.dragId === p.id ? 'dragging' : ''} ${picked.has(p.id) ? 'picked' : ''} ${p.hidden ? 'is-hidden' : ''}`}
                  key={p.id}
                  ref={drag.rowRef(p.id)}
                  onClick={() => (selecting ? togglePick(p.id) : setEditing(p))}
                >
                  <div className="pthumb">
                    {Array.isArray(p.images) && p.images[0] && <img src={imgUrl(p.images[0], { w: 120 })} alt="" />}
                    <RestockStar sizes={starSizes(p)} />
                  </div>
                  <div className="tc name pick-name">
                    {selecting && (
                      <label className="pick-box" onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={picked.has(p.id)}
                          onChange={() => togglePick(p.id)}
                          aria-label={`Select ${p.name}${p.variant ? `, ${p.variant}` : ''}`}
                        />
                      </label>
                    )}
                    <div>
                      {p.name}
                      <div className="mini-id mono" style={{ marginTop: '2px' }}>{p.sku || String(p.id).slice(0, 8)}</div>
                    </div>
                  </div>
                  <div className="tc mono dim">{p.variant}</div>
                  <div className="tc mono">{taka(p.price)}</div>
                  <div className="tc mono dim">
                    {stockMap(p) ? (
                      <span className="stock-chips">
                        {(p.sizes || []).map((s) => {
                          const n = stockMap(p)[s] ?? 0
                          return (
                            <span
                              key={s}
                              className={`chip-stock ${n === 0 ? 'out' : n <= LOW_STOCK_AT ? 'low' : ''}`}
                            >
                              {s} {n}
                            </span>
                          )
                        })}
                      </span>
                    ) : (
                      Array.isArray(p.sizes) ? p.sizes.join(' · ') : ''
                    )}
                  </div>
                  <div className="tc mono">
                    {p.hidden && <span className="hidden-tag">Hidden</span>}
                    {isScheduled(p) && <span className="sched-tag">Live {launchLabel(p.publish_at)}</span>}
                    {totalStock(p) === 0 && <span className="out-tag">Sold out</span>}
                    {totalStock(p) === null &&
                      Array.isArray(p.sizes_out) &&
                      p.sizes_out.length > 0 && (
                        <span className="out-tag">{p.sizes_out.length} size out</span>
                      )}
                  </div>
                  <EyeToggle hidden={Boolean(p.hidden)} busy={hidingId === p.id} label={p.name} onToggle={() => toggleHidden(p)} />
                  <button
                    type="button"
                    className="drag-handle"
                    aria-label={`Drag to move ${p.name}`}
                    title="Drag to move"
                    onPointerDown={(e) => drag.start(e, p.id)}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <svg width="12" height="18" viewBox="0 0 12 18" aria-hidden="true">
                      {[3, 9, 15].map((y) => (
                        <g key={y}><circle cx="3" cy={y} r="1.6" /><circle cx="9" cy={y} r="1.6" /></g>
                      ))}
                    </svg>
                  </button>
                </div>
              ))}
            </div>
          </section>
          )}

          {productsSub === 'collections' && (
            <CollectionManager
              products={products}
              open={openCollection}
              onOpen={setOpenCollection}
              onAddProduct={(drop, launch) => { setCopyFrom(null); setNewProductDrop(drop); setNewProductLaunch(launch || ''); setEditing('new') }}
              onEditProduct={(p) => setEditing(p)}
              onChanged={reload}
            />
          )}

          {productsSub === 'stock' && (
          <section className="panel sl-panel">
            <div className="panel-label mono" style={{ marginBottom: '6px' }}>STOCK LEVELS<InfoTip>{PANEL_HELP['STOCK LEVELS']}</InfoTip></div>
            <div className="sl-legend mono">
              <span className="sl-key ok">Plenty</span>
              <span className="sl-key low">Low ({LOW_STOCK_AT} or fewer)</span>
              <span className="sl-key out">Sold out</span>
            </div>
            {trackedProducts.length === 0 && <div className="empty mono">No tracked stock yet.</div>}
            {trackedProducts.map((p) => {
              const map = stockMap(p)
              return (
                <div className="mini-row" key={p.id}>
                  <div className="sl-who">
                    <span className="sl-thumb">
                      {p.images?.[0] && <img src={imgUrl(p.images[0], { w: 120 })} alt="" loading="lazy" />}
                      <RestockStar sizes={starSizes(p)} />
                    </span>
                    <div>
                      <div className="mini-name">{p.name}</div>
                      <div className="mini-id mono" style={{ marginTop: '3px' }}>{[p.id, p.variant].filter(Boolean).join(' · ')}</div>
                    </div>
                  </div>
                  <span className="stock-chips">
                    {(p.sizes || []).map((s) => {
                      const n = map[s] ?? 0
                      return (
                        <span
                          key={s}
                          className={`chip-stock ${n === 0 ? 'out' : n <= LOW_STOCK_AT ? 'low' : 'ok'}`}
                        >
                          {s} {n}
                        </span>
                      )
                    })}
                    {(() => {
                      const total = (p.sizes || []).reduce((sum, s) => sum + (map[s] ?? 0), 0)
                      return (
                        <span className={`sl-total mono ${total === 0 ? 'out' : total <= LOW_STOCK_AT * 2 ? 'low' : 'ok'}`}>
                          {total} total
                        </span>
                      )
                    })()}
                  </span>
                </div>
              )
            })}
          </section>
          )}

          {productsSub === 'best' && (
          <section className="panel">
            <div className="panel-label mono" style={{ marginBottom: '18px' }}>
              <IconStar width="13" height="13" />BEST SELLERS
            <InfoTip>{PANEL_HELP['BEST SELLERS']}</InfoTip></div>
            {top.length === 0 && <div className="empty mono">Nothing sold yet.</div>}
            {top.map((p, i) => (
              <div className="mini-row" key={p.id || p.name}>
                <div className="sl-who">
                  <span className="sl-thumb">
                    {productsById.get(String(p.id))?.images?.[0] && (
                      <img src={imgUrl(productsById.get(String(p.id)).images[0], { w: 120 })} alt="" loading="lazy" />
                    )}
                  </span>
                  <div>
                    <div className="mini-name">{String(i + 1).padStart(2, '0')} · {p.name}</div>
                    <div className="mini-id mono" style={{ marginTop: '3px' }}>
                      {[productsById.get(String(p.id))?.variant, p.id].filter(Boolean).join(' · ') || '—'}
                    </div>
                  </div>
                </div>
                <div className="mini-right">
                  <div className="mono">{p.units} sold</div>
                  <div className="mono dim">{taka(p.value)}</div>
                </div>
              </div>
            ))}
          </section>
          )}

          {productsSub === 'drops' && <DropReport products={products} orders={orders} />}
          {productsSub === 'damaged' && <DamagedPieces returns={returns} orders={orders} products={products} onOpenOrder={openOrder} />}
          {productsSub === 'handed' && <HandedBack orders={orders} products={products} onOpenOrder={openOrder} />}
          {productsSub === 'moves' && <StockMoves products={products} />}
          {productsSub === 'entryexit' && <EntryExitReport moves={manualMoves} products={products} orders={orders} error={movesError} onOpenOrder={openOrder} onChanged={reloadMoves} onError={setLoadError} />}
          {productsSub === 'cash' && <CashBook rows={cashRows} orders={orders} error={cashError} onChanged={reloadCash} onOpenOrder={openOrder} />}

          {productsSub === 'margin' && (
            <div className="margin-views mono" role="tablist">
              {[['product', 'Per product'], ['drop', 'Drop profit']].map(([k, label]) => (
                <button key={k} type="button" role="tab" aria-selected={marginView === k} className={`chip ${marginView === k ? 'on' : ''}`} onClick={() => setMarginView(k)}>
                  {label.toUpperCase()}
                </button>
              ))}
            </div>
          )}
          {productsSub === 'margin' && marginView === 'drop' && <DropProfit orders={orders} products={products} />}
          {productsSub === 'margin' && marginView === 'product' && (
          <section className="panel">
            <div className="panel-label mono" style={{ marginBottom: '6px' }}>COST &amp; MARGIN<InfoTip>{PANEL_HELP['COST & MARGIN']}</InfoTip></div>
            <div className="panel-note" style={{ marginBottom: '18px' }}>
              Only products with a cost entered in the product form show up here.
            </div>
            {margins.length === 0 && <div className="empty mono">No product has a cost entered yet.</div>}
            {margins.map((m) => (
              <div className="mini-row" key={m.id}>
                <div>
                  <div className="mini-name">{m.name}</div>
                  <div className="mini-id mono" style={{ marginTop: '3px' }}>{[m.id, m.variant].filter(Boolean).join(' · ')}</div>
                </div>
                <div className="mini-right">
                  <div className="mono">{m.margin.toFixed(0)}% margin</div>
                  <div className="mono dim">{taka(m.cost)} → {taka(m.price)}</div>
                </div>
              </div>
            ))}
          </section>
          )}
          </>
        )}
        {!loading && tab === 'customers' && (
          <>
          <div className="subtabs mono">
            {CUSTOMERS_SUBS.map((s) => (
              <button
                key={s.key}
                className={`subtab ${customersSub === s.key ? 'active' : ''}`}
                onClick={() => setCustomersSub(s.key)}
              >
                {s.label}{s.key === 'reviews' && pendingReviews > 0 ? ` (${pendingReviews})` : ''}
              </button>
            ))}
          </div>

          {customersSub === 'accounts' && <AccountsManager orders={orders} onOpenOrder={openOrder} />}

          {customersSub === 'repeat' && (
          <>
          <div className="stat-row four">
            <StatCard label="CUSTOMERS" value={custSplit.new + custSplit.repeat} icon={<IconStar />} note="One per phone number" />
            <StatCard label="NEW · 1 ORDER" value={custSplit.new} icon={<IconBox />} />
            <StatCard label="REPEAT · 2+ ORDERS" tone="good" value={custSplit.repeat} icon={<IconCheck />} />
            <StatCard label="CAME BACK" tone="good" value={`${custSplit.rate}%`} icon={<IconTrend />} note="Share of customers who ordered again" />
          </div>

          {/* Where the money comes from: first-timers or the ones who came back. */}
          <section className="panel">
            <div className="panel-label mono" style={{ marginBottom: '12px' }}>COLLECTED · NEW VS REPEAT<InfoTip>{PANEL_HELP['COLLECTED · NEW VS REPEAT']}</InfoTip></div>
            {(() => {
              const total = custSplit.newSpent + custSplit.repeatSpent
              const pct = total ? Math.round((custSplit.repeatSpent / total) * 100) : 0
              return (
                <>
                  <div className="rv-split">
                    <div><span className="mono dim">New</span><strong>{taka(custSplit.newSpent)}</strong><span className="mono dim">{100 - pct}%</span></div>
                    <div><span className="mono dim">Repeat</span><strong>{taka(custSplit.repeatSpent)}</strong><span className="mono dim">{pct}%</span></div>
                  </div>
                  <div className="rv-bar" aria-hidden="true"><i style={{ width: `${100 - pct}%` }} /><b style={{ width: `${pct}%` }} /></div>
                  <div className="panel-note" style={{ marginTop: '8px' }}>Delivered orders only.</div>
                </>
              )
            })()}
          </section>

          <section className="panel">
            <div className="panel-label mono" style={{ marginBottom: '6px' }}>REGULARS<InfoTip>{PANEL_HELP['REGULARS']}</InfoTip></div>
            <div className="panel-note" style={{ marginBottom: '14px' }}>Everyone who's ordered more than once, most orders first.</div>
            {custSplit.regulars.length === 0 && <div className="empty mono">No repeat customers yet.</div>}
            {custSplit.regulars.map((c) => (
              <div className="mini-row rv-row" key={c.phone}>
                <div className="rv-who">
                  <div className="mini-name">{c.name}</div>
                  <div className="mini-id mono" style={{ marginTop: '3px' }}>
                    <a href={`tel:${c.phone}`}>{c.phone}</a>
                    <a className="wa-mini" href={whatsappLink(c.phone, '')} target="_blank" rel="noreferrer" aria-label={`WhatsApp ${c.name}`}>
                      <IconChat width="13" height="13" />
                    </a>
                  </div>
                  <div className="mini-id mono">
                    First {shortDate(c.firstAt)} · last {shortDate(c.lastAt)}
                  </div>
                </div>
                <div className="mini-right">
                  <div className="mono rv-orders">{c.orders} orders</div>
                  <div className="mono dim">
                    {c.delivered} delivered{c.cancelled ? ` · ${c.cancelled} cancelled` : ''}
                  </div>
                  <div className="mono">{taka(c.totalSpent)}</div>
                </div>
              </div>
            ))}
          </section>
          </>
          )}

          {customersSub === 'reviews' && (
          <section className="panel">
            <div className="panel-label mono" style={{ marginBottom: '6px' }}>REVIEWS<InfoTip>{PANEL_HELP['REVIEWS']}</InfoTip></div>
            <div className="panel-note" style={{ marginBottom: '18px' }}>
              A new review waits here and shows on its product page only once
              it's approved. Waiting ones first.
            </div>
            {allReviews.length === 0 && <div className="empty mono">No reviews yet.</div>}
            {[...allReviews]
              .sort((a, b) => (a.status === 'pending' ? 0 : 1) - (b.status === 'pending' ? 0 : 1))
              .map((r) => {
              const product = products.find((p) => String(p.id) === String(r.product_id))
              const live = r.status === 'approved'
              return (
                <div className="mini-row review-row" key={r.id}>
                  <div style={{ minWidth: 0 }}>
                    <div className="mini-name">
                      {product ? product.name : (r.product_name || r.product_id)}
                      <span className={`review-state mono ${live ? 'approved' : 'pending'}`}>{live ? 'Live' : 'Waiting'}</span>
                    </div>
                    <div className="mini-id mono" style={{ marginTop: '3px' }}>
                      {r.customer_name}{r.comment ? ` — ${r.comment}` : ''}
                    </div>
                    <div className="review-acts">
                      {live
                        ? <button className="courier-btn ghost mono" disabled={reviewBusy === r.id} onClick={() => handleReview(r, 'hidden')}>Hide</button>
                        : <button className="courier-btn mono" disabled={reviewBusy === r.id} onClick={() => handleReview(r, 'approved')}>Approve</button>}
                      <button className="courier-btn ghost mono" disabled={reviewBusy === r.id} onClick={() => handleReview(r, 'delete')}>Delete</button>
                    </div>
                  </div>
                  <div className="mono dim">{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)}</div>
                </div>
              )
            })}
          </section>
          )}

          {customersSub === 'wishlist' && (
          <section className="panel">
            <div className="panel-head">
              <div>
                <div className="panel-label mono"><IconStar width="13" height="13" />RESTOCK DEMAND<InfoTip>{PANEL_HELP['RESTOCK DEMAND']}</InfoTip></div>
                <div className="panel-note" style={{ marginTop: '6px' }}>
                  People waiting on a sold-out size, busiest first. Restocking a
                  size in the product form mails everyone on its list — this is
                  the same send, by hand, if one needs repeating.
                </div>
              </div>
            </div>

            {demand.length === 0 && (
              <div className="empty mono">Nobody is waiting on anything right now.</div>
            )}

            <div className="low-rows">
              {demand.map((g) => (
                <div className="wish-group" key={g.key}>
                  <div className="low-row">
                    <div className="sl-who">
                      <span className="sl-thumb">
                        {productsById.get(String(g.productId))?.images?.[0] && (
                          <img src={imgUrl(productsById.get(String(g.productId)).images[0], { w: 120 })} alt="" loading="lazy" />
                        )}
                      </span>
                      <div>
                        <div className="mini-name">{g.name}</div>
                        <div className="mini-id mono" style={{ marginTop: '3px' }}>
                          {g.size ? `SIZE ${g.size}` : 'WHOLE PRODUCT'} · waiting since{' '}
                          {shortDate(g.waitingSince)}
                        </div>
                      </div>
                    </div>
                    <div className="low-right mono">
                      <span className="low-size">{g.emails.length} waiting</span>
                      <button
                        className="wish-send mono"
                        disabled={notifying === g.key}
                        onClick={() => handleNotify(g)}
                      >
                        {notifying === g.key ? 'Sending…' : 'Email them'}
                      </button>
                      <button
                        className="wish-remove mono"
                        disabled={unwishing === g.key}
                        onClick={() => handleUnwish(g.key, g.rows, `all ${g.rows.length} waiting on ${g.name}${g.size ? ` (${g.size})` : ''}`)}
                      >
                        {unwishing === g.key ? 'Removing…' : 'Remove all'}
                      </button>
                    </div>
                  </div>
                  <div className="wish-emails mono">
                    {g.rows.map((w) => (
                      <span key={w.id} className="wish-email">
                        {w.email}
                        <button
                          type="button"
                          className="wish-x"
                          disabled={unwishing === w.id}
                          onClick={() => handleUnwish(w.id, [w], w.email)}
                          aria-label={`Remove ${w.email}`}
                          title={`Remove ${w.email}`}
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>
          )}
          </>
        )}
        {SITE_KEYS.includes(tab) && (
          <div className="subtabs mono">
            {SITE_TABS.map((t) => (
              <button key={t.key} className={`subtab ${tab === t.key ? 'active' : ''}`} onClick={() => goTab(t.key)}>
                {t.label}
              </button>
            ))}
          </div>
        )}
        {tab === 'hero' && <HeroManager drops={collectionNames} products={products} />}
        {!loading && tab === 'menu' && (
          <div className="ab-grid">
            <MenuManager menu="shop" drops={collectionNames} products={products} />
            <MenuManager menu="drops" drops={collectionNames} products={products} />
          </div>
        )}
        {!loading && tab === 'marketing' && (
          <>
          <div className="subtabs mono">
            {MARKETING_SUBS.map((s) => (
              <button
                key={s.key}
                className={`subtab ${marketingSub === s.key ? 'active' : ''}`}
                onClick={() => setMarketingSub(s.key)}
              >
                {s.label}
              </button>
            ))}
          </div>

          {marketingSub === 'adspend' && (
            <AdsRoas orders={orders} legacy={adSpend} onDeleteLegacy={(id) => handleMarketingDelete(adSpendApi, id)} />
          )}

          {marketingSub === 'email' && (
            <EmailCampaigns
              orders={orders}
              adminEmail={session.user?.email}
              onDeleteLegacy={(id) => handleMarketingDelete(emailCampaignsApi, id)}
            />
          )}

          {marketingSub === 'social' && (
            <SocialTracking
              rows={socialStats}
              onSynced={reload}
              onAdd={async (row) => {
                const { error } = await socialStatsApi.add(row)
                if (!error) reload()
                return error
              }}
              onDelete={(id) => handleMarketingDelete(socialStatsApi, id)}
            />
          )}

          {marketingSub === 'sales' && <SaleManager products={products} />}

          {marketingSub === 'coupons' && <CouponManager orders={orders} />}

          {marketingSub === 'links' && <LinkGenerator products={products} />}

          {marketingSub === 'setup' && <MarketingGuide />}

          {marketingSub === 'audience' && <AudienceManager orders={orders} products={products} />}
          </>
        )}

        {!loading && tab === 'analytics' && (
          <>
          <div className="subtabs mono">
            {ANALYTICS_SUBS.map((s) => (
              <button
                key={s.key}
                className={`subtab ${analyticsSub === s.key ? 'active' : ''}`}
                onClick={() => setAnalyticsSub(s.key)}
              >
                {s.label}
              </button>
            ))}
          </div>

          {analyticsSub === 'report'
            ? <InvestorReport orders={orders} products={products} />
            : <AnalyticsManager sub={analyticsSub} orders={orders} products={products} />}
          </>
        )}
        {!loading && tab === 'lookbook' && (
          <>
            <ShopTilesManager />
            <LookbookManager products={products} />
          </>
        )}
        {tab === 'about' && <AboutManager />}
        {!loading && tab === 'banners' && <PromoManager products={products} />}
        {tab === 'business' && <><BusinessDetailsManager /><SocialLinksManager /></>}
        {tab === 'payment' && <BkashPaymentManager />}
        {!loading && tab === 'settings' && <SettingsManager />}
        {!loading && tab === 'support' && (
          <>
            <div className="subtabs mono">
              {SUPPORT_SUBS.map((s) => (
                <button
                  key={s.key}
                  className={`subtab ${supportSub === s.key ? 'active' : ''}`}
                  onClick={() => setSupportSub(s.key)}
                >
                  {s.label}
                  {s.key === 'requests' && newRequests > 0 && <span className="badge">{newRequests}</span>}
                </button>
              ))}
            </div>
            {supportSub === 'requests' && (
              <ReturnsManager
                requests={returns}
                orders={orders}
                products={products}
                onReload={reload}
                onSeen={(ids) => {
                  const at = new Date().toISOString()
                  setReturns((prev) => prev.map((r) => (ids.includes(r.id) ? { ...r, seen_at: at } : r)))
                }}
              />
            )}
            {supportSub === 'pages' && <SupportPages />}
            {supportSub === 'portal' && <SupportPortal />}
          </>
        )}
      </div>
      </main>

      {slips?.length > 0 && (
        <div className="slip-root">
          {slips.map((o) => <PackingSlip key={o.id} order={o} />)}
        </div>
      )}
      <CommandSearch
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        orders={orders}
        products={products}
        onOpenOrder={openOrder}
        onOpenProduct={(p) => { setProductsSub('catalog'); goTab('products'); setEditing(p) }}
        onOpenCustomer={(phone) => { openOrders('all'); setSearch(phone) }}
      />
    </div>
  )
}
