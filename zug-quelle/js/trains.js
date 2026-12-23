// Zuege: eine eigene Flotte aus zwoelf Baureihen und einer Zahnradbahn. Formen und Lackierungen sind selbst entworfen, jede Baureihe hat genau eine.
import * as T from './three.js';
import { lerp, clamp, smooth, merge, box, texture, canvas, snowy, rng } from './util.js';

const BOT = 0.38;
// weiche Kurve durch Stuetzpunkte, ohne Ueberschwingen
const curve = p => {
  const m = p.map((_, i) => { if (!i || i === p.length - 1) { const [a, b] = i ? [p[i - 1], p[i]] : [p[0], p[1]]; return (b[1] - a[1]) / (b[0] - a[0]); } const l = (p[i][1] - p[i - 1][1]) / (p[i][0] - p[i - 1][0]), r = (p[i + 1][1] - p[i][1]) / (p[i + 1][0] - p[i][0]); return l * r <= 0 ? 0 : 2 * l * r / (l + r); });
  return t => { t = clamp(t); let i = 0; while (i < p.length - 2 && t > p[i + 1][0]) i++; const h = p[i + 1][0] - p[i][0], s = (t - p[i][0]) / h, s2 = s * s, s3 = s2 * s; return (2 * s3 - 3 * s2 + 1) * p[i][1] + (s3 - 2 * s2 + s) * h * m[i] + (3 * s2 - 2 * s3) * p[i + 1][1] + (s3 - s2) * h * m[i + 1]; };
};
const D = 3.65;
const fast = (name, nose, top, w, o) => ({ name, line: 'main', cars: 6, len: 25, nose, half: 1.68, n: 4.2, vmax: 83, show: 3.6, acc: 5, horn: [370, 466, 554], roof: D, tip: 0.1, mid: 0.82, bogie: 8.6, ...o, top: curve(top), w: curve(w), beak: o.beak && curve(o.beak), dome: o.dome && curve(o.dome) });

