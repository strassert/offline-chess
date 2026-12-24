// Hausfassaden: Farbe, Relief, Glanz und Nachtlicht werden gemeinsam berechnet. Eine Kachel hat 8 x 8 Felder, jedes Feld ist ein Geschoss hoch (3,25 m)
import * as T from './three.js';
import { box, clamp, lerp, merge, mod, rng, smooth, snowy } from './util.js';
import * as tx from './tex.js';

const TOUCH = navigator.maxTouchPoints > 0, hex = h => { const c = new T.Color(h).convertLinearToSRGB(); return [c.r, c.g, c.b]; };
const tafel = (d, n, srgb) => { const t = new T.DataTexture(d, n, n, T.RGBAFormat); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; if (srgb) t.colorSpace = T.SRGBColorSpace; t.needsUpdate = true; return t; };
// Flecken, Korn und Ablaufspuren einmal rechnen, alle Fassaden greifen darauf zu
const RN = 512, feld = f => { const a = new Float32Array(RN * RN); for (let y = 0; y < RN; y++) for (let x = 0; x < RN; x++) a[y * RN + x] = f(x / RN, y / RN); return (u, v) => a[((v * RN) & (RN - 1)) * RN + ((u * RN) & (RN - 1))]; };
let fleck, fein, lauf; const LADEN = ['#4f7a5e', '#7c5a41', '#5b7894', '#9b4a3c'].map(hex);

