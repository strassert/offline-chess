// Gleisbett: Schotter aus einzelnen Steinen, Schwellen mit Schienenbefestigung. Aus der Ferne steckt alles in der Textur, aus der Naehe liegen echte Schwellen darauf
import * as T from './three.js';
import { box, clamp, lerp, merge, mod, noise, rng, smooth, snowy, sweep } from './util.js';
import * as tx from './tex.js';

const TOUCH = navigator.maxTouchPoints > 0, FELD = 2.4; // eine Kachel ist 2,4 m lang, darin liegen vier Schwellen

// Schotter: viele kantige Steine liegen kreuz und quer uebereinander, der oberste zaehlt. Nahtlos kachelbar
function steine(n, seed) {
  const q = rng(seed), h = new Float32Array(n * n), c = new Float32Array(n * n), t = new Float32Array(n * n), r0 = n * 0.0118;
  const ex = new Float64Array(6), ey = new Float64Array(6), ed = new Float64Array(6);
  for (let k = 0; k < 8200; k++) {
    const r = r0 * (0.62 + 0.75 * q()), x0 = q() * n, y0 = q() * n, m = 4 + Math.floor(q() * 3), a0 = q() * 6.283;
    for (let i = 0; i < m; i++) { const a = a0 + (i + 0.55 * (q() - 0.5)) / m * 6.283; ex[i] = Math.cos(a); ey[i] = Math.sin(a); ed[i] = r * (0.72 + 0.3 * q()); }
    const b = q() * 0.55 + 0.5, sx = (q() - 0.5) * 0.75 / r, sy = (q() - 0.5) * 0.75 / r, g = q() * 6.283, gx = Math.cos(g), gy = Math.sin(g), go = (q() - 0.5) * r * 0.7, gk = 0.7 / r * q(), w = q(), hell = w < 0.12 ? 0.3 + 0.08 * q() : w > 0.93 ? 0.6 + 0.08 * q() : 0.4 + 0.14 * q(), R = Math.ceil(r * 1.35), xi = Math.floor(x0), yi = Math.floor(y0), rand = r * 0.3;
    for (let j = -R; j <= R; j++) { const v = yi + j - y0, zeile = ((yi + j + n) % n) * n; for (let i = -R; i <= R; i++) { const u = xi + i - x0; let e = 1e9; for (let l = 0; l < m && e >= 0; l++) { const f = ed[l] - u * ex[l] - v * ey[l]; if (f < e) e = f; } if (e < 0) continue; const f = u * gx + v * gy - go, z = e < rand ? 1 - e / rand : 0, H = b + u * sx + v * sy - (f > 0 ? f * gk : 0) - 0.34 * z * z, o = zeile + (xi + i + n) % n; if (H > h[o]) { h[o] = H; c[o] = hell * (f > 0 ? 0.86 : 1.04); t[o] = w; } } }
  }
  // Zwischen den Steinen wird es dunkel: Hoehe mit dem Mittel der Umgebung vergleichen
  const weich = (s, dx, dy, k) => { const o = new Float32Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let a = 0; for (let i = -k; i <= k; i++) a += s[((y + dy * i + n) % n) * n + (x + dx * i + n) % n]; o[y * n + x] = a / (2 * k + 1); } return o; };
  const k = Math.max(2, Math.round(n / 200)), m = weich(weich(h, 1, 0, k), 0, 1, k); for (let i = 0; i < n * n; i++) c[i] *= clamp(1.02 + 1.5 * (h[i] - m[i]), 0.34, 1.12); return { n, h, c, t };
}
const maserung = tx.tileNoise(91, 6, 5), korn = tx.tileNoise(92, 64, 2);
// art: 0 nur Schotter, 1 Betonschwellen (Streifen 2,9 m breit), 2 Holzschwellen (2,6 m breit)
function belag(S, art) {
  const { n, h, c, t } = S, W = [FELD, 2.9, 2.6][art], sp = [0, 0.75, 0.6][art], hl = [0, 1.2, 1.02][art], hw = [0, 0.135, 0.125][art], H = new Float32Array(n * n), Q = new Float32Array(n * n);
  const at = (u, v) => { const x = Math.floor(mod(u * W / FELD, 1) * n), y = Math.floor(v * n) % n; return y * n + x; };
  const map = tx.pixels(n, n, (u, v) => {
    const i = Math.round(v * n) * n + Math.round(u * n), k = at(u, v), x = (u - 0.5) * W, z = mod(v * FELD, 0.6) - 0.3, nr = Math.floor(v * FELD / 0.6), g = c[k], w = t[k], rost = art ? smooth(0.42, 0.08, Math.abs(Math.abs(x) - sp)) : 0; H[i] = h[k];
    let r = g * lerp(1.0, 1.05, w), gg = g * 0.97, b = g * lerp(0.95, 0.88, w); r *= lerp(1, 0.86, rost); gg *= lerp(1, 0.7, rost); b *= lerp(1, 0.55, rost);
    if (art) { const e = Math.min(hl - Math.abs(x), hw - Math.abs(z)) + 0.018 * (korn(u, v) - 0.5) - 0.03 * smooth(0.55, 0.9, h[k]) * smooth(0.05, 0, hw - Math.abs(z)); if (e > 0) { const m = maserung(u * (art === 2 ? 0.4 : 1), v * (art === 2 ? 5 : 1) + nr * 0.13), f = smooth(0, 0.012, e); H[i] = 1.25 + 0.05 * m;
      let K = art === 1 ? [0.66, 0.65, 0.62] : [0.36, 0.27, 0.2]; const j = (0.82 + 0.36 * m + 0.05 * ((nr * 7) % 3 - 1)) * lerp(0.5, 1, f); K = K.map(q => q * j); const ru = smooth(0.3, 0.05, Math.abs(Math.abs(x) - sp)) * 0.75; r = lerp(K[0], K[0] * 0.78, ru); gg = lerp(K[1], K[1] * 0.6, ru); b = lerp(K[2], K[2] * 0.46, ru);
      const p = Math.abs(Math.abs(x) - sp); if (p < 0.15 && Math.abs(z) < 0.085) { r = gg = b = 0.16; H[i] = 1.4; if (p > 0.085 && Math.abs(z) < 0.045) { r = 0.42; gg = 0.33; b = 0.26; H[i] = 1.9; } } } else { const d = smooth(0.045, 0, -e); r *= 1 - 0.45 * d; gg *= 1 - 0.45 * d; b *= 1 - 0.45 * d; } }
    return [r, gg, b];
  }, { srgb: true });
  return { map, normalMap: tx.relief(n, n, (u, v) => H[Math.round(v * n) * n + Math.round(u * n)], n / 512 * 1.15) };
}
// Bodenstreifen mit Mass in Metern: u wird je Kante auf die wahre Breite gestreckt, dazu grosse helle und dunkle Stellen gegen das Kachelmuster
function streifen(line, edges, uvLen, breit, seed, o = {}) {
  const step = o.step || 4, g = sweep(line, edges, { step, uvLen, ...o }), n = Math.max(2, Math.ceil(line.L / step)), uv = g.attributes.uv, c = new Float32Array(uv.count * 3); let i = 0;
  edges.forEach(([x1, y1, x2, y2], e) => { const w = Math.hypot(x2 - x1, y2 - y1) / breit; for (let k = 0; k <= n; k++) for (const q of [0, 1]) { if (breit !== 1) uv.setX(i, (o.frei ? 0 : x1 / breit) + q * w); const s = k / n * line.L, a = 0.8 + 0.34 * noise(s / 31 + seed, (q ? x2 : x1) * 0.4 + 9) + 0.12 * noise(s / 7, seed + e), b = noise(s / 53 + 4, seed + 3); c.set([a, a * lerp(1, 0.96, b), a * lerp(1, 0.9, b)], i * 3); i++; } });
  g.setAttribute('color', new T.BufferAttribute(c, 3)); return g;
}
const klammer = (sp, c = '#4a3d34') => [-1, 1].flatMap(s => [[box(0.2, 0.014, 0.17), '#23262b', s * sp, 0.007, 0], ...[-1, 1].flatMap(q => [[box(0.075, 0.045, 0.1), c, s * sp + q * 0.125, 0.026, 0], [new T.TorusGeometry(0.036, 0.011, 5, 7, Math.PI), '#6a5648', s * sp + q * 0.105, 0.045, -0.03, 0, Math.PI / 2, 0], [new T.TorusGeometry(0.036, 0.011, 5, 7, Math.PI), '#6a5648', s * sp + q * 0.105, 0.045, 0.03, 0, Math.PI / 2, 0], [new T.CylinderGeometry(0.018, 0.018, 0.05, 6), '#8d8378', s * sp + q * 0.15, 0.06, 0]])]);
const schwelle = (l, w, c, sp) => { const g = box(l, 0.11, w, 1, 1, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) { p.setZ(i, p.getZ(i) * 0.86); p.setX(i, p.getX(i) * 0.985); } const f = g.toNonIndexed(); f.computeVertexNormals(); return merge([[f, c, 0, -0.055, 0], ...klammer(sp)]); };

