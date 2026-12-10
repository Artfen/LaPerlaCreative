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
- `assets/js/app.js`: smooth scroll, the pearl's path through the page, the process line (a dotted guide traced over by hand-wobbled ink), the opening, and the services finishes
- `assets/pearls/`: the pearl renders (Blender, Cycles), one per finish plus a cut-open one for Outside / Inside. Each is a 1400px transparent WebP with the pearl filling 71% of the width, centred at (0.499, 0.484); `app.js` and the `.anchor-img` rule rely on those numbers, so keep them if you re-render
- `assets/work/`: screenshots of the client sites for Selected work (desktop page captures and phone captures, WebP)
- `assets/og.jpg`: social sharing image; `assets/icons/`: home-screen and favicon images rendered from the pearl render
- `404.html`: the page shown for broken links
- `site.webmanifest`, `sitemap.xml`, `robots.txt`

Everything is self-hosted, so the page makes no third-party requests:

- `assets/vendor/`: GSAP 3.12.5 + ScrollTrigger, Lenis 1.1.13
- `assets/fonts/`: Newsreader (headlines) and Archivo (text and buttons), variable, latin subsets, from Google Fonts, SIL Open Font License
- Icons: Phosphor (regular), inlined as an SVG sprite at the top of `index.html`

`vercel.json` sets cache and security headers. CSS and JS are cached for a day, so when you change `style.css` or `app.js`, bump the `?v=` number on their tags in `index.html` so visitors get the new version straight away.

## How the pearl moves

The page opens on the dark sea with the pearl at macro scale, cropped by the screen; as you scroll it shrinks into the travelling pearl. A tide line turns the page pale for services, process and founders. The pearl is one fixed element (`#pearl`) holding the renders; in the services it takes a finish per practice (set with `data-finish` on each `.practice`: `akoya`, `tahiti`, `seaglass`), and in Outside / Inside it turns into the cut pearl.

Each section places an invisible `.pearl-anchor`. The pearl blends between the anchor above and below the middle of the screen. Attributes on an anchor: `data-hidden` (the pearl dives away), `data-mobile-hidden`, `data-shadow` (a contact shadow, for anchors where the pearl rests on the paper).

The process line is built from the step nodes' positions, traced twice (dotted pencil, then ink with a second fainter stroke) with a slow wobble baked into the path, and the ink is revealed up to the pearl as you scroll. Without JavaScript, the anchors show still renders instead.

## Before launch

- Enquiries and call requests go to arthur.fenoulhet@gmail.com (index.html, app.js, the `contact.callHref` translations and the structured data in `tools/i18n.mjs`).
- The contact form opens the visitor's email app (mailto). Swap for a form endpoint (Formspree, Resend, a serverless function) to capture leads directly; see the TODO in `app.js`.
- Make `og:image` an absolute URL once the domain is known.
- Reduced motion, no-JavaScript and mobile layouts are handled.
