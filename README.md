# LaPerla Creative website

Astro (static output) + TypeScript + Tailwind CSS 4. No UI framework: the only interactive parts
(menu, contact form, scroll choreography) are plain TypeScript in `src/scripts/`.

```
pnpm install
pnpm dev        # http://localhost:4321
pnpm build      # type-check (astro check) then build to dist/
pnpm test       # node --test on src/scripts/*.test.ts
```

Deployed on Vercel (framework preset Astro). The site address lives in `astro.config.mjs` (`SITE`):
change it when the custom domain is live, along with `public/robots.txt`.

## Languages

English (`/`), French (`/fr/`), Spanish (`/es/`). Every string lives in `src/i18n/<lang>.json` under
the same keys; components read them through `useT(lang)`, and a missing translation fails the build.
Each language page gets its own canonical, hreflang alternates, Open Graph locale and structured data
(`src/layouts/Base.astro`); `@astrojs/sitemap` writes the sitemap with the same alternates.

## Structure

- `src/pages/`: one two-line page per language plus `404.astro`
- `src/components/Home.astro`: the page, one component per section (`Hero`, `Statement`, `Work`, …)
- `src/styles/global.css`: design tokens (`@theme`: nacre, paper, ink, lapis, rose; Archivo Black and
  Inter, self-hosted in `public/assets/fonts`), the `surface-*` utility, and the few pieces utilities cannot express (the pearl, the
  process layouts, form fields)
- `src/scripts/app.ts`: smooth scroll, the pearl's path through the page, the pinned Outside/Inside
  chapter, the horizontal process (vertical on phones), nav state
- `src/scripts/form.ts`: contact form validation; it opens the visitor's email app
- `public/assets/pearls/`: the pearl renders (Blender). Each is a 1400px transparent WebP with the
  pearl filling 71% of the width, centred at (0.499, 0.484); `app.ts` and `.anchor-img` rely on those
  numbers, so keep them if you re-render
- `public/assets/work/`, `public/assets/og.jpg`, `public/assets/icons/`, `public/assets/fonts/`

## Layering

Section colours are painted on `::before` at z-index -1 (`surface-lapis`, `surface-ink`, …) so the
fixed pearl (z-index 0) passes over them and under the text. Pinned sections pin their inner block,
never the section itself: a pinned element becomes fixed and would paint its colour over the pearl.
