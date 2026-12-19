/*
 * LaPerla Creative: page choreography.
 *
 * The pearl is one rendered object (Blender stills in /assets/pearls) that travels the whole page.
 * Each section places an invisible .pearl-anchor where the pearl should rest; every frame we find
 * the anchor just above and just below the middle of the viewport and blend between them, holding
 * the pearl on an anchor while it is centred. Everything derives from scroll position, so the
 * pearl stays locked to the layout instead of lagging behind it.
 *
 * The process line runs sideways on desktop (the section pins and the track slides under the
 * pearl) and down the page on phones.
 */
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { initEmailCopy, initForm } from './form';

const $ = <E extends Element = HTMLElement>(s: string, el: ParentNode = document) => el.querySelector<E>(s)!;
const $$ = <E extends Element = HTMLElement>(s: string, el: ParentNode = document) => Array.from(el.querySelectorAll<E>(s));
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

const root = document.documentElement;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const isNarrow = () => innerWidth <= 900;

const form = document.querySelector<HTMLFormElement>('#contact-form');
if (form) initForm(form);
const emailLink = document.querySelector<HTMLAnchorElement>('#contact-email');
const copyStatus = document.querySelector<HTMLElement>('#copy-status');
if (emailLink && copyStatus) initEmailCopy(emailLink, copyStatus);

gsap.registerPlugin(ScrollTrigger);
// the mobile address bar showing or hiding must not re-measure every pinned section
ScrollTrigger.config({ ignoreMobileResize: true });

/* ================================================================ smooth scroll */
let lenis: Lenis | null = null;
if (!reduce) {
  lenis = new Lenis({ lerp: 0.1, wheelMultiplier: 0.95 });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((t) => lenis!.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
}

function scrollToEl(target: HTMLElement) {
  if (lenis) lenis.scrollTo(target, { duration: 1.5, easing: (t) => 1 - Math.pow(1 - t, 4) });
  else target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
}

$$<HTMLAnchorElement>('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => {
  const id = a.getAttribute('href')!;
  const target = id.length > 1 ? document.querySelector<HTMLElement>(id) : null;
  if (!target) return;
  e.preventDefault();
  closeMenu();
  scrollToEl(id === '#top' ? document.body : target);
}));

/* ================================================================ the pearl */
// Renders are squares: the pearl fills 71% of the width, centred at (0.499, 0.484).
const FILL = 0.71, CX = 0.499, CY = 0.484, BOX = 400, HOLD = 0.16;
const pearlEl = $('#pearl');
const insideImg = $('.pearl__img--inside', pearlEl);
const shadowEl = $('.pearl__shadow', pearlEl);
const setFinish = (key: string) => { if (pearlEl.dataset.finish !== key) pearlEl.dataset.finish = key; };

interface Anchor { el: HTMLElement; hidden: boolean; mobileHidden: boolean; shadow: number; inside: number; x: number; y: number; r: number }
const anchors: Anchor[] = $$('.pearl-anchor').map((el) => ({
  el,
  hidden: el.hasAttribute('data-hidden'),
  mobileHidden: el.hasAttribute('data-mobile-hidden'),
  shadow: el.hasAttribute('data-shadow') ? 1 : 0,
  inside: 0, x: 0, y: 0, r: 0,
}));
const advAnchor = anchors.find((a) => a.el.id === 'anchor-advantage');
const travellerAnchor = anchors.find((a) => a.el.id === 'anchor-process');
const stage = { x: 0, y: 0, r: 0, shadow: 0, inside: 0 };

// Where an anchor sits this frame; false when it is not laid out (display: none).
function measure(a: Anchor, narrow: boolean): boolean {
  if (a === travellerAnchor && travel.on) {
    // computed from the line, so the pearl and the traveller never wait on a layout pass
    a.x = travel.vx; a.y = travel.vy; a.r = travel.r;
    return true;
  }
  const hiddenHere = a.mobileHidden && narrow;
  if (!a.el.getClientRects().length && !hiddenHere) return false;
  // a phone-hidden anchor is not laid out: its section stands in, so the pearl still dives away there
  const r = (a.el.getClientRects().length ? a.el : a.el.closest('section')!).getBoundingClientRect();
  a.x = r.left + r.width / 2;
  a.y = r.top + r.height / 2;
  a.r = a.hidden || (a.mobileHidden && narrow) ? 0 : r.width / 2;
  return true;
}

