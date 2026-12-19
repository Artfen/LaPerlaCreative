import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';

// Change once the custom domain is live: canonical, hreflang, Open Graph and the sitemap follow.
export const SITE = 'https://laperla-creative.vercel.app';

export default defineConfig({
  site: SITE,
  trailingSlash: 'ignore',
  integrations: [
    sitemap({
      i18n: { defaultLocale: 'en', locales: { en: 'en-GB', fr: 'fr-FR', es: 'es-ES' } },
    }),
  ],
  vite: { plugins: [tailwindcss()] },
});
