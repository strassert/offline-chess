// Die Welt: Berg, Meer, Stadt, Dorf, beide Strecken und die Bahnhoefe
import * as T from './three.js';
import { details } from './detail.js';
import { lerp, clamp, smooth, mod, rng, fbm, noise, Line, sweep, merge, box, texture, canvas, snowy, mood } from './util.js';
import * as tx from './tex.js';
import { makeSea } from './sky.js';

const V = (x, y, z) => new T.Vector3(x, y, z), UP = V(0, 1, 0), TOUCH = navigator.maxTouchPoints > 0;
const Y = 17, MZ = -60, SPAN = 3000;         // Schienenhoehe, Mittelpunkt des Bergs, Groesse der Welt
export const GAUGE = 2.3;                    // Abstand Gleismitte zur Streckenmitte

// ---------- Strecken: in den Bahnhoefen liegen fuenf Punkte auf einer Linie, dort ist das Gleis exakt gerade ----------
const pol = (deg, r) => V(Math.cos(deg * Math.PI / 180) * r, Y, Math.sin(deg * Math.PI / 180) * r), st5 = f => [-270, -150, 0, 150, 270].map(f);
export const main = new Line([
  ...st5(d => V(820, Y, d)), pol(39, 850), pol(56, 850), ...st5(d => V(-d, Y, 805)), pol(127, 850), pol(142, 850),
  ...st5(d => V(-810, Y, -d)), pol(217, 850), pol(236, 820), pol(257, 785), pol(283, 785), pol(304, 820), pol(323, 850),
], 2600);

const natural = (x, z) => {
  const r = Math.hypot(x, z - MZ), n = fbm(x / 240 + 5, z / 240 + 5); let h = 3 + 11 * n;
  if (r < 640) h += 300 * Math.pow(1 - r / 640, 1.25) * (1 + 0.16 * (fbm(x / 70, z / 70) - 0.5) * smooth(60, 200, r));
  if (r < 90) h = Math.min(h, 262);
  h += 118 * Math.exp(-Math.pow((x + 20) / 225, 4)) * smooth(-420, -640, z) * (0.8 + 0.4 * n);
  { const k = 1 - Math.abs(2 * fbm(x / 420 + 9, z / 300 + 2) - 1), k2 = 1 - Math.abs(2 * noise(x / 90 + 3, z / 120) - 1); h += 300 * Math.pow(smooth(960, 1560, Math.hypot(x, z)), 0.9) * Math.pow(k, 1.55) * (0.74 + 0.26 * k2) * smooth(420, 60, z); } // Grate statt runder Kuppen
  h = lerp(h, 4.2, smooth(-565, -650, x) * smooth(540, 430, Math.abs(z)));
  h = lerp(h, 6, smooth(610, 670, x) * smooth(520, 440, Math.abs(z)) * smooth(1420, 1340, x));
  return lerp(h, -17, smooth(590, 740, z + 90 * (noise(x / 210, 3) - 0.5) + 34 * (noise(x / 48, 8) - 0.5) + 12 * (noise(x / 17, z / 30) - 0.5)));
};
export const berg = (() => {
  const p = [-70, -35, 0, 35, 70].map(d => V(540, 0, MZ + d)), sp = d => 540 * Math.exp(-0.96 * (d - 15) * Math.PI / 180), at = (d, s) => V(Math.cos(d * Math.PI / 180) * sp(d), 0, MZ + s * Math.sin(d * Math.PI / 180) * sp(d));
  for (const d of [32, 48, 64, 80, 96, 113, 130]) p.push(at(d, 1)); p.push(...[46, 28, 0, -28, -46].map(d => V(-46, 0, MZ + d))); for (const d of [130, 113, 96, 80, 64, 48, 32]) p.push(at(d, -1));
  const l = new Line(p, 1600), n = l.n; let y = l.p.map(q => natural(q.x, q.z));
  const flat = [[540, MZ, 62], [-46, MZ, 46]].map(([x, z, r]) => [l.near(x, z, 1).i, Math.round(r / l.L * n)]), lev = () => { for (const [i, r] of flat) { const m = y[i]; for (let j = -r; j <= r; j++) y[(i + j + n) % n] = m; } };
  for (let k = 0; k < 260; k++) { lev(); y = y.map((v, i) => (y[(i - 3 + n) % n] + v * 2 + y[(i + 3) % n]) / 4); } lev();
  for (let k = 0; k < 30; k++) y = y.map((v, i) => (y[(i - 2 + n) % n] + v * 2 + y[(i + 2) % n]) / 4);
  l.p.forEach((q, i) => { q.y = y[i] + 0.9; }); l.finish(); return l;
})();
export const lines = { main, berg };
const inTunnel = main.p.map(p => natural(p.x, p.z) > Y + 13);
export const tunnel = (() => { let a = inTunnel.findIndex((v, i) => v && !inTunnel[(i - 1 + main.n) % main.n]), b = a; while (inTunnel[(b + 1) % main.n]) b++; return { a: a / main.n * main.L, b: b / main.n * main.L }; })();
// Eigene Plaetze fuer die grossen Sehenswuerdigkeiten: dort ist der Boden eben, Baeume und Steine bleiben weg
export const PLATZ = [
  { id: 'burg', x: -690, z: -735, r: 46, up: 14, flach: 1 }, { id: 'rad', x: 905, z: 478, r: 56, flach: 1 }, { id: 'hof', x: -880, z: 500, r: 34, flach: 1 }, { id: 'pagode', x: -235, z: 585, r: 17, flach: 1 }, { id: 'muehle', x: 812, z: -640, r: 13, up: 1.5, flach: 1 },
  { id: 'teich', x: -540, z: 440, r: 24, tief: 1 }, { id: 'fussball', x: -690, z: 395, r: 37 }, { id: 'spiel', x: -640, z: 345, r: 14, flach: 1 }, { id: 'tulpen', x: 735, z: -590, r: 74 }, { id: 'schafe', x: -455, z: -575, r: 44 }, { id: 'pferde', x: 440, z: -575, r: 44 }, { id: 'talstation', x: -400, z: 250, r: 13, flach: 1 }, { id: 'bergstation', x: -118, z: 31, r: 13, flach: 1 },
].map(p => ({ ...p, h: natural(p.x, p.z) + (p.up || 0) }));
for (const p of PLATZ) p.wasser = p.h - 0.7;
export function ground(x, z, m = main.near(x, z), c = berg.near(x, z)) {
  let h = natural(x, z);
  for (const p of PLATZ) if (p.flach || p.tief) { const d = Math.hypot(x - p.x, z - p.z); if (d < p.r * 1.7) h = p.flach ? lerp(p.h, h, smooth(p.r * 0.85, p.r * 1.7, d)) : lerp(p.h - 2.6 * smooth(p.r * 1.05, p.r * 0.55, d), h, smooth(p.r * 1.1, p.r * 1.7, d)); }
  if (m.d < 70) { if (m.s > tunnel.a && m.s < tunnel.b) { if (m.d < 34) h = Math.max(h, Y + 14); } else { const lim = Y - 6; h = Math.min(h, lerp(lim, Math.max(lim, h), smooth(16, 70, m.d))); } }
  // Hohe Lagen: Grate und Rinnen, nur mit Abstand zu beiden Strecken
  if (h > 40 && m.d > 90 && c.d > 50) { const k = Math.max(smooth(930, 1150, Math.hypot(x, z)), smooth(-500, -620, z) * smooth(340, 250, Math.abs(x + 20)), smooth(165, 205, h)) * smooth(40, 95, h) * smooth(90, 190, m.d) * smooth(50, 130, c.d); if (k > 0) h += k * (30 * (0.5 - Math.abs(2 * noise(x / 58 + 4, z / 58) - 1)) + 13 * (0.5 - Math.abs(2 * noise(x / 23, z / 23 + 7) - 1))); }
  if (c.d < 36) h = lerp(c.y - 1.1, h, smooth(12, 36, c.d));
  return h;
}
export const STATIONS = [
  { id: 'stadt', name: 'Stadt', line: 'main', x: 820, z: 0 }, { id: 'meer', name: 'Meer', line: 'main', x: 0, z: 805 }, { id: 'dorf', name: 'Dorf', line: 'main', x: -810, z: 0 },
  { id: 'tal', name: 'Alm', line: 'berg', x: 540, z: MZ }, { id: 'gipfel', name: 'Gipfel', line: 'berg', x: -46, z: MZ },
].map(s => ({ ...s, s: lines[s.line].sOf(s.x, s.z) }));

export const ICONS = {
  stadt: '<path d="M10 54V22h14v32M24 54V10h16v44M40 54V28h14v26" fill="currentColor"/><path d="M29 17h6M29 25h6M29 33h6M15 29h4M15 37h4M45 35h4M45 43h4" stroke="var(--cut)" stroke-width="3.4" stroke-linecap="round"/>',
  meer: '<path d="M4 26c7-8 13-8 19 0s12 8 18 0 12-8 19 0M4 41c7-8 13-8 19 0s12 8 18 0 12-8 19 0" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round"/>',
  dorf: '<g fill="currentColor"><circle cx="32" cy="17" r="10"/><circle cx="46.500" cy="27.500" r="10"/><circle cx="41" cy="44.500" r="10"/><circle cx="23" cy="44.500" r="10"/><circle cx="17.500" cy="27.500" r="10"/></g><circle cx="32" cy="32.500" r="7" fill="var(--cut)"/>',
  tal: '<path d="M14 22c-8-1-10-8-8-11 3 4 8 4 12 5 4-3 24-3 28 0 4-1 9-1 12-5 2 3 0 10-8 11 1 9-1 17-4 22 4 8-3 13-14 13s-18-5-14-13c-3-5-5-13-4-22z" fill="currentColor"/><path d="M25 28v3M39 28v3M27 46v2M37 46v2" stroke="var(--cut)" stroke-width="5" stroke-linecap="round"/>',
  gipfel: '<path d="M3 54 27 12q5-7 10 0l24 42z" fill="currentColor"/><path d="m22 27 6-10q4-5 8 0l6 10-5 5-5-5-5 5z" fill="var(--cut)"/>',
};
const svgImg = (id, color, cut) => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 64 64" color="${color}">${ICONS[id].replaceAll('var(--cut)', cut)}</svg>`); });

const PEOPLE = [['#d8412f', '#2b3a67'], ['#2b9bd8', '#3b3b46'], ['#f2b632', '#2456b0'], ['#3aa56a', '#4a3b2a'], ['#e8719f', '#4b4f7a'], ['#6f45b0', '#2f3642'], ['#eceff2', '#8a2f2f'], ['#ef8238', '#27506b'], ['#394457', '#23272f'], ['#c9b79a', '#5a4a3c']];
const SKIN = ['#f2c9a5', '#e0ac7e', '#b97f55', '#f6d7bd'], HAIR = ['#2b2320', '#5a3a22', '#c99a4b', '#1d1d24', '#8c4a2b', '#9a9a9a'];
function person(R, lo = false) { // lo = einfachere Figur fuer weiter weg
  const [a, b] = PEOPLE[Math.floor(R() * PEOPLE.length)], sk = SKIN[Math.floor(R() * 4)], ha = HAIR[Math.floor(R() * 6)], cap = (r, l) => new T.CapsuleGeometry(r, l, lo ? 1 : 2, lo ? 6 : 9), sp = (r, ...x) => { const q = (r < 0.03 ? 0.4 : r < 0.1 ? 0.55 : 1) * (lo ? 0.6 : 1); return new T.SphereGeometry(r, Math.max(5, Math.round(15 * q)), Math.max(3, Math.round(10 * q)), ...x); }, p = [];
  p.push([new T.CylinderGeometry(0.2, 0.25, 0.5, 14), a, 0, 1.12, 0], [sp(0.2), a, 0, 1.34, 0], [cap(0.045, 0.06), sk, 0, 1.52, 0], [sp(0.155), sk, 0, 1.68, 0.01], [sp(0.17, 0, 7, 0, 1.75), ha, 0, 1.7, -0.02, -0.35], [sp(0.018), '#20242e', -0.055, 1.69, 0.158], [sp(0.018), '#20242e', 0.055, 1.69, 0.158], [sp(0.024), sk, 0, 1.655, 0.165]);
  for (const s of [-1, 1]) p.push([cap(0.085, 0.62), b, s * 0.1, 0.5, 0], [box(0.13, 0.09, 0.27), '#23262d', s * 0.1, 0.05, 0.05], [cap(0.06, 0.42), a, s * 0.28, 1.12, 0, 0, 0, s * 0.14], [sp(0.06), sk, s * 0.325, 0.84, 0.01]);
  const x = R(); if (x < 0.3) p.push([box(0.3, 0.38, 0.16), ['#f2b632', '#3aa56a', '#d8412f'][Math.floor(R() * 3)], 0, 1.18, -0.28]); else if (x < 0.5) p.push([box(0.34, 0.52, 0.2), ['#2f6fb5', '#8a3f5b'][Math.floor(R() * 2)], 0.5, 0.36, 0.05], [box(0.03, 0.45, 0.03), '#6b7588', 0.5, 0.82, 0.05]); else if (x < 0.65) p.push([new T.CylinderGeometry(0.175, 0.18, 0.09, 16), a, 0, 1.79, -0.01], [box(0.2, 0.02, 0.14), a, 0, 1.77, 0.18]);
  if (R() < 0.3) p.push([new T.ConeGeometry(0.33, 0.55, 14, 1, true), a, 0, 0.85, 0]);
  return merge(p);
}

