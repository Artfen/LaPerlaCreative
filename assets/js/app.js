/*
 * LaPerla Creative: page choreography.
 *
 * The pearl is one object that travels through the whole page. Each section places an
 * invisible .pearl-anchor where the pearl should rest; every frame we find the anchor just
 * above and just below the middle of the viewport and blend between them, holding the pearl
 * on an anchor while it is centred. Everything is derived from scroll position, so the pearl
 * stays locked to the layout instead of lagging behind it.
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
  const canHover = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const hasGsap = !!(window.gsap && window.ScrollTrigger);

  if (!hasGsap) {
    // Without the animation runtime the page still reads top to bottom in plain CSS.
    root.classList.add('no-gl', 'js-ready');
    root.classList.remove('is-loading');
    const l = $('.loader'); if (l) l.style.display = 'none';
    return;
  }

  gsap.registerPlugin(ScrollTrigger);
  // the mobile address bar showing or hiding must not re-measure every pinned section
  ScrollTrigger.config({ ignoreMobileResize: true });
  root.classList.add('js-ready');
  const isTouch = matchMedia('(hover: none)').matches;

  /* ================================================================ smooth scroll */
  let lenis = null;
  if (!reduce && window.Lenis) {
    lenis = new Lenis({ lerp: 0.09, wheelMultiplier: 0.95, smoothWheel: true });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }

  function scrollToEl(target) {
    if (!target) return;
    if (lenis) lenis.scrollTo(target, { duration: 1.6, easing: (t) => 1 - Math.pow(1 - t, 4) });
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

  /* ================================================================ scene */
  const canvas = $('#gl');
  // if the browser drops the WebGL context, the CSS fallback takes over until it comes back
  const scene = window.PearlScene ? new PearlScene(canvas, {
    lost: () => root.classList.add('no-gl'),
    restored: () => root.classList.remove('no-gl'),
    failed: () => root.classList.add('no-gl')
  }) : null;
  const glOK = !!(scene && scene.supported);
  if (!glOK) root.classList.add('no-gl');

  const FINISHES = {
    akoya:    { base: [0.95, 0.93, 0.895], shade: [0.4, 0.36, 0.335], irid: 0.32, shift: 0.05, gloss: 1.0, name: 'Akoya', note: 'Classic white, rose overtone' },
    tahiti:   { base: [0.17, 0.2, 0.22], shade: [0.02, 0.028, 0.036], irid: 1.0, shift: 0.55, gloss: 1.3, name: 'Tahitian', note: 'Dark body, peacock overtone' },
    southsea: { base: [0.93, 0.79, 0.55], shade: [0.42, 0.29, 0.14], irid: 0.3, shift: 0.15, gloss: 1.05, name: 'South Sea', note: 'Golden body, satin lustre' },
    seaglass: { base: [0.6, 0.83, 0.81], shade: [0.1, 0.3, 0.32], irid: 0.45, shift: 0.35, gloss: 1.1, name: 'Sea Glass', note: 'Our brand finish, Atlantic tint' }
  };
  const mat = { base: FINISHES.akoya.base.slice(), shade: FINISHES.akoya.shade.slice(), irid: 0.32, shift: 0.05, gloss: 1 };
  let matTarget = FINISHES.akoya;

  const anchors = $$('.pearl-anchor').map((el) => ({
    el,
    id: el.id,
    hidden: el.hasAttribute('data-hidden'),
    mobileHidden: el.hasAttribute('data-mobile-hidden'),
    lines: parseFloat(el.dataset.lines || '0'),
    lineStart: parseFloat(el.dataset.linestart || '0'),
    rings: parseFloat(el.dataset.rings || '0'),
    amp: el.dataset.amp ? parseFloat(el.dataset.amp) : 1,
    digital: 0,
    x: 0, y: 0, r: 0, skip: false
  }));
  const anchorById = (id) => anchors.find((a) => a.id === id);
  const advAnchor = anchorById('anchor-advantage');

  const travellerAnchor = anchorById('anchor-process');

  const HOLD = 0.16;
  const stage = { x: 0, y: 0, r: 0, lines: 0, lineStart: 0, rings: 0, amp: 1, digital: 0 };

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
      a.ls = a.lineStart * vw;
      const d = a.y - c;
      if (d <= 0 && d > pd) { pd = d; prev = a; }
      if (d > 0 && d < nd) { nd = d; next = a; }
    }
    const A = prev || next, B = next || prev;
    if (!A) return;
    let t = 0;
    if (prev && next) t = smooth(HOLD, 1 - HOLD, -pd / (nd - pd));
    stage.x = lerp(A.x, B.x, t);
    stage.y = lerp(A.y, B.y, t);
    // the pearl dips smaller mid-flight so it never sits on top of text while travelling,
    // and dives away quickly when the next chapter has no pearl
    const arc = 4 * t * (1 - t);
    if (A.r > 0 && B.r > 0) stage.r = lerp(A.r, B.r, t) * (1 - 0.66 * arc);
    else if (B.r === 0) stage.r = A.r * (1 - t) * (1 - t);
    else stage.r = B.r * t * t;
    stage.lines = lerp(A.lines, B.lines, t);
    stage.lineStart = lerp(A.ls, B.ls, t);
    stage.rings = lerp(A.rings, B.rings, t);
    stage.amp = lerp(A.amp, B.amp, t);
    stage.digital = lerp(A.digital, B.digital, t) * (A.digital === B.digital ? 1 : 1 - arc);
  }

  const pointer = { x: innerWidth * 0.72, y: innerHeight * 0.45, sx: innerWidth * 0.72, sy: innerHeight * 0.45, lx: 0, ly: 0, speed: 0, r: 0 };
  window.addEventListener('pointermove', (e) => { pointer.x = e.clientX; pointer.y = e.clientY; }, { passive: true });

  const introState = { fly: reduce ? 0 : 1, lines: reduce ? 1 : 0 };
  let loaderPearl = null;

  const practicesEl = $('#practices');
  const panelEl = $('#contact-panel');
  const navEl = $('#nav');
  const themeMeta = $('meta[name="theme-color"]');
  let boxR = 20;
  const measure = () => { boxR = parseFloat(getComputedStyle(panelEl).borderTopLeftRadius) || 20; };
  measure();

  const perf = { dts: [], fpsHist: [], lastCheck: 0, started: performance.now() };
  let time = 2.0, phase = 0, boost = 0, tiltX = 0, tiltY = 0, last = performance.now();
  let lastScrollY = window.scrollY, lastActive = performance.now(), frameNo = 0, navLight = null;

  function frame() {
    const now = performance.now();
    const dt = Math.min(64, now - last);
    last = now;
    frameNo++;
    const vw = innerWidth, vh = innerHeight;

    // ---- reads (layout is clean at this point in the frame)
    const sy = window.scrollY;
    const vel = Math.abs(sy - lastScrollY) * (16.7 / Math.max(dt, 1));
    lastScrollY = sy;
    readTraveller();
    if (advAnchor) advAnchor.digital = adv.digital;
    sampleStage(vw, vh);
    const shore = practicesEl.getBoundingClientRect().top;
    const box = panelEl.getBoundingClientRect();

    // ---- writes
    writeTraveller();
    const navMid = 36;
    const light = shore < navMid && !(box.top < navMid && box.bottom > navMid) && !root.classList.contains('menu-open');
    if (light !== navLight) {
      navLight = light;
      navEl.classList.toggle('nav--light', light);
      if (themeMeta) themeMeta.setAttribute('content', light ? '#F7F5EF' : '#081B29');
    }
    tickHeat();

    // the intro hands the pearl over from the loader to the hero
    let px = stage.x, py = stage.y, pr = stage.r;
    if (introState.fly > 0 && loaderPearl) {
      const f = introState.fly;
      px = lerp(px, loaderPearl.x, f); py = lerp(py, loaderPearl.y, f); pr = lerp(pr, loaderPearl.r, f);
    }

    // cursor: an obstacle in the flow that grows with speed and settles when still
    const mdx = pointer.x - pointer.lx, mdy = pointer.y - pointer.ly;
    pointer.lx = pointer.x; pointer.ly = pointer.y;
    const sp = Math.hypot(mdx, mdy) * (16.7 / Math.max(dt, 1));
    pointer.speed += (sp - pointer.speed) * 0.1;
    pointer.r += ((reduce ? 0 : Math.min(64, pointer.speed * 2.1)) - pointer.r) * 0.07;
    pointer.sx += (pointer.x - pointer.sx) * 0.18;
    pointer.sy += (pointer.y - pointer.sy) * 0.18;

    const tx = reduce ? 0 : clamp((pointer.sx - px) / vw, -1, 1);
    const ty = reduce ? 0 : clamp((pointer.sy - py) / vh, -1, 1);
    tiltX += (tx - tiltX) * 0.05;
    tiltY += (ty - tiltY) * 0.05;

    // scrolling (wheel or touch) makes the water surge
    boost += (Math.min(vel / 28, 1.6) - boost) * 0.06;
    if (!reduce) {
      time += dt / 1000;
      phase += (dt / 1000) * (0.55 + boost * 2.4);
    }

    // finish transitions
    const k = 1 - Math.pow(0.0025, dt / 1000);
    let settling = 0;
    for (let i = 0; i < 3; i++) {
      settling += Math.abs(matTarget.base[i] - mat.base[i]);
      mat.base[i] += (matTarget.base[i] - mat.base[i]) * k;
      mat.shade[i] += (matTarget.shade[i] - mat.shade[i]) * k;
    }
    mat.irid += (matTarget.irid - mat.irid) * k;
    mat.shift += (matTarget.shift - mat.shift) * k;
    mat.gloss += (matTarget.gloss - mat.gloss) * k;

    perf.dts.push(dt); if (perf.dts.length > 60) perf.dts.shift();
    if (!glOK || !scene.supported) return;

    // On phones, once nothing is moving, the ambient water renders at half rate to save battery.
    if (vel > 0.5 || pointer.speed > 0.5 || settling > 0.002 || introState.fly > 0) lastActive = now;
    if (isTouch && now - lastActive > 1200 && frameNo % 2) return;

    // theme at the pearl's centre, eased across the tide line and the panel edge
    const inBox = px > box.left && px < box.right && py > box.top && py < box.bottom;
    const thP = inBox ? 0 : smooth(-40, 40, py - shore);

    scene.render({
      time, phase,
      x: px, y: py, r: pr,
      mx: pointer.sx, my: pointer.sy, mr: pointer.r,
      lines: stage.lines, lineStart: stage.lineStart, lineReveal: introState.lines,
      amp: stage.amp * (1 + boost * 0.9),
      rings: stage.rings * (1 - introState.fly),
      digital: stage.digital,
      shore, box: [box.left, box.top, box.width, box.height], boxR, thP,
      mat, tiltX, tiltY
    });

    // Adaptive resolution. A steady ~33ms means the browser caps the frame rate (low power
    // mode), not that the GPU is struggling, so that case is left alone.
    if (now - perf.started > (isTouch ? 2500 : 4000) && now - perf.lastCheck > 2000) {
      perf.lastCheck = now;
      const n = perf.dts.length;
      const avg = perf.dts.reduce((a, v) => a + v, 0) / n;
      const sd = Math.sqrt(perf.dts.reduce((a, v) => a + (v - avg) * (v - avg), 0) / n);
      const capped = sd < 2 && Math.abs(avg - 33.3) < 2;
      if (avg > 24 && !capped && scene.ok && scene.quality > 0.5) { scene.quality *= 0.82; scene.resize(true); }
    }
  }

  gsap.ticker.add(frame);
  window.addEventListener('resize', () => { measure(); if (glOK && scene.ok) scene.resize(); }, { passive: true });

  /* ================================================================ text splitting */
  function splitWords(el) {
    const out = [];
    const walk = (node) => {
      Array.from(node.childNodes).forEach((n) => {
        if (n.nodeType === 3) {
          const frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach((part) => {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(' ')); return; }
            const w = document.createElement('span'); w.className = 'w';
            const i = document.createElement('span'); i.textContent = part;
            w.appendChild(i); frag.appendChild(w); out.push(i);
          });
          node.replaceChild(frag, n);
        } else if (n.nodeType === 1 && n.tagName !== 'BR') {
          walk(n);
        }
      });
    };
    walk(el);
    return out;
  }

  /* ================================================================ intro */
  function startIntro() {
    if (reduce) {
      gsap.set('.loader', { autoAlpha: 0 });
      root.classList.remove('is-loading');
      return;
    }
    if (lenis) lenis.stop();
    const lp = $('.loader__pearl').getBoundingClientRect();
    loaderPearl = { x: lp.left + lp.width / 2, y: lp.top + lp.height / 2, r: lp.width / 2 };

    gsap.set('.hero__title .line > *', { yPercent: 118 });
    gsap.set(['.hero .eyebrow', '.hero__sub', '.hero__ctas'], { autoAlpha: 0, y: 28 });
    gsap.set('.nav', { autoAlpha: 0, y: -18 });

    let seen = false;
    try { seen = sessionStorage.getItem('lp-intro') === '1'; sessionStorage.setItem('lp-intro', '1'); } catch (e) { /* storage blocked */ }

    const tl = gsap.timeline({ defaults: { ease: 'expo.out' } });
    tl.to('.loader__orbit', { strokeDashoffset: 0, duration: 0.95, ease: 'power2.inOut' }, 0)
      .to('.loader__word', { opacity: 1, duration: 0.8, ease: 'power2.out' }, 0.15)
      .to('.loader__pearl', { opacity: glOK ? 0 : 1, duration: 0.01 }, 1.05)
      .to('.loader', { autoAlpha: 0, duration: 0.7, ease: 'power2.inOut' }, 1.05)
      .to(introState, { fly: 0, duration: 1.9, ease: 'expo.inOut' }, 1.1)
      .to(introState, { lines: 1, duration: 2.6, ease: 'power2.inOut' }, 1.4)
      .to('.hero__title .line > *', { yPercent: 0, duration: 1.4, stagger: 0.12 }, 1.2)
      .to(['.hero .eyebrow', '.hero__sub', '.hero__ctas'], { autoAlpha: 1, y: 0, duration: 1.2, stagger: 0.09 }, 1.45)
      .to('.nav', { autoAlpha: 1, y: 0, duration: 1.2 }, 1.55)
      .add(() => { if (lenis) lenis.start(); root.classList.remove('is-loading'); }, 1.4);
    if (seen) tl.timeScale(2.2);
  }

  let introStarted = false;
  const go = () => { if (introStarted) return; introStarted = true; startIntro(); };
  const fontsReady = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
  fontsReady.then(go);
  setTimeout(go, 2200);
  // late font swaps change text heights, so pinned sections are measured again
  fontsReady.then(() => ScrollTrigger.refresh());

  /* ================================================================ reveals */
  $$('[data-split]').forEach((el) => {
    const words = splitWords(el);
    if (reduce) return;
    gsap.set(words, { yPercent: 115 });
    ScrollTrigger.create({
      trigger: el, start: 'top 86%', once: true,
      onEnter: () => gsap.to(words, { yPercent: 0, duration: 1.35, stagger: 0.045, ease: 'expo.out' })
    });
  });

  if (!reduce) {
    gsap.set('[data-reveal]', { autoAlpha: 0, y: 44 });
    ScrollTrigger.batch('[data-reveal]', {
      start: 'top 90%', once: true,
      onEnter: (batch) => gsap.to(batch, { autoAlpha: 1, y: 0, duration: 1.3, stagger: 0.09, ease: 'expo.out', overwrite: true })
    });
  }

  // manifesto: the three disciplines arrive one at a time, at reading pace
  if (!reduce) {
    $$('.pillar').forEach((el) => {
      gsap.timeline({ scrollTrigger: { trigger: el, start: 'top 90%', end: 'top 62%', scrub: 0.6 } })
        .from(el.querySelector('.pillar__word'), { xPercent: -6, autoAlpha: 0, ease: 'power2.out', duration: 1 })
        .from(el.querySelector('.pillar__line'), { y: 14, autoAlpha: 0, ease: 'power2.out', duration: 0.7 }, 0.35);
    });
  }

  // footer wordmark rises letter by letter
  const mark = $('.footer__mark span');
  if (mark && !reduce) {
    const chars = mark.textContent.split('');
    mark.textContent = '';
    chars.forEach((c) => { const s = document.createElement('span'); s.className = 'ch'; s.textContent = c; mark.appendChild(s); });
    gsap.from('.footer__mark .ch', {
      yPercent: 70, autoAlpha: 0, stagger: 0.05, duration: 1.4, ease: 'expo.out',
      scrollTrigger: { trigger: '.footer__mark', start: 'top 92%', once: true }
    });
  }

  /* ================================================================ chapters */
  const mm = gsap.matchMedia();
  const adv = { digital: reduce ? 1 : 0 };
  const phaseItems = $$('.phases li');
  const setPhases = (n) => phaseItems.forEach((li, i) => li.classList.toggle('is-on', i < n));
  if (reduce) setPhases(4);

  if (!reduce) {
    // Origin: a short dwell while the coordinates orbit the pearl
    mm.add('(min-width: 901px)', () => {
      gsap.timeline({ scrollTrigger: { trigger: '.origin', start: 'top top', end: '+=110%', pin: true, scrub: 1 } })
        .fromTo('.origin__text', { rotate: -24 }, { rotate: 48, ease: 'none', duration: 1 }, 0)
        .fromTo('.origin__ring', { scale: 0.94 }, { scale: 1.04, ease: 'none', duration: 1 }, 0);
    });
    mm.add('(max-width: 900px)', () => {
      gsap.fromTo('.origin__text', { rotate: -30 }, { rotate: 30, ease: 'none', scrollTrigger: { trigger: '.origin', start: 'top bottom', end: 'bottom top', scrub: true } });
    });

    // Advantage: scroll scans the pearl from nacre to its digital interior
    mm.add('(min-width: 1101px)', () => {
      gsap.set(['.adv-col--in .adv-title', '.adv-col--in li'], { autoAlpha: 0, x: 36 });
      gsap.set('.adv-body', { autoAlpha: 0, y: 20 });
      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: '.advantage', start: 'top top', end: '+=230%', pin: true, scrub: 1,
          onUpdate: (self) => setPhases(Math.floor(smooth(0.6, 0.97, self.progress) * 4 + 0.001))
        }
      });
      tl.to(adv, { digital: 1, duration: 1, ease: 'power1.inOut' }, 0.12)
        .to('.adv-col--in .adv-title', { autoAlpha: 1, x: 0, duration: 0.3, ease: 'power2.out' }, 0.38)
        .to('.adv-col--in li', { autoAlpha: 1, x: 0, duration: 0.24, stagger: 0.13, ease: 'power2.out' }, 0.52)
        .to('.adv-body', { autoAlpha: 1, y: 0, duration: 0.3 }, 1.05)
        .to({}, { duration: 0.55 });
      return () => { adv.digital = 0; };
    });
    mm.add('(max-width: 1100px)', () => {
      gsap.to(adv, { digital: 1, ease: 'none', scrollTrigger: { trigger: '.adv-stage', start: 'top 85%', end: 'bottom 45%', scrub: true } });
      ScrollTrigger.create({ trigger: '.adv-foot', start: 'top 85%', end: 'bottom 50%', onUpdate: (s) => setPhases(Math.ceil(s.progress * 4)) , onLeave: () => setPhases(4) });
    });
  }

  /* ---------------------------------------------------------------- practices */
  const pItems = $$('.pnav__item');
  function setPractice(key) { pItems.forEach((li) => li.classList.toggle('is-active', li.dataset.practice === key)); }
  $$('.panel').forEach((panel) => {
    ScrollTrigger.create({
      trigger: panel, start: 'top 55%', end: 'bottom 55%',
      onToggle: (self) => { if (self.isActive) setPractice(panel.dataset.practice); }
    });
  });
  $$('.pnav__item button').forEach((b) => b.addEventListener('click', () => scrollToEl($('#' + b.dataset.goto))));

  /* ---------------------------------------------------------------- process */
  const track = $('#process-track');
  const waveSvg = $('#process-wave');
  const waveBg = $('.process__wave-bg');
  const waveFg = $('.process__wave-fg');
  const traveller = $('#anchor-process');
  const steps = $$('.step');
  let wave = null;

  function buildWave() {
    if (!track || innerWidth <= 900) { wave = null; return; }
    const W = track.scrollWidth, H = track.clientHeight;
    const intro = $('.process__intro'), outro = $('.process__outro');
    const pts = [{ x: intro.offsetLeft + intro.offsetWidth * 0.62, y: H * 0.51 }];
    steps.forEach((s, i) => pts.push({ x: s.offsetLeft + s.offsetWidth / 2, y: H * (i % 2 ? 0.62 : 0.4) }));
    pts.push({ x: outro.offsetLeft + outro.offsetWidth * 0.12, y: H * 0.51 });
    let d = 'M' + pts[0].x + ',' + pts[0].y;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], h = (b.x - a.x) * 0.5;
      d += ' C' + (a.x + h) + ',' + a.y + ' ' + (b.x - h) + ',' + b.y + ' ' + b.x + ',' + b.y;
    }
    waveSvg.setAttribute('width', W); waveSvg.setAttribute('height', H);
    waveSvg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    waveBg.setAttribute('d', d); waveFg.setAttribute('d', d);
    const len = waveFg.getTotalLength();
    const N = 360, xs = new Float32Array(N + 1), ys = new Float32Array(N + 1);
    for (let i = 0; i <= N; i++) { const p = waveFg.getPointAtLength((i / N) * len); xs[i] = p.x; ys[i] = p.y; }
    waveFg.style.strokeDasharray = len;
    wave = { len, xs, ys, N, nodes: pts.slice(1, -1).map((p) => p.x) };
  }

  const travel = { on: false, x: 0, y: 0, vx: 0, vy: 0, r: 17, f: 0, wx: null, wy: null, wf: null };
  function readTraveller() {
    travel.on = !!wave;
    if (!wave) return;
    const tx = gsap.getProperty(track, 'x') || 0;
    const target = innerWidth * 0.5 - tx;
    const { xs, ys, N } = wave;
    let lo = 0, hi = N;
    if (target <= xs[0]) hi = 0;
    else if (target >= xs[N]) lo = hi = N;
    else { while (hi - lo > 1) { const m = (lo + hi) >> 1; if (xs[m] < target) lo = m; else hi = m; } }
    const span = xs[hi] - xs[lo];
    const f = span > 0 ? (target - xs[lo]) / span : 0;
    travel.x = lerp(xs[lo], xs[hi], f);
    travel.y = lerp(ys[lo], ys[hi], f);
    travel.f = lerp(lo, hi, f) / N;
    const tr = track.getBoundingClientRect();
    travel.vx = tr.left + travel.x;
    travel.vy = tr.top + travel.y;
  }
  function writeTraveller() {
    if (!wave) return;
    const x = Math.round(travel.x * 10) / 10, y = Math.round(travel.y * 10) / 10;
    if (x !== travel.wx || y !== travel.wy) {
      travel.wx = x; travel.wy = y;
      traveller.style.transform = 'translate(' + x + 'px,' + y + 'px)';
      steps.forEach((s, i) => s.classList.toggle('is-on', x >= wave.nodes[i] - 2));
    }
    const f = Math.round(travel.f * 1000) / 1000;
    if (f !== travel.wf) { travel.wf = f; waveFg.style.strokeDashoffset = wave.len * (1 - f); }
  }

  mm.add('(min-width: 901px)', () => {
    buildWave();
    const dist = () => track.scrollWidth - innerWidth;
    const tw = gsap.to(track, {
      x: () => -dist(), ease: 'none',
      scrollTrigger: {
        trigger: '.process', start: 'top top', end: () => '+=' + dist(),
        pin: true, scrub: reduce ? true : 1, invalidateOnRefresh: true, anticipatePin: 1
      }
    });
    ScrollTrigger.addEventListener('refresh', buildWave);
    return () => { ScrollTrigger.removeEventListener('refresh', buildWave); tw.kill(); gsap.set(track, { x: 0 }); wave = null; };
  });
  mm.add('(max-width: 900px)', () => {
    steps.forEach((s) => ScrollTrigger.create({ trigger: s, start: 'top 75%', onEnter: () => s.classList.add('is-on') }));
  });

  /* ================================================================ nav */
  const navLinks = $$('.nav__links a');
  ['studio', 'practices', 'process', 'founders'].forEach((id) => {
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
    burger.setAttribute('aria-label', 'Open menu');
    menu.hidden = true;
    if (lenis) lenis.start();
    burger.focus();
  }
  burger.addEventListener('click', () => {
    if (root.classList.contains('menu-open')) { closeMenu(); return; }
    root.classList.add('menu-open');
    navEl.classList.remove('nav--hidden');
    burger.setAttribute('aria-expanded', 'true');
    burger.setAttribute('aria-label', 'Close menu');
    menu.hidden = false;
    if (lenis) lenis.stop();
    if (!reduce) gsap.from('#menu li', { yPercent: 60, opacity: 0, stagger: 0.06, duration: 0.9, ease: 'expo.out' });
    const first = $('#menu a'); if (first) first.focus({ preventScroll: true });
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });

  /* ================================================================ magnetic buttons */
  if (canHover && !reduce) {
    $$('.magnetic').forEach((el) => {
      const xTo = gsap.quickTo(el, 'x', { duration: 0.6, ease: 'power3.out' });
      const yTo = gsap.quickTo(el, 'y', { duration: 0.6, ease: 'power3.out' });
      el.addEventListener('pointermove', (e) => {
        const r = el.getBoundingClientRect();
        xTo((e.clientX - (r.left + r.width / 2)) * 0.22);
        yTo((e.clientY - (r.top + r.height / 2)) * 0.32);
      });
      el.addEventListener('pointerleave', () => { xTo(0); yTo(0); });
    });
  }

  /* ================================================================ toast */
  const toastEl = $('#toast');
  let toastTimer = 0;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('is-on'), 2200);
  }

  /* ================================================================ demo: finishes */
  const finishBtns = $$('[data-finish]');
  finishBtns.forEach((b) => b.addEventListener('click', () => {
    const f = FINISHES[b.dataset.finish];
    if (!f) return;
    matTarget = f;
    finishBtns.forEach((o) => { const on = o === b; o.classList.toggle('is-on', on); o.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    $('#finish-name').textContent = f.name;
    $('#finish-note').textContent = f.note;
    if (!glOK) toast('3D needs WebGL, which this browser has turned off.');
  }));

  /* ================================================================ demo: identity */
  $$('.sw').forEach((b) => b.addEventListener('click', () => {
    const hex = b.dataset.hex;
    const done = () => toast('Copied ' + hex);
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(hex).then(done, () => toast(hex));
    else toast(hex);
  }));
  const wght = $('#wght'), specimen = $('#specimen'), wVal = $('#wght-val');
  if (wght) {
    const applyW = () => {
      const v = wght.value;
      specimen.style.fontVariationSettings = '"wght" ' + v;
      specimen.style.fontWeight = v;
      wVal.textContent = v;
    };
    wght.addEventListener('input', applyW);
    applyW();
  }
  if (!reduce) {
    const guides = $$('.construct__guides > *');
    const markParts = $$('.construct__mark circle:not(.construct__node)');
    [...guides, ...markParts].forEach((el) => {
      const len = el.getTotalLength ? el.getTotalLength() : 800;
      el.style.strokeDasharray = el.closest('.construct__guides') ? '3 4' : len;
      if (!el.closest('.construct__guides')) el.style.strokeDashoffset = len;
    });
    gsap.set(guides, { opacity: 0 });
    gsap.set('.construct__node', { scale: 0, transformOrigin: '50% 50%' });
    ScrollTrigger.create({
      trigger: '.construct', start: 'top 80%', once: true,
      onEnter: () => {
        gsap.to(guides, { opacity: 1, duration: 1, stagger: 0.08, ease: 'power2.out' });
        gsap.to(markParts, { strokeDashoffset: 0, duration: 2, ease: 'power3.inOut', delay: 0.4 });
        gsap.to('.construct__node', { scale: 1, duration: 1, ease: 'back.out(3)', delay: 2 });
      }
    });
  }

  /* ================================================================ demo: responsive component */
  const rzFrame = $('#rz-frame'), rzHandle = $('#rz-handle'), rzPx = $('#rz-px'), rzMode = $('#rz-mode');
  const listing = $('.listing');
  if (rzFrame) {
    const stageEl = rzFrame.parentElement;
    const maxW = () => stageEl.clientWidth - 32;
    let userSized = false;
    const setW = (w) => {
      w = clamp(w, 300, maxW());
      rzFrame.style.width = w + 'px';
      rzHandle.setAttribute('aria-valuenow', Math.round(w));
      rzHandle.setAttribute('aria-valuemax', Math.round(maxW()));
    };
    const ro = new ResizeObserver(() => {
      const w = Math.round(listing.getBoundingClientRect().width);
      rzPx.textContent = w;
      rzMode.textContent = w < 520 ? 'Phone' : w < 720 ? 'Tablet' : 'Desktop';
    });
    ro.observe(listing);
    rzHandle.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      userSized = true;
      gsap.killTweensOf(rzState);
      const startX = e.clientX, startW = rzFrame.getBoundingClientRect().width;
      rzHandle.setPointerCapture(e.pointerId);
      rzHandle.classList.add('is-drag');
      const move = (ev) => setW(startW + (ev.clientX - startX));
      const up = () => {
        rzHandle.classList.remove('is-drag');
        rzHandle.removeEventListener('pointermove', move);
        rzHandle.removeEventListener('pointerup', up);
        rzHandle.removeEventListener('pointercancel', up);
      };
      rzHandle.addEventListener('pointermove', move);
      rzHandle.addEventListener('pointerup', up);
      rzHandle.addEventListener('pointercancel', up);
    });
    rzHandle.addEventListener('keydown', (e) => {
      const cur = rzFrame.getBoundingClientRect().width;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { setW(cur - 24); userSized = true; e.preventDefault(); }
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { setW(cur + 24); userSized = true; e.preventDefault(); }
    });
    window.addEventListener('resize', () => { if (!userSized) rzFrame.style.width = ''; else setW(rzFrame.getBoundingClientRect().width); }, { passive: true });

    // a one-time hint that the frame can be resized
    const rzState = { w: 0 };
    if (!reduce) {
      ScrollTrigger.create({
        trigger: '.resizer', start: 'top 65%', once: true,
        onEnter: () => {
          if (userSized) return;
          rzState.w = maxW();
          gsap.timeline({ onUpdate: () => { if (!userSized) setW(rzState.w); }, onComplete: () => { if (!userSized) rzFrame.style.width = ''; } })
            .to(rzState, { w: 330, duration: 1.6, ease: 'power3.inOut', delay: 0.4 })
            .to(rzState, { w: () => maxW(), duration: 1.8, ease: 'power3.inOut', delay: 0.5 });
        }
      });
    }
    const cta = $('#listing-cta');
    cta.addEventListener('click', () => {
      const done = cta.classList.toggle('is-done');
      cta.querySelector('span').textContent = done ? 'Viewing requested' : 'Book a viewing';
      cta.querySelector('use').setAttribute('href', done ? '#i-check' : '#i-arrow-right');
    });
  }

  /* ================================================================ demo: live metrics */
  const mReq = $('#m-req'), mFps = $('#m-fps'), mFrame = $('#m-frame'), mDom = $('#m-dom'), mGlsl = $('#m-glsl'), mPx = $('#m-px'), mSpark = $('#m-spark'), mDraw = $('#m-draw');
  let metricsOn = false;
  ScrollTrigger.create({ trigger: '#panel-metrics', start: 'top bottom', end: 'bottom top', onToggle: (s) => { metricsOn = s.isActive; } });
  function readDom() {
    const nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
    if (nav && nav.domContentLoadedEventEnd) return Math.round(nav.domContentLoadedEventEnd);
    const t = performance.timing;
    return t && t.domContentLoadedEventEnd ? t.domContentLoadedEventEnd - t.navigationStart : 0;
  }
  mGlsl.textContent = glOK ? scene.glslLines : '0';
  if (!glOK) { mDraw.textContent = '0'; mFps.textContent = '-'; }
  setInterval(() => {
    if (!metricsOn || !perf.dts.length) return;
    const avg = perf.dts.reduce((s, v) => s + v, 0) / perf.dts.length;
    const fps = Math.min(240, Math.round(1000 / avg));
    perf.fpsHist.push(fps); if (perf.fpsHist.length > 40) perf.fpsHist.shift();
    if (glOK) {
      mFps.textContent = fps;
      mFrame.textContent = avg.toFixed(1);
      mPx.textContent = scene.pixels().toLocaleString('en-US');
    }
    mDom.textContent = readDom().toLocaleString('en-US');
    if (performance.getEntriesByType) mReq.textContent = performance.getEntriesByType('resource').length + 1;
    const top = Math.max(70, ...perf.fpsHist) * 1.1;
    const n = perf.fpsHist.length;
    mSpark.setAttribute('d', perf.fpsHist.map((v, i) => (i ? 'L' : 'M') + ((i / Math.max(1, n - 1)) * 240).toFixed(1) + ',' + (48 - (v / top) * 44).toFixed(1)).join(' '));
  }, 450);

  /* ================================================================ demo: attention heatmap */
  const attFrame = $('#att-frame'), heat = $('#att-heat'), pathSvg = $('#att-path');
  const GW = 96, GH = 64;
  const grid = new Float32Array(GW * GH);
  let heatDirty = false, heatActive = false, heatImg = null, hctx = null;
  if (heat) {
    heat.width = GW; heat.height = GH;
    hctx = heat.getContext('2d');
    heatImg = hctx.createImageData(GW, GH);
    ScrollTrigger.create({ trigger: attFrame, start: 'top bottom', end: 'bottom top', onToggle: (s) => { heatActive = s.isActive; } });

    const splat = (gx, gy, rad, amt) => {
      const r2 = rad * rad;
      const x0 = Math.max(0, Math.floor(gx - rad * 2)), x1 = Math.min(GW - 1, Math.ceil(gx + rad * 2));
      const y0 = Math.max(0, Math.floor(gy - rad * 2)), y1 = Math.min(GH - 1, Math.ceil(gy + rad * 2));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const d = (x - gx) * (x - gx) + (y - gy) * (y - gy);
        const i = y * GW + x;
        grid[i] = Math.min(1, grid[i] + amt * Math.exp(-d / r2));
      }
      heatDirty = true;
    };
    const toGrid = (cx, cy) => {
      const r = attFrame.getBoundingClientRect();
      return [((cx - r.left) / r.width) * GW, ((cy - r.top) / r.height) * GH];
    };
    attFrame.addEventListener('pointermove', (e) => { const [gx, gy] = toGrid(e.clientX, e.clientY); splat(gx, gy, 4.2, 0.05); });
    attFrame.addEventListener('pointerdown', (e) => { const [gx, gy] = toGrid(e.clientX, e.clientY); splat(gx, gy, 5, 0.3); });

    const gazeBtn = $('#att-gaze');
    const NS = 'http://www.w3.org/2000/svg';
    const clearPath = () => { pathSvg.innerHTML = ''; };
    gazeBtn.addEventListener('click', () => {
      const on = gazeBtn.getAttribute('aria-pressed') !== 'true';
      gazeBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
      clearPath();
      if (!on) return;
      const fr = attFrame.getBoundingClientRect();
      pathSvg.setAttribute('viewBox', '0 0 ' + fr.width + ' ' + fr.height);
      const pts = $$('[data-fix]', attFrame)
        .sort((a, b) => a.dataset.fix - b.dataset.fix)
        .map((el) => {
          const r = el.getBoundingClientRect();
          const big = el.classList.contains('mock__title');
          return { x: r.left - fr.left + r.width * (big ? 0.3 : 0.5), y: r.top - fr.top + r.height * 0.5, n: el.dataset.fix, el };
        });
      // the "predicted" map: fixations weighted by order
      pts.forEach((p, i) => splat((p.x / fr.width) * GW, (p.y / fr.height) * GH, 7 - i, 0.9 - i * 0.12));
      const line = document.createElementNS(NS, 'path');
      line.setAttribute('class', 'gz-line');
      line.setAttribute('d', pts.map((p, i) => (i ? 'L' : 'M') + p.x + ',' + p.y).join(' '));
      pathSvg.appendChild(line);
      const groups = pts.map((p) => {
        const g = document.createElementNS(NS, 'g');
        g.setAttribute('transform', 'translate(' + p.x + ',' + p.y + ')');
        const ring = document.createElementNS(NS, 'circle'); ring.setAttribute('class', 'gz-ring'); ring.setAttribute('r', 22);
        const dot = document.createElementNS(NS, 'circle'); dot.setAttribute('class', 'gz-dot'); dot.setAttribute('r', 12);
        const t = document.createElementNS(NS, 'text'); t.textContent = p.n;
        g.append(ring, dot, t);
        pathSvg.appendChild(g);
        return g;
      });
      if (!reduce) {
        const len = line.getTotalLength();
        gsap.fromTo(line, { strokeDashoffset: len, strokeDasharray: len }, { strokeDashoffset: 0, duration: 1.8, ease: 'power2.inOut', onComplete: () => { line.style.strokeDasharray = ''; } });
        gsap.from(groups, { scale: 0, transformOrigin: '0 0', duration: 0.7, stagger: 0.42, ease: 'back.out(2.2)' });
      }
    });
    $('#att-clear').addEventListener('click', () => {
      grid.fill(0); heatDirty = true; clearPath();
      gazeBtn.setAttribute('aria-pressed', 'false');
    });
  }

  function tickHeat() {
    if (!hctx || !heatActive) return;
    let any = false;
    for (let i = 0; i < grid.length; i++) { if (grid[i] > 0.002) { grid[i] *= 0.9975; any = true; } else grid[i] = 0; }
    if (!any && !heatDirty) return;
    heatDirty = false;
    const d = heatImg.data;
    for (let i = 0; i < grid.length; i++) {
      const v = grid[i];
      const t = smooth(0.15, 0.85, v);
      // sea glass -> sand -> deep sand, multiplied over the page
      const r = t < 0.5 ? lerp(124, 182, t * 2) : lerp(182, 120, (t - 0.5) * 2);
      const g = t < 0.5 ? lerp(196, 163, t * 2) : lerp(163, 92, (t - 0.5) * 2);
      const b = t < 0.5 ? lerp(192, 137, t * 2) : lerp(137, 60, (t - 0.5) * 2);
      const o = i * 4;
      d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = Math.min(255, smooth(0.01, 0.5, v) * 235);
    }
    hctx.putImageData(heatImg, 0, 0);
  }

  /* ================================================================ contact form */
  const form = $('#contact-form');
  if (form) {
    const status = $('#form-status');
    const fields = {
      name: { el: $('#f-name'), err: $('#f-name-err'), test: (v) => v.trim().length > 1, msg: 'Please tell us your name.' },
      email: { el: $('#f-email'), err: $('#f-email-err'), test: (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()), msg: 'Please enter a valid email address.' },
      message: { el: $('#f-msg'), err: $('#f-msg-err'), test: (v) => v.trim().length > 9, msg: 'A sentence or two about the project helps us reply properly.' }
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
        data.get('company') ? 'Company: ' + data.get('company') : '',
        needs.length ? 'Needs: ' + needs.join(', ') : '',
        data.get('budget') ? 'Budget: ' + data.get('budget') : '',
        '',
        String(data.get('message'))
      ].filter((l, i) => l !== '' || i === 5);
      // TODO: swap mailto for a form endpoint (Formspree, Resend, a serverless function) before launch.
      const href = 'mailto:hello@laperlacreative.com?subject=' + encodeURIComponent('Project enquiry from ' + data.get('name')) + '&body=' + encodeURIComponent(lines.join('\n'));
      window.location.href = href;
      status.textContent = 'Thank you. Your email app should open with the enquiry ready to send.';
      status.classList.add('is-ok');
    });
  }

  /* ================================================================ housekeeping */
  window.addEventListener('load', () => ScrollTrigger.refresh());
})();
