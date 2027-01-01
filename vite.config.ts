import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/** Fills in the site's address, which link previews and search engines need in full. */
function seo(site: string): Plugin {
  return {
    name: 'seo',
    transformIndexHtml: (html) => ({
      html: html
        .replaceAll('%SITE%', site || '.')
        .replace('"@type": "WebApplication",', (m) => (site ? `${m}\n        "url": "${site}/",\n        "image": "${site}/share.jpg",` : m)),
      tags: site ? [
        { tag: 'link', attrs: { rel: 'canonical', href: `${site}/` }, injectTo: 'head' },
        { tag: 'meta', attrs: { property: 'og:url', content: `${site}/` }, injectTo: 'head' },
      ] : [],
    }),
    generateBundle() {
      const add = (fileName: string, source: string) => this.emitFile({ type: 'asset', fileName, source });
      add('robots.txt', `User-agent: *\nAllow: /\n${site ? `\nSitemap: ${site}/sitemap.xml\n` : ''}`);
      if (site) add('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${site}/</loc></url>\n</urlset>\n`);
    },
  };
}

// Relative base so the build runs from any folder or host.
export default defineConfig(({ mode }) => {
  const site = (loadEnv(mode, '.', 'VITE_').VITE_SITE_URL ?? '').replace(/\/+$/, '');
  return { base: './', plugins: [react(), seo(site)], build: { chunkSizeWarningLimit: 1600 } };
});
