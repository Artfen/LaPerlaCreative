# LaPerla Creative website

A static site: no build step, no framework. From the repository root, run any static server:

```
python3 -m http.server 5173
```

Then visit http://localhost:5173. Deployed on Vercel with framework preset "Other", no build command and the repository root as the output directory.

## Structure

- `index.html`: all content and copy
- `assets/css/style.css`: design tokens (palette, type, spacing) at the top, then one block per section, then a phones block that simplifies the layout
- `assets/js/scene.js`: the WebGL pearl, wave lines, tide line and contact panel (one fragment shader, compiled in the background)
- `assets/js/app.js`: smooth scroll, the pearl's path through the page, the opening, and the services finishes
- `assets/og.jpg`: social sharing image

Everything is self-hosted, so the page makes no third-party requests:

- `assets/vendor/`: GSAP 3.12.5 + ScrollTrigger, Lenis 1.1.13
- `assets/fonts/`: Noto Serif Display and Geist (latin subsets, from Google Fonts)
- Icons: Phosphor (regular), inlined as an SVG sprite at the top of `index.html`

`vercel.json` sets cache and security headers. CSS and JS are cached for a day, so when you change `style.css`, `scene.js` or `app.js`, bump the `?v=` number on their tags in `index.html` so visitors get the new version straight away.

## How the pearl moves

The page opens on a single horizon line; the pearl is born on it and the water unfolds around it. In the services, the pearl takes a finish per practice (set with `data-finish` on each `.practice`: `akoya`, `tahiti`, `seaglass`).

Each section places an invisible `.pearl-anchor`. The pearl blends between the anchor above and below the middle of the screen. Attributes on an anchor tune that chapter: `data-lines` (wave intensity), `data-rings`, `data-amp`, `data-linestart`, `data-hidden` (pearl dives away), `data-mobile-hidden`.

## Before launch

- `hello@laperlacreative.com` is a placeholder (index.html and app.js). Replace with the real address.
- The contact form opens the visitor's email app (mailto). Swap for a form endpoint (Formspree, Resend, a serverless function) to capture leads directly; see the TODO in `app.js`.
- Make `og:image` an absolute URL once the domain is known.
- Reduced motion, no-WebGL (including a lost graphics context on mobile) and mobile layouts are handled and tested.
