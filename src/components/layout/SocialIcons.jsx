import React from 'react';
import { SOCIALS, useSocialLinks } from '@/lib/socialLinks';

// Small icons in SUNDAY's colours, no ring round them: Facebook in the
// logo's blue, Instagram in its coral, TikTok and Threads in black. All four
// always show; each links to its address once one is set in the admin
// (until then it's just the icon, not a link).
const COLOUR = { facebook: '#408AE0', instagram: '#FF7254', tiktok: '#111111', threads: '#111111' };

function Mark({ name }) {
  if (name === 'facebook') {
    return <path fill="currentColor" d="M13.5 20v-7h2.4l.4-2.8h-2.8V8.5c0-.8.2-1.4 1.4-1.4h1.5V4.6c-.3 0-1.1-.1-2.1-.1-2.1 0-3.5 1.3-3.5 3.6v2.1H8.4V13h2.4v7h2.7z" />;
  }
  if (name === 'instagram') {
    return (
      <g fill="none" stroke="currentColor" strokeWidth="1.7">
        <rect x="4.5" y="4.5" width="15" height="15" rx="4.2" />
        <circle cx="12" cy="12" r="3.6" />
        <circle cx="16.4" cy="7.6" r="0.6" fill="currentColor" stroke="none" />
      </g>
    );
  }
  if (name === 'tiktok') {
    return <path fill="currentColor" d="M16.1 6.2a3.9 3.9 0 0 1-1-2.4h-2.8v11.1a2.3 2.3 0 1 1-2.3-2.3c.2 0 .5 0 .7.1V9.8a5.2 5.2 0 1 0 4.4 5.1V9.4a6.5 6.5 0 0 0 3.8 1.2V7.8a3.9 3.9 0 0 1-2.8-1.6z" />;
  }
  // Threads: its @-like mark.
  return (
    <g fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
      <circle cx="12" cy="12" r="3.3" />
      <path d="M15.3 9.4v3.7a2.2 2.2 0 0 0 4.4 0V12a7.7 7.7 0 1 0-3 6.1" />
    </g>
  );
}

export default function SocialIcons({ className = '' }) {
  const links = useSocialLinks();
  const icon = (s) => <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><Mark name={s.key} /></svg>;
  return (
    <ul className={`flex items-center gap-3.5 ${className}`} aria-label="SUNDAY on social media">
      {SOCIALS.map((s) => (
        <li key={s.key}>
          {links[s.key] ? (
            <a
              href={links[s.key]}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={s.label}
              title={s.label}
              data-social={s.key}
              style={{ color: COLOUR[s.key] }}
              className="flex items-center justify-center transition-transform hover:scale-110"
            >
              {icon(s)}
            </a>
          ) : (
            <span role="img" aria-label={s.label} data-social={s.key} style={{ color: COLOUR[s.key] }} className="flex items-center justify-center">
              {icon(s)}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}