// glass = [Beginn, Ende, Tiefe], lamp = [Lage an der Nase, Hoehe am Umfang 0 Seite .. 1 oben]
export const TYPES = {
  nordlicht: fast('Nordlicht', 13.5, [[0, D], [0.1, 3.56], [0.26, 3.08], [0.42, 2.34], [0.66, 1.66], [0.88, 1.26], [1, 1.08]], [[0, 1], [0.4, 0.95], [0.8, 0.76], [1, 0.6]], { glass: [0.1, 0.33, 0.7], lamp: [0.56, 0.5], own: ['#14495a', '#1f6f7d', '#8fe0c8'], deco: 'polar', dach: '#0e3341', belt: 'rgba(8,20,28,.9)', win: [0.72, 0.74, 1.02] }),
  bergwald: fast('Bergwald', 15, [[0, D], [0.1, 3.6], [0.24, 3.2], [0.38, 2.42], [0.52, 1.8], [0.75, 1.36], [1, 0.98]], [[0, 1], [0.35, 0.97], [0.75, 0.8], [1, 0.5]], { beak: [[0, 3.6], [0.12, 3.1], [0.26, 2.35], [0.45, 1.75], [0.75, 1.3], [1, 0.95]], dome: [[0, 1.1], [0.2, 0.82], [0.4, 0.5], [0.55, 0.3], [1, 0.2]], glass: [0.12, 0.36, 0.72], lamp: [0.5, 0.3], own: ['#f3f2ec', '#c9cbc6', '#e5b52c'], deco: 'gurt', dach: '#c4c7c6', belt: null, win: [0.62, 0.66, 1.02], ton: '#1f4a37' }),
  mitternacht: fast('Mitternacht', 9.6, [[0, D], [0.14, 3.52], [0.36, 2.98], [0.62, 2.2], [0.86, 1.5], [1, 1.18]], [[0, 1], [0.5, 0.95], [0.85, 0.8], [1, 0.66]], { glass: [0.12, 0.4, 0.78], lamp: [0.64, 0.34], own: ['#1b2138', '#b9b2a6', '#f0a63a'], deco: 'aufstrich', dach: '#12172a', belt: 'rgba(6,9,18,.92)', win: [1.5, 0.78, 1.72], mid: 0.95 }),
  bluete: fast('Kirschblüte', 11.5, [[0, D], [0.12, 3.6], [0.28, 3.24], [0.44, 2.5], [0.62, 1.88], [0.84, 1.46], [1, 1.16]], [[0, 1], [0.45, 0.98], [0.85, 0.86], [1, 0.72]], { beak: [[0, 3.62], [0.14, 3.0], [0.3, 2.28], [0.55, 1.78], [0.85, 1.44], [1, 1.14]], dome: [[0, 1.1], [0.25, 0.78], [0.5, 0.48], [1, 0.2]], glass: [0.14, 0.42, 0.76], lamp: [0.62, 0.42], own: ['#f6efe2', '#d98a99', '#6d2f4d'], deco: 'keil', dach: '#d3ccc0', belt: null, win: [0.6, 0.66, 0.98] }),
  herbst: fast('Herbstwind', 10.5, [[0, D], [0.12, 3.5], [0.34, 2.82], [0.6, 2.02], [0.84, 1.34], [1, 0.94]], [[0, 1], [0.4, 0.92], [0.75, 0.66], [1, 0.36]], { glass: [0.12, 0.38, 0.72], lamp: [0.6, 0.38], own: ['#b9502a', '#f1e6d2', '#4a2a1e'], deco: 'schraeg', dach: '#7d3620', belt: 'rgba(38,20,14,.92)', win: [0.72, 0.74, 1.02], tip: 0.07 }),
  regenbogen: fast('Regenbogen', 12, [[0, D], [0.1, 3.54], [0.3, 2.96], [0.55, 2.26], [0.8, 1.6], [1, 1.12]], [[0, 1], [0.5, 0.98], [0.88, 0.9], [1, 0.78]], { n: 5.4, glass: [0.12, 0.36, 0.66], lamp: [0.7, 0.36], own: ['#fafaf7', '#e8ebee', '#e2473c'], deco: 'regenbogen', dach: '#d5d9dd', belt: 'rgba(24,28,38,.9)', win: [1.1, 0.76, 1.32] }),
  abendrot: fast('Abendrot', 14, [[0, D], [0.1, 3.6], [0.22, 3.3], [0.34, 2.6], [0.5, 2.0], [0.75, 1.6], [1, 1.2]], [[0, 1], [0.4, 0.92], [0.8, 0.74], [1, 0.6]], { beak: [[0, 3.6], [0.12, 3.0], [0.24, 2.2], [0.5, 1.94], [0.78, 1.56], [1, 1.18]], dome: [[0, 1.1], [0.2, 0.84], [0.4, 0.5], [1, 0.2]], glass: [0.11, 0.33, 0.74], lamp: [0.46, 0.3], own: ['#2f3136', '#d4d3d0', '#ee6a52'], deco: 'verlauf', dach: '#24262a', belt: 'rgba(12,13,16,.94)', win: [0.72, 0.74, 1.02] }),
  eisvogel: fast('Eisvogel', 8.4, [[0, D], [0.16, 3.54], [0.42, 2.94], [0.7, 2.06], [0.9, 1.5], [1, 1.24]], [[0, 1], [0.55, 0.96], [0.88, 0.82], [1, 0.7]], { glass: [0.14, 0.46, 0.82], lamp: [0.68, 0.36], own: ['#1d6390', '#e07a37', '#f5f1e6'], deco: 'zweiton', dach: '#164b6d', belt: null, win: [0.66, 0.7, 1.02] }),
  sonnenfeld: fast('Sonnenfeld', 6.8, [[0, D], [0.2, 3.52], [0.5, 2.92], [0.76, 2.14], [0.93, 1.54], [1, 1.3]], [[0, 1], [0.6, 0.95], [0.9, 0.82], [1, 0.7]], { glass: [0.17, 0.52, 0.86], lamp: [0.72, 0.36], own: ['#f5edd8', '#e8a820', '#6b4423'], deco: 'zweiton', dach: '#cfc7b3', belt: 'rgba(52,34,20,.9)', win: [1.1, 0.76, 1.32], tip: 0.13, mid: 1.05 }),
  stadt: fast('Stadtsprinter', 5.4, [[0, D], [0.24, 3.56], [0.52, 3.1], [0.78, 2.38], [0.93, 1.78], [1, 1.45]], [[0, 1], [0.6, 0.96], [0.9, 0.84], [1, 0.7]], { glass: [0.2, 0.6, 0.96], lamp: [0.72, 0.34], own: ['#d9dcde', '#aeb4b9', '#e2602a'], deco: 'tueren', dach: '#a9afb4', belt: 'rgba(20,24,32,.92)', win: [1.5, 0.82, 1.72], tuer: '#e2602a', tip: 0.15, mid: 1.2, vmax: 72 }),
  smaragd: fast('Smaragd', 4.6, [[0, D], [0.3, 3.58], [0.58, 3.22], [0.82, 2.6], [0.95, 2.0], [1, 1.7]], [[0, 1], [0.6, 0.97], [0.9, 0.86], [1, 0.74]], { glass: [0.24, 0.74, 1.05], lamp: [0.8, 0.14], own: ['#079468', '#079468', '#079468'], deco: 'uni', dach: '#079468', rock: '#067351', belt: null, win: [0.72, 0.72, 1.02], tip: 0.17, mid: 1.35, vmax: 72 }),
  panorama: fast('Panorama', 8.8, [[0, 4.45], [0.16, 4.32], [0.38, 3.72], [0.64, 2.72], [0.86, 1.86], [1, 1.45]], [[0, 1], [0.55, 0.97], [0.88, 0.86], [1, 0.74]], { roof: 4.45, deck: 2, glass: [0.12, 0.38, 0.8], lamp: [0.68, 0.3], own: ['#efe6d3', '#9c4632', '#3a2a26'], deco: 'etage', dach: '#c9bfad', belt: 'rgba(40,26,22,.9)', tip: 0.12, mid: 1.15, vmax: 72 }),
  berg: { name: 'Zahnradbahn', line: 'berg', cars: 2, len: 15, nose: 1.5, half: 1.36, n: 7, vmax: 13, show: 2.2, acc: 2.4, horn: [622, 784], roof: D, tip: 0.1, mid: 2, bogie: 4.6, top: t => lerp(3.6, 3.15, t * t), w: t => 1 - 0.1 * t * t, glass: [0.05, 1.03, 1.5], lamp: [0, 0], own: ['#d8322c', '#fbf4e6', '#1d5c3f'], deco: 'berg' },
};
for (const k of Object.values(TYPES)) {
  const z0 = k.len / 2 - k.nose; k.mids = k.line === 'berg' ? [-4.6, 3.4] : [-9.6, 9.6]; k.ends = k.line === 'berg' ? [-4.6, 3.4] : [-9.6, Math.min(3.6, z0 - 1.9)]; k.berg = k.line === 'berg';
}
export const FAST = Object.keys(TYPES).filter(k => k !== 'berg');
export const colors = id => TYPES[id].own;

