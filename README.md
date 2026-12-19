# LaPerla Creative website

The site of a founder-led studio selling three practices, Design, Engineering and Strategy, in
English, French and Spanish. Its job is to turn visitors into enquiries: show the work, explain the
offer, make the one ask (start a project) easy.

## Stack

- **Astro 7** (static output) + **TypeScript** (strict). No UI framework: the interactive parts
  (menu, contact form, scroll choreography) are plain TypeScript in `src/scripts/`.
- **Tailwind CSS 4** through `@tailwindcss/vite`; design tokens in `@theme` (`src/styles/global.css`).
- **GSAP 3 + ScrollTrigger** for the pinned and scrubbed sections, **Lenis** for smooth scrolling.
- **@astrojs/sitemap** for the multilingual sitemap.
- **pnpm**. TypeScript stays on 6.x: `astro check` does not support TypeScript 7 yet.

## Commands

```
pnpm install
pnpm dev                      # dev server, http://localhost:4321
pnpm build                    # astro check (types) then static build to dist/
pnpm preview                  # serve dist/, http://localhost:4321
pnpm test                     # node --test on src/scripts/*.test.ts
```

Deployed on Vercel (framework preset Astro, `vercel.json` sets caching and security headers). The
site address lives in `astro.config.mjs` (`SITE`): change it when the custom domain is live, along
with `public/robots.txt`.

## Art direction

Creative, modern, clean, with a lot of space. Custom components only, no stock UI look: no
uppercase tracked labels, no numbered eyebrows, no italics, no decorative gradients outside the hero.

**Colour blocks.** The page is a sequence of full-width solid blocks, each joined to the next by a
soft wave notch (`Notch.astro`): lapis hero, ink figures, nacre work, ink Outside/Inside, lapis
services, nacre process and founders, lapis contact, ink footer.

| Token | Hex | Use |
|---|---|---|
| `lapis` | `#2333D6` | brand blue: blocks, accents, buttons on light |
| `lapis-deep` | `#1A27A8` | button hover, depth in the hero |
| `ink` | `#0B0D17` | text on light, dark blocks, buttons on blue |
| `nacre` | `#EFE9E1` | page background, text on dark |
| `paper` | `#F8F5F0` | cards on nacre |
| `rose` | `#E6C7BC` | hover of light buttons |
| `error` / `error-on-dark` | `#B3261E` / `#FFC9BC` | form errors |

Contrast: nacre on lapis is about 8:1, ink on nacre about 17:1. Muted text uses the section colour
at 65–80% opacity, never lower on blue.

**Hero.** Lapis running from deep blue on the left to near white on the right, under soft vertical
bands (pure CSS, `#top::before` in `global.css`). The top stays deep so the light nav reads; on
phones the gradient stops at mid blue because the title spans the full width. Title and buttons are
left-aligned; the main button is ink.

**Type.** Inter only, self-hosted (`public/assets/fonts`, latin and latin-ext, preloaded). Titles
in semibold (600) with tight tracking (−0.035 to −0.05em); reading text regular. No bold display face.

**Shapes.** Square corners everywhere (buttons, cards, markers). Small square markers and bottom
rules, alternating grey and lapis, for figures and founder cards.

**The pearl.** A 3D-rendered pearl (Blender) travels through the page from the Outside/Inside
chapter onwards: it changes finish per service, rides the process line, and rests in the contact
block. It never appears in the hero.

**Motion.** Hero lines slide up on load; Outside/Inside is pinned; the process scrolls sideways on
desktop (vertical on phones) with the pearl on a lapis line; everything respects reduced motion.

## Languages and SEO

English (`/`), French (`/fr/`), Spanish (`/es/`). Every string lives in `src/i18n/<lang>.json` under
the same keys; components read them through `useT(lang)`, and a missing translation fails the build.
Each language page gets its own title, description, canonical, hreflang alternates (with
`x-default`), Open Graph locale and JSON-LD (`ProfessionalService`, founders) in
`src/layouts/Base.astro`; `@astrojs/sitemap` writes the sitemap with the same alternates.

## Structure

- `src/pages/`: one two-line page per language plus `404.astro`
- `src/components/Home.astro`: the page, one component per section (`Hero`, `Statement`, `Work`,
  `Advantage`, `Services`, `Process`, `Founders`, `Contact`), plus `Nav`, `Footer`, `SectionHead`
  (title + lead) and `Notch` (the wave between blocks)
- `src/styles/global.css`: tokens, the `surface-*` and `wrap` utilities, the hero background, and the
  few pieces utilities cannot express (the pearl, the process layouts, form fields)
- `src/scripts/app.ts`: smooth scroll, the pearl's path, the pinned chapter, the process, nav state
- `src/scripts/form.ts`: contact form validation; it opens the visitor's email app
- `public/assets/pearls/`: the pearl renders. Each is a 1400px transparent WebP with the pearl filling
  71% of the width, centred at (0.499, 0.484); `app.ts` and `.anchor-img` rely on those numbers, so
  keep them if you re-render
- `public/assets/work/`: one 1440×900 WebP per project (first screen of the live site)
- `public/assets/og.jpg`, `public/assets/icons/`, `public/assets/fonts/`

## Layering

Section colours are painted on `::before` at z-index -1 (`surface-lapis`, `surface-ink`, …) so the
fixed pearl (z-index 0) passes over them and under the text. Pinned sections pin their inner block,
never the section itself: a pinned element becomes fixed and would paint its colour over the pearl.