export function gleisbett({ add, inst, vc, main, berg, GAUGE, conc }) {
  const n = TOUCH ? 512 : 1024, S = steine(n, 61), mat = (art, o = {}, sn = 0.62) => snowy(new T.MeshStandardMaterial({ ...belag(S, art), vertexColors: true, roughness: 0.96, ...o }), sn), schotter = mat(0), P = new T.Vector3(), t = new T.Vector3();
  const F = l => l.L / Math.round(l.L / FELD), lay = (l, off, y, art) => { const L = [], d = F(l) / 4; for (let i = 0, m = Math.round(l.L / d); i < m; i++) { const s = (i + 0.5) * d; l.at(s, off, y, P); l.dir(s, t); L.push({ x: P.x, y: P.y, z: P.z, r: Math.atan2(t.x, t.z), rx: -Math.asin(t.y) }); } return L; };
  // Schnellstrecke
  const y = -0.278, u = F(main);
  add(streifen(main, [-GAUGE, GAUGE].map(g => [g - 1.45, y, g + 1.45, y]), u, 1, 3), mat(1), false);
  add(streifen(main, [[-4.64, -0.36, -4.28, -0.3], [-4.28, -0.3, -3.75, y], [-0.85, y, 0.85, y], [3.75, y, 4.28, -0.3], [4.28, -0.3, 4.64, -0.36]], u, FELD, 5), schotter, false);
  // Zahnradstrecke mit Holzschwellen, Boeschung aus demselben Stein
  const ub = F(berg); add(streifen(berg, [[-1.3, y, 1.3, y]], ub, 1, 7, { step: 3 }), mat(2), false);
  add(streifen(berg, [[-2.3, -0.31, -1.3, y], [1.3, y, 2.3, -0.31], [2.3, -0.31, 3.3, -0.72], [-3.3, -0.72, -2.3, -0.31]], ub, FELD, 9, { step: 3 }), schotter, false);
  add(streifen(berg, [[3.3, -0.72, 6.4, -2.6], [-6.4, -2.6, -3.3, -0.72]], ub * 2, FELD * 2, 11, { step: 3 }), snowy(new T.MeshStandardMaterial({ map: schotter.map, normalMap: schotter.normalMap, vertexColors: true, roughness: 1, color: '#c9bb9c' }), 1), false);
  if (!TOUCH) {
    const o = { cast: false, grid: 44, range: 52, layer: 1 }, teil = vc({ roughness: 0.82, map: conc }, 0.4);
    inst(schwelle(2.4, 0.27, '#cfccc2', 0.75), teil, [...lay(main, -GAUGE, -0.243), ...lay(main, GAUGE, -0.243)], o); inst(schwelle(2.04, 0.25, '#7d5f48', 0.6), teil, lay(berg, 0, -0.243), o);
  }
}
