// Alle Oberflaechen werden beim Start im Browser berechnet, es werden keine Bilder geladen
import * as T from './three.js';
import { rng, smooth, lerp, clamp, canvas } from './util.js';

// nahtlos kachelbares Rauschen, u und v laufen von 0 bis 1
export function tileNoise(seed, base, oct = 4, gain = 0.5) {
  const lay = [];
  for (let o = 0, f = base, a = 1; o < oct; o++, f *= 2, a *= gain) { const q = rng(seed + o * 97), g = new Float32Array(f * f); for (let i = 0; i < g.length; i++) g[i] = q(); lay.push({ f, a, g }); }
  const sum = lay.reduce((s, l) => s + l.a, 0);
  return (u, v) => {
    let r = 0;
    for (const { f, a, g } of lay) {
      const x = u * f, y = v * f, i = Math.floor(x), j = Math.floor(y), p = x - i, q = y - j, s = p * p * (3 - 2 * p), t = q * q * (3 - 2 * q);
      const i0 = ((i % f) + f) % f, j0 = ((j % f) + f) % f, i1 = (i0 + 1) % f, j1 = (j0 + 1) % f;
      r += a * lerp(lerp(g[j0 * f + i0], g[j0 * f + i1], s), lerp(g[j1 * f + i0], g[j1 * f + i1], s), t);
    }
    return r / sum;
  };
}
export function pixels(w, h, f, { srgb = false } = {}) {
  const d = new Uint8Array(w * h * 4); let k = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = f(x / w, y / h); d[k++] = clamp(c[0]) * 255; d[k++] = clamp(c[1]) * 255; d[k++] = clamp(c[2]) * 255; d[k++] = c[3] === undefined ? 255 : clamp(c[3]) * 255; }
  const t = new T.DataTexture(d, w, h, T.RGBAFormat);
  t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8;
  if (srgb) t.colorSpace = T.SRGBColorSpace;
  t.needsUpdate = true; return t;
}
// Relief aus einer Hoehenfunktion
export function relief(w, h, f, k = 2) {
  const a = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) a[y * w + x] = f(x / w, y / h);
  let i = 0;
  return pixels(w, h, () => { const x = i % w, y = (i / w) | 0; i++; const dx = a[y * w + (x + 1) % w] - a[y * w + (x - 1 + w) % w], dy = a[((y + 1) % h) * w + x] - a[((y - 1 + h) % h) * w + x], nx = -dx * k, ny = -dy * k, l = 1 / Math.hypot(nx, ny, 1); return [nx * l * 0.5 + 0.5, ny * l * 0.5 + 0.5, l * 0.5 + 0.5]; });
}