export async function buildWorld(scene, step = async () => {}) {
  const R = rng(7), W = {}, d0 = new T.Object3D(), col = new T.Color();
  const add = (g, m, cast = true, rec = true) => { const o = new T.Mesh(g, m); o.castShadow = cast; o.receiveShadow = rec; scene.add(o); return o; };
  const vc = (o = {}, sn = 1) => snowy(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, ...o }), sn), std = (color, o = {}, sn = 1) => snowy(new T.MeshStandardMaterial({ color, roughness: 0.85, ...o }), sn);
  // In Kacheln aufgeteilt, damit nur gezeichnet wird, was in der Naehe oder im Bild ist
  W.near = []; W.sicht = 1;
  const inst = (g, m, all, { cast = true, grid = 380, range = 0, layer = 0 } = {}) => {
    const tiles = new Map(); for (const q of all) { const key = Math.floor(q.x / grid) + '|' + Math.floor(q.z / grid); (tiles.get(key) || tiles.set(key, []).get(key)).push(q); }
    for (const list of tiles.values()) {
      const o = new T.InstancedMesh(g, m, list.length);
      list.forEach((q, i) => { d0.position.set(q.x, q.y, q.z); d0.rotation.set(q.rx || 0, q.r || 0, 0); if (q.n) { d0.quaternion.setFromUnitVectors(UP, q.n); } d0.scale.set(q.sx ?? q.k ?? 1, q.sy ?? q.k ?? 1, q.sz ?? q.k ?? 1); d0.updateMatrix(); o.setMatrixAt(i, d0.matrix); if (q.c) o.setColorAt(i, col.set(q.c)); });
      o.castShadow = cast; o.receiveShadow = true; o.computeBoundingSphere(); if (layer) o.layers.set(layer); scene.add(o); if (range) W.near.push([o, range + o.boundingSphere.radius]);
    }
  };
  const conc = tx.concrete(), concJ = tx.concrete(1), pave = tx.paving(), tac = tx.tactile(), tiles = tx.rooftiles();
  await step(0.18);

  // ---------- Gelaende: Gras, Fels, Sand und Schnee werden je Bildpunkt gemischt ----------
  {
    const N = 280, S = SPAN / 2, f = u => S * (0.62 * u + 0.38 * u * u * u), pos = [], mask = [], nearM = [], hs = [];
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const x = f(i / N * 2 - 1), z = f(j / N * 2 - 1), m = main.near(x, z, 6), c = berg.near(x, z, 5), h = ground(x, z, m, c), r = Math.hypot(x, z - MZ);
      pos.push(x, h, z); hs.push(h); nearM.push(m.d < 30 ? m.d : 99);
      mask.push(smooth(9, 5, c.d), Math.max(smooth(230, 340, r) * smooth(600, 500, r) * smooth(0.35, 0.5, noise(x / 90, z / 90)), 0.8 * smooth(-600, -680, z) * smooth(330, 250, Math.abs(x + 20))), smooth(872, 884, x) * smooth(1262, 1246, x) * smooth(386, 374, Math.abs(z)));
    }
    const idx = [], n1 = N + 1, inv = x => { let u = x / S; for (let i = 0; i < 7; i++) u -= (f(u) - x) / (S * (0.62 + 1.14 * u * u)); return clamp((u + 1) / 2 * N, 0, N - 0.001); }, gx = i => f(i / N * 2 - 1);
    // Hoehe des gezeichneten Netzes: alles, was am Boden steht, steht damit wirklich am Boden
    W.y = (x, z) => { const i = Math.floor(inv(x)), j = Math.floor(inv(z)), a = clamp((x - gx(i)) / (gx(i + 1) - gx(i))), b = clamp((z - gx(j)) / (gx(j + 1) - gx(j))), q = j * n1 + i; return a + b < 1 ? hs[q] + (hs[q + 1] - hs[q]) * a + (hs[q + n1] - hs[q]) * b : hs[q + n1 + 1] + (hs[q + n1] - hs[q + n1 + 1]) * (1 - a) + (hs[q + 1] - hs[q + n1 + 1]) * (1 - b); };
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * n1 + i, b = a + 1, c = a + n1, d = c + 1; for (const t of [[a, c, b], [b, c, d]]) { const lo = Math.min(...t.map(q => hs[q])), hi = Math.max(...t.map(q => hs[q])), md = Math.min(...t.map(q => nearM[q])); if (md < 10 && hi > Y + 7 && lo < Y + 7) continue; idx.push(...t); } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('mask', new T.Float32BufferAttribute(mask, 3)); g.setIndex(idx); g.computeVertexNormals();
    const mat = new T.MeshStandardMaterial({ roughness: 0.96, envMapIntensity: 0.55 }), uG = { value: tx.groundTex() }, uB = { value: tx.blades(TOUCH ? 512 : 1024) }, uR = { value: tx.strata(TOUCH ? 256 : 512) };
    mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, { uG, uB, uR, uSnow: mood.snow });
      s.vertexShader = 'attribute vec3 mask; varying vec3 vW, vWN, vK;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vW = position; vWN = normal; vK = mask;');
      s.fragmentShader = (TOUCH ? '' : '#define FEIN\n') + `uniform sampler2D uG, uB, uR; uniform float uSnow; varying vec3 vW, vWN, vK; vec3 gN; float gR;
        float hs(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        // Felswand: Bild von vorne und von der Seite, dazu die Neigung im Raum
        vec4 wand(float f, float q, inout vec3 n, float k){ vec4 x = texture2D(uR, vW.zy / f), z = texture2D(uR, vW.xy / f + .37); vec2 i = x.ba * 2. - 1., j = z.ba * 2. - 1.; n += k * mix(vec3(0., i.y, i.x), vec3(j.x, j.y, 0.), q); return mix(x, z, q); }\n` + s.fragmentShader
        .replace('#include <map_fragment>', `
          vec3 wn = normalize(vWN), an = abs(wn); float dist = length(vViewPosition), slope = 1. - wn.y, nearK = smoothstep(200., 15., dist); gN = vec3(0.);
          vec4 a = texture2D(uG, vW.xz / 5.3), b = texture2D(uG, vW.xz / 37. + .3), c = texture2D(uG, vW.xz / 260. + .7), e = texture2D(uG, vW.xz / 14.7 + .1), m5 = texture2D(uG, vW.xz / 61. + .55);
          // Fels: grosse Schichten von weitem, feine aus der Naehe
          float q = smoothstep(.35, .65, an.z / (an.x + an.z + .0001)); vec3 rn = vec3(0.); vec4 f1 = wand(143., q, rn, .9), f2 = wand(31., q, rn, .8 * smoothstep(900., 200., dist)), f3 = f2;
          #ifdef FEIN
          if (dist < 260.) f3 = wand(8.7, 1. - q, rn, .5 * nearK);
          #endif
          float rk = f1.r * .42 + mix(f2.r, f3.r, nearK * .45) * .58, crack = max(f1.g * .8, f2.g * .75);
          vec3 stone = mix(vec3(.1, .092, .088), vec3(.45, .415, .365), smoothstep(.12, .82, rk)); stone *= mix(vec3(1.), mix(vec3(1.1, .98, .82), vec3(.86, .93, 1.03), smoothstep(.3, .7, texture2D(uG, vec2(vW.y / 85. + c.a * .12, .13)).a)), .75);
          stone *= (1. - .55 * crack) * (.8 + .4 * smoothstep(.25, .6, texture2D(uG, vec2((vW.x + vW.z) / 47., vW.y / 420.)).a));
          // Gras: Halme aus der Naehe, Flecken und gemaehte Parzellen aus der Ferne
          vec3 grass = mix(vec3(.075, .19, .03), vec3(.21, .375, .07), clamp(e.a * .55 + (b.a - .5) * .9 + .22, 0., 1.)); grass = mix(grass, vec3(.27, .25, .1), smoothstep(.56, .74, m5.g) * .32); grass = mix(grass, vec3(.4, .45, .13), smoothstep(.5, .72, c.a) * .45); grass = mix(grass, vec3(.12, .29, .05), smoothstep(.45, .25, c.a) * .4);
          { vec2 pc = mat2(.94, .34, -.34, .94) * vW.xz / vec2(88., 61.); pc.x += .35 * hs(vec2(floor(pc.y), 3.)); vec2 id = floor(pc), fr = fract(pc); float h = hs(id + 7.), pk = smoothstep(.05, .02, slope) * smoothstep(34., 24., vW.y) * smoothstep(5., 8., vW.y + 4. * b.a) * (1. - vK.z), ed = min(min(fr.x, 1. - fr.x) * 88., min(fr.y, 1. - fr.y) * 61.);
            grass *= 1. + pk * ((h - .5) * .34 + (h > .55 ? .075 * smoothstep(-.35, .35, sin(fr.x * 88. * 1.05)) - .03 : 0.)); grass = mix(grass, vec3(.13, .23, .045), pk * smoothstep(1.3, .4, ed + e.r) * .55); }
          vec3 bl = texture2D(uB, vW.xz / 4.3).rgb * 2.;
          #ifdef FEIN
          bl = mix(bl, texture2D(uB, vW.zx / 11.3 + .37).rgb * 2., .42 * smoothstep(12., 60., dist));
          #endif
          vec3 halm = mix(vec3(1.), bl, smoothstep(210., 12., dist)) * mix(vec3(1.), texture2D(uB, vW.zx / 41. + .2).rgb * 2., .6 * smoothstep(900., 200., dist) * smoothstep(50., 170., dist)); grass *= halm;
          #ifdef FEIN
          if (dist < 75.) { vec2 g = vW.xz * 1.7, i = floor(g); float h = hs(i), dd = length(fract(g) - vec2(.25 + .5 * fract(h * 91.), .25 + .5 * fract(h * 37.))); grass = mix(grass, fract(h * 13.) > .45 ? vec3(.85, .85, .8) : vec3(.85, .62, .06), step(1. - .32 * smoothstep(.46, .62, m5.a), h) * smoothstep(.09, .05, dd) * smoothstep(75., 40., dist)); }
          #endif
          vec3 wood = mix(vec3(.05, .085, .025), vec3(.15, .13, .055), a.b * .5 + e.g * .5) * mix(vec3(1.), bl, nearK * .7), sand = mix(vec3(.62, .5, .3), vec3(.82, .71, .48), a.b * .5 + e.a * .5), path = mix(vec3(.24, .215, .175), vec3(.4, .36, .3), a.b * .7 + .3 * a.r), snow = mix(vec3(.72, .81, .93), vec3(.95, .965, .985), smoothstep(.25, .7, m5.a * .5 + b.a * .5)), town = mix(vec3(.33, .34, .34), vec3(.44, .44, .43), a.b * .5 + e.a * .5);
          float hh = vW.y + (b.a - .5) * 38. + (c.a - .5) * 30.;
          float wR = max(smoothstep(.19, .29, slope + (b.g - .5) * .16 + (rk - .5) * .12) * smoothstep(16., 40., vW.y), smoothstep(148., 184., hh)), wS = smoothstep(182., 200., hh + (rk - .5) * 26.) * (1. - smoothstep(.3, .44, slope + (rk - .5) * .3 - crack * .06)), wB = 1. - smoothstep(1.6, 4.4, vW.y + (b.a - .5) * 2.4);
          stone = mix(stone, grass * .8, smoothstep(.5, .32, slope + (rk - .5) * .5) * smoothstep(175., 110., vW.y) * .8); // Gras auf den Absaetzen
          vec3 k = mix(grass, wood, clamp(vK.y * (.55 + e.a * .6), 0., 1.) * .85); k = mix(k, town, vK.z); k = mix(k, stone, wR); k = mix(k, path, clamp(vK.x * 1.2 + (a.b - .5) * vK.x, 0., 1.)); k = mix(k, sand * mix(1., .5, smoothstep(.75, .15, vW.y + (e.a - .5) * .5)), wB); k = mix(k, snow, wS);
          float ws = uSnow * smoothstep(.36, .16, slope + (rk - .5) * .16 * wR) * (1. - wB * .75) * mix(.72, 1., smoothstep(.3, .5, m5.a * .5 + b.a * .3 + e.a * .2)) * (1. - clamp(vK.y, 0., 1.) * .35), sn = max(wS, ws); k = mix(k, snow * mix(vec3(1.), vec3(.9) + .1 * bl, nearK * .5), ws);
          #ifdef FEIN
          if (sn > .3 && dist < 60.) k += sn * step(.9965, hs(floor(vW.xz * 26.) + floor(normalize(vViewPosition).xy * 60.))) * 1.6 * smoothstep(60., 10., dist);
          #endif
          gN = rn * wR * (1. - .85 * sn) + vec3(b.a - .5, 0., e.a - .5) * (.16 + .2 * sn) * (1. - wR); gR = mix(.96, .74, sn); diffuseColor.rgb = k;`)
        .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(normalize(wn + gN), 0.)).xyz);')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gR;');
    };
    add(g, mat, false);
  }
  await step(0.34);

  // ---------- Meer ----------
  {
    const n = 256, d = new Uint16Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = ((i + 0.5) / n - 0.5) * SPAN, z = ((j + 0.5) / n - 0.5) * SPAN; d[j * n + i] = T.DataUtils.toHalfFloat(z < 380 ? 1.2 : (z < 700 ? ground(x, z) : natural(x, z)) / 26 + 0.75); }
    const h = new T.DataTexture(d, n, n, T.RedFormat, T.HalfFloatType); h.magFilter = h.minFilter = T.LinearFilter; h.needsUpdate = true;
    W.sea = makeSea(tx.wavesNormal(), h, SPAN, scene.fog); scene.add(W.sea);
  }

  // ---------- Schnellstrecke auf Stelzen ----------
  // Gleisplatten aus Beton: je 5 m eine Platte mit runden Haltezapfen, Stuetzpunkte alle 62,5 cm, dazwischen Rinne und Randweg
  const slab = (u, v) => { // Hoehe und Art: 0 Beton, 1 Platte, 2 Stuetzpunkt, 3 Schraube, 4 Fuge
    const m = u * 11.5 - 5.75, z = v * 5; let h = 0.2, art = 0; if (Math.abs(m) < 0.16) { h = 0.02; art = 4; }
    for (const g of [-GAUGE, GAUGE]) { const a = m - g, q = Math.abs(a), e = Math.min(z, 5 - z), pin = Math.hypot(a, e); if (q > 1.36) continue; if (q > 1.3 || e < 0.035) { h = 0.05; art = 4; } else { h = 0.52 + 0.08 * smooth(0, 0.05, Math.min(1.3 - q, e - 0.035)); art = 1; } if (pin < 0.3) { h = pin > 0.255 ? 0.05 : 0.62; art = pin > 0.255 ? 4 : 0; }
      const f = (v * 8) % 1 * 0.625 - 0.3125, d = Math.abs(q - 0.75); if (d < 0.26 && Math.abs(f) < 0.15) { h = 0.78 + 0.14 * smooth(0, 0.03, Math.min(0.26 - d, 0.15 - Math.abs(f))); art = 2; if (d < 0.14 && Math.abs(f) < 0.1) h = 1; if (Math.hypot(d - 0.19, f) < 0.035) { h = 1.05; art = 3; } } }
    return [h, art];
  };
  const dn = tx.tileNoise(51, 8, 5), dg = tx.tileNoise(52, 64, 3), ds = tx.tileNoise(53, 24, 3), dh = tx.tileNoise(55, 200, 2), DW = TOUCH ? 512 : 1024;
  const deckMap = tx.pixels(DW, DW / 2, (u, v) => { const [h, art] = slab(u, v), m = u * 11.5 - 5.75; let k = [0.5, 0.6, 0.47, 0.24, 0.2][art] + 0.15 * (dn(u, v) - 0.5) + 0.2 * (dg(u, v) - 0.5) + 0.14 * (dh(u, v) - 0.5) - 0.1 * smooth(0.55, 0.85, ds(u, v * 0.15)), r = 1.02, b = 0.94; for (const g of [-GAUGE, GAUGE]) { const q = Math.abs(Math.abs(m - g) - 0.75), rust = smooth(0.42, 0.05, q) * (0.7 + 0.6 * dn(v, u)); k *= 1 - 0.3 * rust; r += 0.16 * rust; b -= 0.16 * rust; k *= 1 - 0.12 * smooth(0.5, 0.1, Math.abs(m - g)) * dn(u * 2, v); } return [k * r, k * 0.985, k * b]; }, { srgb: true });
  const deckMat = snowy(new T.MeshStandardMaterial({ map: deckMap, normalMap: tx.relief(DW, DW / 2, (u, v) => slab(u, v)[0] + 0.05 * dg(u, v), 2.2), roughness: 0.9 }), 0.6), cMat = (o = {}, sn = 0.8) => snowy(new T.MeshStandardMaterial({ map: concJ, color: '#f1f1ee', roughness: 0.86, ...o }), sn);
  add(sweep(main, [[-5.75, -0.34, 5.75, -0.34]], { step: 5, uvLen: 5 }), deckMat, false);
  const e = 5.75, side = cMat();
  add(sweep(main, [[-e - 0.28, 0.72, -e, 0.72], [-e, 0.72, -e, -0.4], [e, -0.4, e, 0.72], [e, 0.72, e + 0.28, 0.72], [e + 0.28, 0.72, e + 0.28, -0.5], [e + 0.28, -0.5, e + 0.1, -0.6], [e + 0.1, -0.6, e + 0.1, -0.78], [e + 0.1, -0.78, e + 0.3, -0.86], [e + 0.3, -0.86, e + 0.3, -1.15], [e + 0.3, -1.15, 3.2, -2.05], [3.2, -2.05, -3.2, -2.05], [-3.2, -2.05, -e - 0.3, -1.15], [-e - 0.3, -1.15, -e - 0.3, -0.86], [-e - 0.3, -0.86, -e - 0.1, -0.78], [-e - 0.1, -0.78, -e - 0.1, -0.6], [-e - 0.1, -0.6, -e - 0.28, -0.5], [-e - 0.28, -0.5, -e - 0.28, 0.72]], { step: 5, uvLen: 3.2 }), side);
  const railSide = new T.MeshStandardMaterial({ color: '#5b4336', roughness: 0.75, metalness: 0.3 }), railTop = new T.MeshStandardMaterial({ color: '#d9d8d4', roughness: 0.34, metalness: 0.8, envMapIntensity: 0.8 });
  const rail = (l, o) => { add(sweep(l, [[0.055, 0, 0.055, -0.05], [0.055, -0.05, 0.025, -0.07], [0.025, -0.07, 0.025, -0.18], [0.025, -0.18, 0.1, -0.24], [-0.1, -0.24, -0.025, -0.18], [-0.025, -0.18, -0.025, -0.07], [-0.025, -0.07, -0.055, -0.05], [-0.055, -0.05, -0.055, 0]], { off: o, step: 5 }), railSide, false); add(sweep(l, [[-0.055, 0.005, 0.055, 0.005]], { off: o, step: 5 }), railTop, false, true); };
  for (const g of [-GAUGE, GAUGE]) for (const r of [-0.75, 0.75]) rail(main, g + r);
  {
    const piers = [], poles = [], P = V(), n = Math.floor(main.L / 32), caps = [], posts = [];
    for (let i = 0; i < n; i++) {
      const s = i / n * main.L; main.at(s, 0, 0, P); const t = main.dir(s), r = Math.atan2(t.x, t.z), tun = s > tunnel.a - 44 && s < tunnel.b + 44; if (tun) continue;
      const gy = Math.min(ground(P.x, P.z), 12) - 3; piers.push({ x: P.x, y: (Y - 3.6 + gy) / 2, z: P.z, r, sy: Y - 3.6 - gy }); caps.push({ x: P.x, y: Y - 3.02, z: P.z, r }); const near = STATIONS.some(q => q.line === 'main' && Math.abs(q.s - s) < 104); if (!near) poles.push({ x: P.x, y: Y, z: P.z, r });
    }
    const pier = new T.CylinderGeometry(1.5, 1.7, 1, 20); pier.scale(1.25, 1, 0.85); inst(pier, snowy(new T.MeshStandardMaterial({ map: conc, color: '#e9e8e4', roughness: 0.86 }), 0.5, { wet: 1 }), piers);
    const sh = new T.Shape(); sh.moveTo(-1.9, -1.6); sh.quadraticCurveTo(-2.2, -0.2, -4.2, 0.75); sh.lineTo(4.2, 0.75); sh.quadraticCurveTo(2.2, -0.2, 1.9, -1.6); const cap = new T.ExtrudeGeometry(sh, { depth: 2.2, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.12, bevelSegments: 2, curveSegments: 8 }); cap.translate(0, 0, -1.1); inst(cap, cMat({ map: conc }), caps);
    inst(merge([[box(1.1, 0.3, 1.5), '#2b2f36', -2.3, 0, 0], [box(1.1, 0.3, 1.5), '#2b2f36', 2.3, 0, 0]]), vc({ roughness: 0.9 }, 0), caps.map(q => ({ ...q, y: Y - 2.12 }))); // dunkle Brueckenlager
    // Fahrleitung: Mittelmast zwischen den Gleisen, damit nie ein Mast vor dem Zug steht. Alle Rohre haengen zusammen
    const pole = [], rod = (x1, y1, x2, y2, r, c = '#8c96a3') => { const l = Math.hypot(x2 - x1, y2 - y1); pole.push([new T.CylinderGeometry(r, r, l, 8), c, (x1 + x2) / 2, (y1 + y2) / 2, 0, 0, 0, Math.atan2(y2 - y1, x2 - x1) - Math.PI / 2]); };
    pole.push([new T.CylinderGeometry(0.12, 0.17, 7.9, 14), '#a7b1bd', 0, 3.6, 0], [box(0.6, 0.16, 0.6), '#7f8996', 0, -0.26, 0], [new T.SphereGeometry(0.14, 12, 8), '#a7b1bd', 0, 7.56, 0]);
    for (const s of [-1, 1]) { const g = s * GAUGE; rod(0, 6.8, s * 0.5, 6.78, 0.09, '#8a4326'); rod(s * 0.46, 6.78, g + s * 0.15, 6.75, 0.045); rod(0, 5.7, s * 0.48, 5.82, 0.09, '#8a4326'); rod(s * 0.44, 5.81, g - s * 0.3, 6.73, 0.05); rod(s * 0.82, 6.0, g + s * 0.4, 6.05, 0.035); rod(g + s * 0.3, 6.05, g + s * 0.12, 6.74, 0.022); rod(g - s * 0.75, 6.02, g, 5.64, 0.028, '#c3cad3'); }
    inst(merge(pole), vc({ roughness: 0.45, metalness: 0.5 }), poles, { layer: 2 }); // Ebene 2: in den Ansichten von oben ausgeblendet
    const wireM = new T.LineBasicMaterial({ color: '#66707d' }), seg = main.L / n;
    for (const o of [GAUGE, -GAUGE]) { const a = [], put = (s, y) => { main.at(s, o, y, P); a.push(P.x, P.y, P.z); }; for (let i = 0; i < n; i++) for (let k = 0; k < 6; k++) { const s0 = (i + k / 6) * seg, s1 = (i + (k + 1) / 6) * seg, sag = q => 6.75 - 0.85 * Math.sin(Math.PI * q); put(s0, 5.62); put(s1, 5.62); put(s0, sag(k / 6)); put(s1, sag((k + 1) / 6)); if (k) { put(s0, 5.62); put(s0, sag(k / 6)); } } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(a, 3)); const l = new T.LineSegments(g, wireM); l.layers.set(2); scene.add(l); }
    // Gelaender auf der Mauer
    for (let s = 0; s < main.L; s += 4) if (!(s > tunnel.a - 34 && s < tunnel.b + 34) && !STATIONS.some(q => q.line === 'main' && Math.abs(q.s - s) < 98)) for (const o of [-1, 1]) { main.at(s, o * (e + 0.14), 1.12, P); posts.push({ x: P.x, y: P.y, z: P.z }); }
    inst(box(0.06, 0.8, 0.06), std('#aab4c0', { metalness: 0.4, roughness: 0.4 }), posts, { cast: false, layer: 1, range: 420 });
    const free = [[tunnel.b + 32, main.L + STATIONS[0].s - 98], ...[0, 1].map(i => [STATIONS[i].s + 98, STATIONS[i + 1].s - 98]), [STATIONS[2].s + 98, tunnel.a - 32]];
    for (const [from, to] of free) for (const o of [-1, 1]) for (const y of [1.15, 1.5]) { const m = add(sweep(main, [[-0.03, y + 0.03, 0.03, y + 0.03], [0.03, y + 0.03, 0.03, y - 0.03], [-0.03, y - 0.03, -0.03, y + 0.03]], { from, to, step: 6, off: o * (e + 0.14) }), std('#b7c0cb', { metalness: 0.4, roughness: 0.4 }), false); m.layers.set(1); }
  }
  { // Kabelkanaele mit Deckeln am Rand, Schienenklammern und gelbe Balisen
    const lid = (u, v) => { const z = (v * 4) % 1, x = Math.min(u, 1 - u); return z < 0.03 || z > 0.97 || x < 0.03 ? 0 : Math.hypot((u - 0.5) * 0.7, (z - 0.5) * 0.5) < 0.05 ? 0.3 : 1; }, ln = tx.tileNoise(54, 32, 3);
    const lm = snowy(new T.MeshStandardMaterial({ map: tx.pixels(64, 256, (u, v) => { const k = (0.42 + 0.2 * lid(u, v)) * (0.82 + 0.36 * ln(u, v)) * (0.94 + 0.12 * (Math.floor(v * 4) % 3) / 2); return [k, k * 0.985, k * 0.95]; }, { srgb: true }), normalMap: tx.relief(64, 256, lid, 1.4), roughness: 0.9 }), 0.7);
    add(sweep(main, [[-5.36, -0.17, -4.66, -0.17], [-4.66, -0.17, -4.66, -0.34], [4.66, -0.34, 4.66, -0.17], [4.66, -0.17, 5.36, -0.17]], { step: 5, uvLen: 2 }), lm, false);
    const P = V(), t = V(), clips = [], bal = []; if (!TOUCH) for (let s = 0.3125; s < main.L; s += 0.625) { main.dir(s, t); const r = Math.atan2(t.x, t.z); for (const g of [-GAUGE, GAUGE]) for (const q of [-0.75, 0.75]) { main.at(s, g + q, -0.235, P); clips.push({ x: P.x, y: P.y, z: P.z, r }); } }
    const cl = [[box(0.44, 0.035, 0.2), '#6a5648', 0, 0, 0]]; for (const x of [-1, 1]) cl.push([box(0.1, 0.05, 0.13), '#40352d', x * 0.125, 0.045, 0], [new T.CylinderGeometry(0.026, 0.026, 0.08, 6), '#9a8f86', x * 0.15, 0.08, 0]); inst(merge(cl), vc({ roughness: 0.7, metalness: 0.3 }, 0.3), clips, { cast: false, grid: 44, range: 46, layer: 1 });
    for (let s = 60; s < main.L; s += 151) for (const g of [-GAUGE, GAUGE]) { main.at(s, g, -0.2, P); main.dir(s, t); bal.push({ x: P.x, y: P.y, z: P.z, r: Math.atan2(t.x, t.z) }); } inst(merge([[box(0.42, 0.07, 0.56), '#f2b91f', 0, 0, 0], [box(0.3, 0.02, 0.44), '#ffd65a', 0, 0.04, 0], [box(0.1, 0.05, 0.3), '#3a3f48', 0.3, -0.01, 0]]), vc({ roughness: 0.5 }), bal, { cast: false, range: 260, layer: 1 });
  }
  // Tunnel mit heller Betonhaube
  {
    const ring = [], outR = [], K = 18, r = 7.2, from = tunnel.a - 30, to = tunnel.b + 30;
    for (let i = 0; i < K; i++) { const a = Math.PI * i / K, b = Math.PI * (i + 1) / K, q = [Math.cos(a) * r, Math.sin(a) * r * 1.05 + 0.2], w = [Math.cos(b) * r, Math.sin(b) * r * 1.05 + 0.2]; ring.push([...q, ...w]); outR.push([-q[0] * 1.13, q[1] * 1.12, -w[0] * 1.13, w[1] * 1.12]); }
    const seg = tx.tileNoise(61, 6, 4), lin = tx.pixels(64, 256, (u, v) => { const k = 0.315 + 0.085 * seg(u, v) + 0.094 * Math.pow(0.5 - 0.5 * Math.cos(v * 6.283), 3) - (v < 0.022 ? 0.124 : 0); return [k * 0.87, k * 0.975, k * 1.12]; }, { srgb: true });
    add(sweep(main, ring, { from, to, step: 6, uvLen: 9 }), new T.MeshStandardMaterial({ map: lin, roughness: 0.85, side: T.DoubleSide, envMapIntensity: 0.12, emissive: '#aab4c4', emissiveMap: lin, emissiveIntensity: 0.42 }), false);
    add(sweep(main, [[-7.6, -0.36, -5.7, -0.36], [5.7, -0.36, 7.6, -0.36]], { from, to, step: 6 }), cMat(), false); const out = cMat({ map: conc });
    add(sweep(main, outR, { from, to: tunnel.a + 14, step: 5, uvLen: 4 }), out); add(sweep(main, outR, { from: tunnel.b - 14, to, step: 5, uvLen: 4 }), out);
    for (const sg of [-1, 1]) for (const [x, y, x2, y2, c] of [[7.08, 0.12, 6.9, 1.48, '#364455'], [6.88, 1.32, 6.87, 1.41, '#7cd5ee'], [6.98, 0.61, 6.96, 0.68, '#96a4b1']]) add(sweep(main, [[x * sg, y, x2 * sg, y2]], { from: from + 0.2, to: to - 0.2, step: 4 }), new T.MeshBasicMaterial({ color: c, side: T.DoubleSide }), false, false);
    const lamps = []; for (let s = from + 6; s < to - 4; s += 12) for (const o of [-1, 1]) { const p = main.at(s, o * 5.55, 4.75), t = main.dir(s); lamps.push({ x: p.x, y: p.y, z: p.z, r: Math.atan2(t.x, t.z) }); } inst(box(0.31, 0.16, 4.2), new T.MeshBasicMaterial({ color: new T.Color('#fff0ce').multiplyScalar(2.1) }), lamps, { cast: false }); inst(box(0.46, 0.13, 4.65), new T.MeshBasicMaterial({ color: '#293442' }), lamps.map(v => ({ ...v, y: v.y + 0.135 })), { cast: false });
    const face = (shape, s, sg, depth, m) => { const o = add(new T.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 28 }), m); main.at(s, 0, 0, o.position); o.lookAt(main.at(s + sg * 5)); return o; }, uvm = t => { const q = t.clone(); q.repeat.set(0.16, 0.16); q.needsUpdate = true; return q; }, fm = cMat({ map: uvm(conc) }), wm = cMat({ map: uvm(concJ), color: '#cfc9bb' });
    for (const [s, sg] of [[from, -1], [to, 1]]) { const sh = new T.Shape(); sh.absarc(0, 0.2, r * 1.2, 0, Math.PI, false); sh.lineTo(-r * 1.2, -3); sh.lineTo(-r, -3); sh.lineTo(-r, 0.2); sh.absarc(0, 0.2, r, Math.PI, 0, true); sh.lineTo(r, -3); sh.lineTo(r * 1.2, -3); const m = face(sh, s, sg, 1.2, fm); m.translateZ(-0.4); m.scale.y = 1.05;
      const rim = new T.Shape(); rim.absarc(0, 0.2, 7.61, 0, Math.PI, false); rim.lineTo(-7.61, -0.3); rim.lineTo(-7.39, -0.3); rim.absarc(0, 0.2, 7.39, Math.PI, 0, true); rim.lineTo(7.39, -0.3); rim.lineTo(7.61, -0.3); const band = face(rim, s, sg, 0.12, new T.MeshBasicMaterial({ color: '#e5b147' })); band.translateZ(0.84); band.scale.y = 1.05; }
    for (const [s, sg] of [[tunnel.a - 8, -1], [tunnel.b + 8, 1]]) { const sh = new T.Shape(); sh.moveTo(-28, -14); sh.lineTo(-28, 8); sh.quadraticCurveTo(0, 34, 28, 8); sh.lineTo(28, -14); sh.closePath(); const h = new T.Path(); h.absarc(0, 0.2, r * 1.1, 0, Math.PI, false); h.lineTo(-r * 1.1, -0.35); h.lineTo(r * 1.1, -0.35); sh.holes.push(h); face(sh, s, sg, 2, wm); }
  }
  // Rote Bogenbruecke
  {
    const a = main.sOf(610, 590), len = 200, red = std('#c93a2b', { roughness: 0.42, metalness: 0.1 }, 0.6), parts = [];
    for (const o of [-6.5, 6.5]) { const pts = []; for (let i = 0; i <= 40; i++) pts.push(main.at(a + len * i / 40, o, -1 + 31 * Math.sin(Math.PI * i / 40))); add(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 90, 0.72, 10), red); for (let i = 2; i < 39; i += 2) { const h = 31 * Math.sin(Math.PI * i / 40), p = main.at(a + len * i / 40, o, h / 2 - 0.6); parts.push({ x: p.x, y: p.y, z: p.z, sx: 0.16, sz: 0.16, sy: h }); } }
    for (let i = 11; i < 30; i += 3) { const h = 31 * Math.sin(Math.PI * i / 40) - 1, p = main.at(a + len * i / 40, 0, h), t = main.dir(a + len * i / 40); parts.push({ x: p.x, y: p.y, z: p.z, sx: 13, sz: 0.6, sy: 0.6, r: Math.atan2(t.x, t.z) }); } inst(box(1, 1, 1), red, parts);
  }
  // Leuchtpfosten entlang der Strecke, Lichterkette auf den Brueckenboegen, Signale vor den Bahnhoefen
  {
    const posts = [], caps = [], markers = [], arch = [], platforms = [], signalBoxes = [], greens = [], ambers = [], place = (s, off, h) => { const p = main.at(s, off, h), d = main.dir(s); return { x: p.x, y: p.y, z: p.z, r: Math.atan2(d.x, d.z) }; };
    const warm = new T.MeshBasicMaterial({ color: '#ffeed6' }), cool = new T.MeshBasicMaterial({ color: '#92ccee' }), iron = new T.MeshStandardMaterial({ color: '#414e63', roughness: 0.72 }), a = main.sOf(610, 590);
    for (let j = 0; j <= 40; j++) for (const sg of [-1, 1]) arch.push(place(a + 5 * j, 6.5 * sg, -1 + 31 * Math.sin(Math.PI * j / 40) + 0.78));
    for (let s = 0; s < main.L; s += 42) { if (s > tunnel.a - 55 && s < tunnel.b + 55 || STATIONS.some(q => q.line === 'main' && Math.abs(q.s - s) < 112)) continue; for (const sg of [-1, 1]) { const o = sg * 5.73; posts.push(place(s, o, 1.34)); caps.push(place(s, o, 2.08)); markers.push(place(s, o, 1.89)); } }
    for (const st of STATIONS.filter(q => q.line === 'main')) for (const sg of [-1, 1]) { for (let j = -80; j < 51; j += 12) platforms.push(place(st.s + j, sg * 6.2, 5.32)); for (const [d, lit] of [[-480, greens], [-233, ambers], [113, greens]]) { const s = st.s + sg * d; const q = place(s, sg * 5.32, 0); q.r += sg < 0 ? Math.PI : 0; signalBoxes.push(q); lit.push({ ...q, y: q.y + (lit === greens ? 4.36 : 3.8) }); } }
    const pole = [[new T.CylinderGeometry(0.05, 0.065, 1.4, 8), '#414e63', 0, 0, 0], [box(0.26, 0.05, 0.26), '#414e63', 0, -0.68, 0], [box(0.3, 0.05, 0.3), '#4c5a70', 0, 0.4, 0], [new T.CylinderGeometry(0.05, 0.25, 0.14, 4, 1).rotateY(Math.PI / 4), '#4c5a70', 0, 0.76, 0], [new T.SphereGeometry(0.045, 8, 6), '#4c5a70', 0, 0.85, 0]]; for (const x of [-0.12, 0.12]) for (const z of [-0.12, 0.12]) pole.push([box(0.025, 0.28, 0.025), '#414e63', x, 0.56, z]); inst(merge(pole), vc({ roughness: 0.55, metalness: 0.3 }), posts, { range: 430 });
    inst(new T.CylinderGeometry(0.085, 0.085, 0.24, 10), cool, markers, { cast: false, range: 650 }); inst(box(0.52, 0.46, 0.54), warm, arch, { cast: false }); inst(box(0.26, 0.1, 3.8), warm, platforms, { cast: false, range: 520 });
    { // Signal: Mast mit Leiter, Schirmen ueber den Lampen und weiss gerandeter Blende
      const g = [[new T.CylinderGeometry(0.085, 0.1, 5, 12), '#8d98a8', 0, 2.3, 0.2], [box(0.5, 0.12, 0.5), '#6d7787', 0, -0.12, 0.2], [box(0.92, 2.02, 0.06), '#eef1f4', 0, 3.8, 0.02], [box(0.84, 1.94, 0.1), '#141b26', 0, 3.8, 0], [box(0.5, 1.7, 0.26), '#232c3a', 0, 3.8, 0.14], [new T.SphereGeometry(0.09, 10, 8), '#8d98a8', 0, 4.82, 0.2], [box(0.34, 0.5, 0.26), '#7d8796', 0, 1.2, 0.42], [box(0.3, 0.02, 0.02), '#3a4252', 0, 1.3, 0.56]];
      for (const y of [4.36, 3.8, 3.24]) g.push([new T.CylinderGeometry(0.235, 0.235, 0.3, 18, 1, true, Math.PI * 0.32, Math.PI * 1.36).rotateX(Math.PI / 2).rotateZ(Math.PI), '#0d121a', 0, y, -0.18], [new T.CylinderGeometry(0.2, 0.2, 0.04, 18).rotateX(Math.PI / 2), y > 4 ? '#0f3b2b' : y > 3.5 ? '#4a3510' : '#5a1717', 0, y, -0.055]);
      for (const x of [-0.17, 0.17]) g.push([box(0.035, 4.2, 0.035), '#aab4c2', x, 2.15, 0.5]); for (let y = 0.35; y < 4.2; y += 0.32) g.push([box(0.34, 0.03, 0.03), '#aab4c2', 0, y, 0.5]);
      const m = vc({ roughness: 0.5, metalness: 0.2 }); m.side = T.DoubleSide; inst(merge(g), m, signalBoxes, { range: 550 });
    }
    for (const [pts, c] of [[greens, '#24fba4'], [ambers, '#ffc135']]) inst(new T.SphereGeometry(0.185, 16, 8).scale(1, 1, 0.35).translate(0, 0, -0.08), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(1.9) }), pts, { cast: false, range: 550 });
    W.railLights = n => { warm.color.set('#fff3d4').multiplyScalar(0.7 + n * 1.65); cool.color.set('#b6dcf8').multiplyScalar(0.62 + n * 1.7); };
  }
  await step(0.44);

  // ---------- Zahnradstrecke ----------
  {
    const gn = tx.tileNoise(71, 40, 2), gm = tx.tileNoise(72, 8, 3), sl = (u, v) => Math.abs(u - 0.5) < 0.3 && (v * 5) % 1 > 0.3 && (v * 5) % 1 < 0.68, h = (u, v) => sl(u, v) ? 0.75 : gn(u, v);
    const map = tx.pixels(256, 512, (u, v) => { if (Math.abs(u - 0.5) < 0.034) { const t = (v * 30) % 1 > 0.45; return t ? [0.74, 0.77, 0.8] : [0.2, 0.21, 0.24]; } if (sl(u, v)) { const k = 0.7 + 0.5 * gm(u * 0.2, v); return [0.4 * k, 0.28 * k, 0.19 * k]; } const k = 0.42 + 0.26 * gn(u, v); return [k, k * 0.95, k * 0.88]; }, { srgb: true });
    add(sweep(berg, [[-2.3, -0.24, 2.3, -0.24]], { step: 3, uvLen: 3.4 }), snowy(new T.MeshStandardMaterial({ map, normalMap: tx.relief(256, 512, h, 1.8), roughness: 1 }), 0.55), false);
    const gr = tx.pixels(128, 128, (u, v) => { const k = 0.44 + 0.22 * gn(u, v); return [k, k * 0.94, k * 0.85]; }, { srgb: true }); add(sweep(berg, [[2.3, -0.24, 3.3, -0.62], [3.3, -0.62, 6.4, -2.6], [-6.4, -2.6, -3.3, -0.62], [-3.3, -0.62, -2.3, -0.24]], { step: 3, uvLen: 3 }), snowy(new T.MeshStandardMaterial({ map: gr, normalMap: tx.relief(128, 128, gn, 1.3), roughness: 1 })), false);
    for (const r of [-0.6, 0.6]) rail(berg, r);
    // echte Zahnstange in der Mitte und eine eigene Fahrleitung
    const P = V(), teeth = [], poles = [], metal = new T.MeshStandardMaterial({ color: '#c9d0d8', roughness: 0.3, metalness: 0.8 }); add(sweep(berg, [[-0.08, -0.02, 0.08, -0.02], [0.08, -0.02, 0.08, -0.24], [-0.08, -0.24, -0.08, -0.02]], { step: 4 }), metal, false);
    for (let q = 0; q < berg.L; q += 0.2) { berg.at(q, 0, 0.015, P); const t = berg.dir(q); teeth.push({ x: P.x, y: P.y, z: P.z, r: Math.atan2(t.x, t.z), k: 1 }); } inst(box(0.17, 0.09, 0.1), metal, teeth, { cast: false, grid: 40, range: 75, layer: 1 });
    const n = Math.floor(berg.L / 26), a = []; for (let i = 0; i < n; i++) { const q = i / n * berg.L, t = berg.dir(q); berg.at(q, 0, 0, P); poles.push({ x: P.x, y: P.y, z: P.z, r: Math.atan2(t.x, t.z) }); for (let k = 0; k < 5; k++) for (const u of [k, k + 1]) { berg.at((i + u / 5) / n * berg.L, 0, 5.46, P); a.push(P.x, P.y, P.z); } }
    const wg = new T.BufferGeometry(); wg.setAttribute('position', new T.Float32BufferAttribute(a, 3)); const wl = new T.LineSegments(wg, new T.LineBasicMaterial({ color: '#66707d' })); wl.layers.set(1); scene.add(wl);
    inst(merge([[new T.CylinderGeometry(0.1, 0.15, 7.4, 10), '#7a5638', -2.7, 2.7, 0], [box(2.9, 0.09, 0.09), '#6b7480', -1.35, 5.95, 0], [box(1.6, 0.06, 0.06), '#6b7480', -2.0, 5.6, 0, 0, 0, 0.45], [new T.CylinderGeometry(0.05, 0.05, 0.5, 8), '#8a4326', 0, 5.7, 0]]), vc({ roughness: 0.6 }), poles, { range: 600 });
  }

  // ---------- Bahnhoefe ----------
  const signs = {}; for (const s of STATIONS) signs[s.id] = await svgImg(s.id, '#ffffff', '#17306b');
  const glass = new T.MeshPhysicalMaterial({ color: '#dff1f8', roughness: 0.05, transparent: true, opacity: 0.26, side: T.DoubleSide, envMapIntensity: 1.6, depthWrite: false }), steel = vc({ roughness: 0.45, metalness: 0.25 }), soft = vc({ roughness: 0.85 }), glow = new T.MeshBasicMaterial({ color: new T.Color('#fff2d2').multiplyScalar(1.5) });
  const clockT = new T.CanvasTexture(canvas(256, 256, () => {})); clockT.colorSpace = T.SRGBColorSpace;
  W.clock = () => { const g = clockT.image.getContext('2d'), n = new Date(), h = (n.getHours() % 12 + n.getMinutes() / 60) / 12 * 6.283, m = n.getMinutes() / 60 * 6.283; g.fillStyle = '#fff'; g.beginPath(); g.arc(128, 128, 128, 0, 7); g.fill(); g.strokeStyle = '#17306b'; g.lineWidth = 12; g.stroke(); for (let i = 0; i < 12; i++) { g.save(); g.translate(128, 128); g.rotate(i / 12 * 6.283); g.fillStyle = '#17306b'; g.fillRect(i % 3 ? -4 : -8, -110, i % 3 ? 8 : 16, 24); g.restore(); } for (const [a, l, w, c] of [[h, 58, 15, '#17306b'], [m, 88, 10, '#17306b']]) { g.save(); g.translate(128, 128); g.rotate(a); g.fillStyle = c; g.fillRect(-w / 2, -l, w, l + 16); g.restore(); } clockT.needsUpdate = true; }; W.clock();
  const vend = texture(256, 512, (g, w, h) => { g.fillStyle = '#f4f7f9'; g.fillRect(0, 0, w, h); g.fillStyle = '#1b2a44'; g.fillRect(14, 20, w - 28, 260); const q = rng(4); for (let r = 0; r < 4; r++) { g.fillStyle = '#e9f3fa'; g.fillRect(20, 78 + r * 64, w - 40, 5); for (let c = 0; c < 8; c++) { g.fillStyle = ['#e8432f', '#2aa7e6', '#ffc53a', '#3bb273', '#ffffff', '#ff8a3c'][Math.floor(q() * 6)]; g.beginPath(); g.roundRect(24 + c * 26.5, 34 + r * 64, 18, 44, 6); g.fill(); } } g.fillStyle = '#cfd8e0'; g.fillRect(14, 296, w - 28, 80); g.fillStyle = '#20293a'; g.fillRect(30, 400, w - 60, 62); g.fillStyle = '#ffc928'; g.fillRect(180, 312, 44, 44); });
  const vendM = new T.MeshStandardMaterial({ map: vend, emissiveMap: vend, emissive: '#fff', emissiveIntensity: 0.4, roughness: 0.3 });
  for (const st of STATIONS) {
    const l = lines[st.line], hs = st.line === 'main', g = new T.Group(), half = hs ? 92 : 25, h = hs ? 1.08 : 0.64, y0 = hs ? -0.4 : -1.4;
    l.at(st.s, 0, 0, g.position); g.lookAt(l.at(st.s + 3).setY(g.position.y)); scene.add(g);
    const put = (geo, m, x = 0, y = 0, z = 0, layer = 0) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = m !== glass && m !== glow; o.receiveShadow = true; if (layer) o.layers.set(layer); g.add(o); return o; };
    // Kante mit 14 cm Luft zum Wagenkasten
    const e0 = hs ? GAUGE + 1.68 + 0.14 : 1.36 + 0.14, wide = hs ? 6.6 : 4.9, sides = hs ? [1, -1] : [1], rep = (t, a, b) => { const q = t.clone(); q.repeat.set(a, b); q.needsUpdate = true; return q; };
    const tileM = snowy(new T.MeshStandardMaterial({ map: rep(pave.map, wide / 2.4, half / 1.2), normalMap: rep(pave.nor, wide / 2.4, half / 1.2), roughness: 0.62 }), 0.3), tacM = new T.MeshStandardMaterial({ map: rep(tac.map, 1, half * 2 / 0.55), normalMap: rep(tac.nor, 1, half * 2 / 0.55), roughness: 0.6 }), edgeM = cMat({ map: rep(conc, half / 2, 1) }, 0.3);
    const P = [], S = []; // Metall, Weiches
    for (const sd of sides) {
      const cx = sd * (e0 + wide / 2), back = sd * (e0 + wide - 0.25), X = u => sd * (e0 + u);
      put(box(wide, h - 0.12 - y0, half * 2), edgeM, cx + sd * 0.1, (h - 0.12 + y0) / 2); // Unterbau leicht zurueckgesetzt
      const top = put(new T.PlaneGeometry(wide, half * 2), tileM, cx, h); top.rotation.x = -Math.PI / 2; top.castShadow = false;
      S.push([box(0.32, 0.13, half * 2), '#f2f1ec', X(0.16), h - 0.06, 0], [box(0.1, 0.014, half * 2), '#e2392b', X(0.5), h + 0.004, 0]);
      const t = put(new T.PlaneGeometry(0.55, half * 2), tacM, X(1.05), h + 0.012); t.rotation.x = -Math.PI / 2; t.castShadow = false;
      // Bogendach aus Stahlrippen, Glas und Holz
      const r0 = -half + 3, r1 = hs ? 58 : 9, arc = (o, th) => { const sh = new T.Shape(), a = [X(wide - 0.35), h + 3.55 + o], b = [X(wide - 2.2), h + 5.35 + o], c = [X(0.15), h + 4.75 + o]; sh.moveTo(...a); sh.quadraticCurveTo(...b, ...c); sh.lineTo(c[0], c[1] - th); sh.quadraticCurveTo(b[0], b[1] - th, a[0], a[1] - th); return sh; };
      const ext = (sh, d) => new T.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false, curveSegments: 12 }), roof = put(ext(arc(0.16, 0.05), r1 - r0), glass, 0, 0, r0); roof.renderOrder = 3;
      const ribs = [], n = Math.round((r1 - r0) / (hs ? 6 : 5)), wood = [];
      for (let i = 0; i <= n; i++) { const z = r0 + (r1 - r0) * i / n; ribs.push([ext(arc(0.1, 0.34), 0.22), '#f3f6f8', 0, 0, z - 0.11]); if (i % 2 === 0) { ribs.push([new T.CylinderGeometry(0.13, 0.16, 4.7, 14), '#f3f6f8', X(wide - 1.75), h + 2.3, z], [new T.CylinderGeometry(0.22, 0.24, 0.5, 14), '#5b6675', X(wide - 1.75), h + 0.25, z], [new T.CylinderGeometry(0.07, 0.07, 2.1, 8), '#f3f6f8', X(wide - 2.6), h + 4.05, z, 0, 0, sd * 0.95], [new T.CylinderGeometry(0.06, 0.06, 1.2, 8), '#f3f6f8', X(wide - 1.15), h + 3.75, z, 0, 0, sd * -0.9]); } }
      for (const u of [0.2, 1.7, 3.3, 4.8]) if (u < wide - 0.4) { const q = u / wide, y = h + lerp(4.78, 4.95, Math.sin(q * 2.4)) - (u > wide * 0.7 ? 0.45 : 0); wood.push([box(0.12, 0.12, r1 - r0), '#b98350', X(u), y + 0.02, (r0 + r1) / 2]); }
      put(merge(ribs), steel); put(merge(wood), soft);
      for (let z = r0 + 3; z < r1 - 2; z += hs ? 6 : 5) put(box(0.18, 0.06, 2.4), glow, X(wide - 3), h + 4.42, z, 1);
      // Rueckwand aus Glas
      put(box(0.05, 1.7, r1 - r0), glass, back, h + 1.05, (r0 + r1) / 2).renderOrder = 3; for (let z = r0; z <= r1 + 0.1; z += 3) P.push([box(0.08, 1.95, 0.08), '#8f9aa8', back, h + 0.97, z]); P.push([box(0.1, 0.07, r1 - r0), '#8f9aa8', back, h + 1.95, (r0 + r1) / 2], [box(0.12, 0.2, half * 2), '#aab3bf', back + sd * 0.05, h + 0.1, 0]); for (let z = r1 + 3; z < half; z += 3) P.push([box(0.07, 1.1, 0.07), '#8f9aa8', back, h + 0.55, z]); P.push([box(0.08, 0.07, half - r1), '#8f9aa8', back, h + 1.1, (half + r1) / 2], [box(0.05, 0.05, half - r1), '#8f9aa8', back, h + 0.6, (half + r1) / 2]);
      // Baenke, Pflanzen, Automaten, Muelleimer
      for (let z = r0 + 9, i = 0; z < r1 - 6; z += hs ? 14 : 11, i++) {
        const x = X(wide - 1); for (let q = 0; q < 4; q++) S.push([box(0.12, 0.05, 2.2), '#b5763f', x - sd * (0.3 - q * 0.15), h + 0.48, z]); for (let q = 0; q < 3; q++) S.push([box(0.05, 0.12, 2.2), '#b5763f', x + sd * 0.32, h + 0.68 + q * 0.17, z, 0, 0, sd * -0.12]); if (R() < 0.55) { const c = PEOPLE[Math.floor(R() * PEOPLE.length)], z1 = z + (R() - 0.5), sk = SKIN[Math.floor(R() * 4)]; S.push([new T.CylinderGeometry(0.19, 0.23, 0.55, 14), c[0], x, h + 0.8, z1], [new T.SphereGeometry(0.19, 14, 10), c[0], x, h + 1.04, z1], [new T.SphereGeometry(0.155, 16, 12), sk, x, h + 1.36, z1], [new T.SphereGeometry(0.168, 16, 10, 0, 7, 0, 1.75), HAIR[Math.floor(R() * 6)], x + sd * 0.02, h + 1.38, z1, 0, 0, sd * -0.35]); for (const l of [-0.1, 0.1]) S.push([new T.CapsuleGeometry(0.085, 0.4, 4, 10), c[1], x - sd * 0.28, h + 0.56, z1 + l, 0, 0, Math.PI / 2], [new T.CapsuleGeometry(0.075, 0.36, 4, 10), c[1], x - sd * 0.5, h + 0.28, z1 + l], [box(0.27, 0.09, 0.12), '#23262d', x - sd * 0.55, h + 0.05, z1 + l]); }
        for (const q of [-0.8, 0.8]) P.push([box(0.5, 0.06, 0.08), '#4b5563', x, h + 0.42, z + q], [box(0.07, 0.42, 0.08), '#4b5563', x - sd * 0.15, h + 0.21, z + q], [box(0.07, 1.1, 0.08), '#4b5563', x + sd * 0.27, h + 0.55, z + q]);
        const pz = z + (hs ? 5 : 3.6); S.push([box(0.7, 0.5, 1.9), '#8d6b4c', x, h + 0.25, pz], [box(0.6, 0.06, 1.8), '#3d2c1f', x, h + 0.5, pz]); for (let q = 0; q < 16; q++) { const a = (q / 16 - 0.5) * 1.7, f = ['#ff6f91', '#ffd23f', '#ffffff', '#b07be0'][q % 4]; S.push([new T.SphereGeometry(0.17, 7, 5), q % 2 ? '#4d8c3a' : '#5fa344', x + (R() - 0.5) * 0.4, h + 0.62 + R() * 0.12, pz + a], [new T.SphereGeometry(0.065, 6, 4), f, x + (R() - 0.5) * 0.46, h + 0.82 + R() * 0.1, pz + a]); }
        if (hs && i % 3 === 1) for (const q of [0, 1.15]) { const b = put(box(0.75, 1.9, 1.08), std(q ? '#d8412f' : '#2b7fc4', { roughness: 0.3 }, 0), back - sd * 0.55, h + 0.95, z - 4 + q); const f = put(new T.PlaneGeometry(1.0, 1.8), vendM, back - sd * 0.93, h + 0.96, z - 4 + q); f.rotation.y = -sd * Math.PI / 2; b.castShadow = true; }
        P.push([new T.CylinderGeometry(0.2, 0.18, 0.8, 14), i % 2 ? '#3a8f5c' : '#2f6fb5', X(wide - 1.75) - sd * 0.0, h + 0.4, z + 2.1]);
      }
      // Uhr
      const cz = hs ? 24 : 2; P.push([new T.CylinderGeometry(0.42, 0.42, 0.16, 28), '#17306b', X(2.7), h + 3.6, cz, Math.PI / 2], [box(0.05, 0.9, 0.05), '#8f9aa8', X(2.7), h + 4.3, cz]); for (const q of [-1, 1]) { const f = put(new T.CircleGeometry(0.38, 28), new T.MeshStandardMaterial({ map: clockT, emissiveMap: clockT, emissive: '#fff', emissiveIntensity: 0.35 }), X(2.7), h + 3.6, cz + q * 0.09); if (q < 0) f.rotation.y = Math.PI; }
    }
    put(merge(P), steel); put(merge(S), soft);
    // Haengeschilder quer und grosse Schilder an der Rueckwand
    const face = texture(512, 320, (c, w, q) => { c.fillStyle = '#17306b'; c.fillRect(0, 0, w, q); c.fillStyle = '#ffc928'; c.fillRect(0, q - 26, w, 26); if (signs[st.id]) c.drawImage(signs[st.id], w / 2 - 88, 16, 176, 176); c.fillStyle = '#fff'; c.font = '800 74px "M PLUS Rounded 1c", system-ui, sans-serif'; c.textAlign = 'center'; c.fillText(st.name, w / 2, 268); });
    const signM = new T.MeshStandardMaterial({ map: face, roughness: 0.4, emissive: '#fff', emissiveMap: face, emissiveIntensity: 0.3 });
    for (const sd of sides) {
      for (const z of hs ? [-60, -18, 34] : [-10]) { const x = sd * (e0 + wide - 0.42); put(box(0.1, 1.5, 2.4), std('#17306b', { roughness: 0.4 }, 0), x, h + 2.75, z); for (const q of [-1, 1]) { const f = put(new T.PlaneGeometry(2.3, 1.43), signM, x + q * 0.06, h + 2.75, z); f.rotation.y = q * Math.PI / 2; } }
      for (const z of hs ? [-38, 6, 46] : [6]) { const x = sd * (e0 + 2.7); put(box(2, 1.25, 0.1), std('#17306b', { roughness: 0.4 }, 0), x, h + 3.35, z); for (const q of [-1, 1]) { const f = put(new T.PlaneGeometry(1.9, 1.18), signM, x, h + 3.35, z + q * 0.06); if (q < 0) f.rotation.y = Math.PI; } for (const q of [-0.8, 0.8]) put(box(0.04, 0.8, 0.04), std('#8f9aa8'), x + q, h + 4.3, z); }
    }
    if (hs) { // Halle unter den Gleisen
      const sea = st.id === 'meer', gy = sea ? 0 : (st.id === 'stadt' ? 6 : 4.2), hh = Y - 2.2 - gy, fac = texture(256, 256, (c, w, q) => { c.fillStyle = '#eceff1'; c.fillRect(0, 0, w, q); const gr = c.createLinearGradient(0, 40, 0, 236); gr.addColorStop(0, '#9fd0ea'); gr.addColorStop(0.5, '#4f8fb8'); gr.addColorStop(1, '#2e5f84'); c.fillStyle = gr; c.fillRect(10, 40, w - 20, 196); c.fillStyle = '#dfe6ea'; for (const x of [66, 124, 182]) c.fillRect(x, 40, 6, 196); c.fillRect(10, 130, w - 20, 7); c.fillStyle = '#17306b'; c.fillRect(0, 12, w, 14); }, { repeat: true }); fac.repeat.set(20, 1);
      if (!sea) { const m = put(box(18.6, hh, 150), [0, 0, 1, 1, 0, 0].map(i => i ? conc && cMat({ map: conc }) : snowy(new T.MeshStandardMaterial({ map: fac, roughness: 0.18, metalness: 0.15, emissiveMap: fac, emissive: '#ffd9a0', emissiveIntensity: 0 }), 0)), 0, gy - Y + hh / 2, 0); W.halls = [...(W.halls || []), m.material[0]]; }
      const pil = []; for (let z = -84; z <= 84; z += 21) for (const x of [-8.6, 8.6]) pil.push([new T.CylinderGeometry(0.62, 0.7, sea ? 24 : hh, 18), '#d9dbd8', x, sea ? -13 : gy - Y + hh / 2, z], [box(4.6, 0.7, 1.4), '#d9dbd8', x + Math.sign(x) * -0.2, -1.2, z]); put(merge(pil), vc({ map: conc }, 0.5));
    } else { // Almhuette
      const w = '#9a6638', dk = '#6d4426', roof = (s, m) => { const b = box(6.1, 0.22, 15.4), u = b.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 3, u.getY(i) * 7); const o = put(b, m, e0 + wide + 4.8 + s * 2.45, 5.05, -4); o.rotation.z = -s * 0.56; }, rm = snowy(new T.MeshStandardMaterial({ map: tiles.map, normalMap: tiles.nor, color: '#b5422e', roughness: 0.75 }));
      roof(1, rm); roof(-1, rm); const H = []; for (let i = 0; i < 9; i++) H.push([box(7, 0.4, 13), i % 2 ? w : '#8c5a30', 0, 1.2 + i * 0.41, 0]); H.push([box(7.4, 1.4, 13.4), '#cfc8b8', 0, 0.3, 0], [merge([[box(0.1, 0.1, 0.1), w]]), w]); for (let i = 0; i < 6; i++) H.push([box(7 - i * 1.16, 0.4, 12.8), i % 2 ? w : dk, 0, 4.9 + i * 0.36, 0]);
      for (const z of [-4.2, 0, 4.2]) H.push([box(7.16, 1.35, 1.35), '#f5efe2', 0, 2.6, z], [box(7.2, 1.12, 1.12), '#39536d', 0, 2.6, z], [box(7.24, 1.12, 0.07), '#f5efe2', 0, 2.6, z], [box(7.5, 0.3, 1.6), '#7c4d2b', 0, 1.75, z], ...[-0.5, -0.2, 0.15, 0.5].map(q => [box(7.7, 0.24, 0.24), ['#e8432f', '#ff6f91', '#e8432f', '#ffffff'][Math.floor(R() * 4)], 0, 1.98, z + q]), [box(7.2, 1.3, 0.34), '#3f7d4a', 0, 2.6, z + 0.92], [box(7.2, 1.3, 0.34), '#3f7d4a', 0, 2.6, z - 0.92]); H.push([box(1.1, 2.4, 1.1), '#b9b2a3', 1.4, 6.8, 3.5]);
      put(merge(H), soft, e0 + wide + 4.8, -0.6, -4);
    }
    st.group = g; st.floor = h; st.edge = e0; st.people = [];
    for (let i = 0; i < (hs ? 20 : 9); i++) { const m = new T.Mesh(person(R), soft); m.castShadow = true; m.layers.set(1); m.scale.setScalar(R() < 0.33 ? 0.66 : 0.98 + R() * 0.1); const home = V(e0 + 2.3 + R() * (wide - 4.6), h, (R() - 0.5) * half * (hs ? 1.5 : 1.3)); m.position.copy(home); m.rotation.y = -Math.PI / 2 + (R() - 0.5) * 1.2; g.add(m); st.people.push({ m, home, state: 'wartet', t: R() * 9, exit: i % 3 === 2 }); }
    if (hs) for (let i = 0; i < 8; i++) { const m = new T.Mesh(person(R), soft); m.castShadow = true; m.layers.set(1); m.position.set(-e0 - 1.8 - R() * 2.6, h, (R() - 0.5) * 130); m.rotation.y = Math.PI / 2 + (R() - 0.5) * 1.4; g.add(m); }
  }
  await step(0.62);

  // ---------- Dorfplan: zuerst Strassen, dann Grundstuecke links und rechts, Haeuser schauen zur Strasse ----------
  const seq = (a, b, st, f) => { const o = []; for (let q = a; q <= b + 0.01; q += st) o.push(f(q)); return o; }, A = z => -752 + 8 * Math.sin(z / 70), B = z => -688 + 9 * Math.sin(z / 90 + 1), D = z => 752 + 6 * Math.sin(z / 80), E = z => 690 + 8 * Math.sin(z / 95 + 2);
  const cross = (a, b, z) => seq(0, 1, 0.05, k => [lerp(a(z), b(z), k), z + 2 * Math.sin(k * 5)]), streets = [
    seq(-330, 330, 3, z => [A(z), z]), seq(-300, 300, 3, z => [B(z), z]), seq(-330, 330, 3, z => [-866 + 2.5 * Math.sin(z / 60), z]), ...[-290, -150, 0, 150, 290].map(z => cross(A, B, z)), seq(-790, A(0), 3, x => [x, 0]),
    seq(-380, 420, 3, z => [D(z), z]), seq(-350, 400, 3, z => [E(z), z]), ...[-330, -180, -30, 120, 270, 392].map(z => cross(E, D, z)), seq(D(0), 792, 3, x => [x, 0]), seq(0, 1, 0.02, k => [lerp(E(400), 588, k) + 14 * Math.sin(k * 6), lerp(400, 545, k)]) ];
  const plots = [], paths = [], hedges = [], gardens = [], cars = [], sheds = [], streetPts = streets.flat(), folk = [], lampsV = [], shade = [];
  const offStreet = (x, z, d, skip) => !streetPts.some(p => p !== skip && Math.abs(p[0] - x) < d && Math.abs(p[1] - z) < d && Math.hypot(p[0] - x, p[1] - z) < d);
  streets.forEach((st, si) => { const one = si === 2; let acc = 9; for (let i = 1; i < st.length - 1; i++) { acc += Math.hypot(st[i][0] - st[i - 1][0], st[i][1] - st[i - 1][1]); if (acc < 16.5) continue; let used = false;
    for (const sd of one ? [-1] : [1, -1]) { const [px, pz] = st[i], tx_ = st[i + 1][0] - st[i - 1][0], tz = st[i + 1][1] - st[i - 1][1], l = Math.hypot(tx_, tz), nx = tz / l * sd * (one ? (tz > 0 ? 1 : -1) : 1), nz = -tx_ / l * sd * (one ? (tz > 0 ? 1 : -1) : 1), set = 11.2 + R() * 2.4, x = px + nx * set, z = pz + nz * set; if (main.near(x, z).d < 28 || berg.near(x, z).d < 24 || W.y(x, z) < 3 || !offStreet(x, z, 9.4) || plots.some(p => Math.hypot(p.x - x, p.z - z) < 15.2)) continue; used = true;
      const rot = Math.atan2(-nx, -nz), y = Math.min(W.y(x, z), W.y(x - nx * 4, z - nz * 4)), at = (dx, dz) => [x + Math.cos(rot) * dx + Math.sin(rot) * dz, z - Math.sin(rot) * dx + Math.cos(rot) * dz]; plots.push({ x, z });
      if (R() < 0.1) { for (let k = 0; k < 5; k++) { const [gx, gz] = at((R() - 0.5) * 12, (R() - 0.5) * 10); gardens.push({ x: gx, z: gz, big: k < 3 }); } continue; } // Gruenflaeche
      const mi = Math.floor(R() * 3); plots[plots.length - 1].house = { x, y: y - 0.12, z, r: rot, k: 0.94 + R() * 0.14, mi }; shade.push({ x, z, k: 9 });
      const front = set - 4.4; for (let q = 0; q < Math.ceil(front / 1.5); q++) { const [ax, az] = at(mi === 1 ? 0 : -2.8, 4.4 + q * 1.5 + 0.5); paths.push({ x: ax, y: W.y(ax, az) + 0.03, z: az, r: rot, sx: 1.25, sz: 1.42, sy: 0.12 }); }
      for (const [hx, hz, hr] of [[-7.4, 3.6, 1], [-7.4, -1.2, 1], [7.4, 3.6, 1], [7.4, -1.2, 1], [4.6, 6.4, 0]]) if (R() < 0.8) { const [ax, az] = at(hx, hz); if (offStreet(ax, az, 3.2) && !plots.some(p => p.house && p.x !== x && Math.hypot(p.x - ax, p.z - az) < 6.8)) hedges.push({ x: ax, y: W.y(ax, az) - 0.05, z: az, r: rot + (hr ? Math.PI / 2 : 0), k: 0.9 + R() * 0.2 }); }
      for (let k = 0; k < 3; k++) { const [gx, gz] = at((R() < 0.5 ? -1 : 1) * (5.6 + R()), -4 - R() * 5); gardens.push({ x: gx, z: gz, big: k === 0 && R() < 0.75 }); }
      if (R() < 0.38) { const [ax, az] = at(6.1, 5.2); if (offStreet(ax, az, 3)) cars.push({ x: ax, y: W.y(ax, az) + 0.04, z: az, r: rot }); } if (R() < 0.3) { const [ax, az] = at(6.2, -5.6); if (offStreet(ax, az, 5)) sheds.push({ x: ax, y: W.y(ax, az) - 0.1, z: az, r: rot }); } if (R() < 0.5) { const [ax, az] = at((R() - 0.5) * 9, 6.2 + R() * 2); folk.push({ x: ax, y: W.y(ax, az) + 0.03, z: az, r: rot + (R() - 0.5) * 2.5 }); }
    } if (used) acc = 0; } });
  for (const st of streets) for (let i = 6; i < st.length; i += 13) { const [x, z] = st[i], [a, b] = st[i - 1], l = Math.hypot(x - a, z - b), px = x + (z - b) / l * 2.6, pz = z - (x - a) / l * 2.6; if (W.y(px, pz) > 3) lampsV.push({ x: px, y: W.y(px, pz), z: pz, r: Math.atan2((x - a) / l, (z - b) / l) + Math.PI }); }
  { // Strassen als schmale Baender auf dem Gelaende
    const pos = [], uv = [], idx = [], kpos = [], kidx = [], bandG = (p, u, i) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); if (u) g.setAttribute('uv', new T.Float32BufferAttribute(u, 2)); g.setIndex(i); g.computeVertexNormals(); return g; };
    const lay = (st, hw, up, P, U, I) => { let len = 0; const b0 = P.length / 3; st.forEach(([x, z], i) => { const a = st[Math.max(0, i - 1)], b = st[Math.min(st.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (b[1] - a[1]) / l, nz = -(b[0] - a[0]) / l; if (i) len += Math.hypot(x - st[i - 1][0], z - st[i - 1][1]); for (let k = 0; k < 5; k++) { const o = (k / 2 - 1) * hw, X = x + nx * o, Z = z + nz * o; P.push(X, W.y(X, Z) + up, Z); U?.push(k / 4, len / 4); } if (i < st.length - 1) for (let k = 0; k < 4; k++) { const q = b0 + i * 5 + k; I.push(q, q + 5, q + 1, q + 1, q + 5, q + 6); } }); };
    for (const st of streets) { lay(st, 2.55, 0.05, kpos, null, kidx); lay(st, 1.95, 0.09, pos, uv, idx); }
    const an = tx.tileNoise(98, 32, 3), po = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, side: T.DoubleSide }; add(bandG(kpos, null, kidx), std('#a89f8d', po, 0.75), false); add(bandG(pos, uv, idx), std('#fff', { ...po, polygonOffsetFactor: -4, map: tx.pixels(128, 128, (u, v) => { const k = 0.36 + 0.16 * an(u, v); return [k, k * 0.99, k * 0.97]; }, { srgb: true }) }, 0.35), false);
  }
  // ---------- Pflanzen ----------
  const free = (x, z, dm, dc, id) => !PLATZ.some(p => p.id !== id && Math.hypot(x - p.x, z - p.z) < p.r + 3) && main.near(x, z, 8).d > dm && berg.near(x, z, 6).d > dc;
  const scatter = (n, pick, dm = 15, dc = 9) => { const out = []; let guard = n * 30; while (out.length < n && guard--) { const p = pick(); if (!p) continue; const [x, z] = p; if (!free(x, z, dm, dc)) continue; const y = W.y(x, z); if (y < 2.4) continue; out.push({ x, y: y - 0.12, z, r: R() * 6.28 }); } return out; };
  // rund zwei Drittel der Baeume in Gruppen, dazwischen freie Wiesen
  const grove = (n, pick, dm, dc) => { const out = []; let guard = n * 8; while (out.length < n && guard--) { const p = pick(); if (!p) continue; const x = R(), m = x < 0.62 ? 4 + Math.floor(R() * 9) : x < 0.84 ? 2 + Math.floor(R() * 2) : 1, rad = 2.6 * Math.sqrt(m) + 1; out.push(...scatter(m, () => { const a = R() * 6.28, q = Math.sqrt(R()) * rad; return [p[0] + Math.cos(a) * q, p[1] + Math.sin(a) * q]; }, dm, dc)); } return out; };
  const ring = (a, b, c = 0) => { const r = a + (b - a) * Math.sqrt(R()), f = R() * 6.283; return [Math.cos(f) * r, c + Math.sin(f) * r]; }, size = (l, a, b, cs) => l.map(q => ({ ...q, k: a + R() * (b - a), c: cs && cs[Math.floor(R() * cs.length)] }));
  // Laubkrone aus Blattkarten, Normalen zeigen von der Mitte weg, unten und innen dunkler
  const crown = (n, blobs, sz, seed, lo = 0.4) => {
    const q = rng(seed), pos = [], nor = [], uv = [], co = [], a = V(), b = V(), c = V(), d = V(), o = V(), cy = blobs.reduce((s, x) => s + x[1], 0) / blobs.length;
    for (let i = 0; i < n; i++) { const [bx, by, bz, br] = blobs[i % blobs.length]; d.set(q() - 0.5, q() - 0.42, q() - 0.5).normalize(); o.set(bx, by, bz).addScaledVector(d, br * (0.62 + 0.4 * q())); c.set(q() - 0.5, q() - 0.5, q() - 0.5).addScaledVector(d, 0.9).normalize(); a.set(q() - 0.5, q() - 0.5, q() - 0.5).cross(c).normalize(); b.crossVectors(c, a); const s = sz * (0.75 + q() * 0.5), sh = clamp(0.5 + 0.42 * (o.y - cy) / 2.6 + 0.16 * d.y, lo, 1.05), N = V(o.x, (o.y - cy) * 0.9 + 0.7, o.z).normalize(); for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { pos.push(o.x + a.x * (u - 0.5) * s + b.x * (v - 0.5) * s, o.y + a.y * (u - 0.5) * s + b.y * (v - 0.5) * s, o.z + a.z * (u - 0.5) * s + b.z * (v - 0.5) * s); nor.push(N.x, N.y, N.z); uv.push(u, v); co.push(sh, sh, sh); } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new T.Float32BufferAttribute(co, 3)); return g;
  };
  const leafM = (map, wind = 0.012, sn = 2) => snowy(new T.MeshStandardMaterial({ map, alphaTest: 0.42, side: T.DoubleSide, vertexColors: true, roughness: 0.9, envMapIntensity: 0.5 }), 0, { wind, frost: sn });
  const bark = snowy(new T.MeshStandardMaterial({ map: tx.pixels(64, 128, (() => { const n = tx.tileNoise(81, 8, 4); return (u, v) => { const k = 0.5 + 0.7 * Math.abs(n(u, v * 0.25) - 0.5) * 2; return [0.42 * k, 0.32 * k, 0.24 * k]; }; })(), { srgb: true }), roughness: 1 }), 0.08);
  const trunk = (h, r, br = []) => merge([[new T.CylinderGeometry(r * 0.55, r, h, 8), '#fff', 0, h / 2, 0], ...br.map(([x, y, z, l, rx, rz]) => [new T.CylinderGeometry(r * 0.22, r * 0.42, l, 6), '#fff', x, y, z, rx, 0, rz])]);
  const mkFir = seed => { const q = rng(seed), pos = [], nor = [], uv = [], co = []; for (let t = 0; t < 12; t++) { const y = 1.3 + t * 0.66, r0 = (2.2 + (seed % 3) * 0.28) * Math.pow(1 - t / 12.8, 0.8 + (seed % 2) * 0.35) + 0.2, y0 = 0, n = t < 6 ? 8 : t < 10 ? 6 : 5; for (let i = 0; i < n; i++) { const a = (i + (t % 2) * 0.5 + q() * 0.5) / n * 6.283, c = Math.cos(a), s = Math.sin(a), r = r0 * (0.78 + 0.4 * q()), w = r0 * 0.6, dr = (0.62 + 0.3 * q()) * r + 0.2, up = 0.45 + q() * 0.2, tw = (q() - 0.5) * 0.7; const p = (u, v) => { const rr = v * r, x = c * rr - s * (u - 0.5) * 2 * w * 0.8, z = s * rr + c * (u - 0.5) * 2 * w * 0.8; return [x, y + up - Math.pow(v, 1.4) * dr - Math.abs(u - 0.5) * 0.35 + (u - 0.5) * tw, z]; }; for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { const P = p(u, v), N = V(c * 0.75, 0.75, s * 0.75).normalize(), sh = lerp(0.4, 1.12, v) * lerp(0.8, 1.1, t / 12); pos.push(...P); nor.push(N.x, N.y, N.z); uv.push(u, v); co.push(sh, sh, sh); } } } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new T.Float32BufferAttribute(co, 3)); return g; }, firsG = [5, 6, 7].map(mkFir);
  const plant = (list, crownG, m, tr, sh = 2.4) => { for (const q of list) shade.push({ x: q.x, z: q.z, k: sh * q.k }); inst(crownG, m, list, { grid: 260 }); if (tr) inst(tr, bark, list.map(q => ({ ...q, c: null })), { grid: 260, range: 520 }); };
  const greenT = tx.leaves(['#33591f', '#467a29', '#5c9434', '#7db044'], 3), pinkT = tx.leaves(['#d9799d', '#f0a3bd', '#fbc6d6', '#ffe4ec'], 4, 1.25, 210);
  const greens = ['#ffffff', '#e4f0c8', '#cfe0a8', '#f3ffd8', '#b9d69a'], firs = ['#ffffff', '#d8ead2', '#c2d9c4', '#eef7dc'];
  const pinkM = leafM(pinkT), greenM = leafM(greenT), firM = leafM(tx.needles(), 0.006, 1), bl = [[0, 4.3, 0, 1.9], [1.35, 3.6, 0.5, 1.35], [-1.2, 3.7, -0.6, 1.35], [0.2, 3.5, -1.3, 1.2], [-0.2, 5.4, 0.3, 1.2]];
  { const l = [...size(grove(1150, () => { const [x, z] = ring(215, 600, MZ), r = Math.hypot(x, z - MZ); return noise(x / 90, z / 90) > lerp(0.62, 0.44, smooth(215, 330, r)) && (x < 300 || z > 90 || z < -210) ? [x, z] : null; }, 15, 9), 0.8, 1.7, firs), ...size(grove(430, () => [-20 + (R() - 0.5) * 560, -640 - R() * 480], 30, 9), 0.9, 1.8, firs)].filter(q => offStreet(q.x, q.z, 6)); for (let i = 0; i < 3; i++) plant(l.filter((_, j) => j % 3 === i), firsG[i], firM, trunk(3, 0.3)); }
  inst(new T.DodecahedronGeometry(1.4, 1), snowy(new T.MeshStandardMaterial({ map: conc, roughness: 1, color: '#a39a8e' })), scatter(300, () => ring(70, 330, MZ), 30, 7).map(q => ({ ...q, y: q.y + 0.1, rx: R() * 0.7, sx: 0.5 + R() * R() * 2.6, sy: 0.4 + R() * R() * 1.9, sz: 0.5 + R() * R() * 2.4, c: ['#d8d0c4', '#b9b1a6', '#a59d92'][Math.floor(R() * 3)] })), { range: 700 });
  const oakC = crown(120, bl, 1.75, 11), oakT = trunk(3.6, 0.34, [[0.5, 3, 0.2, 1.8, 0.2, -0.7], [-0.5, 3, -0.2, 1.7, -0.3, 0.7]]), cherC = crown(110, bl.map(([x, y, z, r]) => [x * 1.15, y * 0.86, z * 1.15, r]), 1.55, 12, 0.8), cherT = trunk(3, 0.27, [[0.6, 2.4, 0.2, 1.9, 0.2, -0.85], [-0.6, 2.4, -0.2, 1.8, -0.3, 0.85]]);
  const clear = q => offStreet(q.x, q.z, 4.2) && !plots.some(p => p.house && Math.hypot(p.x - q.x, p.z - q.z) < 7.6), gt = (big, cs) => gardens.filter(q => q.big === big && offStreet(q.x, q.z, 3.6)).map(q => ({ ...q, y: W.y(q.x, q.z) - 0.1, r: R() * 6, k: big ? 0.6 + R() * 0.35 : 0.8 + R() * 0.8, c: cs[Math.floor(R() * cs.length)] }));
  plant([...size(grove(520, () => { const [x, z] = ring(600, 1250); return z < 560 && !(x < -600 && Math.abs(z) < 470) && !(x > 640 && Math.abs(z) < 500) ? [x, z] : null; }, 17, 9), 0.85, 1.75, greens), ...gt(true, greens).filter((_, i) => i % 2)].filter(clear), oakC, greenM, oakT, 2.9);
  plant([...size([...scatter(64, () => [848 + R() * 16, (R() - 0.5) * 760], 30), ...grove(90, () => [-640 - R() * 150, (R() - 0.5) * 760], 17, 9), ...scatter(60, () => [560 + R() * 80, -170 + R() * 240], 24, 14), ...grove(70, () => { const s = R() * main.L, p = main.at(s, R() < 0.5 ? 27 : -22); return p.z < 540 ? [p.x, p.z] : null; }, 17, 20)], 0.85, 1.5, ['#ffffff', '#fff0f4', '#ffe3ea']), ...gt(true, ['#ffffff', '#ffeaf0']).filter((_, i) => !(i % 2))].filter(clear), cherC, pinkM, cherT, 2.7);
  const bush = crown(34, [[0, 0.5, 0, 0.75], [0.6, 0.4, 0.2, 0.55], [-0.5, 0.4, -0.3, 0.6]], 1.1, 13), bushes = size([...scatter(420, () => { const p = main.at(R() * main.L, (R() < 0.5 ? 1 : -1) * (9 + R() * 26)); return p.z < 590 ? [p.x, p.z] : null; }, 8, 9), ...scatter(160, () => { const p = berg.at(R() * berg.L, (R() < 0.5 ? 1 : -1) * (8 + R() * 18)); return p.y < 170 ? [p.x, p.z] : null; }, 20, 7)], 0.6, 1.5, greens); inst(bush, greenM, [...bushes.filter(clear), ...gt(false, greens)], { grid: 200, range: 420 });
  { // Gras in ovalen Gruppen, am Rand kuerzer, dazu Blumenflecken
    const c = new T.PlaneGeometry(1.25, 0.5); c.translate(0, 0.23, 0); const g = merge([0, 1.05, -1.05].map(a => [c.clone().rotateY(a), '#fff'])), n = g.attributes.normal, p = g.attributes.position, co = g.attributes.color; for (let i = 0; i < n.count; i++) { n.setXYZ(i, 0, 1, 0); const k = p.getY(i) < 0.1 ? 0.62 : 1.12; co.setXYZ(i, k, k, k); }
    const spots = [...Array(420)].map(() => { const q = main.at(R() * main.L, (R() < 0.8 ? 1 : -1) * (8 + 30 * R())); return q.z < 580 && !(q.x > 866 && Math.abs(q.z) < 390) ? [q.x, q.z, 8] : null; }).concat([...Array(300)].map(() => { const q = berg.at(R() * berg.L, (R() < 0.75 ? 1 : -1) * (8 + 22 * R())); return q.y < 150 ? [q.x, q.z, 20] : null; })).filter(Boolean), grass = [], flow = [];
    for (const [x, z, dm] of spots) { const rx = 1.6 + R() * 3.4, rz = 1.2 + R() * 2.2, a = R() * 3.14, m = Math.round(rx * rz * 2.1); grass.push(...scatter(m, () => { const t = R() * 6.28, q = Math.sqrt(R()), u = Math.cos(t) * rx * q, v = Math.sin(t) * rz * q; return [x + u * Math.cos(a) - v * Math.sin(a), z + u * Math.sin(a) + v * Math.cos(a)]; }, Math.min(dm, 7), 6.4).map(q => { const e = 1 - Math.min(1, Math.hypot(q.x - x, q.z - z) / rx); return { ...q, y: q.y + 0.1, sx: 0.8 + R() * 0.4, sz: 0.8 + R() * 0.4, sy: 0.35 + e * 0.9 + R() * 0.25, c: ['#f4f7dc', '#e2ecb4', '#d0dfa0'][Math.floor(R() * 3)] }; })); if (R() < 0.62) { const cs = ['#ffffff', '#ffd23f', '#ff8fb4', '#b48be8'][Math.floor(R() * 4)]; flow.push(...scatter(5 + Math.floor(R() * 7), () => [x + (R() - 0.5) * rx * 2.2, z + (R() - 0.5) * rz * 2.2], Math.min(dm, 7), 6.4).map(q => ({ ...q, y: q.y + 0.1, k: 0.9 + R() * 0.5, c: cs }))); } }
    inst(g, leafM(tx.tuft(), 0.05), grass.filter(q => offStreet(q.x, q.z, 3)), { cast: false, grid: 110, range: 170, layer: 1 });
    const fl = []; for (let i = 0; i < 7; i++) { const a = i * 2.4, q = 0.12 + i * 0.055, h = 0.24 + (i % 3) * 0.07, x = Math.cos(a) * q, z = Math.sin(a) * q; for (let k = 0; k < 5; k++) { const pe = new T.CircleGeometry(0.046, 5); pe.rotateX(-Math.PI / 2 + 0.25); fl.push([pe, '#ffffff', x + Math.cos(k * 1.257) * 0.048, h, z + Math.sin(k * 1.257) * 0.048]); } fl.push([new T.OctahedronGeometry(0.03, 0), '#e0a92a', x, h + 0.012, z], [new T.CylinderGeometry(0.008, 0.01, h, 3, 1, true), '#4f8a34', x, h / 2, z]); }
    inst(merge(fl), vc({ roughness: 0.8, side: T.DoubleSide }), flow.filter(q => offStreet(q.x, q.z, 3)), { cast: false, grid: 110, range: 190, layer: 1 });
  }
  await step(0.74);

  // ---------- Reisfelder ----------
  {
    const rn = tx.tileNoise(91, 32, 2), rows = tx.pixels(256, 256, (u, v) => { const k = Math.pow(0.5 + 0.5 * Math.sin(u * 6.283 * 20), 0.7) * (0.55 + 0.6 * rn(u, v)); return [0.35 + 0.65 * k, 0.4 + 0.6 * k, 0.3 + 0.5 * k]; }, { srgb: true }); const f = [], w = [], dam = [];
    for (let i = 0; i < 7; i++) for (let j = 0; j < 17; j++) { const x = -932 - i * 46, z = (j - 8) * 48; if (Math.abs(z) < 60 && i === 0) continue; dam.push({ x, y: 4.3, z, sx: 45, sz: 47, sy: 0.5 }); if (R() < 0.18) w.push({ x, y: 4.62, z, sx: 42, sz: 44 }); else f.push({ x, y: 4.45, z, sx: 42, sz: 44, sy: 0.7, c: ['#8cc04a', '#a5cf58', '#6fae40', '#cfcf5c', '#7fba50'][Math.floor(R() * 5)] }); }
    inst(box(1, 1, 1), snowy(new T.MeshStandardMaterial({ map: rows, roughness: 0.9 })), f, { cast: false }); inst(box(1, 1, 1), std('#7a8a48'), dam, { cast: false }); const pl = new T.PlaneGeometry(1, 1); pl.rotateX(-Math.PI / 2); inst(pl, new T.MeshStandardMaterial({ color: '#5f8f94', roughness: 0.04, metalness: 0.55, envMapIntensity: 1.4 }), w, { cast: false });
  }
  // ---------- Haeuser: drei Bautypen mit Fenstern, Tueren, Balkon und Ziegeldach ----------
  {
    const models = [[9, 8, 5.6, 2, 0.5], [11, 8.5, 3.4, 1, 0.62], [8, 10, 6, 2, 0.45]].map(([w, d, h, fl, pitch], mi) => {
      const D = [], G = [], fh = h / fl, white = '#fbfaf6', win = (x, y, z, ry, ww = 1.15, wh = 1.25) => { const c = Math.cos(ry), s = Math.sin(ry), at = (g, cl, dx, dy, dz) => [g, cl, x + dx * c + dz * s, y + dy, z - dx * s + dz * c, 0, ry]; D.push(at(box(ww + 0.22, wh + 0.22, 0.1), white, 0, 0, 0.03), at(box(ww + 0.4, 0.09, 0.26), '#d9d4c8', 0, -wh / 2 - 0.14, 0.12)); G.push(at(box(ww, wh, 0.06), new T.Color().setRGB(R(), 0.5, 0.5), 0, 0, 0.075)); D.push(at(box(0.06, wh, 0.05), white, 0, 0, 0.115), at(box(ww, 0.05, 0.05), white, 0, wh * 0.12, 0.115)); };
      for (let f = 0; f < fl; f++) { const y = f * fh + fh * 0.55; for (const x of [-w * 0.3, w * 0.3]) { if (!(f === 0 && x < 0 && mi !== 1)) win(x, y, d / 2, 0); win(x, y, -d / 2, Math.PI); } if (f) win(0, y, d / 2, 0, 1.7); for (const z of [-d * 0.24, d * 0.24]) { win(w / 2, y, z, Math.PI / 2); win(-w / 2, y, z, -Math.PI / 2); } }
      const dx = mi === 1 ? 0 : -w * 0.3; D.push([box(1.2, 2.2, 0.12), '#7a4a2c', dx, 1.1, d / 2 + 0.05], [box(1.44, 2.36, 0.08), white, dx, 1.15, d / 2 + 0.02], [box(0.08, 0.2, 0.1), '#e3c25a', dx + 0.42, 1.05, d / 2 + 0.14], [box(2.2, 0.12, 1.3), '#8a6a52', dx, 2.62, d / 2 + 0.6], [box(1.9, 0.2, 1.1), '#cfcac0', dx, 0.1, d / 2 + 0.6], [box(w + 0.2, 0.5, d + 0.2), '#b9b3a8', 0, 0.1, 0]);
      if (fl > 1) { D.push([box(w * 0.55, 0.14, 1.2), '#d9d4c8', w * 0.16, fh, d / 2 + 0.6]); for (let i = 0; i <= 12; i++) D.push([box(0.06, 0.9, 0.06), '#8a6a52', w * 0.16 - w * 0.27 + i * w * 0.54 / 12, fh + 0.5, d / 2 + 1.14]); D.push([box(w * 0.56, 0.08, 0.1), '#8a6a52', w * 0.16, fh + 0.98, d / 2 + 1.14]); }
      const rw = w / 2 + 0.75, rl = rw / Math.cos(pitch), rh = Math.tan(pitch) * w / 2, prism = new T.Shape(); prism.moveTo(-w / 2, 0); prism.lineTo(w / 2, 0); prism.lineTo(0, rh); const gable = new T.ExtrudeGeometry(prism, { depth: d - 0.02, bevelEnabled: false }); gable.translate(0, h, -d / 2 + 0.01);
      const slope = s => { const b = box(rl, 0.18, d + 1.3), u = b.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getY(i) * (d / 2.2), u.getX(i) * (rl / 2.2) * -s); return [b, '#fff', s * rw / 2, h + rh - Math.tan(pitch) * rw / 2 + 0.12, 0, 0, 0, -s * pitch]; };
      D.push([box(0.34, 0.24, d + 1.4), '#8a8f96', 0, h + rh + 0.16, 0], [box(0.8, 1.9, 0.8), '#a8705a', w * 0.22, h + rh * 0.9, -d * 0.2], [box(0.95, 0.14, 0.95), '#d9d4c8', w * 0.22, h + rh * 0.9 + 1, -d * 0.2]); for (const s of [-1, 1]) D.push([box(0.12, 0.14, d + 1.3), '#e4e0d6', s * (rw - 0.02), h + rh - Math.tan(pitch) * rw + 0.08, 0], [new T.CylinderGeometry(0.05, 0.05, h, 6), '#e4e0d6', s * (w / 2 + 0.06), h / 2, d / 2 - 0.1]);
      return { wall: merge([[box(w, h, d), '#fff', 0, h / 2, 0], [gable, '#fff']]), detail: merge(D), glass: merge(G), roof: merge([slope(1), slope(-1)]) };
    });
    const kept = plots.filter(p => p.house).map(p => p.house);
    const wn = tx.tileNoise(95, 32, 3), plaster = snowy(new T.MeshStandardMaterial({ map: tx.pixels(128, 128, (u, v) => { const k = 0.86 + 0.18 * wn(u, v); return [k, k, k]; }, { srgb: true }), roughness: 0.95 }), 0.4), roofM = snowy(new T.MeshStandardMaterial({ map: tiles.map, normalMap: tiles.nor, normalScale: new T.Vector2(0.8, 0.8), roughness: 0.7 })), det = vc({}, 0.7);
    W.winMat = new T.MeshStandardMaterial({ color: '#4d6f8c', roughness: 0.06, metalness: 0.45, emissive: '#ffffff', emissiveIntensity: 0, envMapIntensity: 1.3, vertexColors: true });
    W.winMat.onBeforeCompile = q => { q.vertexShader = 'varying float vH;\n' + q.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\n vH = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9, 78.2))) * 43758.5);\n#else\n vH = .5;\n#endif'); q.fragmentShader = 'varying float vH;\n' + q.fragmentShader.replace('#include <color_fragment>', '').replace('#include <emissivemap_fragment>', 'float vr = fract(vColor.r * 7.3 + vH * 5.7); totalEmissiveRadiance *= step(vr, vH < .2 ? .08 : .58) * mix(vec3(1., .62, .26), vec3(1., .84, .58), fract(vr * 9.1)) * mix(.55, 1., fract(vr * 17.3));'); }; const cw = ['#fbf3e4', '#f2dcc0', '#eceff0', '#f6e6b8', '#efcfbb', '#dde6d4'], cr = ['#b5432f', '#3a4f6b', '#7a4a34', '#3f5f62', '#c26a35', '#59606b'];
    models.forEach((m, i) => { const l = kept.filter(q => q.mi === i); inst(m.wall, plaster, l.map(q => ({ ...q, c: cw[Math.floor(R() * 6)] }))); inst(m.roof, roofM, l.map(q => ({ ...q, c: cr[Math.floor(R() * 6)] }))); inst(m.detail, det, l, { range: 420 }); inst(m.glass, W.winMat, l, { cast: false, range: 700 }); });
    const hedgeG = crown(64, [[-1.5, 0.45, 0, 0.5], [-0.75, 0.5, 0, 0.5], [0, 0.45, 0, 0.5], [0.75, 0.5, 0, 0.5], [1.5, 0.45, 0, 0.5]], 0.75, 14); inst(hedgeG, greenM, hedges.map(q => ({ ...q, c: greens[Math.floor(R() * 5)] })), { grid: 200, range: 520 });
    inst(box(1, 1, 1), std('#cfc6b4', { map: conc }, 0.5), paths, { cast: false, range: 420, layer: 1 });
    const shR = (x, s) => [box(2, 0.12, 3.6), '#7c4b34', x, 2.55, 0, 0, 0, s]; inst(merge([[box(3, 2.1, 3), '#a97a4c', 0, 1, 0], ...[-1.2, -0.6, 0, 0.6, 1.2].map(x => [box(0.06, 2.1, 3.04), '#8a6038', x, 1, 0]), [box(1.2, 1.7, 0.1), '#6d4426', 0, 0.95, 1.52], shR(-0.82, 0.5), shR(0.82, -0.5)]), vc(), sheds, { range: 520 });
    inst(merge([[new T.CylinderGeometry(0.05, 0.08, 3.6, 8), '#3d4654', 0, 1.8, 0], [box(0.5, 0.06, 0.06), '#3d4654', 0.22, 3.6, 0], [new T.CylinderGeometry(0.16, 0.1, 0.24, 10), '#fff0c8', 0.44, 3.48, 0]]), vc({ roughness: 0.5 }, 0.4), lampsV, { range: 420, layer: 1 }); W.parked = cars;
  }
  // ---------- Hochhaeuser, Strassen, Autos ----------
  {
    const mk = (seed, wall, glassC, band) => { const q = rng(seed), cell = Array.from({ length: 64 }, () => [q(), q(), q()]), f = gl => texture(512, 512, (c, w, h) => { c.fillStyle = gl ? '#000' : wall; c.fillRect(0, 0, w, h); if (!gl) { c.globalAlpha = 0.09; for (let i = 0; i < 500; i++) { c.fillStyle = q() > 0.5 ? '#000' : '#fff'; c.fillRect(q() * w, q() * h, 40 * q(), 3); } c.globalAlpha = 1; } cell.forEach(([a, b, d], n) => { const x = (n % 8) * 64, y = Math.floor(n / 8) * 64, in_ = band ? [0, 12, 64, 38] : [9, 11, 46, 42]; if (gl) { const li = a > 0.64 ? 0.35 + 0.65 * d : a > 0.6 ? 0.3 : 0.02, cl = a > 0.64 ? (b > 0.6 ? [255, 190, 105] : b > 0.25 ? [255, 214, 150] : [255, 236, 205]) : [120, 165, 225]; c.fillStyle = `rgb(${cl.map(v => Math.round(v * li))})`; c.fillRect(x + in_[0] + 2, y + in_[1] + 2, in_[2] - 4, in_[3] - 4); return; } const g = c.createLinearGradient(0, y + 10, 0, y + 54); g.addColorStop(0, glassC[0]); g.addColorStop(1, glassC[1]); c.fillStyle = 'rgba(0,0,0,.28)'; c.fillRect(x + in_[0], y + in_[1] - 3, in_[2], in_[3] + 3); c.fillStyle = g; c.fillRect(x + in_[0], y + in_[1], in_[2], in_[3]); c.fillStyle = 'rgba(255,255,255,.85)'; c.fillRect(x + 31, y + in_[1], 2.5, in_[3]); if (d > 0.62) { c.fillStyle = 'rgba(245,238,222,.75)'; c.fillRect(x + in_[0] + 2, y + in_[1], in_[2] - 4, in_[3] * (0.25 + a * 0.5)); } c.fillStyle = 'rgba(255,255,255,.4)'; c.fillRect(x + in_[0], y + in_[1] + in_[3], in_[2], 3); }); }, { repeat: true }); return snowy(new T.MeshStandardMaterial({ map: f(false), emissiveMap: f(true), emissive: '#fff', emissiveIntensity: 0, roughness: 0.32, metalness: 0.12, envMapIntensity: 1.1 }), 0.8, { uv: [26, 26, 8] }); };
    W.towers = [mk(1, '#dfe4e8', ['#a8d2ea', '#4c7ea3'], true), mk(2, '#5f7f98', ['#c4e4f4', '#5b93b8'], true), mk(3, '#e7d5bd', ['#8fb4cb', '#3f5f7a'], false), mk(4, '#c4684c', ['#a3c6d8', '#3f5d74'], false), mk(5, '#f1efe9', ['#8cc0da', '#2f5876'], false)];
    const g = box(1, 1, 1); g.translate(0, 0.5, 0); const lots = W.towers.map(() => []), roads = [], marks = [], park = [], tops = [], ant = [], shops = [], zebra = [], walk = [];
    for (let i = 0; i < 6; i++) for (let j = -6; j < 6; j++) { walk.push({ x: 878 + i * 62 + 31, y: 6.08, z: j * 62 + 31, sx: 49, sz: 49, sy: 0.34 }); for (const [ox, oz] of [[17, 17], [45, 17], [17, 45], [45, 45]]) {
      const x = 878 + i * 62 + ox, z = j * 62 + oz; if (main.near(x, z).d < 62) continue;
      if (R() < 0.2) { for (let k = 0; k < 5; k++) park.push({ x: x + (R() - 0.5) * 18, y: 6, z: z + (R() - 0.5) * 18, r: R() * 6 }); continue; }
      if (i === 3 && Math.abs(j) < 2 && ox > 20) continue; // Platz um den Aussichtsturm
      const low = i === 0, far = smooth(90, 260, x - 820), hill = Math.exp(-Math.pow((z - 60) / 210, 2)), sx = low ? 18 + R() * 5 : 16 + R() * 5, sz = low ? 18 + R() * 5 : 16 + R() * 5, sy = low ? [6.5, 9.75, 9.75, 13][Math.floor(R() * 4)] : Math.round((13 + R() * 16 + far * Math.pow(R(), 1.6) * (34 + 105 * hill)) / 3.25) * 3.25, t = low ? 2 + Math.floor(R() * 3) : Math.floor(R() * 5);
      if (low) { shops.push({ x, y: 6, z, sx, sz, c: ['#d8412f', '#2f7d5b', '#2b6fb0', '#e0932b', '#8a4fa3'][Math.floor(R() * 5)] }); } lots[t].push({ x, y: 6, z, sx, sz, sy });
      if (sy > 55 && R() < 0.7) { const s2 = Math.round(sy * 0.25 / 3.25) * 3.25; lots[t].push({ x, y: 6 + sy, z, sx: sx * 0.66, sz: sz * 0.66, sy: s2 }); ant.push({ x, y: 6 + sy + s2, z }); }
      tops.push({ x, y: 6 + sy, z, sx: sx + 0.5, sz: sz + 0.5, sy: 0.7, c: '#c9ced3' }); for (let k = 0; k < 3; k++) tops.push({ x: x + (R() - 0.5) * sx * 0.6, y: 6 + sy + 0.9, z: z + (R() - 0.5) * sz * 0.6, sx: 2 + R() * 3, sz: 2 + R() * 3, sy: 1.6 + R(), c: ['#9aa4ae', '#b8bfc6', '#7f8994'][k] });
    } }
    W.towers.forEach((m, i) => inst(g, m, lots[i]));
    { // Ladenzeile mit Markisen, Aussichtsturm als Wahrzeichen
      const aw = [], gl = []; for (const q of shops) for (const [dx, dz, w, ry] of [[-q.sx / 2, 0, q.sz, 0], [0, q.sz / 2, q.sx, 1], [0, -q.sz / 2, q.sx, 2]]) { gl.push({ x: q.x + dx * 1.004, y: 7.5, z: q.z + dz * 1.004, sx: ry ? w * 0.86 : 0.2, sz: ry ? 0.2 : w * 0.86, sy: 2.4 }); aw.push({ x: q.x + dx * 1.09, y: 9.05, z: q.z + dz * 1.09, sx: ry ? w * 0.9 : 1.7, sz: ry ? 1.7 : w * 0.9, sy: 0.16, c: q.c }); }
      inst(box(1, 1, 1), std('#fff', { roughness: 0.7 }, 0.8), aw, { range: 900 }); W.shopM = new T.MeshStandardMaterial({ color: '#7fa6bd', roughness: 0.08, metalness: 0.3, emissive: '#ffd69a', emissiveIntensity: 0 }); inst(box(1, 1, 1), W.shopM, gl, { cast: false, range: 900 });
      const cy = (a, b, h, c, y, n = 32) => [new T.CylinderGeometry(a, b, h, n), c, 0, y, 0], T1 = add(merge([cy(3.1, 7, 26, '#eef1f3', 13), cy(2.4, 3.1, 84, '#eef1f3', 68), cy(9, 4.5, 5, '#d8412f', 112), cy(11, 9, 4.6, '#eef1f3', 116.8), cy(11.05, 11.05, 1.6, '#39536d', 117), cy(6, 11, 3, '#d8412f', 120.6), cy(5.4, 5.6, 4, '#eef1f3', 124), cy(2, 5.4, 3, '#d8412f', 127.4), cy(0.7, 1.3, 16, '#eef1f3', 136), cy(0.3, 0.6, 14, '#d8412f', 150), [new T.SphereGeometry(0.9, 12, 8), '#ff4a3a', 0, 157.6, 0], ...[0, 1, 2, 3].map(i => [box(1.1, 20, 7), '#dfe4e8', Math.sin(i * 1.571) * 6, 8, Math.cos(i * 1.571) * 6, 0, i * 1.571, 0])]), vc({ roughness: 0.4 }, 0.5)); T1.position.set(878 + 3 * 62 + 45, 6, 4);
      W.ringM = new T.MeshStandardMaterial({ color: '#4d7896', roughness: 0.1, metalness: 0.4, emissive: '#ffd08a', emissiveIntensity: 0 }); const rg = add(new T.CylinderGeometry(11.12, 11.12, 1.5, 40, 1, true), W.ringM, false); rg.position.set(T1.position.x, 6 + 117, 4);
    } inst(box(1, 1, 1), std('#fff'), tops); inst(merge([[new T.CylinderGeometry(0.1, 0.22, 12, 6), '#c4ccd4', 0, 6, 0], [new T.SphereGeometry(0.4, 8, 6), '#ff3b30', 0, 12.2, 0]]), vc(), ant);
    for (let i = 0; i < 7; i++) { const x = 878 + i * 62; roads.push({ x, y: 6.02, z: 0, sx: 10, sz: 754, sy: 0.3 }); for (let q = -46; q < 46; q++) if (Math.abs(mod(q * 8 + 2 + 31, 62) - 31) > 8) marks.push({ x, y: 6.18, z: q * 8 + 2, sx: 0.22, sz: 3.6, sy: 0.02 }); for (let j = -6; j <= 6; j++) for (let k = -4; k <= 4; k++) zebra.push({ x: x + k * 1.05, y: 6.18, z: j * 62 + 7.5, sx: 0.55, sz: 3, sy: 0.02 }); } for (let j = -6; j <= 6; j++) roads.push({ x: 1064, y: 6.0, z: j * 62, sx: 382, sz: 10, sy: 0.3 });
    const an = tx.tileNoise(97, 64, 2), asphalt = tx.pixels(128, 128, (u, v) => { const k = 0.24 + 0.16 * an(u, v); return [k, k * 1.01, k * 1.05]; }, { srgb: true }); asphalt.repeat.set(4, 60); inst(box(1, 1, 1), std('#fff', { map: asphalt, roughness: 0.9 }, 0.5), roads, { cast: false }); inst(box(1, 1, 1), std('#f4f4f0', {}, 0), [...marks, ...zebra], { cast: false, range: 600 });
    const pv = pave.map.clone(); pv.repeat.set(10, 10); pv.needsUpdate = true; inst(box(1, 1, 1), std('#fff', { map: pv }, 0.8), walk, { cast: false }); plant(size(park, 0.6, 1.05, greens), oakC, greenM, oakT);
    const lampG = merge([[new T.CylinderGeometry(0.07, 0.11, 6, 8), '#6b7588', 0, 3, 0], [box(1.6, 0.08, 0.1), '#6b7588', 0.7, 6, 0], [box(0.7, 0.1, 0.24), '#fff3d0', 1.3, 5.93, 0]]), ls = []; for (let i = 0; i < 7; i++) for (let z = -360; z <= 360; z += 31) ls.push({ x: 878 + i * 62 - 6, y: 6.2, z }); inst(lampG, vc({ roughness: 0.4 }), ls, { range: 420, layer: 1 });
    const wheel = new T.CylinderGeometry(0.36, 0.36, 0.24, 16), carG = (c, tall) => merge([[box(1.9, 0.6, 4.3), c, 0, 0.72, 0], [box(1.7, tall ? 1 : 0.62, tall ? 3 : 2.2), '#2f4760', 0, tall ? 1.5 : 1.3, tall ? -0.4 : -0.2], [box(1.74, 0.1, tall ? 2.9 : 1.9), c, 0, tall ? 2.02 : 1.64, tall ? -0.4 : -0.25], [box(0.4, 0.16, 0.06), '#fffbe0', -0.65, 0.82, 2.16], [box(0.4, 0.16, 0.06), '#fffbe0', 0.65, 0.82, 2.16], [box(0.4, 0.16, 0.06), '#e2392b', -0.65, 0.86, -2.16], [box(0.4, 0.16, 0.06), '#e2392b', 0.65, 0.86, -2.16], ...[-1, 1].flatMap(x => [-1.35, 1.35].map(z => [wheel, '#1d2028', x * 0.86, 0.36, z, 0, 0, Math.PI / 2]))]), carM = vc({ roughness: 0.25, metalness: 0.2 }, 0.3);
    { const cl = ['#d8412f', '#f5f6f7', '#2b6fb0', '#8a94a0', '#3aa56a']; cl.forEach((c, i) => inst(carG(c, i === 2), carM, W.parked.filter((_, j) => j % 5 === i), { range: 420 })); }
    W.autos = ['#d8412f', '#f2b632', '#2b9bd8', '#f5f6f7', '#3aa56a', '#e8719f', '#394457', '#2b9bd8', '#f2b632', '#f5f6f7', '#d8412f', '#8a94a0', '#f5f6f7', '#3aa56a'].map((c, i) => { const m = add(carG(c, i % 4 === 3), carM); m.layers.set(1); m.userData = { x: 878 + (i % 5) * 62, o: i * 54, d: i % 2 ? 1 : -1 }; return m; });
  }
  details({ scene, W, R, add, inst, vc, std, soft, folk, shade, plant, size, scatter, greens, oak: [oakC, greenM, oakT], cher: [cherC, pinkM, cherT], free, conc, pave, tiles, main, berg, PLATZ, person });
  await step(0.82);

  // ---------- Kuehe, Boote, Leuchtturm, Ballone, Voegel ----------
  let hullG;
  {
    const sp = (r, x, y, z) => { const g = new T.SphereGeometry(r, 14, 10); g.scale(x, y, z); return g; }, cow = c => merge([[sp(0.62, 0.85, 0.85, 1.7), '#f6f1e8', 0, 1.25, 0], [sp(0.4, 1.25, 1, 1.1), c, 0.16, 1.42, -0.4], [sp(0.34, 1.35, 1, 1), c, -0.2, 1.4, 0.45], [sp(0.34, 0.8, 0.9, 1.25), c, 0, 1.72, 1.32], [sp(0.2, 0.95, 0.75, 0.7), '#f0b8a6', 0, 1.6, 1.68], [sp(0.16, 1.3, 0.5, 0.5), c, 0.34, 1.82, 1.12], [sp(0.16, 1.3, 0.5, 0.5), c, -0.34, 1.82, 1.12], [new T.ConeGeometry(0.05, 0.22, 6), '#e6dcc4', 0.16, 2.06, 1.16], [new T.ConeGeometry(0.05, 0.22, 6), '#e6dcc4', -0.16, 2.06, 1.16], ...[[-0.3, 0.65], [0.3, 0.65], [-0.3, -0.7], [0.3, -0.7]].flatMap(([x, z]) => [[new T.CylinderGeometry(0.1, 0.09, 0.8, 8), '#f6f1e8', x, 0.5, z], [new T.CylinderGeometry(0.1, 0.11, 0.14, 8), '#4a3a30', x, 0.07, z]]), [new T.CylinderGeometry(0.09, 0.16, 0.22, 10), '#e8b53a', 0, 1.36, 1.36], [new T.CylinderGeometry(0.03, 0.03, 0.8, 5), '#f6f1e8', 0, 1.2, -1.08, 0.25]]);
    const s0 = berg.sOf(540, MZ); for (const c of ['#7a4a2e', '#2f2a28']) inst(cow(c), soft, size(scatter(26, () => { const p = berg.at(s0 - 260 + R() * 520, (R() < 0.6 ? 1 : -1) * (13 + R() * 34)); return [p.x, p.z]; }, 30, 11).map(q => ({ ...q, y: q.y + 0.25 })), 1, 1.35), { range: 500 });
    const hull = (l, w, h, c) => { const pos = [], idx = [], N = 14, M = 9; for (let i = 0; i <= N; i++) { const t = i / N, z = (t - 0.45) * l, b = Math.pow(Math.max(0, 1 - Math.pow(Math.max(0, (t - 0.45) / 0.55), 2.1)), 0.75) * (0.82 + 0.18 * smooth(0, 0.3, t)), sheer = 0.22 * h * Math.pow(Math.abs(t - 0.4) / 0.6, 2); for (let j = 0; j <= M; j++) { const a = (j / M - 0.5) * 2, s = Math.sign(a), q = Math.abs(a), y = Math.pow(q, 2.1) * (h + sheer) - 0.45 * h, x = s * w * b * Math.pow(q, 0.42) * (0.72 + 0.28 * q); pos.push(x, y, z + (t > 0.9 ? q * 0.5 : 0)); if (i < N && j < M) { const k = i * (M + 1) + j; idx.push(k, k + M + 1, k + 1, k + 1, k + M + 1, k + M + 2); } } } const c0 = pos.length / 3; pos.push(0, 0.2 * h, -0.45 * l); for (let j = 0; j < M; j++) idx.push(c0, j, j + 1); const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex([...idx, ...idx.slice().reverse()]); const f = g.toNonIndexed(); f.computeVertexNormals(); return [f, c, 0, 0, 0]; }, sail = (h, w, x) => { const s = new T.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(w * 0.9, h * 0.12, w, 0.2); s.quadraticCurveTo(w * 0.5, h * 0.55, 0, h); const g = new T.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false }); g.rotateY(x > 0 ? Math.PI / 2 : -Math.PI / 2); return g; };
    hullG = (l, w, h) => hull(l, w, h, '#f4f6f7'); const boat = merge([hull(9, 1.5, 1.5, '#fbfbf8'), [box(2.1, 0.1, 5.4), '#b9824e', 0, 0.42, -0.9], [box(1.7, 1.5, 2.4), '#fbf4e6', 0, 1.2, -1], [box(1.74, 0.6, 2.1), '#39536d', 0, 1.45, -0.95], [box(2.05, 0.12, 2.8), '#d8412f', 0, 2.02, -1], [new T.CylinderGeometry(0.05, 0.05, 3, 6), '#6b4a32', 0, 3.4, -1.4]]), yacht = merge([hull(8, 1.25, 1.1, '#2b6fb0'), [box(1.7, 0.08, 4.6), '#c99762', 0, 0.36, -0.8], [box(0.9, 0.45, 1.8), '#fbf4e6', 0, 0.62, 0.3], [new T.CylinderGeometry(0.06, 0.08, 10, 8), '#e8e4da', 0, 5.3, 0.6], [new T.CylinderGeometry(0.05, 0.05, 3.8, 8), '#e8e4da', 0, 1.1, -1.35, Math.PI / 2], [sail(8.4, 3.5, 1), '#ffffff', 0, 1.2, 0.5], [sail(7, 2.7, -1), '#ffd9cc', 0, 1, 0.75]]);
    W.boats = []; for (let i = 0; i < 14; i++) { const m = add(i % 2 ? yacht : boat, soft); m.position.set((R() - 0.5) * 1100, 0, i % 3 ? 880 + R() * 420 : 738 + R() * 25); m.rotation.y = R() * 6.28; m.scale.setScalar(1.3 + R() * 0.7); W.boats.push(m); }
    const r = '#cf3f30', col2 = (x, z) => [new T.CylinderGeometry(1, 1.25, 26, 18), r, x, 8, z]; const t = add(merge([col2(-9, 0), col2(9, 0), ...[-9, 9].flatMap(x => [[new T.CylinderGeometry(1.4, 1.5, 2.4, 18), '#23272f', x, 0.6, 0], ...[-4, 4].map(z => [new T.CylinderGeometry(0.5, 0.6, 12, 12), r, x, 1, z]), [box(0.9, 0.8, 9.4), r, x, 4.6, 0]]), [box(24, 1.4, 1.3), r, 0, 15.4, 0], [box(29, 1.5, 2), r, 0, 20.2, 0], [box(31, 0.5, 2.8), '#2a2f38', 0, 21.4, 0], [box(4, 0.5, 2.8), '#2a2f38', -16.6, 21.9, 0, 0, 0, -0.32], [box(4, 0.5, 2.8), '#2a2f38', 16.6, 21.9, 0, 0, 0, 0.32], [box(1.9, 3.6, 0.8), r, 0, 17.8, 0], [box(1.5, 2, 0.95), '#2a2f38', 0, 17.8, 0]]), snowy(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }), 0.6, { wet: 1 })); t.position.set(-170, 0, 690);
    const lx = 470, lz = 604, lt = new T.CylinderGeometry(1, 1, 1, 28), cy = (a, b, h, c, y) => [new T.CylinderGeometry(a, b, h, 28), c, 0, y, 0], L = add(merge([cy(3, 3.5, 5, '#ffffff', 2.5), cy(2.55, 3, 5, '#d8412f', 7.5), cy(2.15, 2.55, 5, '#ffffff', 12.5), cy(1.85, 2.15, 4.6, '#d8412f', 17.3), cy(2.7, 2.5, 0.5, '#2f3642', 19.8), cy(1.2, 1.2, 2.2, '#ffe9a8', 21.2), [new T.ConeGeometry(1.8, 1.8, 28), '#d8412f', 0, 23.2, 0], ...Array.from({ length: 16 }, (_, i) => [box(0.07, 1, 0.07), '#2f3642', Math.cos(i / 16 * 6.283) * 2.55, 20.5, Math.sin(i / 16 * 6.283) * 2.55]), [box(5, 3, 6), '#fbf4e6', 6, 1.5, 0], [box(1.2, 2.2, 0.2), '#7a4a2c', 0, 1.1, 3.45]]), soft); L.position.set(lx, Math.max(0, ground(lx, lz)) - 0.6, lz); lt.dispose();
    const bg = new T.ConeGeometry(8, 170, 28, 12, true).translate(0, -85, 0).rotateX(-Math.PI / 2); { const p = bg.attributes.position, c = []; for (let i = 0; i < p.count; i++) { const k = Math.pow(1 - Math.min(1, Math.abs(p.getZ(i)) / 168), 1.6); c.push(k, k, k); } bg.setAttribute('color', new T.Float32BufferAttribute(c, 3)); }
    W.beam = add(bg, new T.MeshBasicMaterial({ color: '#fff2c4', vertexColors: true, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false }), false, false); W.beam.position.set(lx, L.position.y + 21.2, lz); W.beam.layers.set(1);
    W.balloons = [['#d8412f', '#ffc53a'], ['#2b9bd8', '#ffffff'], ['#6f45b0', '#ff7ab8']].map(([a, b], i) => { const g = new T.SphereGeometry(9, 48, 28), c = [], p = g.attributes.position, A = new T.Color(a), B = new T.Color(b); for (let k = 0; k < p.count; k++) { const an = Math.atan2(p.getZ(k), p.getX(k)), q = Math.floor((an + Math.PI) / (Math.PI / 8) + 0.01) % 2 ? A : B, bu = 1 + 0.025 * Math.abs(Math.sin(an * 8)); c.push(q.r, q.g, q.b); let s = bu; if (p.getY(k) < 0) { s *= 1 + p.getY(k) / 9 * 0.62; p.setY(k, p.getY(k) * 1.25); } p.setX(k, p.getX(k) * s); p.setZ(k, p.getZ(k) * s); } g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); g.computeVertexNormals(); const o = new T.Group(); o.add(new T.Mesh(g, vc({ roughness: 0.55 }, 0)), new T.Mesh(merge([[new T.CylinderGeometry(1.6, 1.3, 2, 14), '#a8713a', 0, -15.6, 0], [new T.TorusGeometry(1.6, 0.14, 8, 20), '#6b4a32', 0, -14.6, 0, Math.PI / 2], ...[0, 1, 2, 3, 4, 5].map(q => [new T.CylinderGeometry(0.04, 0.04, 4.2, 5), '#6b4a32', Math.cos(q * 1.047) * 1.9, -12.7, Math.sin(q * 1.047) * 1.9])]), soft)); o.position.set([430, -520, 260][i], [150, 120, 190][i], [330, 260, -480][i]); scene.add(o); return o; });
    const bird = new T.BufferGeometry(); bird.setAttribute('position', new T.Float32BufferAttribute([0, 0, 0.5, 0, 0, -0.4, 1.7, 0.35, -0.2, 0, 0, 0.5, -1.7, 0.35, -0.2, 0, 0, -0.4], 3)); bird.computeVertexNormals(); W.birds = Array.from({ length: 16 }, (_, i) => { const m = new T.Mesh(bird, new T.MeshBasicMaterial({ color: i < 9 ? '#f4f6f8' : '#3a4250', side: T.DoubleSide })); m.userData = { c: i < 9 ? V(120, 46, 770) : V(-690, 60, 80), r: 40 + (i % 9) * 7, a: i * 0.35, y: (i % 5) * 3 }; m.layers.set(1); scene.add(m); return m; });
  }
  { // Kontaktschatten unter Baeumen und Haeusern
    const t = texture(64, 64, g => { const q = g.createRadialGradient(32, 32, 2, 32, 32, 32); q.addColorStop(0, 'rgba(8,16,10,.62)'); q.addColorStop(0.55, 'rgba(8,16,10,.34)'); q.addColorStop(1, 'rgba(8,16,10,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); }), p = new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), m = new T.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    inst(p, m, shade.map(q => { const y = W.y(q.x, q.z), n = V(W.y(q.x - 1.5, q.z) - W.y(q.x + 1.5, q.z), 3, W.y(q.x, q.z - 1.5) - W.y(q.x, q.z + 1.5)).normalize(); return { x: q.x, y: y + 0.09, z: q.z, k: q.k, n }; }), { cast: false, grid: 260, range: 620, layer: 1 });
  }
  {
    const kinds = [...Array(9)].map(() => person(R, true)), more = streets.flatMap(st => st.filter((_, i) => i % 17 === 8).map(([x, z]) => ({ x: x + 2.3, z: z + R() * 3, r: R() * 6.28 }))).filter(q => W.y(q.x, q.z) > 3), all = [...folk, ...more.map(q => ({ ...q, y: W.y(q.x, q.z) + 0.06 }))];
    for (let i = 0; i < 26; i++) for (let k = 0; k < 2; k++) { const x = 878 + (i % 7) * 62 + 7.4 + k * 0.9, z = (i * 97 % 700) - 350; all.push({ x, y: 6.25, z, r: k ? -1.4 : 1.6 }); } // Paare in der Stadt, einander zugewandt
    kinds.forEach((g, i) => inst(g, soft, all.filter((_, j) => j % 9 === i).map(q => ({ ...q, k: q.k || (R() < 0.35 ? 0.62 : 0.98) })), { range: 260, layer: 1 }));
    const dog = c => merge([[new T.CapsuleGeometry(0.14, 0.4, 4, 10), c, 0, 0.42, 0, Math.PI / 2], [new T.SphereGeometry(0.15, 12, 8), c, 0, 0.62, 0.36], [box(0.1, 0.09, 0.16), '#3a2c22', 0, 0.58, 0.5], [box(0.05, 0.14, 0.08), '#3a2c22', 0.12, 0.66, 0.34], [box(0.05, 0.14, 0.08), '#3a2c22', -0.12, 0.66, 0.34], [new T.CapsuleGeometry(0.03, 0.22, 3, 6), c, 0, 0.6, -0.4, -0.7], ...[[-0.08, 0.2], [0.08, 0.2], [-0.08, -0.2], [0.08, -0.2]].map(([x, z]) => [new T.CylinderGeometry(0.04, 0.035, 0.34, 6), c, x, 0.17, z])]);
    ['#a5703f', '#f1ead9', '#3b3029'].forEach((c, i) => inst(dog(c), soft, all.filter((_, j) => j % 11 === i * 3).map(q => ({ x: q.x + 0.8, y: q.y, z: q.z + 0.5, r: q.r + 1 })), { range: 200, layer: 1 }));
    // Winkende Kinder neben der Strecke und auf den Bahnsteigen
    W.wavers = []; const arm = (() => { const g = merge([[new T.CapsuleGeometry(0.055, 0.42, 4, 10), '#f2b632', 0, 0.24, 0], [new T.SphereGeometry(0.075, 10, 8), '#f2c9a5', 0, 0.52, 0]]); return g; })(), waver = (parent, x, y, z, r, k) => { const o = new T.Group(), b = new T.Mesh(person(R), soft), a = new T.Mesh(arm, soft); a.position.set(0.24, 1.32, 0); b.castShadow = a.castShadow = true; o.add(b, a); o.position.set(x, y, z); o.rotation.y = r; o.scale.setScalar(k); o.traverse(q => q.layers.set(1)); parent.add(o); W.wavers.push({ o, a, t: R() * 6 }); };
    for (const st of STATIONS) { const h = st.line === 'main'; for (const z of h ? [58, 61, 20] : [12, 14]) waver(st.group, st.edge + 2.6 + R() * 1.2, st.floor, z, -Math.PI / 2 + 0.3, z === 61 || z === 14 ? 0.64 : 1); }
    for (const s of [500, 760, 1010, 2250, 3380, 3600, 4950]) { const p = main.at(s, 17), t = main.side(s); if (p.z > 590) continue; for (let i = 0; i < 3; i++) { const x = p.x + i * 0.9 + t.x * i, z = p.z + i * 0.7; waver(scene, x, W.y(x, z), z, Math.atan2(-t.x, -t.z), i === 1 ? 1 : 0.64); } }
    for (const q of [180, 420, 1150, 1400]) { const p = berg.at(q, 7.5), t = berg.side(q); for (let i = 0; i < 2; i++) waver(scene, p.x + i, W.y(p.x + i, p.z + 0.6), p.z + 0.6, Math.atan2(-t.x, -t.z), i ? 0.64 : 1); }
    const wh = (r, w) => { const g = new T.CylinderGeometry(r, r, w, 20); g.rotateZ(Math.PI / 2); return g; }; W.tractor = add(merge([[box(1.1, 0.8, 2), '#d8412f', 0, 1.15, 0.7], [box(1.3, 1.2, 1.2), '#39536d', 0, 1.9, -0.7], [box(1.5, 0.12, 1.5), '#d8412f', 0, 2.56, -0.7], [wh(0.8, 0.4), '#23262d', -0.85, 0.8, -0.8], [wh(0.8, 0.4), '#23262d', 0.85, 0.8, -0.8], [wh(0.42, 0.44), '#e3c25a', -0.85, 0.8, -0.8], [wh(0.42, 0.44), '#e3c25a', 0.85, 0.8, -0.8], [wh(0.48, 0.28), '#23262d', -0.7, 0.48, 1.2], [wh(0.48, 0.28), '#23262d', 0.7, 0.48, 1.2], [box(2, 0.7, 3), '#7a9a4a', 0, 1.1, -3.6], [wh(0.5, 0.25), '#23262d', -1, 0.5, -3.8], [wh(0.5, 0.25), '#23262d', 1, 0.5, -3.8], [new T.CylinderGeometry(0.05, 0.05, 1, 6), '#555', 0.3, 2, 1.1]]), soft);
    const fs = (Math.round(main.sOf(330, 780) / main.L * Math.floor(main.L / 32)) + 0.5) / Math.floor(main.L / 32) * main.L; W.ferry = add(merge([hullG(14, 2.4, 2), [box(3.6, 2, 6), '#fbf4e6', 0, 3, -1], [box(3.64, 0.8, 5.6), '#39536d', 0, 3.3, -1], [box(4, 0.16, 6.6), '#2b6fb0', 0, 4.1, -1], [new T.CylinderGeometry(0.5, 0.6, 1.8, 14), '#d8412f', 0, 5, -2], [box(3, 1.2, 2), '#fbf4e6', 0, 4.8, 0.8]]), soft); W.ferry.userData = { p: main.at(fs, 0, -Y), n: main.side(fs) };
  }
  await step(0.88);

  let ck = 0;
  W.tick = (dt, t, cam) => {
    mood.time.value = t;
    W.boats.forEach((b, i) => { b.position.y = Math.sin(t * 0.9 + i) * 0.22 - 0.1; b.rotation.z = Math.sin(t * 0.7 + i * 2) * 0.035; b.translateZ(dt * (i % 2 ? 1.3 : 0.4)); if (Math.abs(b.position.x) > 700 || b.position.z > 1400) b.rotation.y += 0.02; if (b.position.z < 735) b.position.z = 735; });
    W.balloons.forEach((b, i) => { b.position.y += Math.sin(t * 0.25 + i * 2) * dt * 1.6; b.position.x += Math.cos(t * 0.05 + i) * dt * 1.5; });
    for (const a of W.autos) { const u = a.userData; a.position.set(u.x - u.d * 2.5, 6.17, u.d * (mod(u.o + t * 11, 750) - 375)); a.rotation.y = u.d > 0 ? 0 : Math.PI; }
    for (const b of W.birds) { const u = b.userData, a = u.a + t * 0.22; b.position.set(u.c.x + Math.cos(a) * u.r, u.c.y + u.y + Math.sin(t * 0.6 + u.a) * 3, u.c.z + Math.sin(a) * u.r * 0.6); b.rotation.y = -a; b.scale.y = Math.sin(t * 7 + u.a * 5) * 1.6; }
    for (const w of W.wavers) { const on = w.o.getWorldPosition(d0.position).distanceToSquared(cam.position) < 40000; w.o.visible = on; if (on) { w.a.rotation.z = -0.55 + Math.sin(t * 7 + w.t) * 0.45; w.a.rotation.x = 0.15; w.o.children[0].position.y = Math.abs(Math.sin(t * 3.5 + w.t)) * 0.05; } }
    { const q = mod(t * 2.2, 600), dn = q < 300; W.tractor.position.set(-908, 4.62, dn ? q - 150 : 450 - q); W.tractor.rotation.y = dn ? 0 : Math.PI; const u = W.ferry.userData, f = mod(t * 5, 1100), g = f < 550 ? f - 90 : 1010 - f; W.ferry.position.copy(u.p).addScaledVector(u.n, Math.max(-62, g)); W.ferry.position.y = Math.sin(t) * 0.08; W.ferry.rotation.y = Math.atan2(u.n.x, u.n.z) + (f < 550 ? 0 : Math.PI); }
    for (const f of W.anim) f(t, dt, mood.night.value);
    for (const [o, r, c] of W.near) o.visible = (c || o.boundingSphere.center).distanceToSquared(cam.position) < r * r * W.sicht * W.sicht;
    W.beam.rotation.y = t * 0.6; W.beam.material.opacity = mood.night.value * 0.1; W.beam.visible = mood.night.value > 0.05; if ((ck += dt) > 20) { ck = 0; W.clock(); }
  };
  W.setNight = n => { W.railLights(n); for (const [m, a, b] of W.lichter) m.color.setScalar(lerp(a, b, n)); W.winMat.emissiveIntensity = n * 1.5; for (const m of W.towers) m.emissiveIntensity = n * 0.8; for (const m of W.halls) m.emissiveIntensity = n * 0.9; W.shopM.emissiveIntensity = n * 1.1; W.ringM.emissiveIntensity = n * 2; };
  return W;
}