// art: 0 Buerohaus mit Fensterbaendern, 1 Glasturm, 2 Wohnhaus verputzt mit Laeden, 3 Ziegelbau, 4 weisses Wohnhaus mit grossen Scheiben
function fassade(art, seed, wand, glasO, glasU) {
  const n = TOUCH ? 512 : 1024, m = n / 2, Z = n / 8, q = rng(seed), C = Array.from({ length: 64 }, () => Array.from({ length: 8 }, () => q())), W = hex(wand), O = hex(glasO), U = hex(glasU), px = 1 / Z;
  const farbe = new Uint8Array(n * n * 4), rel = new Float32Array(n * n), kip = new Float32Array(n * n * 2), glanz = new Uint8Array(m * m * 4), licht = new Uint8Array(m * m * 4), stein = hex('#d9d2c2');
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = Math.floor(x / Z), j = Math.floor(y / Z), c = C[j * 8 + i], u = (x % Z + 0.5) / Z, v = (y % Z + 0.5) / Z, gu = x / n, gv = y / n, schmutz = 0.9 + 0.2 * fleck(gu, gv) + 0.06 * (fein(gu, gv) - 0.5) - 0.1 * smooth(0.55, 0.85, lauf(gu, gv * 0.08));
    let r = W[0] * schmutz, g = W[1] * schmutz, b = W[2] * schmutz, h = 0, rau = 0.88, met = 0, lr = 0, lg = 0, lb = 0, kx = 0, ky = 0;
    const setze = (f, k = 1) => { r = f[0] * k; g = f[1] * k; b = f[2] * k; };
    // Glasscheibe mit dem, was dahinter zu sehen ist: Vorhang, Rollo, Moebel, bei Nacht Licht
    const scheibe = (a, e, lo, hi, z, was = 1) => {
      const s = (u - a) / (e - a), t = (v - lo) / (hi - lo), k = 0.86 + 0.28 * fleck(gu * 2, gv * 2 + z * 0.25); let gr = lerp(U[0], O[0], t) * k, gg = lerp(U[1], O[1], t) * k, gb = lerp(U[2], O[2], t) * k; rau = 0.07; met = 0.62; h = -0.9; kx = (c[(z + 5) % 8] - 0.5) * 0.05; ky = (c[(z + 6) % 8] - 0.5) * 0.035;
      const an = c[0] > 0.6, warm = c[1]; let hell = an ? 0.55 + 0.45 * c[2] : 0.02; const vor = was && c[3] > 0.5 ? smooth(0.3, 0.24, Math.min(s, 1 - s)) : 0, rollo = was && c[4] > 0.66 ? smooth(0, 0.02, t - (1 - 0.2 - 0.6 * c[5])) : 0;
      if (vor > 0) { const w = 0.74 + 0.16 * Math.sin(s * 95); gr = lerp(gr, 0.88 * w, vor * 0.8); gg = lerp(gg, 0.85 * w, vor * 0.8); gb = lerp(gb, 0.78 * w, vor * 0.8); met *= 1 - 0.7 * vor; hell *= 1 - 0.35 * vor * w; }
      if (rollo > 0) { const w = 0.72 + 0.14 * (Math.sin(v * 210) > 0 ? 1 : 0); gr = lerp(gr, 0.9 * w, 0.82 * rollo); gg = lerp(gg, 0.89 * w, 0.82 * rollo); gb = lerp(gb, 0.85 * w, 0.82 * rollo); met *= 1 - 0.7 * rollo; hell *= 1 - 0.55 * rollo; }
      if (was && c[6] > 0.45) { const pf = Math.hypot((s - 0.2 - 0.6 * c[7]) * 1.6, (t - 0.12) * 1.1) < 0.16; if (pf) { gr *= 0.5; gg *= 0.62; gb *= 0.5; hell *= 0.4; } }
      const f = Math.max(smooth(0.05, 0, Math.min(s, 1 - s) * (e - a)), smooth(0.09, 0, hi - v)) * 0.55; r = gr * (1 - f); g = gg * (1 - f); b = gb * (1 - f); const o = hell * (0.72 + 0.4 * t); lr = o; lg = o * lerp(0.7, 0.9, warm); lb = o * lerp(0.36, 0.72, warm);
    };
    const rahmen = (f, k, z = 0.1) => { setze(f, k); h = z; rau = 0.45; met = 0.15; lr = lg = lb = 0; kx = ky = 0; };
    if (art === 0) { // Metallbruestung mit Fugen, Lamellen als Sonnenschutz
      const p = u % 0.5;
      if (v > 0.3 && v < 0.87) { scheibe(Math.floor(u * 2) / 2, Math.floor(u * 2) / 2 + 0.5, 0.3, 0.87, Math.floor(u * 2)); if (p < 0.022 || p > 0.478) rahmen(W, 0.86, 0.25); else if (v < 0.325 || v > 0.848) rahmen(W, 0.7, -0.2); }
      else { rau = 0.42; met = 0.25; if (p < 0.012 || p > 0.488 || Math.abs(v - 0.12) < 0.008) { setze(W, 0.42); h = -0.4; } if (v > 0.87 && v < 0.925) { setze(W, 1.04); h = 0.9; } else if (v >= 0.925 && v < 0.95) setze(W, 0.6); }
    } else if (art === 1) { // Glas ueber die ganze Flaeche, nur duenne Pfosten; ein Streifen je Geschoss ist undurchsichtig
      const s = Math.floor(u * 3), p = u * 3 - s; if (v < 0.24) { scheibe(s / 3, (s + 1) / 3, 0, 0.24, s, 0); r = lerp(r, W[0] * 0.75, 0.55); g = lerp(g, W[1] * 0.75, 0.55); b = lerp(b, W[2] * 0.75, 0.55); rau = 0.2; met = 0.5; lr = lg = lb = 0; } else scheibe(s / 3, (s + 1) / 3, 0.24, 1, s); h = v < 0.24 ? -0.25 : -0.3;
      if (p < 0.03 || p > 0.97) rahmen([0.8, 0.84, 0.87], 0.85, 0.35); else if (v < 0.014 || Math.abs(v - 0.24) < 0.012) rahmen([0.7, 0.75, 0.79], 0.8, 0.1);
    } else if (art === 2) { // Putz, Fensterfaschen, Klapplaeden, manche mit franzoesischem Balkon
      const tief = c[7] > 0.62, lo = tief ? 0.06 : 0.27, a = 0.27, e = 0.73, lad = LADEN[Math.floor(C[j * 8 % 64][1] * 4)];
      if (u > a && u < e && v > lo && v < 0.82) { scheibe(a, e, lo, 0.82, 0); if (Math.min(u - a, e - u) < 0.03 || 0.82 - v < 0.035 || v - lo < 0.03 || Math.abs(u - 0.5) < 0.017 || (!tief && Math.abs(v - 0.66) < 0.011)) rahmen([0.95, 0.94, 0.9], 0.95, -0.5); if (tief && v < 0.36 && (Math.abs(v - 0.35) < 0.012 || Math.abs((u * 20) % 1 - 0.5) < 0.17)) rahmen([0.17, 0.18, 0.2], 1, 0.6); }
      else if (u > a - 0.05 && u < e + 0.05 && v > lo - 0.055 && v < 0.875) { setze(stein, 0.98); h = 0.25; if (v < lo) { setze(stein, 1.02); h = 0.8; } if (v < lo - 0.04) setze(stein, 0.55); }
      else if (c[5] > 0.3 && v > lo && v < 0.83 && ((u > 0.055 && u < a - 0.05) || (u < 0.945 && u > e + 0.05))) { const w = Math.sin(v * 160); setze(lad, 0.9 + 0.16 * w); h = 0.3 + 0.12 * w; rau = 0.65; if (Math.abs(v - (lo + 0.83) / 2) < 0.015) { setze(lad, 1.05); h = 0.45; } }
      else { h = 0.05 * fein(gu, gv); if (v < 0.03 && j % 4 === 0) { setze(stein, 0.95); h = 0.5; } }
    } else if (art === 3) { // Ziegel im Verband mit Sturz und Sohlbank aus Stein, Schiebefenster
      const a = 0.21, e = 0.79, lo = 0.25, hi = 0.82;
      if (u > a && u < e && v > lo && v < hi) { scheibe(u < 0.5 ? a : 0.5, u < 0.5 ? 0.5 : e, lo, hi, u < 0.5 ? 0 : 1); if (Math.min(u - a, e - u) < 0.026 || hi - v < 0.03 || v - lo < 0.026 || Math.abs(u - 0.5) < 0.026) rahmen([0.93, 0.92, 0.88], 0.95, -0.35); else if (Math.abs(v - 0.55) < 0.014) rahmen([0.93, 0.92, 0.88], 0.9, -0.4); }
      else if (u > a - 0.045 && u < e + 0.045 && ((v >= hi && v < hi + 0.09) || (v <= lo && v > lo - 0.05))) { const keil = v >= hi && Math.abs(u - 0.5) < 0.05; setze(stein, (keil ? 1.06 : 0.95) * schmutz); h = keil ? 0.8 : 0.6; }
      else { const R = 26, z = Math.floor(v * R), f = v * R - z, s = u * 11 + (z % 2) * 0.5, k = Math.floor(s), w = s - k, id = Math.sin((i * 11 + k) * 127.1 + (j * R + z) * 311.7) * 43758.5; const o = id - Math.floor(id); if (f < 0.14 || w < 0.065) { setze([0.74, 0.7, 0.64], 0.86 * schmutz); h = -0.12; } else { setze(W, (0.74 + 0.42 * o) * schmutz); b *= 0.9 + 0.2 * o; h = 0.08 * o; rau = 0.82; } if (v > 0.96 && z % 2) h += 0.3; }
    } else { // Geschossdecken als helle Baender, grosse Schiebetueren
      if (v < 0.075) { setze(W, 1.02 * schmutz); h = 0.9; if (v < 0.012) setze(W, 0.5); }
      else if (u > 0.09 && u < 0.91 && v < 0.88) { scheibe(u < 0.5 ? 0.09 : 0.5, u < 0.5 ? 0.5 : 0.91, 0.075, 0.88, u < 0.5 ? 0 : 1); if (Math.min(u - 0.09, 0.91 - u) < 0.02 || 0.88 - v < 0.022 || v < 0.095 || Math.abs(u - 0.5) < 0.02) rahmen([0.2, 0.22, 0.25], 1, -0.45); else if (c[7] > 0.4 && v < 0.36) { r = lerp(r, 0.8, 0.35); g = lerp(g, 0.88, 0.35); b = lerp(b, 0.9, 0.35); h = 0.1; if (v > 0.342) rahmen([0.75, 0.78, 0.8], 1, 0.5); } }
      else if (c[6] > 0.6 && v < 0.88) { const w = Math.sin(u * 150); setze([0.66, 0.47, 0.31], 0.85 + 0.15 * w); h = 0.1 * w; rau = 0.7; }
    }
    const o = y * n + x, k = o * 4; farbe[k] = clamp(r) * 255; farbe[k + 1] = clamp(g) * 255; farbe[k + 2] = clamp(b) * 255; farbe[k + 3] = 255; rel[o] = h; kip[o * 2] = kx; kip[o * 2 + 1] = ky;
    if (!(x & 1) && !(y & 1)) { const w = ((y >> 1) * m + (x >> 1)) * 4; glanz[w] = 255; glanz[w + 1] = rau * 255; glanz[w + 2] = met * 255; glanz[w + 3] = 255; licht[w] = clamp(lr) * 255; licht[w + 1] = clamp(lg) * 255; licht[w + 2] = clamp(lb) * 255; licht[w + 3] = 255; }
  }
  const nor = new Uint8Array(n * n * 4), s = 0.75 * n / 1024; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const o = y * n + x, nx = -(rel[y * n + (x + 1) % n] - rel[y * n + (x + n - 1) % n]) * s + kip[o * 2], ny = -(rel[((y + 1) % n) * n + x] - rel[((y + n - 1) % n) * n + x]) * s + kip[o * 2 + 1], l = 1 / Math.hypot(nx, ny, 1), k = o * 4; nor[k] = (nx * l * 0.5 + 0.5) * 255; nor[k + 1] = (ny * l * 0.5 + 0.5) * 255; nor[k + 2] = (l * 0.5 + 0.5) * 255; nor[k + 3] = 255; }
  const rm = tafel(glanz, m), mat = snowy(new T.MeshStandardMaterial({ map: tafel(farbe, n, true), normalMap: tafel(nor, n), roughnessMap: rm, metalnessMap: rm, roughness: 1, metalness: 1, emissiveMap: tafel(licht, m, true), emissive: '#ffffff', emissiveIntensity: 0, envMapIntensity: 1.25 }), 0.8, { uv: [26, 26, 8] });
  return mat;
}
export const fassaden = () => { fleck = feld(tx.tileNoise(181, 5, 5)); fein = feld(tx.tileNoise(182, 128, 2)); lauf = feld(tx.tileNoise(183, 40, 2)); return [fassade(0, 1, '#d5dadd', '#9fc0d2', '#4a6d85'), fassade(1, 2, '#5f7f98', '#a9cade', '#5684a3'), fassade(2, 3, '#e6d3b6', '#86a4b6', '#33495b'), fassade(3, 4, '#a9563f', '#93aebd', '#34495a'), fassade(4, 5, '#eeebe3', '#90b3c4', '#345061')]; };
export const TOENUNG = [['#ffffff', '#f0e9dc', '#dfe6ec'], ['#ffffff', '#cfe3ea', '#e9f3ee', '#c3cfdc'], ['#ffffff', '#f3dcc6', '#f7ebc4', '#e3d7cf', '#dfe6d6'], ['#ffffff', '#f3d3b0', '#d8bfb4', '#ffe9cf'], ['#ffffff', '#f4ead8', '#e4eaee']];

