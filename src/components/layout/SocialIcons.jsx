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
  // Threads: its own mark (the looped "a"), drawn at the size of the others.
  return (
    <g transform="translate(3.6 3.6) scale(0.7)" data-threads-mark>
      <path fill="currentColor" d="M12.186 24h-.007c-3.581-.024-6.334-1.205-8.184-3.509C2.35 18.44 1.5 15.586 1.472 12.01v-.017c.03-3.579.879-6.43 2.525-8.482C5.845 1.205 8.6.024 12.18 0h.014c2.746.02 5.043.725 6.826 2.098 1.677 1.29 2.858 3.13 3.509 5.467l-2.04.569c-1.104-3.96-3.898-5.984-8.304-6.015-2.91.022-5.11.936-6.54 2.717C4.307 6.504 3.616 8.914 3.589 12c.027 3.086.718 5.496 2.057 7.164 1.43 1.783 3.631 2.698 6.54 2.717 2.623-.02 4.358-.631 5.8-2.045 1.647-1.613 1.618-3.593 1.09-4.798-.31-.71-.873-1.3-1.634-1.75-.192 1.352-.622 2.446-1.284 3.272-.886 1.102-2.14 1.704-3.73 1.79-1.202.065-2.361-.218-3.259-.801-1.063-.689-1.685-1.74-1.752-2.964-.065-1.19.408-2.285 1.33-3.082.88-.76 2.119-1.207 3.583-1.291a13.853 13.853 0 0 1 3.02.142c-.126-.742-.375-1.332-.75-1.757-.513-.586-1.308-.883-2.359-.89h-.029c-.844 0-1.992.232-2.721 1.32L7.734 7.847c.98-1.454 2.568-2.256 4.478-2.256h.044c3.194.02 5.097 1.975 5.287 5.388.108.046.216.094.321.142 1.49.7 2.58 1.761 3.154 3.07.797 1.82.871 4.79-1.548 7.158-1.85 1.81-4.094 2.628-7.277 2.65Zm1.003-11.69c-.242 0-.487.007-.739.021-1.836.103-2.98.946-2.916 2.143.067 1.256 1.452 1.839 2.784 1.767 1.224-.065 2.818-.543 3.086-3.71a10.5 10.5 0 0 0-2.215-.221z" />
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