function sampleStage() {
  const c = innerHeight * 0.5, narrow = isNarrow();
  let prev: Anchor | null = null, next: Anchor | null = null, pd = -Infinity, nd = Infinity;
  for (const a of anchors) {
    if (!measure(a, narrow)) continue;
    const d = a.y - c;
    if (d <= 0 && d > pd) { pd = d; prev = a; }
    if (d > 0 && d < nd) { nd = d; next = a; }
  }
  const A = prev ?? next, B = next ?? prev;
  if (!A || !B) return;
  const t = prev && next ? smooth(HOLD, 1 - HOLD, -pd / (nd - pd)) : 0;
  // the pearl lifts and shrinks mid-flight so it never sits on text while travelling, and
  // dives away quickly when the next chapter has no pearl
  const arc = 4 * t * (1 - t);
  stage.x = lerp(A.x, B.x, t);
  stage.y = lerp(A.y, B.y, t);
  if (A.r > 0 && B.r > 0) stage.r = lerp(A.r, B.r, t) * (1 - 0.6 * arc);
  // phones: the text column is the full width, so the pearl must be gone before it reaches any text
  else if (B.r === 0) stage.r = A.r * (narrow ? Math.max(0, 1 - 2 * t) : 1 - t) ** 2;
  else stage.r = B.r * (narrow ? Math.max(0, 2 * t - 1) : t) ** 2;
  stage.shadow = lerp(A.shadow, B.shadow, t) * (1 - arc);
  stage.inside = lerp(A.inside, B.inside, t) * (A.inside === B.inside ? 1 : 1 - arc);
}

const last = { tx: NaN, ty: NaN, s: NaN, sh: NaN, ins: NaN, on: false };
const round = (v: number, p: number) => Math.round(v * p) / p;

function writePearl() {
  const r = stage.r;
  const on = r > 0.5;
  if (on !== last.on) { last.on = on; pearlEl.classList.toggle('is-on', on); }
  if (!on) return;
  const S = (2 * r) / FILL;
  const s = round(S / BOX, 1000), tx = round(stage.x - CX * S, 10), ty = round(stage.y - CY * S, 10);
  if (tx !== last.tx || ty !== last.ty || s !== last.s) {
    last.tx = tx; last.ty = ty; last.s = s;
    pearlEl.style.transform = `translate3d(${tx}px,${ty}px,0) scale(${s})`;
  }
  const sh = round(stage.shadow, 100);
  if (sh !== last.sh) { last.sh = sh; shadowEl.style.opacity = String(sh); }
  const ins = round(stage.inside, 100);
  if (ins !== last.ins) { last.ins = ins; insideImg.style.opacity = String(ins); }
}

/* ================================================================ nav theme */
// The nav turns light over every dark sheet (lapis or ink) passing under it.
const navEl = $('#nav');
const darkSheets = $$('main [data-dark], footer[data-dark]');
const themeMeta = document.querySelector('meta[name="theme-color"]');
let navDark: boolean | null = null;
function updateNavTheme() {
  const y = 38;
  const dark = root.classList.contains('menu-open') || darkSheets.some((el) => {
    const r = el.getBoundingClientRect();
    return r.top < y && r.bottom > y;
  });
  if (dark === navDark) return;
  navDark = dark;
  navEl.classList.toggle('nav--dark', dark);
  themeMeta?.setAttribute('content', dark ? '#2333D6' : '#EFE9E1');
}