const topAt = (k, z) => { const z0 = k.len / 2 - k.nose, t = clamp((z - z0) / k.nose); return z <= z0 ? k.roof : k.top(t); };
// Punkt auf der Aussenhaut: t = Lage an der Nase, f = Winkel am Umfang
function skin(k, t, f, on) {
  let top = on ? k.top(t) : k.roof, bot = BOT, w = on ? k.half * k.w(t) : k.half, low = on && k.beak ? Math.min(k.beak(t), top) : top;
  if (on && k.dome) { const q = smooth(0.3, 0.7, t); low = lerp(low, top, q); }
  const n = on ? lerp(k.n, k.berg ? 5 : 2.6, smooth(0, 0.8, t)) : k.n;
  if (on && !k.berg && t > 1 - k.tip) { const q = Math.sqrt(Math.max(0, 1 - ((t - 1 + k.tip) / k.tip) ** 2)); top = lerp(k.mid, top, q); low = lerp(k.mid, low, q); bot = lerp(k.mid, bot, q); w *= q; }
  const yc = (low + bot) / 2, hh = (low - bot) / 2, c = Math.cos(f), s = Math.sin(f), x = w * Math.sign(c) * Math.pow(Math.abs(c), 2 / n); let y = yc + hh * Math.sign(s) * Math.pow(Math.abs(s), 2 / n);
  if (on && k.dome && top > low && s > 0) { const u = Math.min(1, Math.abs(x) / (w * Math.min(1, k.dome(t) * 1.12) + 0.02)); y += (top - low) * Math.pow(1 - Math.pow(u, 2.6), 1.35) * smooth(0, 0.12, s); } // Kanzel sitzt stetig auf dem Koerper
  return [x, y];
}
function shell(k, nose) {
  const z0 = k.len / 2 - k.nose, zs = [-k.len / 2, nose ? z0 : k.len / 2]; if (nose) for (let i = 1; i <= 46; i++) zs.push(z0 + k.nose * (1 - Math.pow(1 - i / 46, 1.45)));
  const J = 56, pos = [], uv = [], idx = [], YM = k.roof + 0.15;
  zs.forEach((z, i) => {
    const t = clamp((z - z0) / k.nose), on = nose && i > 0, u = on ? lerp(1.25, Math.PI / 2, smooth(0, 0.35, t)) : 1.25;
    for (let j = 0; j <= J; j++) { const [x, y] = skin(k, t, lerp(Math.PI + u, -u, j / J), on); pos.push(x, y, z); uv.push((z + k.len / 2) / k.len, y / YM); if (i < zs.length - 1 && j < J) { const a = i * (J + 1) + j, b = a + J + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); } }
  });
  if (nose && k.berg) { const last = (zs.length - 1) * (J + 1), mid = pos.length / 3; pos.push(0, (3.15 + BOT) / 2, k.len / 2); uv.push(1, (3.15 + BOT) / 2 / YM); for (let j = 0; j < J; j++) idx.push(last + j, mid, last + j + 1); idx.push(last + J, mid, last); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

// Lack als Seitenansicht. art: 0 Farbe, 1 Nachtlicht, 2 Glanz (gruen = Rauheit)
function paint(k, nose, col, art) {
  const W = art ? 1024 : 2048, H = art ? 128 : 256, YM = k.roof + 0.15, [ca, cb, cc] = col, q = rng(nose ? 5 : 9);
  return texture(W, H, g => {
    const X = z => (z + k.len / 2) / k.len * W, Y = y => H - y / YM * H, sx = W / k.len, sy = H / YM, z0 = k.len / 2 - k.nose, zt = z => clamp((z - z0) / k.nose), berg = k.berg, h = k.len / 2;
    const rr = (z, y, w, hh, r) => { g.beginPath(); g.roundRect(X(z - w / 2), Y(y + hh / 2), w * sx, hh * sy, r * sy); g.fill(); };
    const line = (f, a = -h, b = h) => { g.beginPath(); g.moveTo(X(a), Y(0)); for (let z = a; z <= b + 0.01; z += 0.1) g.lineTo(X(z), Y(f(z))); g.lineTo(X(b), Y(0)); g.closePath(); g.fill(); };
    const ell = (z, y, a, b, r = 0) => { g.beginPath(); g.ellipse(X(z), Y(y), a * sx, b * sy, r, 0, 6.29); g.fill(); };
    const band = (f, t) => { g.beginPath(); for (let z = -h; z <= h + 0.01; z += 0.1) g.lineTo(X(z), Y(f(z) + t)); for (let z = h; z >= -h - 0.01; z -= 0.1) g.lineTo(X(z), Y(f(z))); g.closePath(); g.fill(); };
    const fill = c => { g.fillStyle = c; g.fillRect(0, 0, W, H); }, nz = z => nose ? smooth(0, 0.85, zt(z)) : 0;
    if (art === 1) fill('#000'); else if (art === 2) fill('#005500'); else {
      fill(ca); const base = z => lerp(1.55, k.mid + 0.06, nz(z));
      const std = (f = base, t = 0.16) => { g.fillStyle = cb; line(f); g.fillStyle = cc; band(f, t); };
      ({
        // jede Baureihe: Grundfarbe ca, zweite Farbe cb, Zierfarbe cc
        polar: () => { const bar = (a, w, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(X(a), Y(0)); g.lineTo(X(a + w), Y(0)); g.lineTo(X(a + w + 1.7), Y(YM)); g.lineTo(X(a + 1.7), Y(YM)); g.fill(); }; for (const o of nose ? [-h - 0.6] : [-h - 0.6, h - 3.4]) { bar(o, 1.5, cb); bar(o + 1.9, 0.7, '#3f98a0'); bar(o + 3, 0.26, cc); } g.fillStyle = cc; band(z => lerp(1.12, k.mid + 0.1, nz(z)), 0.045); },
        gurt: () => { g.fillStyle = cb; line(z => lerp(0.98, k.mid - 0.05, nz(z))); g.fillStyle = k.ton; const lo = z => nose ? lerp(1.72, 2.1, smooth(0, 0.16, zt(z))) : 1.72, hi = z => nose ? lerp(2.72, 2.72, zt(z)) : 2.72; g.beginPath(); for (let z = -h; z <= (nose ? z0 + k.nose * 0.2 : h) + 0.01; z += 0.1) g.lineTo(X(z), Y(hi(z))); for (let z = nose ? z0 + k.nose * 0.2 : h; z >= -h - 0.01; z -= 0.1) g.lineTo(X(z), Y(lo(z))); g.fill(); g.fillStyle = cc; band(z => nose && zt(z) > 0.2 ? lerp(1.5, k.mid + 0.16, smooth(0.2, 1, zt(z))) : 1.5, 0.07); if (nose) { g.fillStyle = k.ton; line(z => zt(z) > 0.9 ? k.mid + 0.1 : 0); } },
        aufstrich: () => { const f = z => lerp(1.2, k.mid - 0.02, nz(z)); g.fillStyle = cb; line(f); g.fillStyle = cc; band(f, 0.06); if (nose) band(z => zt(z) > 0 ? lerp(1.42, 1.62, smooth(0, 0.6, zt(z))) - 0.5 * smooth(0.6, 1, zt(z)) : 1.42, 0.035); else band(() => 1.42, 0.035); },
        keil: () => { const f = z => nose ? lerp(1.62, k.mid - 0.1, smooth(-2, h, z)) : 1.62; g.fillStyle = cb; line(f); g.fillStyle = cc; band(z => f(z) + 0.05, 0.05); g.fillStyle = '#e9b3ba'; band(z => f(z) - 0.34 * (nose ? 1 - nz(z) : 1), 0.1 * 1); if (nose) { g.fillStyle = cc; line(z => zt(z) > 0.955 ? 3 : 0); } },
        schraeg: () => { const f = z => lerp(1.34, k.mid + 0.02, nz(z)); g.fillStyle = cb; line(f); g.fillStyle = cc; band(f, 0.09); const bar = (a, w, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(X(a), Y(0)); g.lineTo(X(a + w), Y(0)); g.lineTo(X(a + w - 2), Y(YM)); g.lineTo(X(a - 2), Y(YM)); g.fill(); }; const a = nose ? z0 + 1.2 : h - 0.4; bar(a, 0.42, cb); bar(a + 0.74, 0.24, cb); bar(a + 1.28, 0.12, cb); },
        regenbogen: () => { g.fillStyle = cb; line(z => lerp(0.92, k.mid - 0.08, nz(z))); ['#e2473c', '#f08a2c', '#f2c230', '#3fa65a', '#2f7fc2', '#6a4aa8'].forEach((c, i) => { g.fillStyle = c; band(z => lerp(1.56, k.mid + 0.3, nz(z)) - i * lerp(0.1, 0.075, nz(z)) + (nose ? 0 : 0.0), 0.075); }); },
        verlauf: () => { g.fillStyle = cb; line(z => lerp(0.98, k.mid - 0.06, nz(z))); const gr = g.createLinearGradient(0, 0, W, 0); (nose ? [[0, '#f0a452'], [0.5, '#ee6a52'], [1, '#c23b56']] : [[0, '#f0a452'], [0.5, '#ee7f52'], [1, '#f0a452']]).forEach(([a, c]) => gr.addColorStop(a, c)); g.fillStyle = gr; band(z => lerp(1.2, k.mid + 0.12, nz(z)), 0.34); if (nose) line(z => zt(z) > 0.93 ? 3 : 0); },
        zweiton: () => { const f = z => lerp(1.66, k.mid + 0.2, nz(z)); g.fillStyle = cb; line(f); g.fillStyle = cc; band(f, 0.07); band(z => f(z) - 0.16, 0.03); },
        tueren: () => { g.fillStyle = cb; line(z => lerp(0.96, k.mid - 0.1, nz(z))); if (nose) { g.fillStyle = cc; line(z => zt(z) > 0.5 ? 4 : 0); g.fillStyle = '#23272f'; line(z => zt(z) > 0.9 ? k.mid + 0.1 : 0); } else { g.fillStyle = cc; g.fillRect(0, 0, 0.5 * sx, H); g.fillRect(X(h - 0.5), 0, 0.5 * sx, H); } },
        uni: () => {}, // eine Farbe rundum
        etage: () => { const f = z => lerp(2.36, k.mid + 0.35, nz(z)); g.fillStyle = cb; line(f); g.fillStyle = cc; band(f, 0.08); band(z => f(z) + 0.14, 0.03); },
        berg: () => { g.fillStyle = cb; line(() => 1.5); g.fillStyle = cc; band(() => 1.5, 0.12); g.fillStyle = '#e9ecef'; g.fillRect(0, 0, W, Y(3.4)); },
      })[k.deco]();
      if (k.dach) { g.fillStyle = k.dach; g.fillRect(0, 0, nose ? X(z0) : W, Y(k.roof - 0.32)); }
      // Schuerze, Dach, Blechstoesse, leichter Schmutz unten
      g.fillStyle = k.rock || '#39414f'; line(z => nose && !berg ? lerp(0.6, 0.42, smooth(0, 0.6, zt(z))) : 0.6);
      g.fillStyle = 'rgba(20,28,45,.16)'; g.fillRect(0, Y(k.roof - 0.16), W, 2); for (let z = -h + 3.1; z < (nose ? z0 : h); z += 3.1) g.fillRect(X(z), Y(k.roof - 0.2), 1.5, (k.roof - 0.85) * sy);
      const gr = g.createLinearGradient(0, Y(1), 0, Y(0.4)); gr.addColorStop(0, 'rgba(40,34,28,0)'); gr.addColorStop(1, 'rgba(40,34,28,.3)'); g.fillStyle = gr; g.fillRect(0, Y(1), W, 0.6 * sy);
      g.strokeStyle = 'rgba(16,22,36,.4)'; g.lineWidth = 2; g.strokeRect(X(-h + 0.06), Y(k.roof), k.len * sx, 4 * sy);
    }
    // Fenster mit Sitzen und Koepfen dahinter
    const end = nose ? z0 - 0.55 : h - 1.1, doors = nose ? k.ends : k.mids, dw = berg ? 1.25 : 1.12;
    const row = (wy, ww, wh, gap) => {
      if (art === 0 && k.belt !== null) { g.fillStyle = k.belt || 'rgba(14,20,34,.88)'; let s = null; for (let z = -h + 1.1; z <= end + 0.01; z += 0.05) { const free = !doors.some(d => Math.abs(d - z) < dw) && z < end; if (free && s === null) s = z; if ((!free || z + 0.05 > end) && s !== null) { if (z - s > 1) { g.beginPath(); g.roundRect(X(s), Y(wy + wh / 2 + 0.09), (z - s) * sx, (wh + 0.18) * sy, 0.16 * sy); g.fill(); } s = null; } } }
      // Fenster gleichmaessig auf jedes freie Stueck zwischen den Tueren verteilen
      const spots = []; { const cuts = [-h + 1.1, ...[...doors].sort((a, b) => a - b).flatMap(d => [d - dw, d + dw]), end]; for (let i = 0; i < cuts.length; i += 2) { const len = cuts[i + 1] - cuts[i] - 0.2, n = Math.floor((len + gap - ww) / gap); if (len > 1) for (let j = 0; j < n; j++) spots.push(cuts[i] + 0.1 + (len - (n - 1) * gap) / 2 + j * gap); } }
      for (const z of spots) { const v = q();
        if (art === 2) { g.fillStyle = '#000c00'; rr(z, wy, ww, wh, 0.12); continue; }
        if (art === 1) { g.fillStyle = v > 0.12 ? '#c79a58' : '#3a2f1c'; rr(z, wy, ww, wh, 0.12); g.fillStyle = '#4a3a28'; rr(z - ww * 0.22, wy - wh * 0.3, ww * 0.34, wh * 0.4, 0.06); if (v > 0.45) { g.fillStyle = '#2a2018'; ell(z + ww * 0.12, wy - wh * 0.04 + (v - 0.7) * 0.1, 0.1, 0.12); ell(z + ww * 0.12, wy - wh * 0.42, 0.2, 0.2); } if (v > 0.8) ell(z - ww * 0.2, wy - wh * 0.16, 0.08, 0.1); continue; }
        if (k.belt === null) { g.fillStyle = 'rgba(16,20,28,.9)'; rr(z, wy, ww + 0.1, wh + 0.1, 0.16); } const gl = g.createLinearGradient(0, Y(wy + wh / 2), 0, Y(wy - wh / 2)); gl.addColorStop(0, '#24394f'); gl.addColorStop(0.3, '#5684a8'); gl.addColorStop(0.62, '#2c4866'); gl.addColorStop(1, '#17263a'); g.fillStyle = gl; rr(z, wy, ww, wh, 0.12);
        g.save(); g.beginPath(); g.roundRect(X(z - ww / 2), Y(wy + wh / 2), ww * sx, wh * sy, 0.12 * sy); g.clip();
        g.fillStyle = '#33557a'; rr(z - ww * 0.22, wy - wh * 0.34, ww * 0.34, wh * 0.5, 0.06); if (v > 0.5) { g.fillStyle = ['#c98f6a', '#e0b08a', '#9a6a48'][Math.floor(v * 30) % 3]; ell(z + ww * 0.12, wy - wh * 0.04 + (v - 0.7) * 0.1, 0.105, 0.125); if (v > 0.8) ell(z - ww * 0.2, wy - wh * 0.16, 0.08, 0.1); g.fillStyle = ['#d8473a', '#e8b63a', '#4f9a68', '#d7dde4'][Math.floor(v * 40) % 4]; ell(z + ww * 0.12, wy - wh * 0.5, 0.2, 0.2); }
        g.globalAlpha = 0.25; g.fillStyle = '#e8f5ff'; g.beginPath(); g.moveTo(X(z - ww * 0.1), Y(wy + wh)); g.lineTo(X(z + ww * 0.25), Y(wy + wh)); g.lineTo(X(z - ww * 0.15), Y(wy - wh)); g.lineTo(X(z - ww * 0.5), Y(wy - wh)); g.fill(); g.restore();
      }
    };
    if (berg) row(2.42, 1.35, 1.25, 1.5); else if (k.deck === 2) { row(3.3, 0.95, 0.68, 1.16); row(1.62, 0.95, 0.66, 1.16); } else row(2.2, ...k.win);
    for (const d of doors) {
      if (art === 0) { if (k.tuer) { g.fillStyle = k.tuer; rr(d, 2.08, 1.04, 2, 0.1); } g.strokeStyle = 'rgba(12,18,32,.7)'; g.lineWidth = 3; g.beginPath(); g.roundRect(X(d - 0.52), Y(3.08), 1.04 * sx, 2 * sy, 0.1 * sy); g.stroke(); g.fillStyle = '#dfe5ea'; rr(d + 0.36, 1.95, 0.05, 0.32, 0.02); g.fillStyle = '#ffd23f'; rr(d, 1.1, 1, 0.05, 0.01); }
      g.fillStyle = art === 1 ? '#ffdf9c' : art === 2 ? '#000c00' : '#22374f'; rr(d - 0.06, 2.45, 0.5, 0.75, 0.12); if (!art) { g.fillStyle = 'rgba(190,225,250,.35)'; rr(d - 0.14, 2.56, 0.18, 0.42, 0.06); }
    }
    if (nose) {
      const [a, b, dep] = k.glass, lo = i => { const t = lerp(a, b, i / 40); return [X(z0 + t * k.nose), k.top(t) - dep * Math.pow(Math.sin(Math.PI * lerp(0.06, berg ? 0.6 : 0.94, i / 40)), 0.55)]; };
      const path = (d = 0) => { g.beginPath(); g.moveTo(X(z0 + a * k.nose) - d * sx, 0); for (let i = 0; i <= 40; i++) { const [x, y] = lo(i); g.lineTo(x + (i < 20 ? -1 : 1) * d * sx * (Math.abs(i - 20) / 20), Y(y - d)); } g.lineTo(X(z0 + b * k.nose) + d * sx, 0); g.closePath(); g.fill(); };
      if (art === 0) { g.fillStyle = 'rgba(10,14,24,.9)'; path(0.07); const gl = g.createLinearGradient(0, 0, 0, Y(1.8)); gl.addColorStop(0, '#0d1626'); gl.addColorStop(1, '#2b4560'); g.fillStyle = gl; path(); g.strokeStyle = 'rgba(8,12,20,.9)'; g.lineWidth = 5; }
      else { g.fillStyle = art === 1 ? '#171206' : '#000a00'; path(); }
      if (art === 0 && !berg) { g.fillStyle = '#22374f'; rr(z0 - 0.1 + 0.02 * k.nose, 2.35, 0.55, 0.52, 0.1); g.strokeStyle = 'rgba(16,22,36,.28)'; g.lineWidth = 2; g.beginPath(); for (let t = 0.62; t <= 1; t += 0.02) g.lineTo(X(z0 + t * k.nose), Y(lerp(k.mid + 0.12, k.mid, smooth(0.6, 1, t)))); g.stroke(); }
    }
  }, { srgb: art !== 2 });
}

const underShade = new T.MeshBasicMaterial({ transparent: true, depthWrite: false, map: texture(32, 128, g => { const im = g.createImageData(32, 128); for (let y = 0; y < 128; y++) for (let x = 0; x < 32; x++) { const u = Math.min(1, (1 - Math.abs(x / 15.5 - 1)) * 2.2), v = Math.min(1, Math.min(y, 127 - y) / 10); im.data.set([6, 8, 14, 190 * u * v], (y * 32 + x) * 4); } g.putImageData(im, 0, 0); }) });
const dark = snowy(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.35 }), 0);
const lampMat = new T.MeshStandardMaterial({ color: '#ffffff', emissive: '#fff0c4', emissiveIntensity: 2.2, roughness: 0.1 }), housing = new T.MeshPhysicalMaterial({ color: '#10141c', roughness: 0.15, clearcoat: 1 });
const tailMat = new T.MeshStandardMaterial({ color: '#ff3b30', emissive: '#ff2015', emissiveIntensity: 2 });
const roomMat = new T.MeshBasicMaterial({ color: '#ffdc9a' });

