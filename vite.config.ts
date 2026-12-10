import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

// Public URL of the deployed site (used for canonical/Open Graph tags, robots.txt
// and sitemap.xml). Override with SITE_URL=... when deploying elsewhere.
const SITE_URL = (process.env.SITE_URL || 'https://scholar-wrapped.aboutminerva.com/').replace(/\/?$/, '/');
export const REPO_URL = process.env.REPO_URL || 'https://github.com/MINERVA-RP/scholar-wrapped';

function seo(): Plugin {
  return {
    name: 'scholar-wrapped-seo',
    transformIndexHtml: (html) => html.replaceAll('__SITE_URL__', SITE_URL).replaceAll('__REPO_URL__', REPO_URL),
    generateBundle() {
      const today = new Date().toISOString().slice(0, 10);
      this.emitFile({
        type: 'asset',
        fileName: 'robots.txt',
        source: `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}sitemap.xml\n`,
      });
      this.emitFile({
        type: 'asset',
        fileName: 'sitemap.xml',
        source: `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${SITE_URL}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>1.0</priority>
  </url>
</urlset>
`,
      });
    },
  };
}

// Relative base so the build works at any path, e.g. https://<org>.github.io/scholar-wrapped/
export default defineConfig({
  base: './',
  define: { __REPO_URL__: JSON.stringify(REPO_URL) },
  plugins: [seo()],
  build: { target: 'es2022', assetsInlineLimit: 0 },
  test: { environment: 'node' },
});
