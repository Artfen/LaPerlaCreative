# LaPerla Creative website

A static site: no build step, no framework. From the repository root, run any static server:

```
python3 -m http.server 5173
```

Then visit http://localhost:5173. Deployed on Vercel with framework preset "Other", no build command and the repository root as the output directory.

## Structure

- `index.html`: all content and copy
- `assets/css/style.css`: design tokens (palette, type, spacing) at the top, then one block per section
- `assets/js/scene.js`: the WebGL pearl, wave lines, tide line and contact panel (one fragment shader)
- `assets/js/app.js`: smooth scroll, the pearl's path through the page, the intro and the interactive demos
- `assets/og.jpg`: social sharing image

Libraries load from CDNs: GSAP + ScrollTrigger (cdnjs), Lenis (unpkg), Phosphor icons (unpkg), Noto Serif Display + Geist (Google Fonts).

## How the pearl moves

Each section places an invisible `.pearl-anchor`. The pearl blends between the anchor above and below the middle of the screen. Attributes on an anchor tune that chapter: `data-lines` (wave intensity), `data-rings`, `data-amp`, `data-linestart`, `data-hidden` (pearl dives away), `data-mobile-hidden`.

## Before launch

- `hello@laperlacreative.com` is a placeholder (index.html and app.js). Replace with the real address.
- The contact form opens the visitor's email app (mailto). Swap for a form endpoint (Formspree, Resend, a serverless function) to capture leads directly; see the TODO in `app.js`.
- Founder portraits are art placeholders (`.founder__portrait`). Replace with 4:5 photos.
- Make `og:image` an absolute URL once the domain is known.
- Reduced motion, no-WebGL and mobile layouts are handled and tested.