function under(k, nose) {
  const parts = [], L = k.len, W = k.half * 1.72, z0 = L / 2 - k.nose, wheel = new T.CylinderGeometry(0.45, 0.45, 0.13, 20), hub = new T.CylinderGeometry(0.16, 0.16, 0.17, 10), spring = new T.CylinderGeometry(0.11, 0.11, 0.34, 8);
  const front = nose ? z0 + k.nose * (k.berg ? 0.8 : 0.3) : L / 2 - 0.2; parts.push([box(W, 0.34, front + L / 2 - 0.2), '#262c38', 0, 0.62, (front - L / 2) / 2]);
  for (const b of [-k.bogie, k.bogie * (nose && !k.berg ? 0.72 : 1)]) {
    parts.push([box(1.9, 0.26, 2.6), '#343c4a', 0, 0.6, b]); for (const x of [-1, 1]) { parts.push([box(0.14, 0.34, 3.3), '#2e3543', x * 1.0, 0.56, b], [box(0.18, 0.3, 0.5), '#222835', x * 1.02, 0.46, b - 1.15], [box(0.18, 0.3, 0.5), '#222835', x * 1.02, 0.46, b + 1.15], [spring, '#c7a53a', x * 1.04, 0.75, b - 0.32], [spring, '#c7a53a', x * 1.04, 0.75, b + 0.32]); for (const dz of [-1.15, 1.15]) parts.push([wheel, '#6d7684', x * 0.75, 0.45, b + dz, 0, 0, Math.PI / 2], [hub, '#59636f', x * 0.8, 0.45, b + dz, 0, 0, Math.PI / 2]); }
    if (k.berg) parts.push([new T.CylinderGeometry(0.4, 0.4, 0.18, 14), '#d9a441', 0, 0.36, b, 0, 0, Math.PI / 2]);
  }
  for (let z = -L / 2 + 5.8; z < Math.min(front, L / 2 - 5) - 1; z += 2.3) if (Math.abs(z) < k.bogie - 2) parts.push([box(W * 0.94, 0.36, 1.7), z % 2 > 0 ? '#3a4252' : '#454e5e', 0, 0.44, z]);
  // Faltenbalg
  for (let i = 0; i < 4; i++) parts.push([box(k.half * (i % 2 ? 1.72 : 1.6), k.roof - 1.05, 0.13), i % 2 ? '#2b313d' : '#1c212b', 0, (k.roof - 1.05) / 2 + 0.9, (nose ? -1 : 1) * (L / 2 + 0.05 + i * 0.13)]);
  // Dach: Klimageraete, Gitter, Kabelkanal
  const R = k.roof, y = R + 0.02; for (const z of k.berg ? [-3.5, 2] : nose ? [-7.5] : [-6.5, 6.5]) { parts.push([box(k.half * 1.05, 0.2, 2.9), '#bcc4ce', 0, y, z], [box(k.half * 0.86, 0.04, 2.6), '#6f7986', 0, y + 0.11, z]); for (let i = -2; i <= 2; i++) parts.push([box(k.half * 0.8, 0.03, 0.12), '#49525f', 0, y + 0.14, z + i * 0.45]); }
  if (!k.berg) parts.push([box(0.16, 0.08, (nose ? z0 : L / 2) + L / 2 - 0.6), '#8d97a4', 0.55, y - 0.02, ((nose ? z0 : L / 2) - L / 2) / 2]);
  const m = new T.Mesh(merge(parts), dark); return m;
}
function pantograph(k) {
  const R = k.roof - 3.65, bar = (len, y, z, rx, x = 0) => [box(0.055, 0.055, len), '#5a6475', x, y + R * 0.4, z, rx], ins = new T.CylinderGeometry(0.09, 0.12, 0.3, 10), p = [];
  for (const x of [-0.45, 0.45]) for (const z of [-0.9, 0.3]) p.push([ins, '#b5502f', x, 3.86 + R, z]);
  p.push([box(1.2, 0.07, 1.6), '#4b5567', 0, 4.03 + R, -0.3]); if (R > 0.3) p.push([box(1.7, 0.1, 0.3), '#2b3242', 0, 5.42, 0.1], [box(0.06, 5.42 - 4.05 - R, 0.06), '#5a6475', 0, (5.42 + 4.05 + R) / 2, 0.1]);
  else p.push(bar(1.7, 4.36, -0.55, 0.42), bar(1.7, 5.04, -0.55, -0.44), bar(1.7, 5.04, -0.55, -0.44, 0.16), [box(1.75, 0.06, 0.1), '#2b3242', 0, 5.42, 0.18], [box(1.75, 0.06, 0.1), '#2b3242', 0, 5.42, 0.42], [box(0.06, 0.05, 0.4), '#ff9a3c', -0.86, 5.4, 0.3], [box(0.06, 0.05, 0.4), '#ff9a3c', 0.86, 5.4, 0.3]);
  if (!k.berg) for (const x of [-1, 1]) p.push([box(0.08, 0.72, 4.4), '#d9dfe6', x * 1.32, 4 + R, -0.4], [box(0.09, 0.08, 4.4), '#8d97a4', x * 1.32, 4.34 + R, -0.4]);
  return new T.Mesh(merge(p), dark);
}

