# LaPerla Creative website

A static site: no build step, no framework. From the repository root, run any static server:

```
python3 -m http.server 5173
```

Then visit http://localhost:5173. Deployed on Vercel with framework preset "Other", no build command and the repository root as the output directory.

## Languages

The site is in English (`/`), French (`/fr/`) and Spanish (`/es/`). `index.html` is the source: every translatable piece of text carries `data-i18n="key"`, and the French and Spanish strings live in `i18n/fr.json` and `i18n/es.json`. After changing `index.html` or a translation, rebuild the other languages:

```
node tools/i18n.mjs
```

This rewrites `fr/index.html` and `es/index.html` (never edit those by hand), the language tags in each page's `<head>`, the Google business data, `sitemap.xml` and `robots.txt`. It stops with an error if a translation is missing. The site address lives in one place at the top of `tools/i18n.mjs` (`SITE`); change it when the custom domain is live and run the script again.

## Structure

- `index.html`: all content and copy (English)
- `assets/css/style.css`: design tokens (palette, type, spacing) at the top, then one block per section, then a phones block that simplifies the layout
- `assets/js/scene.js`: the WebGL pearl, wave lines, tide line and contact panel (one fragment shader, compiled in the background)
- `assets/js/app.js`: smooth scroll, the pearl's path through the page, the opening, and the services finishes
- `assets/work/`: screenshots of the client sites for Selected work (desktop page captures and phone captures, WebP)
- `assets/og.jpg`: social sharing image; `assets/icons/`: home-screen and favicon images rendered from the pearl
- `404.html`: the page shown for broken links
- `site.webmanifest`, `sitemap.xml`, `robots.txt`

Everything is self-hosted, so the page makes no third-party requests:

- `assets/vendor/`: GSAP 3.12.5 + ScrollTrigger, Lenis 1.1.13
- `assets/fonts/`: Noto Serif Display and Geist (latin subsets, from Google Fonts)
- Icons: Phosphor (regular), inlined as an SVG sprite at the top of `index.html`

`vercel.json` sets cache and security headers. CSS and JS are cached for a day, so when you change `style.css`, `scene.js` or `app.js`, bump the `?v=` number on their tags in `index.html` so visitors get the new version straight away.

## How the pearl moves

The page opens on a single horizon line; the pearl is born on it and the water unfolds around it. In the services, the pearl takes a finish per practice (set with `data-finish` on each `.practice`: `akoya`, `tahiti`, `seaglass`).

Each section places an invisible `.pearl-anchor`. The pearl blends between the anchor above and below the middle of the screen. Attributes on an anchor tune that chapter: `data-lines` (wave intensity), `data-rings`, `data-amp`, `data-linestart`, `data-hidden` (pearl dives away), `data-mobile-hidden`.

## Before launch

- Enquiries and call requests go to arthur.fenoulhet@gmail.com (index.html, app.js, the `contact.callHref` translations and the structured data in `tools/i18n.mjs`).
- The contact form opens the visitor's email app (mailto). Swap for a form endpoint (Formspree, Resend, a serverless function) to capture leads directly; see the TODO in `app.js`.
- Make `og:image` an absolute URL once the domain is known.
- Reduced motion, no-WebGL (including a lost graphics context on mobile) and mobile layouts are handled and tested.