// R Gras, G Fels, B feines Korn, A grosse Flecken
export function groundTex() {
  const a = tileNoise(1, 48, 3, 0.6), b = tileNoise(2, 6, 5, 0.55), c = tileNoise(3, 128, 2), d = tileNoise(4, 4, 4), e = tileNoise(5, 10, 3);
  return pixels(512, 512, (u, v) => { const w = b(u + 0.05 * e(u, v), v), r = 1 - Math.abs(b(v, u + 0.08 * d(u, v)) * 2 - 1); return [a(u, v) * 0.7 + c(u, v) * 0.3, clamp(w * 0.55 + r * r * 0.5), c(u, v), d(u, v)]; });
}
// Wiese von oben: lauter einzelne Halme, Mittelwert je Farbe genau 0,5 (wird mit der Grundfarbe malgenommen)
export function blades(n) {
  const c = canvas(n, n, g => {
    const q = rng(71); g.fillStyle = '#5a5a5a'; g.fillRect(0, 0, n, n); g.lineCap = 'round';
    for (let i = 0; i < 9000; i++) {
      const t = i / 9000, x = q() * n, y = q() * n, a = q() * 6.283, l = n * (0.018 + 0.04 * q()), k = 58 + 120 * t * (0.55 + 0.45 * q()), w = q(), cx = Math.cos(a), cy = Math.sin(a), b = (q() - 0.5) * l * 0.8;
      g.strokeStyle = `rgb(${k * (w > 0.93 ? 1.3 : 0.9 + 0.2 * q())},${k * 1.02},${k * (w > 0.93 ? 0.7 : 0.75 + 0.4 * q())})`; g.lineWidth = n * (0.0022 + 0.0026 * q());
      for (const ox of x + l > n ? [0, -n] : x < l ? [0, n] : [0]) for (const oy of y + l > n ? [0, -n] : y < l ? [0, n] : [0]) { g.beginPath(); g.moveTo(x + ox - cx * l * 0.5, y + oy - cy * l * 0.5); g.quadraticCurveTo(x + ox - cy * b, y + oy + cx * b, x + ox + cx * l * 0.5, y + oy + cy * l * 0.5); g.stroke(); }
    }
  }), d = c.getContext('2d').getImageData(0, 0, n, n).data, m = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let j = 0; j < 3; j++) m[j] += d[i + j]; const f = m.map(v => 127.5 / (v / (n * n)));
  let i = 0; return pixels(n, n, () => { const o = [d[i] * f[0] / 255, d[i + 1] * f[1] / 255, d[i + 2] * f[2] / 255]; i += 4; return o; });
}
// Fels in Schichten: R Helligkeit, G Risse, BA Neigung der Oberflaeche
export function strata(n) {
  const a = tileNoise(81, 4, 4), b = tileNoise(82, 5, 4), c = tileNoise(83, 12, 6, 0.62), f0 = tileNoise(85, 16, 2), q = rng(84), N = 9, hard = Array.from({ length: N }, () => q()), cr = new Float32Array(n * n), lum = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n, v = y / n, w = (v + 0.2 * (a(u, v) - 0.5) + 0.03 * (f0(u, v) - 0.5) + 1) * N, id = Math.floor(w) % N, t = w - Math.floor(w), f = c(u, v), joint = b(u * 2 + id * 0.37, v * 0.5 + id * 0.21);
    const crack = Math.max(0.75 * (1 - smooth(0.0, 0.03, Math.abs(joint - 0.5))) * smooth(0.45, 0.68, a(v + 0.3, u)), 0.7 * (1 - smooth(0.01, 0.07, Math.min(t, 1 - t)))) * smooth(0.34, 0.66, a(v, u) * 0.6 + f * 0.5);
    cr[y * n + x] = crack; lum[y * n + x] = 0.34 * hard[id] + 0.2 * smooth(0, 0.2, t) + 0.62 * f - 0.3 * crack;
  }
  let i = 0; const k = n / 90; return pixels(n, n, () => { const x = i % n, y = (i / n) | 0, h = lum[i], g = cr[i]; i++; const nx = -(lum[y * n + (x + 1) % n] - lum[y * n + (x + n - 1) % n]) * k, ny = -(lum[((y + 1) % n) * n + x] - lum[((y + n - 1) % n) * n + x]) * k, l = 1 / Math.hypot(nx, ny, 1); return [clamp(h * 1.05 + 0.08), g, nx * l * 0.5 + 0.5, ny * l * 0.5 + 0.5]; });
}
export function concrete(joint = 0) {
  const a = tileNoise(11, 5, 5), b = tileNoise(12, 96, 2), s = tileNoise(13, 24, 2);
  return pixels(256, 256, (u, v) => { let k = 0.72 + 0.16 * a(u, v) + 0.07 * b(u, v) - 0.12 * smooth(0.55, 0.9, s(u, v * 0.12)); if (joint && (v < 0.012 || u < 0.008)) k *= 0.72; return [k, k * 0.985, k * 0.955]; }, { srgb: true });
}
export const wavesNormal = () => { const a = tileNoise(21, 6, 5, 0.52), b = tileNoise(22, 9, 4, 0.5); return relief(256, 256, (u, v) => (1 - Math.abs(a(u, v) * 2 - 1)) * 0.8 + b(u, v) * 0.5, 5); };
export function paving() {
  const n = tileNoise(31, 64, 3), m = tileNoise(32, 6, 3);
  const map = pixels(256, 256, (u, v) => { const x = (u * 4) % 1, y = (v * 4) % 1, id = (Math.floor(u * 4) * 7 + Math.floor(v * 4) * 13) % 5, g = Math.min(x, y, 1 - x, 1 - y) < 0.02; const k = g ? 0.67 : 0.79 + id * 0.009 + 0.07 * (n(u, v) - 0.5) - 0.1 * (m(u, v) - 0.4); return [k, k * 0.985, k * 0.95]; }, { srgb: true });
  const nor = relief(256, 256, (u, v) => { const x = (u * 4) % 1, y = (v * 4) % 1; return smooth(0, 0.035, Math.min(x, y, 1 - x, 1 - y)) + 0.12 * n(u, v); }, 0.6);
  return { map, nor };
}
export function tactile() {
  const h = (u, v) => { const x = (u * 5) % 1 - 0.5, y = (v * 5) % 1 - 0.5; return smooth(0.34, 0.24, Math.hypot(x, y)); };
  return { map: pixels(128, 128, (u, v) => { const k = 0.86 + 0.14 * h(u, v); return [k, 0.7 * k, 0.1 * k]; }, { srgb: true }), nor: relief(128, 128, h, 2.5) };
}
export function rooftiles() {
  const n = tileNoise(41, 32, 2), f = (u, v) => { const r = (v * 8) % 1, c = (u * 8 + (Math.floor(v * 8) % 2) * 0.5) % 1; return (1 - r) * 0.7 + 0.5 * Math.sin(Math.PI * c); };
  return { map: pixels(256, 256, (u, v) => { const r = (v * 8) % 1, k = 0.62 + 0.32 * f(u, v) * (r < 0.1 ? 0.55 : 1) + 0.16 * (n(u, v) - 0.5); return [k, k, k]; }, { srgb: true }), nor: relief(256, 256, f, 2.2) };
}
const blobPaint = (w, h, fill, draw) => { const t = new T.CanvasTexture(canvas(w, h, g => { g.globalAlpha = 0.012; g.fillStyle = fill; g.fillRect(0, 0, w, h); g.globalAlpha = 1; draw(g, w, h); })); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; };
// Blattbueschel mit durchsichtigem Rand
export const leaves = (cols, seed, long = 1.7, n = 150) => blobPaint(256, 256, cols[0], (g, w) => {
  const q = rng(seed);
  for (let i = 0; i < n; i++) { const a = q() * 6.28, r = Math.sqrt(q()) * w * 0.4, x = w / 2 + Math.cos(a) * r, y = w / 2 + Math.sin(a) * r, s = 9 + q() * 9; g.save(); g.translate(x, y); g.rotate(q() * 6.28); g.fillStyle = cols[Math.min(cols.length - 1, Math.floor(i / n * cols.length))]; g.beginPath(); g.ellipse(0, 0, s * long * 0.6, s * 0.6, 0, 0, 6.29); g.fill(); g.restore(); }
});
export const needles = () => blobPaint(256, 256, '#2c5a35', (g, w) => {
  const q = rng(8); g.lineCap = 'round';
  g.strokeStyle = '#4a3a28'; g.lineWidth = 7; g.beginPath(); g.moveTo(w / 2, w); g.lineTo(w / 2, 26); g.stroke();
  for (let i = 0; i < 46; i++) { const y = 250 - i * 5, len = (0.16 + 0.34 * Math.sin(Math.PI * Math.min(1, (250 - y + 40) / 270))) * w; for (const s of [-1, 1]) { g.strokeStyle = ['#35663a', '#437c47', '#559253', '#6ea661'][Math.floor(q() * 4)]; g.lineWidth = 6 + q() * 5; g.beginPath(); g.moveTo(w / 2, y); g.quadraticCurveTo(w / 2 + s * len * 0.5, y - 10 - q() * 14, w / 2 + s * len * (0.8 + q() * 0.25), y - 26 - q() * 18); g.stroke(); } }
});
export const tuft = (cols = ['#6d9644', '#7da552', '#93b962', '#adcb78'], grund = '#7da552', seed = 15) => blobPaint(256, 128, grund, (g, w, h) => {
  const q = rng(seed); g.lineCap = 'round';
  for (let i = 0; i < 90; i++) { const x = 14 + q() * (w - 28), l = (34 + q() * 80) * (1 - 0.8 * Math.pow(x / w * 2 - 1, 2)), b = (q() - 0.5) * 40; g.strokeStyle = cols[Math.floor(i / 90 * 4)]; g.lineWidth = 2.5 + q() * 3; g.beginPath(); g.moveTo(x, h); g.quadraticCurveTo(x, h - l * 0.6, x + b, h - l); g.stroke(); }
});