// lite: Zug fuer den Gegenverkehr, ohne bewegliche Tueren
export function buildTrain(id, col, { lite = false } = {}) {
  const k = TYPES[id], root = new T.Group(), shells = [shell(k, false), shell(k, true)], unders = [under(k, false), under(k, true)];
  const mats = [false, true].map(n => snowy(new T.MeshPhysicalMaterial({ map: paint(k, n, col, 0), emissiveMap: paint(k, n, col, 1), roughnessMap: paint(k, n, col, 2), emissive: '#ffffff', emissiveIntensity: 0, roughness: 1, metalness: 0.06, clearcoat: lite ? 0 : 0.85, clearcoatRoughness: 0.06 }), 0));
  const cars = [], doors = [], z0 = k.len / 2 - k.nose;
  for (let i = 0; i < k.cars; i++) {
    const nose = i === 0 || i === k.cars - 1, last = i === k.cars - 1, car = new T.Group(), inner = new T.Group(); if (last) inner.rotation.y = Math.PI; car.add(inner);
    const m = mats[nose ? 1 : 0], body = new T.Mesh(shells[nose ? 1 : 0], m); inner.add(body, unders[nose ? 1 : 0].clone());
    if (k.berg ? i === 0 : i === 1 || i === 4) { const p = pantograph(k); p.position.z = k.berg ? -4 : 0; inner.add(p); }
    if (nose && k.berg) for (const [x, y] of [[-0.85, 1.05], [0.85, 1.05], [0, 3.22]]) { const r = new T.Mesh(new T.CylinderGeometry(0.21, 0.21, 0.08, 20), housing), l = new T.Mesh(new T.CylinderGeometry(0.15, 0.15, 0.12, 18), last ? tailMat : lampMat), z = k.len / 2 + (y > 2 ? 0 : 0.03); r.rotation.x = l.rotation.x = Math.PI / 2; r.position.set(x, y, z - 0.01); l.position.set(x, y, z); inner.add(r, l); }
    if (nose && !k.berg) for (const s of [-1, 1]) { // Scheinwerfer sitzen auf der Aussenhaut
      const [t, hgt] = k.lamp, f = hgt * Math.PI / 2, at = (tt, ff = f) => { const [x, y] = skin(k, tt, ff, true); return new T.Vector3(x * s, y, z0 + tt * k.nose); }, dt = 0.45 / k.nose, g = new T.Group();
      // in die Haut eingelassen: Achsen aus Laengs- und Umfangsrichtung der Oberflaeche
      const az = at(t + dt).sub(at(t - dt)).normalize(), ax = at(t, f + 0.05).sub(at(t, f - 0.05)).normalize(), ay = new T.Vector3().crossVectors(az, ax).normalize(); if (ay.y < 0) ay.negate(); ax.crossVectors(ay, az).normalize();
      const h = new T.Mesh(new T.SphereGeometry(1, 22, 14), housing), l = new T.Mesh(new T.SphereGeometry(1, 18, 12), last ? tailMat : lampMat); const bg = k.big || 1; h.scale.set(0.17 * bg, 0.05 * bg * bg, 0.5 / Math.sqrt(bg)); l.scale.set(0.095 * bg, 0.05 * bg * bg, 0.27 / Math.sqrt(bg)); l.position.set(0, 0.012 * bg * bg, 0.1 / bg); g.add(h, l); g.setRotationFromMatrix(new T.Matrix4().makeBasis(ax, ay, az)); g.position.copy(at(t)).addScaledVector(ay, -0.012); inner.add(g);
    }
    if (!lite) for (const z of nose ? k.ends : k.mids) for (const side of [-1, 1]) {
      const room = new T.Mesh(new T.PlaneGeometry(1, 1.96), roomMat), leaf = new T.Mesh(new T.PlaneGeometry(1.04, 2), m), uv = leaf.geometry.attributes.uv, x = k.half + 0.015;
      for (let v = 0; v < uv.count; v++) uv.setXY(v, (z + (uv.getX(v) - 0.5) * (side > 0 ? -1 : 1) * 1.04 + k.len / 2) / k.len, (1.08 + uv.getY(v) * 2) / (k.roof + 0.15));
      room.position.set(side * x, 2.08, z); leaf.position.set(side * (x + 0.02), 2.08, z); room.rotation.y = leaf.rotation.y = side * Math.PI / 2; room.visible = false; inner.add(room, leaf);
      if (last ? side < 0 : side > 0) doors.push({ leaf, room, z, car, dir: z > 0 ? -1 : 1, local: new T.Vector3(side * x, 1.2, z), inner }); // aussen = Bahnsteigseite
    }
    { const m = new T.Mesh(new T.PlaneGeometry(k.half * 2.1, k.len + 0.4).rotateX(-Math.PI / 2), underShade); m.position.y = k.berg ? -0.17 : -0.29; m.renderOrder = 1; m.userData.flat = true; inner.add(m); }
    car.traverse(o => { if (o.isMesh && !o.userData.flat) { o.castShadow = true; o.receiveShadow = true; } }); root.add(car); cars.push(car);
  }
  const P = new T.Vector3(), Q = new T.Vector3(), gap = 0.55, length = k.cars * k.len + (k.cars - 1) * gap;
  return {
    id, k, root, cars, doors, mats, length,
    place(line, s, dir = 1, off = 0) { cars.forEach((car, i) => { const c = i * (k.len + gap) + k.len / 2; line.at(s - dir * (c - k.bogie), off, 0, P); line.at(s - dir * (c + k.bogie), off, 0, Q); car.position.copy(P).add(Q).multiplyScalar(0.5); car.lookAt(P); }); },
    setDoors(o) { for (const d of doors) { d.room.visible = o > 0.01; d.leaf.position.z = d.z + d.dir * o * 1.02; } },
    setGlow(n) { for (const m of mats) m.emissiveIntensity = n; },
    lampPos(i, out) { const f = k.lamp[1] * Math.PI / 2, [x, y] = k.berg ? [0.85, 1.05] : skin(k, k.lamp[0] + 0.05, f, true); return cars[0].localToWorld(out.set((i ? 1 : -1) * x, y + 0.04, k.berg ? k.len / 2 + 0.2 : z0 + (k.lamp[0] + 0.06) * k.nose)); },
    dispose() { shells.forEach(g => g.dispose()); mats.forEach(m => { m.map.dispose(); m.emissiveMap.dispose(); m.roughnessMap.dispose(); m.dispose(); }); root.removeFromParent(); },
  };
}

