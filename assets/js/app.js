/*
 * LaPerla Creative: page choreography.
 *
 * The pearl is one rendered object (Blender stills in assets/pearls) that travels through the
 * whole page. Each section places an invisible .pearl-anchor where the pearl should rest; every
 * frame we find the anchor just above and just below the middle of the viewport and blend
 * between them, holding the pearl on an anchor while it is centred. Everything is derived from
 * scroll position, so the pearl stays locked to the layout instead of lagging behind it.
 *
 * Lines (the hero horizon, the process wave) are drawn twice: a dotted pencil guide, then ink
 * traced over it. Their wobble is baked into the path geometry once per layout, so revealing
 * the ink on scroll costs no more than a dash offset.
 */
(function () {
  'use strict';

  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const SVGNS = 'http://www.w3.org/2000/svg';

  if (!(window.gsap && window.ScrollTrigger)) {
    // Without the animation runtime the page still reads top to bottom, with still pearls.
    root.classList.add('no-motion');
    root.classList.remove('is-loading');
    return;
  }

  gsap.registerPlugin(ScrollTrigger);
  // the mobile address bar showing or hiding must not re-measure every pinned section
  ScrollTrigger.config({ ignoreMobileResize: true });

  /* ================================================================ smooth scroll */
  let lenis = null;
  if (!reduce && window.Lenis) {
    lenis = new Lenis({ lerp: 0.1, wheelMultiplier: 0.95, smoothWheel: true });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }

  function scrollToEl(target) {
    if (!target) return;
    if (lenis) lenis.scrollTo(target, { duration: 1.5, easing: (t) => 1 - Math.pow(1 - t, 4) });
    else target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  }

  $$('a[href^="#"]').forEach((a) => {
    a.addEventListener('click', (e) => {
      const id = a.getAttribute('href');
      if (id.length < 2) return;
      const t = $(id);
      if (!t) return;
      e.preventDefault();
      closeMenu();
      scrollToEl(id === '#top' ? document.body : t);
    });
  });

  /* ================================================================ pen */
  // Smooth 1D value noise, so a line drifts off true the way a hand does, not jitters.
  function noise1(x, seed) {
    const h = (n) => { const s = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453; return s - Math.floor(s); };
    const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
    return lerp(h(i), h(i + 1), u) * 2 - 1;
  }

  // Trace a smooth path (an SVG path element with a 'd') as a hand-drawn polyline: every few
  // pixels the point drifts along the normal by a slow noise; `lift` thins the drift near the
  // ends so the stroke starts and stops cleanly.
  function trace(el, { seed = 1, amp = 1, step = 5, shift = 0 } = {}) {
    const len = el.getTotalLength();
    const n = Math.max(24, Math.round(len / step));
    let d = '';
    let prev = el.getPointAtLength(0);
    for (let i = 0; i <= n; i++) {
      const s = (i / n) * len;
      const p = el.getPointAtLength(s);
      const q = el.getPointAtLength(Math.min(len, s + 1));
      let tx = q.x - p.x, ty = q.y - p.y;
      if (tx === 0 && ty === 0) { tx = p.x - prev.x; ty = p.y - prev.y; }
      const tl = Math.hypot(tx, ty) || 1;
      const nx = -ty / tl, ny = tx / tl;
      const edge = Math.min(1, s / 40, (len - s) / 40);
      const o = (noise1(s / 90, seed) * 0.7 + noise1(s / 23, seed + 9) * 0.3) * amp * edge + shift;
      d += (i ? 'L' : 'M') + (p.x + nx * o).toFixed(1) + ',' + (p.y + ny * o).toFixed(1);
      prev = p;
    }
    return d;
  }

  // Draw one pencil + ink set into an <svg> holding .pencil, .ink and .ink--echo paths.
  function drawLine(svg, d, w, h) {
    svg.setAttribute('width', w); svg.setAttribute('height', h);
    svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
    const guide = document.createElementNS(SVGNS, 'path');
    guide.setAttribute('d', d);
    const pencil = svg.querySelector('.pencil');
    const [ink, echo] = svg.querySelectorAll('.ink');
    pencil.setAttribute('d', trace(guide, { seed: 3, amp: 2.4, step: 7 }));
    ink.setAttribute('d', trace(guide, { seed: 7, amp: 1.3, step: 4 }));
    echo.setAttribute('d', trace(guide, { seed: 12, amp: 1.6, step: 5, shift: 0.9 }));
    const lens = [ink.getTotalLength(), echo.getTotalLength()];
    [ink, echo].forEach((p, i) => { p.style.strokeDasharray = lens[i] + ' ' + (lens[i] + 10); });
    return { guide, ink, echo, lens, reveal(f) { ink.style.strokeDashoffset = lens[0] * (1 - f); echo.style.strokeDashoffset = lens[1] * (1 - f); } };
  }

  /* ================================================================ the pearl */
  // Renders are 900px squares: the pearl fills 71% of the width, centred at (0.498, 0.472).
  const FILL = 0.71, CX = 0.498, CY = 0.472, BOX = 400;
  const pearlEl = $('#pearl');
  const insideImg = $('.pearl__img--inside', pearlEl);
  const shadowEl = $('.pearl__shadow', pearlEl);
  const setFinish = (key) => { if (pearlEl.dataset.finish !== key) pearlEl.dataset.finish = key; };

  const anchors = $$('.pearl-anchor').map((el) => ({
    el,
    id: el.id,
    hidden: el.hasAttribute('data-hidden'),
    mobileHidden: el.hasAttribute('data-mobile-hidden'),
    shadow: el.hasAttribute('data-shadow') ? 1 : 0,
    inside: 0,
    x: 0, y: 0, r: 0, skip: false
  }));
  const anchorById = (id) => anchors.find((a) => a.id === id);
  const heroAnchor = anchorById('anchor-hero');
  const advAnchor = anchorById('anchor-advantage');
  const travellerAnchor = anchorById('anchor-process');

  const HOLD = 0.16;
  const stage = { x: 0, y: 0, r: 0, shadow: 0, inside: 0 };

  function sampleStage(vw, vh) {
    const c = vh * 0.5;
    const narrow = vw <= 900;
    let prev = null, next = null, pd = -Infinity, nd = Infinity;
    for (const a of anchors) {
      const hidden = a.hidden || (a.mobileHidden && narrow);
      if (a === travellerAnchor && travel.on) {
        // computed from the wave, so the pearl and the traveller never wait on a layout pass
        a.skip = false; a.x = travel.vx; a.y = travel.vy; a.r = travel.r;
      } else {
        const r = a.el.getBoundingClientRect();
        a.skip = !hidden && r.width === 0;
        if (a.skip) continue;
        a.x = r.left + r.width / 2;
        a.y = r.top + r.height / 2;
        a.r = hidden ? 0 : r.width / 2;
      }
      const d = a.y - c;
      if (d <= 0 && d > pd) { pd = d; prev = a; }
      if (d > 0 && d < nd) { nd = d; next = a; }
    }
    const A = prev || next, B = next || prev;
    if (!A) return;
    let t = 0;
    if (prev && next) t = smooth(HOLD, 1 - HOLD, -pd / (nd - pd));
    // the pearl lifts a little and shrinks mid-flight so it never sits on top of text while
    // travelling, and dives away quickly when the next chapter has no pearl
    const arc = 4 * t * (1 - t);
    stage.x = lerp(A.x, B.x, t);
    stage.y = lerp(A.y, B.y, t);
    if (A.r > 0 && B.r > 0) stage.r = lerp(A.r, B.r, t) * (1 - 0.6 * arc);
    else if (B.r === 0) stage.r = A.r * (1 - t) * (1 - t);
    else stage.r = B.r * t * t;
    stage.shadow = lerp(A.shadow, B.shadow, t) * (1 - arc);
    stage.inside = lerp(A.inside, B.inside, t) * (A.inside === B.inside ? 1 : 1 - arc);
  }

  // the opening: the horizon is inked from left to right and the pearl comes down onto it
  const opening = reduce ? { drop: 0, scale: 1, ink: 1 } : { drop: -1, scale: 0.86, ink: 0 };

  let last = { tx: null, ty: null, s: null, sh: null, ins: null, on: null };
  function writePearl() {
    const vh = innerHeight;
    let r = stage.r;
    let y = stage.y;
    // the drop only applies while the hero anchor is the one in view
    if (opening.drop !== 0 && heroAnchor) y += opening.drop * vh * 0.22;
    r *= opening.scale;
    const on = r > 0.5;
    if (on !== last.on) { last.on = on; pearlEl.classList.toggle('is-on', on); }
    if (!on) return;
    const S = (2 * r) / FILL;
    const s = S / BOX;
    const tx = stage.x - CX * S, ty = y - CY * S;
    const rs = Math.round(s * 1000) / 1000, rx = Math.round(tx * 10) / 10, ry = Math.round(ty * 10) / 10;
    if (rx !== last.tx || ry !== last.ty || rs !== last.s) {
      last.tx = rx; last.ty = ry; last.s = rs;
      pearlEl.style.transform = 'translate3d(' + rx + 'px,' + ry + 'px,0) scale(' + rs + ')';
    }
    // the contact shadow tightens as the pearl lands
    const sh = Math.round(stage.shadow * (1 - Math.min(1, Math.abs(opening.drop) * 2)) * 100) / 100;
    if (sh !== last.sh) { last.sh = sh; shadowEl.style.opacity = sh; }
    const ins = Math.round(stage.inside * 100) / 100;
    if (ins !== last.ins) { last.ins = ins; insideImg.style.opacity = ins; }
  }

  function frame() {
    const vw = innerWidth, vh = innerHeight;
    readTraveller();
    if (advAnchor) advAnchor.inside = adv.inside;
    sampleStage(vw, vh);
    writeTraveller();
    writePearl();
  }
  gsap.ticker.add(frame);

  /* ================================================================ hero horizon */
  const heroEl = $('.hero');
  const horizonSvg = $('#horizon');
  let horizon = null;
  function buildHorizon() {
    if (!horizonSvg || !heroAnchor) return;
    const hr = heroEl.getBoundingClientRect();
    const ar = heroAnchor.el.getBoundingClientRect();
    const W = hr.width;
    // the pearl rests on the line: its lowest point is the anchor's bottom edge
    const y0 = ar.bottom - hr.top - 1;
    const mid = ar.left + ar.width / 2 - hr.left;
    horizonSvg.style.top = (y0 - 20) + 'px';
    // a long, nearly level line that dips very slightly where the pearl sits on it
    const d = 'M' + (-10) + ',22 C' + (mid * 0.5) + ',21 ' + (mid - ar.width) + ',20.4 ' + mid + ',20.6 S' + (W * 0.98) + ',21.6 ' + (W + 10) + ',20.8';
    horizon = drawLine(horizonSvg, d, W, 40);
    horizon.reveal(opening.ink);
  }

  /* ================================================================ opening */
  function playOpening() {
    buildHorizon();
    if (reduce) { root.classList.remove('is-loading'); return; }
    gsap.set('.hero__title .line > *', { clearProps: 'transform' });
    if (lenis) lenis.stop();
    let seen = false;
    try { seen = sessionStorage.getItem('lp-intro') === '1'; sessionStorage.setItem('lp-intro', '1'); } catch (e) { /* storage blocked */ }

    const tl = gsap.timeline();
    tl.to(opening, { ink: 1, duration: 1.5, ease: 'power2.inOut', onUpdate: () => horizon && horizon.reveal(opening.ink) }, 0.1)
      .to(opening, { drop: 0, duration: 1.15, ease: 'bounce.out' }, 0.55)
      .to(opening, { scale: 1, duration: 1.2, ease: 'power3.out' }, 0.55)
      .fromTo('.hero__title .line > *', { y: 0, yPercent: 110 }, { y: 0, yPercent: 0, duration: 1.3, stagger: 0.14, ease: 'expo.out' }, 0.9)
      .fromTo(['.hero__sub', '.hero__ctas'], { autoAlpha: 0 }, { autoAlpha: 1, duration: 1.1, stagger: 0.12, ease: 'power2.out' }, 1.25)
      .fromTo('.nav', { autoAlpha: 0 }, { autoAlpha: 1, duration: 1.1, ease: 'power2.out' }, 1.35)
      .add(() => root.classList.remove('is-loading'), 0.95)
      .add(() => { if (lenis) lenis.start(); }, 1.1);
    if (seen) tl.timeScale(1.8);
  }

  // Start once the fonts and the first pearl are in (each with a ceiling).
  const fontsReady = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
  const within = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(r, ms))]);
  const firstPearl = $('.pearl__img--akoya', pearlEl);
  const pearlReady = firstPearl.decode ? firstPearl.decode().catch(() => {}) : Promise.resolve();
  Promise.all([within(fontsReady, 1400), within(pearlReady, 1600)]).then(playOpening);
  fontsReady.then(() => ScrollTrigger.refresh());

  const mm = gsap.matchMedia();

  /* ================================================================ work */
  // Each printed site scrolls through its real page while the proof crosses the screen.
  if (!reduce) {
    $$('.project').forEach((card) => {
      const screen = $('.proof__screen', card);
      const img = $('img', screen);
      gsap.fromTo(img, { y: 0 }, {
        y: () => -Math.max(0, img.offsetHeight - screen.offsetHeight), ease: 'none',
        scrollTrigger: { trigger: screen, start: 'top 72%', end: 'bottom 18%', scrub: 0.6, invalidateOnRefresh: true }
      });
    });
  }

  /* ================================================================ outside / inside */
  const adv = { inside: reduce ? 1 : 0 };
  if (!reduce) {
    mm.add('(min-width: 1101px)', () => {
      gsap.set(['.adv-col--in .adv-title', '.adv-col--in li'], { autoAlpha: 0 });
      gsap.set('.adv-body', { autoAlpha: 0 });
      gsap.timeline({ scrollTrigger: { trigger: '.advantage', start: 'top top', end: '+=150%', pin: true, scrub: 1 } })
        .to(adv, { inside: 1, duration: 0.6, ease: 'power1.inOut' }, 0.15)
        .to('.adv-col--in .adv-title', { autoAlpha: 1, duration: 0.3 }, 0.4)
        .to('.adv-col--in li', { autoAlpha: 1, duration: 0.2, stagger: 0.1 }, 0.55)
        .to('.adv-body', { autoAlpha: 1, duration: 0.3 }, 0.95)
        .to({}, { duration: 0.35 });
      return () => { adv.inside = 0; };
    });
    mm.add('(max-width: 1100px)', () => {
      gsap.to(adv, { inside: 1, ease: 'none', scrollTrigger: { trigger: '.adv-stage', start: 'top 75%', end: 'center 50%', scrub: true } });
    });
  }

  /* ================================================================ services */
  // The practice in the middle of the screen is the one in focus; the pearl beside it takes
  // that practice's finish. Outside the section it returns to its natural white.
  const practices = $$('.practice');
  practices.forEach((el) => {
    ScrollTrigger.create({
      trigger: el, start: 'top 55%', end: 'bottom 45%',
      onToggle: (self) => {
        if (!self.isActive) return;
        practices.forEach((p) => p.classList.toggle('is-active', p === el));
        setFinish(el.dataset.finish);
      }
    });
  });
  ScrollTrigger.create({
    trigger: '.services__list', start: 'top 55%', end: 'bottom 45%',
    onLeave: () => setFinish('akoya'),
    onLeaveBack: () => { setFinish('akoya'); practices.forEach((p) => p.classList.remove('is-active')); }
  });

  /* ================================================================ process */
  // Nodes alternate between the left and right edges, with vertical tangents so the line leaves
  // each node straight down before it swings across.
  const track = $('#process-track');
  const waveSvg = $('#process-wave');
  const traveller = $('#anchor-process');
  const steps = $$('.step');
  let wave = null;

  function buildWave() {
    if (!track) { wave = null; return; }
    const tr = track.getBoundingClientRect();
    const nodes = steps.map((s) => {
      const r = s.querySelector('.step__node').getBoundingClientRect();
      return { x: r.left + r.width / 2 - tr.left, y: r.top + r.height / 2 - tr.top };
    });
    const first = nodes[0], lastN = nodes[nodes.length - 1];
    const lead = Math.min(140, innerHeight * 0.16);
    const pts = [{ x: first.x, y: first.y - lead }, ...nodes, { x: lastN.x, y: lastN.y + lead * 0.8 }];
    let d = 'M' + pts[0].x + ',' + pts[0].y;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], h = (b.y - a.y) * 0.5;
      d += ' C' + a.x + ',' + (a.y + h) + ' ' + b.x + ',' + (b.y - h) + ' ' + b.x + ',' + b.y;
    }
    const lines = drawLine(waveSvg, d, track.clientWidth, track.scrollHeight);
    const g = lines.guide;
    const len = g.getTotalLength();
    const N = 400, xs = new Float32Array(N + 1), ys = new Float32Array(N + 1);
    for (let i = 0; i <= N; i++) { const p = g.getPointAtLength((i / N) * len); xs[i] = p.x; ys[i] = p.y; }
    wave = { xs, ys, N, lines, nodes: nodes.map((p) => p.y) };
    travel.wx = travel.wy = travel.wf = null;
  }

  const travel = { on: false, x: 0, y: 0, vx: 0, vy: 0, r: 20, f: 0, wx: null, wy: null, wf: null };
  // The pearl rides the line at the middle of the screen as the page scrolls under it.
  function readTraveller() {
    travel.on = !!wave;
    if (!wave) return;
    const tr = track.getBoundingClientRect();
    const { xs, ys, N } = wave;
    const target = innerHeight * 0.5 - tr.top;
    let lo = 0, hi = N;
    if (target <= ys[0]) hi = 0;
    else if (target >= ys[N]) lo = hi = N;
    else { while (hi - lo > 1) { const m = (lo + hi) >> 1; if (ys[m] < target) lo = m; else hi = m; } }
    const span = ys[hi] - ys[lo];
    const f = span > 0 ? (target - ys[lo]) / span : 0;
    travel.x = lerp(xs[lo], xs[hi], f);
    travel.y = lerp(ys[lo], ys[hi], f);
    travel.f = lerp(lo, hi, f) / N;
    travel.vx = tr.left + travel.x;
    travel.vy = tr.top + travel.y;
    travel.r = traveller.offsetWidth / 2;
  }
  function writeTraveller() {
    if (!wave) return;
    const x = Math.round(travel.x * 10) / 10, y = Math.round(travel.y * 10) / 10;
    if (x !== travel.wx || y !== travel.wy) {
      travel.wx = x; travel.wy = y;
      traveller.style.transform = 'translate(' + x + 'px,' + y + 'px)';
      steps.forEach((s, i) => s.classList.toggle('is-on', y >= wave.nodes[i] - 2));
    }
    const f = Math.round(travel.f * 1000) / 1000;
    if (f !== travel.wf) { travel.wf = f; wave.lines.reveal(f); }
  }

  buildWave();
  ScrollTrigger.addEventListener('refresh', () => { buildWave(); buildHorizon(); });

  /* ================================================================ nav */
  const navEl = $('#nav');
  const navLinks = $$('.nav__links a');
  ['work', 'services', 'process', 'founders'].forEach((id) => {
    const sec = $('#' + id);
    if (!sec) return;
    ScrollTrigger.create({
      trigger: sec, start: 'top 50%', end: 'bottom 50%',
      onToggle: (self) => navLinks.forEach((a) => {
        if (a.getAttribute('href') === '#' + id) a.setAttribute('aria-current', self.isActive ? 'true' : 'false');
      })
    });
  });
  ScrollTrigger.create({
    start: 0, end: 'max',
    onUpdate: (self) => {
      const y = self.scroll();
      navEl.classList.toggle('nav--scrolled', y > 40);
      if (!root.classList.contains('menu-open')) navEl.classList.toggle('nav--hidden', self.direction === 1 && y > innerHeight * 0.9);
    }
  });

  const burger = $('.nav__burger');
  const menu = $('#menu');
  function closeMenu() {
    if (!root.classList.contains('menu-open')) return;
    root.classList.remove('menu-open');
    burger.setAttribute('aria-expanded', 'false');
    burger.setAttribute('aria-label', burger.dataset.labelOpen);
    menu.hidden = true;
    if (lenis) lenis.start();
    burger.focus();
  }
  burger.addEventListener('click', () => {
    if (root.classList.contains('menu-open')) { closeMenu(); return; }
    root.classList.add('menu-open');
    navEl.classList.remove('nav--hidden');
    burger.setAttribute('aria-expanded', 'true');
    burger.setAttribute('aria-label', burger.dataset.labelClose);
    menu.hidden = false;
    if (lenis) lenis.stop();
    if (!reduce) gsap.from('#menu li', { yPercent: 40, opacity: 0, stagger: 0.05, duration: 0.8, ease: 'expo.out' });
    const first = $('#menu a'); if (first) first.focus({ preventScroll: true });
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });

  /* ================================================================ contact form */
  const form = $('#contact-form');
  if (form) {
    const status = $('#form-status');
    // messages come from data attributes so each language page carries its own
    const t = form.dataset;
    const fields = {
      name: { el: $('#f-name'), err: $('#f-name-err'), test: (v) => v.trim().length > 1, msg: t.errName },
      email: { el: $('#f-email'), err: $('#f-email-err'), test: (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()), msg: t.errEmail },
      message: { el: $('#f-msg'), err: $('#f-msg-err'), test: (v) => v.trim().length > 9, msg: t.errMsg }
    };
    Object.values(fields).forEach((f) => f.el.addEventListener('input', () => {
      if (f.test(f.el.value)) { f.err.textContent = ''; f.el.closest('.field').classList.remove('has-error'); f.el.removeAttribute('aria-invalid'); }
    }));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      let first = null;
      Object.values(fields).forEach((f) => {
        const ok = f.test(f.el.value);
        f.err.textContent = ok ? '' : f.msg;
        f.el.closest('.field').classList.toggle('has-error', !ok);
        if (ok) f.el.removeAttribute('aria-invalid'); else { f.el.setAttribute('aria-invalid', 'true'); f.el.setAttribute('aria-describedby', f.err.id); }
        if (!ok && !first) first = f.el;
      });
      if (first) { first.focus(); status.textContent = ''; status.classList.remove('is-ok'); return; }

      const data = new FormData(form);
      const needs = data.getAll('needs');
      const lines = [
        'Name: ' + data.get('name'),
        'Email: ' + data.get('email'),
        needs.length ? 'Needs: ' + needs.join(', ') : '',
        '',
        String(data.get('message'))
      ].filter((l, i) => l !== '' || i === 3);
      // TODO: enquiries open the visitor's email app; a form endpoint (Formspree, Resend) can replace this later.
      const href = 'mailto:arthur.fenoulhet@gmail.com?subject=' + encodeURIComponent(t.subject + ' ' + data.get('name')) + '&body=' + encodeURIComponent(lines.join('\n'));
      window.location.href = href;
      status.textContent = t.ok;
      status.classList.add('is-ok');
    });
  }

  /* ================================================================ housekeeping */
  window.addEventListener('load', () => ScrollTrigger.refresh());
})();
