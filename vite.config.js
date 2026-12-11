import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ command, mode }) => {
  // The Supabase URL and key are baked into the bundle at build time. A build
  // without them deploys a blank page ("supabaseUrl is required"), so fail
  // the build instead — set them under Cloudflare → Settings → Builds →
  // Variables and secrets, or in .env.local for a local build.
  if (command === 'build') {
    const env = loadEnv(mode, process.cwd(), '')
    const missing = ['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY'].filter((k) => !env[k])
    if (missing.length) throw new Error(`Missing build variables: ${missing.join(', ')}`)
  }

  // The site's own address, for the share preview (og:image must be a full
  // URL) and the canonical link. Set VITE_SITE_URL once the shop has its
  // own domain (https://sundayclothin.com).
  const siteUrl = (loadEnv(mode, process.cwd(), '').VITE_SITE_URL || 'https://sundayclothin.com').replace(/\/+$/, '')
  const siteUrlPlugin = {
    name: 'site-url',
    transformIndexHtml: (html) => html.replaceAll('__SITE_URL__', siteUrl),
  }

  // For the link-preview worker (worker/index.js): where to look products
  // up. The anon key is public (it's in the site's own bundle too); row
  // security decides what it can read.
  const ogConfigPlugin = {
    name: 'og-config',
    apply: 'build',
    generateBundle() {
      const env = loadEnv(mode, process.cwd(), '')
      this.emitFile({
        type: 'asset',
        fileName: 'og-config.json',
        source: JSON.stringify({ url: (env.VITE_SUPABASE_URL || '').replace(/\/rest\/v1\/?$/, '').replace(/\/+$/, ''), key: env.VITE_SUPABASE_ANON_KEY || '', imageCdnHost: env.VITE_IMAGE_CDN_HOST || '' }),
      })
    },
  }

  return {
    plugins: [react(), siteUrlPlugin, ogConfigPlugin],
    resolve: {
      alias: {
        '@': '/src',
      },
    },
    build: {
      rollupOptions: {
        output: {
          // Big libraries get their own files: they change far less often
          // than the site's code, so returning visitors keep them cached.
          // By the file's own package: React's JSX helper goes with React.
          // (Listed by name, Rollup put it in the motion file, and every page
          // then loaded framer-motion, used only on a few, just for it.)
          manualChunks(id) {
            if (!id.includes('/node_modules/')) return undefined;
            if (/\/node_modules\/(react|react-dom|scheduler|react-router|react-router-dom|@remix-run)\//.test(id)) return 'react';
            if (/\/node_modules\/@supabase\//.test(id)) return 'supabase';
            if (/\/node_modules\/(framer-motion|motion-dom|motion-utils)\//.test(id)) return 'motion';
            return undefined;
          },
        },
      },
    },
  }
});