// Bild vom Zug fuer die Auswahlkarten: kurz auf die Leinwand zeichnen und abkopieren
export function portrait(renderer, id, col, env) {
  const k = TYPES[id], berg = k.berg, s = new T.Scene(), cam = new T.PerspectiveCamera(berg ? 15 : 17, 2, 0.1, 300), z = k.len / 2, col1 = [paint(k, true, col, 0), paint(k, false, col, 0)];
  s.environment = env; s.environmentIntensity = 0.7; s.add(new T.HemisphereLight('#ffffff', '#9fb4d0', 1)); const l = new T.DirectionalLight('#fff', 2.6); l.position.set(12, 18, 16); s.add(l);
  [true, false].forEach((n, i) => { const c = new T.Group(); c.position.z = -i * (k.len + 0.55); c.add(new T.Mesh(shell(k, n), new T.MeshPhysicalMaterial({ map: col1[i], roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.08 })), under(k, n)); s.add(c); });
  if (!berg) for (const q of [-1, 1]) { const f = k.lamp[1] * Math.PI / 2, [x, y] = skin(k, k.lamp[0], f, true), o = new T.Mesh(new T.SphereGeometry(1, 12, 8), lampMat); o.scale.set(0.1, 0.09, 0.42); o.position.set(x * q, y, z - k.nose + k.lamp[0] * k.nose); s.add(o); }
  cam.position.set(berg ? 17 : 19, berg ? 5 : 6, z + (berg ? 19 : 21)); cam.lookAt(0, berg ? 2 : 1.9, z - (berg ? 6.6 : 9.4));
  renderer.setPixelRatio(1); renderer.setSize(560, 280, false); renderer.setRenderTarget(null); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(s, cam);
  const c = canvas(560, 280, g => g.drawImage(renderer.domElement, 0, 0)); col1.forEach(t => t.dispose()); return c;
}
