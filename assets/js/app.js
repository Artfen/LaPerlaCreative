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
  const isTouch = matchMedia('(hover: none)').matches;

  if (!(window.gsap && window.ScrollTrigger)) {
    // Without the animation runtime the page still reads top to bottom in plain CSS.
    root.classList.add('no-gl');
    root.classList.remove('is-loading');
    return;
  }

  gsap.registerPlugin(ScrollTrigger);
  // the mobile address bar showing or hiding must not re-measure every pinned section
  ScrollTrigger.config({ ignoreMobileResize: true });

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
    akoya:    { base: [0.95, 0.93, 0.895], shade: [0.4, 0.36, 0.335], irid: 0.32, shift: 0.05, gloss: 1.0 },
    tahiti:   { base: [0.17, 0.2, 0.22], shade: [0.02, 0.028, 0.036], irid: 1.0, shift: 0.55, gloss: 1.3 },
    seaglass: { base: [0.7, 0.84, 0.82], shade: [0.17, 0.31, 0.32], irid: 0.38, shift: 0.3, gloss: 1.05 }
  };
  const mat = { base: FINISHES.akoya.base.slice(), shade: FINISHES.akoya.shade.slice(), irid: 0.32, shift: 0.05, gloss: 1 };
  let matTarget = FINISHES.akoya;
  const setFinish = (key) => { matTarget = FINISHES[key] || FINISHES.akoya; };

  const anchors = $$('.pearl-anchor').map((el) => ({
    el,
    id: el.id,
    hidden: el.hasAttribute('data-hidden'),
    mobileHidden: el.hasAttribute('data-mobile-hidden'),
    lines: parseFloat(el.dataset.lines || '0'),
    lineStart: parseFloat(el.dataset.linestart || '0'),
    lineStartMobile: el.dataset.linestartMobile !== undefined ? parseFloat(el.dataset.linestartMobile) : null,
    rings: parseFloat(el.dataset.rings || '0'),
    amp: el.dataset.amp ? parseFloat(el.dataset.amp) : 1,
    digital: 0,
    x: 0, y: 0, r: 0, ls: 0, skip: false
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
      a.ls = (narrow && a.lineStartMobile !== null ? a.lineStartMobile : a.lineStart) * vw;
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

  // the opening: a horizon line, the pearl born on it, the water unfolding around it
  const opening = reduce || !glOK
    ? { reveal: 1, scale: 1, spread: 1, amp: 1, birth: 0, done: true }
    : { reveal: 0, scale: 0, spread: 0, amp: 0, birth: 0, done: false };

  const servicesEl = $('#services');
  const panelEl = $('#contact-panel');
  const navEl = $('#nav');
  const themeMeta = $('meta[name="theme-color"]');
  let boxR = 20;
  const measure = () => { boxR = parseFloat(getComputedStyle(panelEl).borderTopLeftRadius) || 20; };
  measure();

  const perf = { dts: [], lastCheck: 0, started: performance.now() };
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
    const shore = servicesEl.getBoundingClientRect().top;
    const box = panelEl.getBoundingClientRect();

    // ---- writes
    writeTraveller();
    const navMid = 38;
    const light = shore < navMid && !(box.top < navMid && box.bottom > navMid) && !root.classList.contains('menu-open');
    if (light !== navLight) {
      navLight = light;
      navEl.classList.toggle('nav--light', light);
      if (themeMeta) themeMeta.setAttribute('content', light ? '#F7F5EF' : '#081B29');
    }

    const px = stage.x, py = stage.y, pr = stage.r * opening.scale;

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
    const k = 1 - Math.pow(0.004, dt / 1000);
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
    if (vel > 0.5 || pointer.speed > 0.5 || settling > 0.002 || !opening.done) lastActive = now;
    if (isTouch && now - lastActive > 1200 && frameNo % 2) return;

    // theme at the pearl's centre, eased across the tide line and the panel edge
    const inBox = px > box.left && px < box.right && py > box.top && py < box.bottom;
    const thP = inBox ? 0 : smooth(-40, 40, py - shore);

    scene.render({
      time, phase,
      x: px, y: py, r: pr,
      mx: pointer.sx, my: pointer.sy, mr: pointer.r,
      lines: stage.lines, lineStart: stage.lineStart, lineReveal: opening.reveal,
      spread: opening.spread, birth: opening.birth,
      amp: stage.amp * opening.amp * (1 + boost * 0.9),
      rings: stage.rings * opening.spread,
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

  /* ================================================================ opening */
  function playOpening() {
    if (reduce) { root.classList.remove('is-loading'); return; }
    // the CSS pre-hide is a transform; clear it so GSAP owns the hero from here
    gsap.set('.hero__title .line > *', { clearProps: 'transform' });
    if (lenis) lenis.stop();
    let seen = false;
    try { seen = sessionStorage.getItem('lp-intro') === '1'; sessionStorage.setItem('lp-intro', '1'); } catch (e) { /* storage blocked */ }

    const tl = gsap.timeline({ onComplete: () => { opening.done = true; } });
    tl.to(opening, { reveal: 1, duration: 1.15, ease: 'power2.inOut' }, 0)
      .to(opening, { birth: 1, duration: 0.4, ease: 'power2.out' }, 0.5)
      .to(opening, { scale: 1, duration: 1.9, ease: 'expo.out' }, 0.55)
      .to(opening, { birth: 0, duration: 1.8, ease: 'power2.inOut' }, 0.9)
      .to(opening, { spread: 1, duration: 2.3, ease: 'power3.out' }, 0.8)
      .to(opening, { amp: 1, duration: 2.6, ease: 'power2.inOut' }, 0.8)
      .fromTo('.hero__title .line > *', { y: 0, yPercent: 115 }, { y: 0, yPercent: 0, duration: 1.45, stagger: 0.12, ease: 'expo.out' }, 0.95)
      .fromTo(['.hero__sub', '.hero__ctas'], { autoAlpha: 0, y: 22 }, { autoAlpha: 1, y: 0, duration: 1.25, stagger: 0.1, ease: 'expo.out' }, 1.25)
      .fromTo('.nav', { autoAlpha: 0, y: -14 }, { autoAlpha: 1, y: 0, duration: 1.25, ease: 'expo.out' }, 1.35)
      .add(() => root.classList.remove('is-loading'), 1.0)
      .add(() => { if (lenis) lenis.start(); }, 1.1);
    if (seen) tl.timeScale(1.8);
  }

  // Start once the fonts are in and the shader has built (each with a ceiling, so a slow
  // network or GPU never holds the page back).
  const fontsReady = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
  const within = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(r, ms))]);
  const shaderReady = new Promise((res) => {
    const t0 = performance.now();
    (function check() {
      if (!glOK || scene.ok || performance.now() - t0 > 1600) return res();
      requestAnimationFrame(check);
    })();
  });
  Promise.all([within(fontsReady, 1400), shaderReady]).then(playOpening);
  fontsReady.then(() => ScrollTrigger.refresh());

  /* ================================================================ reveals */
  $$('[data-split]').forEach((el) => {
    const words = splitWords(el);
    if (reduce) return;
    gsap.set(words, { yPercent: 115 });
    ScrollTrigger.create({
      trigger: el, start: 'top 86%', once: true,
      onEnter: () => gsap.to(words, { yPercent: 0, duration: 1.35, stagger: 0.05, ease: 'expo.out' })
    });
  });

  if (!reduce) {
    gsap.set('[data-reveal]', { autoAlpha: 0, y: 36 });
    ScrollTrigger.batch('[data-reveal]', {
      start: 'top 90%', once: true,
      onEnter: (batch) => gsap.to(batch, { autoAlpha: 1, y: 0, duration: 1.3, stagger: 0.1, ease: 'expo.out', overwrite: true })
    });
  }

  const mm = gsap.matchMedia();

  /* ================================================================ work */
  // Desktop: each card's screenshot scrolls through the real site while the card is on screen,
  // and a card eases back into the stack as the next one slides over it.
  const projects = $$('.project');
  if (!reduce) {
    mm.add('(min-width: 901px)', () => {
      const navH = () => parseFloat(getComputedStyle(root).getPropertyValue('--nav-h')) || 76;
      const gap = () => parseFloat(getComputedStyle($('.work__list')).rowGap) || 0;
      const stickAt = (i) => navH() + innerHeight * 0.025 + i * 16;
      projects.forEach((card, i) => {
        const screen = card.querySelector('.project__screen');
        const img = screen.querySelector('img');
        const last = i === projects.length - 1;
        // the site's hero shows as the card arrives; once it settles, the page scrolls through
        // until the next card covers it (the last card scrolls through as it passes)
        gsap.fromTo(img, { y: 0 }, {
          y: () => -Math.max(0, img.offsetHeight - screen.offsetHeight), ease: 'none',
          scrollTrigger: {
            trigger: card,
            start: () => last ? 'top 45%' : 'top ' + stickAt(i),
            end: () => '+=' + (last ? card.offsetHeight * 0.9 : card.offsetHeight + gap()),
            scrub: 0.6, invalidateOnRefresh: true
          }
        });
        gsap.fromTo(card.querySelector('.project__phone'), { y: 60 }, {
          y: -30, ease: 'none',
          scrollTrigger: { trigger: card, start: 'top bottom', end: () => '+=' + (card.offsetHeight + innerHeight), scrub: true, invalidateOnRefresh: true }
        });
        const next = projects[i + 1];
        if (!next) return;
        const covered = { trigger: next, start: 'top bottom', end: () => 'top ' + stickAt(i + 1), scrub: true, invalidateOnRefresh: true };
        gsap.to(card, { scale: 0.94, ease: 'none', scrollTrigger: covered });
        gsap.to(card.querySelector('.project__shade'), { opacity: 0.55, ease: 'none', scrollTrigger: { ...covered } });
      });
    });
  }

  /* ================================================================ outside / inside */
  const adv = { digital: reduce ? 1 : 0 };

  if (!reduce) {
    mm.add('(min-width: 1101px)', () => {
      gsap.set(['.adv-col--in .adv-title', '.adv-col--in li'], { autoAlpha: 0, x: 32 });
      gsap.set('.adv-body', { autoAlpha: 0, y: 16 });
      gsap.timeline({ scrollTrigger: { trigger: '.advantage', start: 'top top', end: '+=170%', pin: true, scrub: 1 } })
        .to(adv, { digital: 1, duration: 1, ease: 'power1.inOut' }, 0.1)
        .to('.adv-col--in .adv-title', { autoAlpha: 1, x: 0, duration: 0.3, ease: 'power2.out' }, 0.4)
        .to('.adv-col--in li', { autoAlpha: 1, x: 0, duration: 0.24, stagger: 0.12, ease: 'power2.out' }, 0.55)
        .to('.adv-body', { autoAlpha: 1, y: 0, duration: 0.3 }, 1.0)
        .to({}, { duration: 0.35 });
      return () => { adv.digital = 0; };
    });
    mm.add('(max-width: 1100px)', () => {
      gsap.to(adv, { digital: 1, ease: 'none', scrollTrigger: { trigger: '.adv-stage', start: 'top 80%', end: 'bottom 40%', scrub: true } });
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
    travel.wx = travel.wy = travel.wf = null;
  }

  // Phones: the same wave, turned vertical. Nodes alternate left and right edges, with
  // vertical tangents so the line leaves each node straight down before it swings across.
  function buildWaveV() {
    if (!track || innerWidth > 900) { wave = null; return; }
    const tr = track.getBoundingClientRect();
    const nodes = steps.map((s) => {
      const r = s.querySelector('.step__node').getBoundingClientRect();
      return { x: r.left + r.width / 2 - tr.left, y: r.top + r.height / 2 - tr.top };
    });
    const first = nodes[0], lastN = nodes[nodes.length - 1];
    const pts = [{ x: first.x, y: first.y - 70 }, ...nodes, { x: lastN.x, y: lastN.y + 70 }];
    let d = 'M' + pts[0].x + ',' + pts[0].y;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], h = (b.y - a.y) * 0.5;
      d += ' C' + a.x + ',' + (a.y + h) + ' ' + b.x + ',' + (b.y - h) + ' ' + b.x + ',' + b.y;
    }
    const W = track.clientWidth, H = track.scrollHeight;
    waveSvg.setAttribute('width', W); waveSvg.setAttribute('height', H);
    waveSvg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    waveBg.setAttribute('d', d); waveFg.setAttribute('d', d);
    const len = waveFg.getTotalLength();
    const N = 360, xs = new Float32Array(N + 1), ys = new Float32Array(N + 1);
    for (let i = 0; i <= N; i++) { const p = waveFg.getPointAtLength((i / N) * len); xs[i] = p.x; ys[i] = p.y; }
    waveFg.style.strokeDasharray = len;
    wave = { len, xs, ys, N, vertical: true, nodes: nodes.map((p) => p.y) };
    travel.wx = travel.wy = travel.wf = null;
  }

  const travel = { on: false, x: 0, y: 0, vx: 0, vy: 0, r: 17, f: 0, wx: null, wy: null, wf: null };
  // The pearl rides the wave at the middle of the screen: horizontally on desktop (the track
  // slides under it), vertically on phones (the page scrolls under it).
  function readTraveller() {
    travel.on = !!wave;
    if (!wave) return;
    const tr = track.getBoundingClientRect();
    const { xs, ys, N, vertical } = wave;
    const axis = vertical ? ys : xs;
    const target = vertical ? innerHeight * 0.5 - tr.top : innerWidth * 0.5 - (gsap.getProperty(track, 'x') || 0);
    let lo = 0, hi = N;
    if (target <= axis[0]) hi = 0;
    else if (target >= axis[N]) lo = hi = N;
    else { while (hi - lo > 1) { const m = (lo + hi) >> 1; if (axis[m] < target) lo = m; else hi = m; } }
    const span = axis[hi] - axis[lo];
    const f = span > 0 ? (target - axis[lo]) / span : 0;
    travel.x = lerp(xs[lo], xs[hi], f);
    travel.y = lerp(ys[lo], ys[hi], f);
    travel.f = lerp(lo, hi, f) / N;
    travel.vx = tr.left + travel.x;
    travel.vy = tr.top + travel.y;
  }
  function writeTraveller() {
    if (!wave) return;
    const x = Math.round(travel.x * 10) / 10, y = Math.round(travel.y * 10) / 10;
    if (x !== travel.wx || y !== travel.wy) {
      travel.wx = x; travel.wy = y;
      traveller.style.transform = 'translate(' + x + 'px,' + y + 'px)';
      const pos = wave.vertical ? y : x;
      steps.forEach((s, i) => s.classList.toggle('is-on', pos >= wave.nodes[i] - 2));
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
    buildWaveV();
    ScrollTrigger.addEventListener('refresh', buildWaveV);
    return () => { ScrollTrigger.removeEventListener('refresh', buildWaveV); wave = null; };
  });

  /* ================================================================ nav */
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
    if (!reduce) gsap.from('#menu li', { yPercent: 50, opacity: 0, stagger: 0.06, duration: 0.9, ease: 'expo.out' });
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
        xTo((e.clientX - (r.left + r.width / 2)) * 0.2);
        yTo((e.clientY - (r.top + r.height / 2)) * 0.3);
      });
      el.addEventListener('pointerleave', () => { xTo(0); yTo(0); });
    });
  }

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
      // Enquiries open the visitor's email app; a form endpoint (Formspree, Resend) can replace this later.
      const href = 'mailto:arthur.fenoulhet@gmail.com?subject=' + encodeURIComponent(t.subject + ' ' + data.get('name')) + '&body=' + encodeURIComponent(lines.join('\n'));
      window.location.href = href;
      status.textContent = t.ok;
      status.classList.add('is-ok');
    });
  }

  /* ================================================================ housekeeping */
  window.addEventListener('load', () => ScrollTrigger.refresh());
})();