/* ================================================================ process */
const track = $('#process-track');
const waveSvg = $<SVGSVGElement>('#process-wave');
const guidePath = $<SVGPathElement>('.process__guide', waveSvg);
const linePath = $<SVGPathElement>('.process__line', waveSvg);
const traveller = $('#anchor-process');
const steps = $$('.step');
const travel = { on: false, x: 0, y: 0, vx: 0, vy: 0, r: 18, f: 0, wx: NaN, wy: NaN, wf: NaN };
interface Wave { len: number; xs: Float32Array; ys: Float32Array; N: number; vertical: boolean; nodes: number[] }
let wave: Wave | null = null;

// The step nodes, relative to the track, with the bottom of each step's text.
function nodePoints() {
  const tr = track.getBoundingClientRect();
  return steps.map((s) => {
    const r = $('.step__node', s).getBoundingClientRect();
    const textBottom = $('.step__body', s).getBoundingClientRect().bottom - tr.top;
    return { x: r.left + r.width / 2 - tr.left, y: r.top + r.height / 2 - tr.top, textBottom };
  });
}

// Phones: the line drops straight down past each step's text before it swings across, so it never crosses it.
function verticalPoints(nodes: ReturnType<typeof nodePoints>) {
  return nodes.flatMap((n, i) => (i < nodes.length - 1 ? [n, { x: n.x, y: n.textBottom + 16 }] : [n]));
}

// A smooth curve through the points, with tangents along the main axis so it leaves each node straight.
function curve(pts: { x: number; y: number }[], vertical: boolean): string {
  let d = `M${pts[0].x},${pts[0].y}`;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    if (vertical) { const h = (b.y - a.y) / 2; d += ` C${a.x},${a.y + h} ${b.x},${b.y - h} ${b.x},${b.y}`; }
    else { const h = (b.x - a.x) / 2; d += ` C${a.x + h},${a.y} ${b.x - h},${b.y} ${b.x},${b.y}`; }
  }
  return d;
}

function buildWave() {
  const vertical = isNarrow();
  const nodes = nodePoints();
  const lead = vertical ? 70 : Math.min(160, innerWidth * 0.1);
  const first = nodes[0], end = nodes[nodes.length - 1];
  const pts = vertical
    ? [{ x: first.x, y: first.y - lead }, ...verticalPoints(nodes), { x: end.x, y: end.y + lead }]
    : [{ x: first.x - lead * 2, y: (first.y + nodes[1].y) / 2 }, ...nodes, { x: end.x + lead * 2, y: (end.y + nodes[nodes.length - 2].y) / 2 }];
  const W = vertical ? track.clientWidth : track.scrollWidth, H = vertical ? track.scrollHeight : track.clientHeight;
  waveSvg.setAttribute('width', String(W)); waveSvg.setAttribute('height', String(H));
  waveSvg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const d = curve(pts, vertical);
  guidePath.setAttribute('d', d); linePath.setAttribute('d', d);
  const len = linePath.getTotalLength();
  const N = 400, xs = new Float32Array(N + 1), ys = new Float32Array(N + 1);
  for (let i = 0; i <= N; i++) { const p = linePath.getPointAtLength((i / N) * len); xs[i] = p.x; ys[i] = p.y; }
  linePath.style.strokeDasharray = `${len} ${len + 10}`;
  wave = { len, xs, ys, N, vertical, nodes: nodes.map((p) => (vertical ? p.y : p.x)) };
  travel.wx = travel.wy = travel.wf = NaN;
}

// Index range on the sampled line around a position along its main axis.
function locate(axis: Float32Array, N: number, target: number) {
  if (target <= axis[0]) return { lo: 0, hi: 0, f: 0 };
  if (target >= axis[N]) return { lo: N, hi: N, f: 0 };
  let lo = 0, hi = N;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (axis[m] < target) lo = m; else hi = m; }
  return { lo, hi, f: (target - axis[lo]) / (axis[hi] - axis[lo] || 1) };
}

// Pin progress of the horizontal process (desktop only), set when that pin is created.
let processProgress: (() => number) | null = null;

