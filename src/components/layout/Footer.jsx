import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchFooterAbout, DEFAULT_FOOTER_ABOUT } from '@/admin/lib/siteSettings.js';
import { supabase } from '@/lib/supabaseClient';
import { useBusiness } from '@/admin/lib/business.js';
import SocialIcons from '@/components/layout/SocialIcons';
import { useShopSound } from '@/lib/shopSounds';

// One quiet band: the sign-up (a big, very light email line), the links in
// spaced capitals two to a row — each opens its own page (Support opens the
// support pages with their tab row) — and the small print underneath.

const LINKS = [
  { to: '/order-tracking', label: 'Track order' },
  { to: '/support', label: 'Support' },
  { to: '/support/portal', label: 'Returns & exchanges' },
  { to: '/support/privacy', label: 'Privacy policy' },
  { to: '/support/terms', label: 'Terms of service' },
  { to: '/about', label: 'About' },
];

// Spaced capitals in a soft dark grey, two to a row (Footer links); a
// touch smaller on a phone.
const linkCls = 'whitespace-nowrap text-[10px] sm:text-[12px] lg:text-[10.5px] uppercase tracking-[0.06em] sm:tracking-[0.08em] text-[#3A3A36] hover:text-coral transition-colors';

export default function Footer() {
  const sound = useShopSound();
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState('idle'); // idle | sending | done | error
  const [message, setMessage] = useState('');
  // The label and line by the sign-up — Admin → Homepage → Footer text.
  const [about, setAbout] = useState(DEFAULT_FOOTER_ABOUT);
  useEffect(() => { fetchFooterAbout().then(setAbout).catch(() => {}); }, []);
  // Trade licence and DBID in the small print, once filled in (Admin → Website → Business details).
  const biz = useBusiness();

  const handleSubscribe = async (e) => {
    e.preventDefault();
    const value = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value)) {
      setStatus('error');
      setMessage('Enter a valid email address.');
      return;
    }
    setStatus('sending');
    setMessage('');
    const { error } = await supabase.from('newsletter_subscribers').insert({ email: value });
    // Already on the list is fine from the shopper's side.
    if (error && error.code !== '23505') {
      setStatus('error');
      setMessage('That didn’t go through. Try again in a moment.');
      return;
    }
    setStatus('done');
    setMessage(error ? 'You’re already on the list.' : 'You’re on the list.');
    setEmail('');
  };

  return (
    <footer className="mt-auto px-4 md:px-6 pb-5">
      <div className="border-t border-rule pt-6 md:pt-8 flex flex-col lg:flex-row lg:items-start lg:justify-between gap-7 lg:gap-12">
        {/* Sign-up: "Enter your email" in a soft grey inside a box with a
            light black border (a little darker while typing in it), SUBMIT
            at its end, and the small print under it in light grey. */}
        <div className="w-full lg:max-w-[420px] lg:shrink-0">
          <label htmlFor="footer-email" className="block text-[11px] lg:text-[10px] uppercase tracking-[0.16em] text-graphite mb-2">
            {about.heading}
          </label>
          <form onSubmit={handleSubscribe} className="flex items-center border border-black/25 focus-within:border-black/50 transition-colors pl-3 pr-3" data-newsletter-box>
            <input
              id="footer-email"
              type="email"
              value={email}
              onChange={(e) => { setEmail(e.target.value); if (status === 'error' || status === 'done') { setStatus('idle'); setMessage(''); } }}
              placeholder="Enter your email"
              className="flex-1 min-w-0 bg-transparent py-2.5 lg:py-2 text-[14px] lg:text-[13px] text-ink outline-none placeholder:text-[#8C8A85]"
            />
            <button
              type="submit"
              disabled={status === 'sending'}
              className="pl-4 py-2.5 lg:py-2 text-[12px] lg:text-[10.5px] uppercase tracking-[0.08em] text-ink hover:text-coral transition-colors disabled:opacity-50"
            >
              {status === 'sending' ? 'Sending…' : 'Submit'}
            </button>
          </form>
          {message ? (
            <p className={`mt-3 text-[12px] lg:text-[11px] ${status === 'error' ? 'text-coral' : 'text-ink'}`}>{message}</p>
          ) : (
            <p className="mt-3 text-[12px] lg:text-[11px] leading-relaxed text-[#A9A9A3]">
              {about.text}{' '}
              By signing up you agree to our{' '}
              <Link to="/support/privacy" className="underline underline-offset-2 hover:text-ink">Privacy Policy</Link>.
            </p>
          )}
        </div>

        {/* The links, two to a row */}
        <nav aria-label="Footer" className="lg:pt-6 lg:min-w-[340px]">
          <ul className="grid grid-cols-2 gap-x-4 sm:gap-x-8 gap-y-2.5 sm:gap-y-3.5 lg:gap-y-2.5">
            {LINKS.map((l) => (
              <li key={l.to}><Link to={l.to} className={linkCls}>{l.label}</Link></li>
            ))}
          </ul>
        </nav>
      </div>

      {/* The small print, and in the middle the sun — SUNDAY's coral circle
          on cream — which takes you home. Clear of the chat button on the right. */}
      <div className="mt-7 flex flex-col gap-3 sm:grid sm:grid-cols-[1fr_auto_1fr] sm:items-center">
        <div className="order-2 sm:order-none flex flex-col gap-3">
        {/* The social icons, just above the small print (links: Admin →
            Website → Business details → SOCIAL LINKS). */}
        <SocialIcons />
        <p className="text-[12px] lg:text-[11px] text-graphite">© {new Date().getFullYear()} SUNDAY · Dhaka, Bangladesh
          {biz?.trade_license && <> · Trade licence {biz.trade_license}</>}
          {biz?.dbid && <> · DBID {biz.dbid}</>}
          {/* The shop's sounds on / off for this customer — only when the
              shop has any (Admin → Website → Settings → Shop sounds). */}
          {sound.live && (
            <> · <button type="button" className="underline underline-offset-2 hover:text-ink" aria-pressed={!sound.muted} onClick={sound.toggle} data-shop-sound-toggle>{sound.muted ? 'Sound off' : 'Sound on'}</button></>
          )}
        </p>
        </div>
        <Link
          to="/"
          aria-label="SUNDAY home"
          className="order-1 sm:order-none self-center group w-9 h-9 lg:w-8 lg:h-8 rounded-full bg-[#FFEED6] ring-1 ring-black/10 flex items-center justify-center transition-transform hover:scale-110"
        >
          <span aria-hidden="true" className="w-4 h-4 rounded-full bg-[#FF7254]" />
        </Link>
        <span aria-hidden="true" />
      </div>
    </footer>
  );
}