// Flachdach: Kies oder Bahnen mit Naehten, Flecken und Laufwegen
export function dachbelag() {
  const a = tx.tileNoise(191, 90, 2), b = tx.tileNoise(192, 5, 4); return tx.pixels(256, 256, (u, v) => { const naht = Math.min(mod(u * 6, 1), 1 - mod(u * 6, 1)) < 0.03 || Math.min(mod(v * 3 + Math.floor(u * 6) * 0.37, 1), 1 - mod(v * 3 + Math.floor(u * 6) * 0.37, 1)) < 0.012, k = (0.7 + 0.2 * (a(u, v) - 0.5) + 0.34 * (b(u, v) - 0.5)) * (naht ? 0.8 : 1); return [k, k * 0.985, k * 0.955]; }, { srgb: true });
}
// Eingangshalle fuer die hohen Haeuser: hohe Scheiben zwischen Pfeilern, Drehtuer, Empfang, Pflanzen
export function halle() {
  const n = 512, h = 128, mal = nacht => (g, w) => {
    g.fillStyle = nacht ? '#000' : '#cdc7bb'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 4; i++) { const x = i * 128, k = g.createLinearGradient(0, 8, 0, 120); if (nacht) { k.addColorStop(0, '#ffe6b8'); k.addColorStop(1, '#b98549'); } else { k.addColorStop(0, '#9cc3d4'); k.addColorStop(0.5, '#4d7086'); k.addColorStop(1, '#6d7f86'); } g.fillStyle = k; g.fillRect(x + 12, 8, 104, 114);
      g.fillStyle = nacht ? '#8a5f34' : '#4c4a45'; if (i === 1) { g.fillRect(x + 40, 84, 50, 38); g.fillStyle = nacht ? '#ffd99a' : '#c9a36a'; g.fillRect(x + 38, 80, 54, 5); } else if (i !== 2) { g.fillStyle = nacht ? '#3f5a2a' : '#3f7a44'; g.beginPath(); g.ellipse(x + 40 + i * 9, 78, 14, 24, 0, 0, 7); g.fill(); g.fillStyle = '#7b6a58'; g.fillRect(x + 32 + i * 9, 100, 16, 22); }
      g.fillStyle = nacht ? '#fff4d8' : '#dfe9ec'; for (const u of [34, 64, 94]) { g.beginPath(); g.arc(x + u, 20, 4, 0, 7); g.fill(); }
      g.fillStyle = nacht ? '#1c140b' : '#2d3238'; g.fillRect(x + 62, 8, 4, 114); g.fillRect(x + 12, 40, 104, 3); if (i === 2) { g.fillRect(x + 32, 40, 4, 82); g.fillRect(x + 92, 40, 4, 82); g.fillStyle = '#c9a24a'; g.fillRect(x + 56, 78, 3, 18); g.fillRect(x + 69, 78, 3, 18); } }
  }, t = f => { const c = document.createElement('canvas'); c.width = n; c.height = h; f(c.getContext('2d'), n); const k = new T.CanvasTexture(c); k.colorSpace = T.SRGBColorSpace; k.anisotropy = 8; return k; };
  return new T.MeshStandardMaterial({ map: t(mal(false)), emissiveMap: t(mal(true)), roughness: 0.16, metalness: 0.25, emissive: '#ffffff', emissiveIntensity: 0, envMapIntensity: 1.1 });
}