// Phones: the pearl rides the line at the middle of the screen as the page scrolls under it.
// Desktop: it runs the whole line with the pin's progress, start to end, so it always passes the
// last step before the pin releases, however wide the screen (the screen centre may never reach it).
function readTraveller() {
  travel.on = !!wave;
  if (!wave) return;
  const tr = track.getBoundingClientRect();
  const { xs, ys, N, vertical } = wave;
  const target = vertical ? innerHeight * 0.5 - tr.top
    : processProgress ? lerp(xs[0], xs[N], processProgress()) : innerWidth * 0.5 - tr.left;
  const { lo, hi, f } = locate(vertical ? ys : xs, N, target);
  travel.x = lerp(xs[lo], xs[hi], f);
  travel.y = lerp(ys[lo], ys[hi], f);
  travel.f = lerp(lo, hi, f) / N;
  travel.vx = tr.left + travel.x;
  travel.vy = tr.top + travel.y;
  travel.r = traveller.offsetWidth / 2;
}

function writeTraveller() {
  if (!wave) return;
  const x = round(travel.x, 10), y = round(travel.y, 10);
  if (x !== travel.wx || y !== travel.wy) {
    travel.wx = x; travel.wy = y;
    traveller.style.transform = `translate(${x}px,${y}px)`;
    const pos = wave.vertical ? y : x;
    steps.forEach((s, i) => s.classList.toggle('is-on', pos >= wave!.nodes[i] - 2));
  }
  const f = round(travel.f, 1000);
  if (f !== travel.wf) { travel.wf = f; linePath.style.strokeDashoffset = String(wave.len * (1 - f)); }
}

/* ================================================================ frame */
const adv = { inside: reduce ? 1 : 0 };
gsap.ticker.add(() => {
  readTraveller();
  if (advAnchor) advAnchor.inside = adv.inside;
  sampleStage();
  writeTraveller();
  writePearl();
  updateNavTheme();
});

/* ================================================================ opening */
function playOpening() {
  if (reduce) { root.classList.remove('is-loading'); return; }
  gsap.set('.hero-line > *', { clearProps: 'transform' });
  lenis?.stop();
  let seen = false;
  try { seen = sessionStorage.getItem('lp-intro') === '1'; sessionStorage.setItem('lp-intro', '1'); } catch { /* storage blocked */ }
  const tl = gsap.timeline();
  // y: 0 drops the CSS pre-hide offset that GSAP would otherwise keep as a pixel shift
  tl.fromTo('.hero-line > *', { y: 0, yPercent: 110 }, { y: 0, yPercent: 0, duration: 1.3, stagger: 0.14, ease: 'expo.out' }, 0.2)
    .fromTo('.hero-fade', { autoAlpha: 0 }, { autoAlpha: 1, duration: 1.1, stagger: 0.12, ease: 'power2.out' }, 0.45)
    .fromTo('.nav', { autoAlpha: 0 }, { autoAlpha: 1, duration: 1.1, ease: 'power2.out' }, 0.7)
    .add(() => root.classList.remove('is-loading'), 0.25)
    .add(() => lenis?.start(), 0.4);
  if (seen) tl.timeScale(1.8);
}

// Start once the fonts are in (with a ceiling).
const within = (p: Promise<unknown>, ms: number) => Promise.race([p, new Promise((r) => setTimeout(r, ms))]);
within(document.fonts.ready, 1400).then(playOpening);
document.fonts.ready.then(() => ScrollTrigger.refresh());

const mm = gsap.matchMedia();

/* ================================================================ outside / inside */
// Pinned sections pin their inner block: a pinned element turns fixed (its own stacking
// context), so a section's surface would then paint over the pearl.
if (!reduce) {
  mm.add('(min-width: 1101px)', () => {
    gsap.set(['.adv-col--in .adv-title', '.adv-col--in li', '.adv-body'], { autoAlpha: 0 });
    gsap.timeline({ scrollTrigger: { trigger: '.advantage', start: 'top top', end: '+=150%', pin: '.advantage > div', scrub: 1 } })
      .to(adv, { inside: 1, duration: 0.6, ease: 'power1.inOut' }, 0.15)
      .to('.adv-col--in .adv-title', { autoAlpha: 1, duration: 0.3 }, 0.4)
      .to('.adv-col--in li', { autoAlpha: 1, duration: 0.2, stagger: 0.1 }, 0.55)
      .to('.adv-body', { autoAlpha: 1, duration: 0.3 }, 0.95)
      .to({}, { duration: 0.35 });
    return () => { adv.inside = 0; };
  });
  mm.add('(max-width: 1100px)', () => {
    gsap.to(adv, { inside: 1, ease: 'none', scrollTrigger: { trigger: '#anchor-advantage', start: 'top 75%', end: 'center 50%', scrub: true } });
  });
}

