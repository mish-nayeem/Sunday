import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabaseClient';

// The social icons above the footer's small print, their links set in
// Admin → Website → Business details → SOCIAL LINKS (site_settings
// 'social_links'). All four icons show; each is a link once its address is
// filled in.

export const SOCIAL_KEY = 'social_links';

export const SOCIALS = [
  { key: 'facebook', label: 'Facebook', placeholder: 'https://www.facebook.com/…' },
  { key: 'instagram', label: 'Instagram', placeholder: 'https://www.instagram.com/…' },
  { key: 'tiktok', label: 'TikTok', placeholder: 'https://www.tiktok.com/@…' },
  { key: 'threads', label: 'Threads', placeholder: 'https://www.threads.net/@…' },
];

// The two the footer linked to before any were saved here.
export const DEFAULT_SOCIAL = {
  facebook: 'https://www.facebook.com/share/19U1FfCwMY/',
  instagram: 'https://www.instagram.com/sunday.clothin?igsh=MWhyZzNpZzNod2xsZQ==',
  tiktok: '',
  threads: '',
};

// Only http(s) addresses; anything else is treated as empty.
const cleanUrl = (v) => {
  const s = String(v ?? '').trim();
  return /^https?:\/\/\S+$/i.test(s) ? s : '';
};

export function socialLinksOf(value) {
  if (!value || typeof value !== 'object') return { ...DEFAULT_SOCIAL };
  return Object.fromEntries(SOCIALS.map(({ key }) => [key, cleanUrl(value[key])]));
}

export async function fetchSocialLinks() {
  const { data, error } = await supabase.from('site_settings').select('value').eq('key', SOCIAL_KEY).maybeSingle();
  if (error) return { ...DEFAULT_SOCIAL };
  return socialLinksOf(data?.value);
}

export function useSocialLinks() {
  const [links, setLinks] = useState(DEFAULT_SOCIAL);
  useEffect(() => {
    let alive = true;
    fetchSocialLinks().then((l) => alive && setLinks(l)).catch(() => {});
    return () => { alive = false; };
  }, []);
  return links;
}
