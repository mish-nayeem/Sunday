import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';

// Checkout's District box: our own small white list instead of the phone's
// full-screen picker. It opens under the box with a search line on top,
// Dhaka first, then every other district, in small type. A hidden required
// input keeps the browser's own "fill this in" check on the form.
export default function DistrictPicker({ id, value, onChange, groups }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const box = useRef(null);
  const search = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    // With a mouse, straight into the search line; on a phone the list
    // opens without throwing up the keyboard.
    if (window.matchMedia('(hover: hover)').matches) search.current?.focus({ preventScroll: true });
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); };
  }, [open]);

  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return groups
      .map((g) => ({ ...g, items: t ? g.items.filter((d) => d.toLowerCase().includes(t)) : g.items }))
      .filter((g) => g.items.length > 0);
  }, [groups, q]);

  const pick = (d) => { onChange(d); setOpen(false); setQ(''); };

  return (
    <div ref={box} className="district-picker relative">
      <button
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        // One border only: no focus ring on top of it, just the line darkening.
        className="w-full h-10 flex items-center justify-between border border-rule bg-white px-3 text-left text-[13px] outline-none focus:outline-none focus-visible:outline-none focus:ring-0 focus:border-ink transition-colors"
      >
        <span className={value ? '' : 'text-graphite/70'}>{value || 'Select your district'}</span>
        <ChevronDown size={14} strokeWidth={1.5} className={`transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {/* Keeps the form's required check: the browser asks for a district. */}
      <input
        tabIndex={-1}
        aria-hidden="true"
        required
        value={value}
        onChange={() => {}}
        onFocus={() => setOpen(true)}
        className="absolute left-3 bottom-0 w-px h-px opacity-0 pointer-events-none"
      />
      {open && (
        // A light off-white panel, so it reads apart from the white page.
        <div className="absolute left-0 right-0 top-full z-30 mt-1 bg-[#F7F4EE] border border-rule shadow-[0_8px_24px_rgba(0,0,0,0.08)]">
          <input
            ref={search}
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search district"
            aria-label="Search district"
            className="w-full h-9 px-3 bg-transparent border-0 border-b border-rule text-[12px] outline-none focus:outline-none focus:ring-0 focus-visible:outline-none shadow-none appearance-none rounded-none placeholder:text-graphite/60"
          />
          <ul role="listbox" aria-label="District" className="max-h-64 overflow-y-auto overscroll-contain" data-lenis-prevent>
            {shown.length === 0 && <li className="px-3 py-3 text-[12px] text-graphite">No district matches.</li>}
            {shown.map((g) => (
              <li key={g.label} role="presentation">
                <p className="sticky top-0 bg-[#F7F4EE] px-3 pt-2.5 pb-1 text-[10px] uppercase tracking-[0.08em] text-graphite">{g.label}</p>
                <ul role="presentation">
                  {g.items.map((d) => (
                    <li
                      key={d}
                      role="option"
                      aria-selected={d === value}
                      tabIndex={0}
                      onClick={() => pick(d)}
                      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(d); } }}
                      className={`px-3 h-8 flex items-center text-[12px] cursor-pointer hover:bg-[#EDE8DE] ${d === value ? 'bg-[#EDE8DE]' : ''}`}
                    >
                      {d}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