/* ================================================================ services */
// The practice in the middle of the screen is in focus; the pearl beside it takes its finish.
const practices = $$('.practice');
practices.forEach((el) => ScrollTrigger.create({
  trigger: el, start: 'top 55%', end: 'bottom 45%',
  onToggle: (self) => {
    if (!self.isActive) return;
    practices.forEach((p) => p.classList.toggle('is-active', p === el));
    setFinish(el.dataset.finish!);
  },
}));
ScrollTrigger.create({
  trigger: practices[0].parentElement!, start: 'top 55%', end: 'bottom 45%',
  onLeave: () => setFinish('akoya'),
  onLeaveBack: () => { setFinish('akoya'); practices.forEach((p) => p.classList.remove('is-active')); },
});

/* ================================================================ process */
mm.add('(min-width: 901px)', () => {
  const dist = () => track.scrollWidth - innerWidth;
  const tween = gsap.to(track, {
    x: () => -dist(), ease: 'none',
    scrollTrigger: {
      trigger: '.process', start: 'top top', end: () => '+=' + dist(),
      // no scrub lag: a lagging track would still be mid-way when the pin releases, and the pearl
      // would leave the line before the last step (Lenis already smooths the scroll)
      pin: '.process__pin', scrub: true, invalidateOnRefresh: true, anticipatePin: 1,
    },
  });
  processProgress = () => tween.scrollTrigger?.progress ?? 0;
  return () => { processProgress = null; tween.kill(); gsap.set(track, { x: 0 }); };
});
buildWave();
ScrollTrigger.addEventListener('refresh', buildWave);

/* ================================================================ nav */
const navLinks = $$<HTMLAnchorElement>('#nav nav a[href^="#"]');
['work', 'services', 'process', 'founders'].forEach((id) => ScrollTrigger.create({
  trigger: '#' + id, start: 'top 50%', end: 'bottom 50%',
  onToggle: (self) => navLinks
    .filter((a) => a.getAttribute('href') === '#' + id)
    .forEach((a) => a.setAttribute('aria-current', String(self.isActive))),
}));
ScrollTrigger.create({
  start: 0, end: 'max',
  onUpdate: (self) => {
    const y = self.scroll();
    navEl.classList.toggle('nav--scrolled', y > 40);
    if (!root.classList.contains('menu-open')) navEl.classList.toggle('nav--hidden', self.direction === 1 && y > innerHeight * 0.9);
  },
});

const burger = $<HTMLButtonElement>('.nav__burger');
const menu = $('#menu');
function closeMenu() {
  if (!root.classList.contains('menu-open')) return;
  root.classList.remove('menu-open');
  burger.setAttribute('aria-expanded', 'false');
  burger.setAttribute('aria-label', burger.dataset.labelOpen!);
  menu.hidden = true;
  lenis?.start();
  burger.focus();
}
function openMenu() {
  root.classList.add('menu-open');
  navEl.classList.remove('nav--hidden');
  burger.setAttribute('aria-expanded', 'true');
  burger.setAttribute('aria-label', burger.dataset.labelClose!);
  menu.hidden = false;
  lenis?.stop();
  if (!reduce) gsap.from('#menu li', { yPercent: 40, opacity: 0, stagger: 0.05, duration: 0.8, ease: 'expo.out' });
  $('#menu a').focus({ preventScroll: true });
}
burger.addEventListener('click', () => (root.classList.contains('menu-open') ? closeMenu() : openMenu()));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });

window.addEventListener('load', () => ScrollTrigger.refresh());