// Balkone, Eingaenge und Vordaecher als echte Bauteile. builds: Haeuser mit x, z, sx, sz, sy, t, low
export function anbauten({ inst, vc, builds }) {
  const Q = rng(83), balk = [[], []], kasten = [], tor = [], nah = TOUCH ? 170 : 330;
  for (const b of builds) {
    if (!b.low) { const s = Q() < 0.5 ? -1 : 1; tor.push({ x: b.x - b.sx / 2 - 0.2, y: 6.2, z: b.z, r: -Math.PI / 2 }, { x: b.x, y: 6.2, z: b.z + s * (b.sz / 2 + 0.2), r: s > 0 ? 0 : Math.PI }); }
    if (b.t !== 2 && b.t !== 4) continue; const F = Math.min(Math.round(b.sy / 3.25), TOUCH ? 8 : 16);
    for (const [dx, dz, w, r] of TOUCH ? [[-1, 0, b.sz, -Math.PI / 2]] : [[-1, 0, b.sz, -Math.PI / 2], [0, 1, b.sx, 0], [0, -1, b.sx, Math.PI]]) { const n = Math.max(1, Math.floor(w / 26 * 8 + 0.5)), e = w / n; if (n < 4) continue; const muster = Q() < 0.5 ? [1, n - 2] : [1, Math.floor(n / 2), n - 2]; for (let f = b.low ? 1 : 2; f < F; f++) for (const i of new Set(muster)) { const o = (i + 0.5) * e - w / 2, x = b.x + dx * b.sx / 2 + (dx ? 0 : o), z = b.z + dz * b.sz / 2 + (dz ? 0 : o), p = { x, y: 6 + f * 3.25, z, r, sx: e / 3.25, sy: 1, sz: 1 }; balk[b.t === 4 ? 0 : 1].push(p); if (Q() < 0.42) kasten.push({ ...p, c: ['#e8432f', '#ff8fb4', '#ffffff', '#ffc53a', '#b05ad0'][Math.floor(Q() * 5)] }); } }
  }
  const gel = c => [[box(3, 0.05, 0.06), c, 0, 1.08, 1.27], ...[-1, 1].map(s => [box(0.05, 0.05, 1.25), c, s * 1.48, 1.08, 0.63])], stab = Array.from({ length: 13 }, (_, i) => [box(0.025, 0.95, 0.025), '#2d3238', -1.44 + i * 0.24, 0.6, 1.27]), o = { range: nah, grid: 130, layer: 1 }, einfach = (a, b, c) => merge([[box(3.1, 0.18, 1.35), a, 0, 0.02, 0.66], [box(3, 0.06, 0.06), b, 0, 1.07, 1.27], [box(2.96, 0.5, 0.02), c, 0, 0.45, 1.27]]), q = { cast: false, grid: 130, layer: 1, ab: TOUCH ? 45 : 95 };
  inst(merge([[box(3.1, 0.18, 1.35), '#e9e6de', 0, 0.02, 0.66], ...gel('#8b949c'), [box(2.96, 0.86, 0.03), '#a9c7d2', 0, 0.58, 1.27], ...[-1, 1].map(s => [box(0.03, 0.86, 1.2), '#a9c7d2', s * 1.48, 0.58, 0.63])]), vc({ roughness: 0.22, metalness: 0.2 }), balk[0], { ...q, fern: einfach('#e9e6de', '#8b949c', '#a9c7d2') });
  inst(merge([[box(3.1, 0.16, 1.35), '#d6cbb6', 0, 0.02, 0.66], ...[-1.2, 1.2].map(x => [box(0.16, 0.34, 0.9), '#c5b89f', x, -0.2, 0.45]), ...gel('#2d3238'), ...stab, ...[-1, 1].flatMap(s => [0.3, 0.6, 0.9].map(z => [box(0.025, 0.95, 0.025), '#2d3238', s * 1.48, 0.6, z]))]), vc({ roughness: 0.6 }), balk[1], { ...q, fern: einfach('#d6cbb6', '#2d3238', '#6b655c') });
  { const g = merge([[box(1.7, 0.2, 0.2), '#7d6a5c', 0, 0.98, 1.38], ...Array.from({ length: 9 }, (_, i) => [new T.OctahedronGeometry(0.15, 0), '#ffffff', -0.72 + i * 0.18, 1.12 + (i % 3) * 0.03, 1.38 + (i % 2) * 0.05])]); inst(g, vc({ roughness: 0.9 }), kasten, { ...o, range: nah * 0.6, cast: false }); }
  inst(merge([[box(5.2, 0.24, 2.6), '#3a424b', 0, 3.55, 1.2], [box(5.3, 0.1, 2.7), '#c3cad0', 0, 3.7, 1.2], [box(3.4, 0.05, 1.6), '#fff1cf', 0, 3.42, 1.2], ...[-1, 1].flatMap(s => [[new T.CylinderGeometry(0.1, 0.1, 3.4, 10), '#aab3bb', s * 2.3, 1.75, 2.2], [new T.CylinderGeometry(0.42, 0.34, 0.6, 12), '#8b7a68', s * 3.1, 0.35, 1.5], [new T.IcosahedronGeometry(0.55, 1), '#4f8a42', s * 3.1, 1.05, 1.5]]), [box(4.4, 0.04, 2.6), '#7b2f2b', 0, 0.06, 1.4], [box(3.2, 2.9, 0.16), '#2d3238', 0, 1.5, 0.12], ...[-1, 1].map(s => [box(1.42, 2.6, 0.18), '#86abbd', s * 0.76, 1.45, 0.14]), ...[-1, 1].map(s => [box(0.05, 0.8, 0.1), '#d9b65a', s * 0.14, 1.4, 0.26])]), vc({ roughness: 0.4, metalness: 0.1 }), tor, { range: nah + 120, grid: 200 });
}
