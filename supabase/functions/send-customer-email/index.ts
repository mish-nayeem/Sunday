// Edge Function: send-customer-email
//
// An email the admin wrote (or edited) in the panel, sent to the customer of
// one order — Admin → Support → Returns & exchanges → "Email the customer"
// (an exchange accepted: what to pay the rider, or the refund and the bKash
// number it goes to). The admin's own words go out as they are, in the
// SUNDAY letter style.
//
// Body: { orderId, subject, text }   (orderId = the order number, SND-…)
// — or { cartId, subject, text } for an abandoned cart (Orders → Abandoned
// cart → Email): its customer_email, and the cart is marked emailed
// (emailed_at, email_count).
// Secrets: BREVO_API_KEY, BREVO_SENDER_EMAIL, BREVO_SENDER_NAME (already set).
// Only the admin's own login can send (see _shared/admin.ts).

import { isAdminRequest, serviceClient } from '../_shared/admin.ts'
import { fetchWithTimeout } from '../_shared/http.ts'
import * as Sentry from 'npm:@sentry/deno@^8'

// Errors reach Sentry when the SENTRY_DSN secret is set (audit MEDIUM-5);
// without it every call is a safe no-op. defaultIntegrations: false — the
// Deno SDK doesn't instrument Deno.serve, so scope from one request can't
// bleed into another if the isolate is reused.
Sentry.init({ dsn: Deno.env.get('SENTRY_DSN'), defaultIntegrations: false })

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

function escapeHtml(str: unknown): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

// The admin's text as the letter: an empty line starts a new paragraph.
function letter(text: string): string {
  const paras = text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p style="margin:0 0 14px;font-size:14px;line-height:1.65;color:#141414;">${escapeHtml(p).replace(/\n/g, '<br>')}</p>`)
    .join('')
  return `
  <div style="background:#F1F0EE;padding:32px 20px;font-family:Helvetica,Arial,sans-serif;">
    <div style="max-width:520px;margin:0 auto;background:#ffffff;padding:28px 26px;">
      <div style="font-size:24px;font-weight:bold;letter-spacing:2px;color:#141414;">SUNDAY</div>
      <div style="margin-top:22px;">${paras}</div>
      <div style="margin-top:28px;padding-top:16px;border-top:1px solid #E4E2DF;font-size:11px;color:#6E6E6E;line-height:1.6;">
        Questions? Just reply to this email.<br>
        SUNDAY · Bangladesh
      </div>
    </div>
  </div>`
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const db = serviceClient()
    if (!(await isAdminRequest(req, db))) return json({ error: 'Not allowed' }, 403)

    const { orderId, cartId, subject, text } = await req.json().catch(() => ({}))
    if ((!orderId && !cartId) || !String(subject || '').trim() || !String(text || '').trim()) {
      return json({ error: 'orderId (or cartId), subject and text are required' }, 400)
    }

    let o: { email?: string | null; full_name?: string | null } | null = null
    if (cartId) {
      const { data, error } = await db
        .from('abandoned_carts')
        .select('customer_email, customer_name, converted_order_id')
        .eq('session_id', String(cartId))
        .maybeSingle()
      if (error) throw new Error(error.message)
      if (!data) return json({ error: 'That cart is no longer on the list.' }, 400)
      if (data.converted_order_id) return json({ error: `They already ordered (${data.converted_order_id}).` }, 400)
      o = { email: data.customer_email, full_name: data.customer_name }
    } else {
      const { data, error } = await db.from('orders').select('email, full_name').eq('order_id', orderId).maybeSingle()
      if (error) throw new Error(error.message)
      o = data
    }
    const email = String(o?.email || '').trim()
    if (!email) return json({ error: cartId ? 'This cart has no email address.' : 'This order has no email address.' }, 400)

    const apiKey = Deno.env.get('BREVO_API_KEY')
    const fromEmail = Deno.env.get('BREVO_SENDER_EMAIL') || Deno.env.get('BREVO_FROM_EMAIL')
    const fromName = Deno.env.get('BREVO_SENDER_NAME') || Deno.env.get('BREVO_FROM_NAME') || 'SUNDAY'
    if (!apiKey || !fromEmail) return json({ error: 'Email is not set up (BREVO_API_KEY / BREVO_SENDER_EMAIL).' }, 500)

    const res = await fetchWithTimeout('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': apiKey, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        sender: { email: fromEmail, name: fromName },
        to: [{ email, name: o?.full_name || undefined }],
        subject: String(subject).trim().slice(0, 200),
        htmlContent: letter(String(text).slice(0, 8000)),
        textContent: String(text).slice(0, 8000),
      }),
    })
    if (!res.ok) throw new Error(`Brevo ${res.status}: ${(await res.text()).slice(0, 200)}`)
    if (cartId) {
      // Marked written to: the list shows when, and how many times.
      const { data: c } = await db.from('abandoned_carts').select('email_count').eq('session_id', String(cartId)).maybeSingle()
      await db.from('abandoned_carts')
        .update({ emailed_at: new Date().toISOString(), email_count: (Number(c?.email_count) || 0) + 1 })
        .eq('session_id', String(cartId))
    }
    return json({ ok: true, to: email })
  } catch (err) {
    Sentry.captureException(err)
    await Sentry.flush(2000)
    const message = String((err as Error).message ?? err)
    console.error('[send-customer-email]', message)
    return json({ error: message }, 400)
  }
})
