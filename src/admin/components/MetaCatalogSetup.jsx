import { useState } from 'react'
import AdminBox from './AdminBox.jsx'

// Marketing → Setup guide → Meta catalog. The shop's own address for the
// product feed (worker/metaCatalog.js), to paste into Commerce Manager as a
// scheduled feed — Meta then keeps the catalog in step by itself. The same
// file can be downloaded here and uploaded by hand.
export const CATALOG_URL = 'https://sundayclothin.com/meta-catalog.csv'

export default function MetaCatalogSetup() {
  const [copied, setCopied] = useState(false)

  async function copy() {
    try {
      await navigator.clipboard.writeText(CATALOG_URL)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch { /* clipboard blocked — the link is on the page to copy by hand */ }
  }

  return (
    <AdminBox
      wide
      title="META CATALOG (FOR CATALOG ADS)"
      tip={
        <>
          <p>The list of products Meta builds catalog ads from — a shopper who looked at a piece on the site sees that piece (and others like it) in their feed.</p>
          <p>This link always gives today's list: every product on the shop with its name, photos, price, a running sale or markdown, colour, sizes and whether it's in stock. Hidden and not-yet-launched products are left out. It updates by itself within an hour of a change.</p>
          <p>Use the link (step 2) rather than uploading the file: an uploaded file stays as it was the day you uploaded it.</p>
        </>
      }
    >
      <div className="mk-pixel">
        <label className="mk-field">
          <span className="ab-label">CATALOG FEED LINK</span>
          <input className="ab-input mono" readOnly value={CATALOG_URL} onFocus={(e) => e.target.select()} />
        </label>
        <button type="button" className="ab-btn" onClick={copy}>{copied ? 'Copied ✓' : 'Copy link'}</button>
        <a className="ab-btn ghost" href={CATALOG_URL} target="_blank" rel="noreferrer" download>Download CSV</a>
      </div>

      <div className="mk-steps">
        <ol>
          <li><b>Make the catalog:</b> Commerce Manager (business.facebook.com/commerce) → <i>Add catalog</i> → E-commerce → <i>Upload product info</i> → name it (e.g. SUNDAY) → Create.</li>
          <li><b>Add the feed:</b> the catalog → Catalog → Data sources → <i>Add items</i> → <i>Data feed</i> → <i>Use a URL</i> (scheduled feed) → paste the link above → repeat <b>Daily</b> → currency <b>BDT</b> → Upload.</li>
          <li><b>Connect the Pixel:</b> the catalog → Settings → Event sources → tick Sunday_pixel_01 → Save. The Pixel already sends each product's id, the same id as the catalog's, so Meta matches them.</li>
          <li><b>Check:</b> after the first upload, Catalog → Items shows every product; Diagnostics lists anything Meta didn't like.</li>
          <li><b>Ads:</b> Ads Manager → Create → Sales → <i>Advantage+ catalog ads</i> → pick this catalog.</li>
        </ol>
      </div>
    </AdminBox>
  )
}
