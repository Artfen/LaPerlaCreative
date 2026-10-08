/*
 * LaPerla Creative: the pearl and the Atlantic.
 *
 * Everything you see behind the page is one full-screen fragment shader, one draw call.
 *  - The pearl is shaded analytically (no mesh): wrap lighting, nacre noise, thin-film
 *    iridescence, a studio softbox reflection, and a halftone "digital" interior.
 *  - The wave lines are iso-lines of a potential-flow stream function, so they bend
 *    around the pearl and around the cursor the way water flows around an obstacle.
 *  - A tide line switches the page from Atlantic navy to warm ivory, and a rounded
 *    deep-sea panel is cut back into the ivory for the contact section.
 *  - The opening: one horizon line draws out from the pearl's position, the pearl is born
 *    on it with a soft bloom, and the rest of the water unfolds outward around it.
 */
(function () {
  'use strict';

  var VERT = 'attribute vec2 aPos;void main(){gl_Position=vec4(aPos,0.0,1.0);}';

  var FRAG = [
    '#extension GL_OES_standard_derivatives : enable',
    'precision highp float;',
    '',
    'uniform vec2  uRes;',
    'uniform float uDpr;',
    'uniform float uTime;',
    'uniform float uPhase;',
    'uniform vec3  uPearl;      // centre x, y and radius in CSS px (top-left origin)',
    'uniform vec2  uMouse;',
    'uniform float uMouseR;',
    'uniform float uLines;',
    'uniform float uLineStart;',
    'uniform float uLineReveal;',
    'uniform float uAmp;',
    'uniform float uRings;',
    'uniform float uDigital;',
    'uniform float uShore;',
    'uniform vec4  uBox;',
    'uniform float uBoxR;',
    'uniform vec3  uBase;',
    'uniform vec3  uShade;',
    'uniform float uIrid;',
    'uniform float uIridShift;',
    'uniform float uGloss;',
    'uniform vec2  uTilt;',
    'uniform float uThP;        // theme at the pearl centre, computed once per frame in JS',
    'uniform float uSpread;     // opening: 0 = a single horizon line, 1 = the full band of water',
    'uniform float uBirth;      // opening: bloom around the pearl as it appears',
    '',
    'const vec3 NAVY  = vec3(0.031, 0.106, 0.161);',
    'const vec3 DEEP  = vec3(0.014, 0.058, 0.094);',
    'const vec3 SEA   = vec3(0.486, 0.769, 0.753);',
    'const vec3 IVORY = vec3(0.969, 0.961, 0.937);',
    'const vec3 PEARL = vec3(0.922, 0.878, 0.812);',
    '',
    'float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }',
    'float hash2(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }',
    'float vnoise(vec2 p) {',
    '  vec2 i = floor(p); vec2 f = fract(p);',
    '  vec2 u = f * f * (3.0 - 2.0 * f);',
    '  float a = hash2(i), b = hash2(i + vec2(1.0, 0.0)), c = hash2(i + vec2(0.0, 1.0)), d = hash2(i + vec2(1.0, 1.0));',
    '  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);',
    '}',
    'float fbm(vec2 p) {',
    '  float s = 0.0; float a = 0.5;',
    '  for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + 7.1; a *= 0.5; }',
    '  return s;',
    '}',
    'float sdRoundBox(vec2 p, vec2 b, float r) {',
    '  vec2 q = abs(p) - b + r;',
    '  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;',
    '}',
    'vec3 rotY(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(c * v.x + s * v.z, v.y, -s * v.x + c * v.z); }',
    'vec3 rotX(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(v.x, c * v.y - s * v.z, s * v.y + c * v.z); }',
    'float stroke(float d, float w) { return 1.0 - smoothstep(w * 0.5, w * 0.5 + 1.0, abs(d)); }',
    '',
    '// The tide line between the navy and ivory chapters of the page.',
    'float shoreY(float x) {',
    '  return uShore + 11.0 * sin(x * 0.0042 + uTime * 0.5) + 5.5 * sin(x * 0.011 - uTime * 0.75) + 2.4 * sin(x * 0.029 + uTime * 1.2);',
    '}',
    'float boxMask(vec2 p) {',
    '  vec2 h = uBox.zw * 0.5;',
    '  float d = sdRoundBox(p - (uBox.xy + h), h, uBoxR);',
    '  return 1.0 - smoothstep(-0.8, 0.8, d);',
    '}',
    '',
    'void main() {',
    '  vec2 view = uRes / uDpr;',
    '  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uDpr;',
    '  float H = view.y;',
    '  vec2 P = uPearl.xy;',
    '  float R = uPearl.z;',
    '  float inBox = boxMask(p);',
    '  // 0 = Atlantic navy, 1 = warm ivory',
    '  float th = smoothstep(-0.8, 0.8, p.y - shoreY(p.x)) * (1.0 - inBox);',
    '  float thP = uThP;',
    '',
    '  // ---------------------------------------------------------------- background',
    '  vec2 uv = p / view;',
    '  float vig = smoothstep(1.3, 0.2, length((uv - vec2(0.64, 0.42)) * vec2(1.0, 1.2)));',
    '  vec3 navy = mix(DEEP, NAVY, vig);',
    '  float dP = length(p - P);',
    '  float glowR = max(R, 1.0) * 2.6;',
    '  float glow = exp(-(dP * dP) / (glowR * glowR)) * step(0.5, R);',
    '  navy += SEA * 0.12 * glow;',
    '  float bloomR = 60.0 + 340.0 * uBirth;',
    '  navy += mix(SEA, PEARL, 0.4) * 0.28 * uBirth * exp(-(dP * dP) / (bloomR * bloomR));',
    '  vec3 ivory = IVORY - vec3(0.016, 0.018, 0.022) * (1.0 - vig);',
    '  ivory = mix(ivory, PEARL, 0.22 * glow);',
    '  vec2 sh = (p - (P + vec2(0.0, R * 1.1))) / vec2(R * 0.9 + 1.0, R * 0.14 + 1.0);',
    '  ivory -= vec3(0.075, 0.085, 0.095) * exp(-dot(sh, sh) * 1.4) * step(0.5, R);',
    '  vec3 col = mix(navy, ivory, th);',
    '',
    '  // foam: echoes of the tide line, drawn on the navy side only',
    '  float sy = shoreY(p.x);',
    '  if (abs(p.y - uShore) < 70.0) {',
    '    float foam = 0.0;',
    '    for (int k = 1; k <= 3; k++) {',
    '      float fk = float(k);',
    '      float ey = uShore + 11.0 * sin((p.x + fk * 37.0) * 0.0042 + uTime * 0.5 - fk * 0.4) + 5.5 * sin(p.x * 0.011 - uTime * 0.75 + fk) - fk * fk * 7.0;',
    '      foam += stroke(p.y - ey, 0.8) * (0.42 / fk);',
    '    }',
    '    foam *= step(p.y, sy) * (1.0 - inBox);',
    '    col += SEA * foam * 0.55;',
    '    col = mix(col, SEA, stroke(p.y - sy, 1.1) * 0.65 * (1.0 - inBox));',
    '  }',
    '',
    '  // ---------------------------------------------------------------- wave field',
    '  vec2 rel = (p - P) / H;',
    '  float Rn = (R * 1.12 + 3.0) / H;',
    '  float r2 = dot(rel, rel);',
    '  float rlen = sqrt(r2);',
    '  float psi = rel.y * (1.0 - (Rn * Rn) / max(r2, Rn * Rn));',
    '  vec2 relM = (p - uMouse) / H;',
    '  float Rm = uMouseR / H + 1e-4;',
    '  float rm2 = dot(relM, relM);',
    '  psi -= relM.y * (Rm * Rm) / max(rm2, Rm * Rm);',
    '  float x = p.x / H;',
    '  float calm = smoothstep(Rn, Rn * 2.8, rlen);',
    '  float w = sin(x * 2.2 + uPhase * 0.9) * 0.55 + sin(x * 4.7 - uPhase * 0.65 + rel.y * 2.5) * 0.22 + sin(x * 1.05 + uPhase * 0.32 + 1.7) * 0.6;',
    '  psi += uAmp * 0.036 * w * mix(0.25, 1.0, calm);',
    '  psi *= mix(1.22, 0.86, clamp(p.x / view.x, 0.0, 1.0));',
    '',
    '  float f = psi * 30.0;',
    '  float id = floor(f + 0.5);',
    '  float fd = abs(f - id);',
    '  float fw = max(fwidth(f), 1e-4);',
    '  float ln = 1.0 - smoothstep(0.3 * fw, 1.2 * fw, fd);',
    '  ln *= smoothstep(Rn, Rn * 1.06, rlen);',
    '  ln *= smoothstep(Rm * 0.95, Rm * 1.2, sqrt(rm2));',
    '  float bandW = mix(0.012, 0.31, uSpread);',
    '  float band = 1.0 - smoothstep(bandW * 0.52, bandW, abs(psi));',
    '  float hid = hash(id + 11.0);',
    '  float g = fract(x * 0.32 - uTime * (0.035 + 0.05 * hid) + hid * 7.0);',
    '  float glint = smoothstep(0.0, 0.015, g) * (1.0 - smoothstep(0.015, 0.12, g));',
    '  float lineA = ln * band * (0.16 + 0.44 * hid * hid + glint * 0.9);',
    '  float mx = smoothstep(uLineStart - 0.10 * view.x, uLineStart + 0.22 * view.x, p.x);',
    '  float reach = uLineReveal * view.x * 1.1;',
    '  float rev = 1.0 - smoothstep(reach, reach + 70.0, abs(p.x - P.x));',
    '  lineA *= mx * rev * uLines;',
    '  col += mix(SEA, vec3(0.9, 0.98, 0.97), glint * 0.6) * lineA * (1.0 - th);',
    '  col = mix(col, NAVY, clamp(lineA * 0.5, 0.0, 1.0) * th);',
    '',
    '  // ---------------------------------------------------------------- orbit rings',
    '  if (R > 6.0 && uRings > 0.001 && dP < R * 1.62) {',
    '    float ang = atan(p.y - P.y, p.x - P.x);',
    '    float rings = 0.0;',
    '    for (int i = 0; i < 3; i++) {',
    '      float fi = float(i);',
    '      float rad = R * (1.15 + fi * 0.12);',
    '      float ring = stroke(dP - rad, 0.7);',
    '      float dir = mod(fi, 2.0) * 2.0 - 1.0;',
    '      float a0 = uTime * (0.10 + fi * 0.035) * dir + fi * 2.1 - 0.4;',
    '      float arc = smoothstep(0.12, 0.9, 0.5 + 0.5 * cos(ang - a0));',
    '      rings += ring * arc * (1.0 - fi * 0.22);',
    '      if (i == 1) {',
    '        vec2 bead = P + rad * vec2(cos(a0), sin(a0));',
    '        rings += 1.0 - smoothstep(1.6, 2.8, length(p - bead));',
    '      }',
    '    }',
    '    rings = clamp(rings * uRings, 0.0, 1.0);',
    '    col += mix(PEARL, SEA, 0.35) * rings * 0.75 * (1.0 - th);',
    '    col = mix(col, NAVY, rings * 0.6 * th);',
    '  }',
    '',
    '  // ---------------------------------------------------------------- digital orbit',
    '  if (R > 6.0 && uDigital > 0.001 && dP < R * 1.62 + 6.0) {',
    '    float k = smoothstep(0.0, 0.35, uDigital);',
    '    float orad = R * 1.3;',
    '    float ang2 = atan(P.y - p.y, p.x - P.x);',
    '    float a = mod(1.5708 - ang2 + 6.2832, 6.2832);',
    '    float orbit = stroke(dP - orad, 0.8) * step(a, uDigital * 6.2832);',
    '    float tick = R * 0.24;',
    '    float vx = stroke(p.x - P.x, 0.8);',
    '    float seg = vx * step(P.y - orad - tick, p.y) * step(p.y, P.y - orad);',
    '    seg += vx * step(P.y + orad, p.y) * step(p.y, P.y + orad + tick);',
    '    seg += stroke(p.y - P.y, 0.8) * step(P.x + R, p.x) * step(p.x, P.x + orad + tick);',
    '    float nodes = 1.0 - smoothstep(2.4, 3.6, length(p - (P - vec2(0.0, orad + tick))));',
    '    nodes += 1.0 - smoothstep(2.4, 3.6, length(p - (P + vec2(0.0, orad + tick))));',
    '    float probe = 1.0 - smoothstep(3.6, 4.8, length(p - (P + vec2(orad + tick, 0.0))));',
    '    vec3 ink = mix(vec3(0.84, 0.9, 0.9), NAVY, thP);',
    '    col = mix(col, ink, clamp(orbit + seg * k, 0.0, 1.0) * 0.7);',
    '    col = mix(col, mix(PEARL, NAVY, thP), clamp(nodes, 0.0, 1.0) * k);',
    '    col = mix(col, SEA, clamp(probe, 0.0, 1.0) * k);',
    '  }',
    '',
    '  // ---------------------------------------------------------------- the pearl',
    '  if (R > 0.5) {',
    '    vec2 dp = (p - P) / R;',
    '    float d2 = dot(dp, dp);',
    '    float dl = sqrt(d2);',
    '    float cover = 1.0 - smoothstep(1.0 - 1.4 / R, 1.0 + 0.3 / R, dl);',
    '    if (cover > 0.0) {',
    '      float z = sqrt(max(0.0, 1.0 - min(d2, 1.0)));',
    '      vec3 n = normalize(vec3(dp.x, -dp.y, z + 1e-4));',
    '      vec3 nr = rotX(rotY(n, uTime * 0.12 + uTilt.x * 0.7), uTilt.y * 0.45);',
    '',
    '      vec3 Lk = normalize(vec3(-0.55 + uTilt.x * 0.35, 0.6 - uTilt.y * 0.25, 0.65));',
    '      float ndl = dot(n, Lk);',
    '      float wrap = clamp((ndl + 0.42) / 1.42, 0.0, 1.0);',
    '      float diff = wrap * wrap * (3.0 - 2.0 * wrap);',
    '',
    '      float nac = fbm(nr.xy * 2.2 + nr.z * 1.3);',
    '      vec3 base = uBase * (0.965 + 0.07 * nac);',
    '      vec3 c = mix(uShade, base, diff);',
    '',
    '      vec3 envCol = mix(SEA * 0.55 + NAVY * 0.4, IVORY, thP);',
    '      float lower = clamp(-n.y * 0.6 + 0.25, 0.0, 1.0);',
    '      c += envCol * lower * lower * 0.16;',
    '      float fres = pow(1.0 - n.z, 3.0);',
    '      c = mix(c, envCol * 1.05, fres * 0.42);',
    '',
    '      // nacre orient: thin-film interference approximated with a cosine palette',
    '      float film = (1.0 - n.z) * 0.9 + nac * 0.55 + 0.12 * sin(nr.y * 7.0 + nr.x * 5.0);',
    '      vec3 irid = 0.5 + 0.5 * cos(6.2832 * (film + vec3(0.0, 0.33, 0.67) + uIridShift));',
    '      float im = uIrid * (0.22 + 0.78 * pow(1.0 - n.z, 1.4));',
    '      c = mix(c, c * (0.55 + 0.9 * irid), im * 0.55);',
    '',
    '      vec3 Hh = normalize(Lk + vec3(0.0, 0.0, 1.0));',
    '      float nh = max(dot(n, Hh), 0.0);',
    '      float spec = (pow(nh, 24.0) * 0.18 + pow(nh, 220.0) * 0.9) * uGloss;',
    '      vec3 rf = vec3(2.0 * n.z * n.x, 2.0 * n.z * n.y, 2.0 * n.z * n.z - 1.0);',
    '      vec2 sbp = (rf.xy - vec2(-0.5, 0.52)) / vec2(0.26, 0.17);',
    '      float sb = 1.0 - smoothstep(0.55, 1.0, max(abs(sbp.x), abs(sbp.y)));',
    '      c += vec3(1.0, 0.99, 0.97) * spec;',
    '      c += vec3(1.0) * sb * 0.2 * uGloss * (0.35 + fres);',
    '      c += irid * pow(nh, 40.0) * uIrid * 0.22;',
    '      c *= mix(1.0, 0.86, pow(1.0 - n.z, 2.0));',
    '',
    '      // digital interior: a halftone globe revealed by a scanning front',
    '      if (uDigital > 0.001) {',
    '        float edgeN = 0.035 * sin(dp.y * 13.0 + uTime * 1.6) + 0.02 * sin(dp.y * 31.0 - uTime * 2.3);',
    '        float front = mix(1.12, -0.04, uDigital);',
    '        float dig = smoothstep(front - 0.015, front + 0.015, dp.x + edgeN);',
    '        float lat = asin(clamp(nr.y, -1.0, 1.0));',
    '        float lon = atan(nr.x, nr.z);',
    '        vec2 gcell = vec2(lon, lat) * 9.0;',
    '        vec2 gc = fract(gcell) - 0.5;',
    '        gc.x *= max(cos(lat), 0.15);',
    '        float pxs = 9.0 / (R * max(z, 0.12));',
    '        float rad = 0.07 + 0.34 * diff;',
    '        float dotm = 1.0 - smoothstep(rad - pxs, rad + pxs, length(gc));',
    '        dotm *= smoothstep(0.02, 0.3, z);',
    '        vec2 gl3 = abs(fract(gcell / 3.0 + 0.5) - 0.5) * 3.0;',
    '        float grid = 1.0 - smoothstep(0.0, pxs * 1.4, min(gl3.x * max(cos(lat), 0.15), gl3.y));',
    '        grid *= smoothstep(0.05, 0.4, z);',
    '        vec3 inner = mix(NAVY * 1.25, IVORY * 0.94, thP);',
    '        vec3 dotCol = mix(mix(PEARL, SEA, 0.25 + 0.45 * (1.0 - diff)), NAVY, thP);',
    '        vec3 dcol = mix(inner, dotCol, dotm);',
    '        dcol = mix(dcol, SEA, grid * 0.22);',
    '        dcol = mix(dcol, SEA, (1.0 - smoothstep(0.0, 4.0 / R, 1.0 - dl)) * 0.7);',
    '        c = mix(c, dcol, dig);',
    '        float fe = exp(-abs(dp.x + edgeN - front) * 38.0) * step(dl, 1.0);',
    '        c += SEA * fe * 0.85;',
    '      }',
    '      col = mix(col, c, cover);',
    '    }',
    '  }',
    '',
    '  // film grain keeps large flat areas from banding',
    '  float gr = hash2(gl_FragCoord.xy + fract(uTime * 7.0) * 113.0) - 0.5;',
    '  col += gr * mix(0.032, 0.02, th);',
    '  gl_FragColor = vec4(col, 1.0);',
    '}'
  ].join('\n');

  var UNIFORMS = ['uRes', 'uDpr', 'uTime', 'uPhase', 'uPearl', 'uMouse', 'uMouseR', 'uLines', 'uLineStart',
    'uLineReveal', 'uAmp', 'uRings', 'uDigital', 'uShore', 'uBox', 'uBoxR', 'uBase', 'uShade', 'uIrid',
    'uIridShift', 'uGloss', 'uTilt', 'uThP', 'uSpread', 'uBirth'];

  // Status is not queried here: asking would block the page until the GPU finishes compiling.
  function compile(gl, type, src) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return s;
  }

  function PearlScene(canvas, hooks) {
    this.ok = false;
    this.canvas = canvas;
    this.hooks = hooks || {};
    this.quality = 1;
    // Phones get a lower resolution cap: the scene is soft-edged, and fill rate is the
    // main cost on mobile GPUs. Low-memory or low-core devices go a step further.
    var touch = matchMedia('(hover: none)').matches;
    var lowEnd = (navigator.deviceMemory && navigator.deviceMemory <= 4) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);
    this.maxDpr = touch ? (lowEnd ? 1.25 : 1.5) : 1.75;
    this.glslLines = FRAG.split('\n').filter(function (l) { return l.trim() && l.trim().indexOf('//') !== 0; }).length;

    var gl = null;
    try {
      gl = canvas.getContext('webgl', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    } catch (e) { gl = null; }
    if (!gl || !gl.getExtension('OES_standard_derivatives')) return;
    this.gl = gl;
    this.supported = true;
    // paint the Atlantic navy straight away, before the shader has finished building
    gl.clearColor(0.031, 0.106, 0.161, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);

    var self = this;
    // Mobile browsers drop WebGL contexts under memory pressure or when a tab is backgrounded.
    canvas.addEventListener('webglcontextlost', function (e) {
      e.preventDefault();
      self.ok = false;
      if (self.hooks.lost) self.hooks.lost();
    }, false);
    canvas.addEventListener('webglcontextrestored', function () {
      if (self.init() && self.hooks.restored) self.hooks.restored();
    }, false);

    this.init();
  }

  // Compiling is asynchronous where the browser allows it (KHR_parallel_shader_compile):
  // the shader builds in the background while the loader plays, and render() picks it up
  // once it is ready. Without the extension it falls back to a normal synchronous build.
  PearlScene.prototype.init = function () {
    var gl = this.gl;
    this.ok = false;
    if (!gl.getExtension('OES_standard_derivatives')) return false;
    this.vs = compile(gl, gl.VERTEX_SHADER, VERT);
    this.fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
    var prog = gl.createProgram();
    gl.attachShader(prog, this.vs);
    gl.attachShader(prog, this.fs);
    gl.linkProgram(prog);
    this.prog = prog;
    this.parallel = gl.getExtension('KHR_parallel_shader_compile');
    this.pending = true;
    if (!this.parallel) return this.finish();
    return true;
  };

  PearlScene.prototype.poll = function () {
    if (!this.pending) return this.ok;
    if (this.gl.isContextLost()) return false;
    if (this.parallel && !this.gl.getProgramParameter(this.prog, this.parallel.COMPLETION_STATUS_KHR)) return false;
    return this.finish();
  };

  PearlScene.prototype.finish = function () {
    var gl = this.gl, prog = this.prog;
    this.pending = false;
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.warn('[LaPerla] shader build failed:', gl.getShaderInfoLog(this.fs) || gl.getProgramInfoLog(prog));
      this.supported = false;
      if (this.hooks.failed) this.hooks.failed();
      return false;
    }
    gl.useProgram(prog);

    var buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    this.u = {};
    for (var i = 0; i < UNIFORMS.length; i++) this.u[UNIFORMS[i]] = gl.getUniformLocation(prog, UNIFORMS[i]);
    this.ok = true;
    this.resize(true);
    return true;
  };

  // The canvas is 100lvh tall in CSS, so its size only changes with width or orientation,
  // never with the mobile address bar. That keeps the drawing buffer and the page in step.
  PearlScene.prototype.resize = function (force) {
    var w = this.canvas.clientWidth || window.innerWidth;
    var h = this.canvas.clientHeight || window.innerHeight;
    if (!force && this.w === w && this.h === h) return;
    var dpr = Math.min(window.devicePixelRatio || 1, this.maxDpr) * this.quality;
    this.w = w; this.h = h; this.dpr = dpr;
    this.canvas.width = Math.max(1, Math.round(w * dpr));
    this.canvas.height = Math.max(1, Math.round(h * dpr));
    if (this.gl) this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
  };

  PearlScene.prototype.pixels = function () { return this.canvas.width * this.canvas.height; };

  PearlScene.prototype.render = function (s) {
    if (this.pending) this.poll();
    if (!this.ok) return;
    var gl = this.gl, u = this.u;
    gl.uniform2f(u.uRes, this.canvas.width, this.canvas.height);
    gl.uniform1f(u.uDpr, this.canvas.width / this.w);
    gl.uniform1f(u.uTime, s.time);
    gl.uniform1f(u.uPhase, s.phase);
    gl.uniform3f(u.uPearl, s.x, s.y, s.r);
    gl.uniform2f(u.uMouse, s.mx, s.my);
    gl.uniform1f(u.uMouseR, s.mr);
    gl.uniform1f(u.uLines, s.lines);
    gl.uniform1f(u.uLineStart, s.lineStart);
    gl.uniform1f(u.uLineReveal, s.lineReveal);
    gl.uniform1f(u.uAmp, s.amp);
    gl.uniform1f(u.uRings, s.rings);
    gl.uniform1f(u.uDigital, s.digital);
    gl.uniform1f(u.uShore, s.shore);
    gl.uniform4f(u.uBox, s.box[0], s.box[1], s.box[2], s.box[3]);
    gl.uniform1f(u.uBoxR, s.boxR);
    gl.uniform3f(u.uBase, s.mat.base[0], s.mat.base[1], s.mat.base[2]);
    gl.uniform3f(u.uShade, s.mat.shade[0], s.mat.shade[1], s.mat.shade[2]);
    gl.uniform1f(u.uIrid, s.mat.irid);
    gl.uniform1f(u.uIridShift, s.mat.shift);
    gl.uniform1f(u.uGloss, s.mat.gloss);
    gl.uniform2f(u.uTilt, s.tiltX, s.tiltY);
    gl.uniform1f(u.uThP, s.thP);
    gl.uniform1f(u.uSpread, s.spread);
    gl.uniform1f(u.uBirth, s.birth);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  window.PearlScene = PearlScene;
})();
