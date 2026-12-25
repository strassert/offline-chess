// Zuege: zwoelf Shinkansen-Baureihen und eine Zahnradbahn
import * as T from './three.js';
import { lerp, clamp, smooth, merge, box, texture, canvas, snowy, rng, mood } from './util.js';
import { skyU } from './sky.js';

export const DRAHT = { main: 5.62, berg: 5.46 }; // Unterkante des Fahrdrahts ueber der Schiene
const BOT = 0.38, TOUCH = navigator.maxTouchPoints > 0;
// weiche Kurve durch Stuetzpunkte, ohne Ueberschwingen
const curve = p => {
  const m = p.map((_, i) => { if (!i || i === p.length - 1) { const [a, b] = i ? [p[i - 1], p[i]] : [p[0], p[1]]; return (b[1] - a[1]) / (b[0] - a[0]); } const l = (p[i][1] - p[i - 1][1]) / (p[i][0] - p[i - 1][0]), r = (p[i + 1][1] - p[i][1]) / (p[i + 1][0] - p[i][0]); return l * r <= 0 ? 0 : 2 * l * r / (l + r); });
  return t => { t = clamp(t); let i = 0; while (i < p.length - 2 && t > p[i + 1][0]) i++; const h = p[i + 1][0] - p[i][0], s = (t - p[i][0]) / h, s2 = s * s, s3 = s2 * s; return (2 * s3 - 3 * s2 + 1) * p[i][1] + (s3 - 2 * s2 + s) * h * m[i] + (3 * s2 - 2 * s3) * p[i + 1][1] + (s3 - s2) * h * m[i + 1]; };
};
const D = 3.65;
const fast = (name, nose, top, w, o) => ({ name, line: 'main', cars: 6, len: 25, nose, half: 1.68, n: 4.2, vmax: 83, show: 3.6, acc: 5, horn: [370, 466, 554], roof: D, tip: 0.1, mid: 0.82, bogie: 8.6, ...o, top: curve(top), w: curve(w), beak: o.beak && curve(o.beak), dome: o.dome && curve(o.dome) });

// glass = [Beginn, Ende, Tiefe], lamp = [Lage an der Nase, Hoehe am Umfang 0 Seite .. 1 oben]
export const TYPES = {
  // Die Form jeder Nase ist vom Fuehrerstand bis zur Kupplungsklappe in gleichen Abstaenden abgetastet
  ...(() => {
    const series = {}, white = '#fafafa', blue = '#103b94';
    const train = (id, name, kind, nose, heights, widths, own, glass, lamp, { shoulder, ...rest } = {}) => {
      const points = a => a.map((y, j) => [j / (a.length - 1), y]);
      series[id] = fast(name, nose, points(heights), points(widths), { kind, glass, lamp, own, belt: null, win: [0.58, 0.65, 1.04], rock: '#606875', ...(shoulder ? { beak: points(shoulder), dome: points([1, 0.76, 0.58, 0.45, 0.36, 0.25]) } : {}), ...rest });
    };
    train('nordlicht', 'E5 Hayabusa', 'e5', 15, [D, 3.54, 2.38, 1.77, 1.57, 1.42, 1.29], [1, 0.99, 0.94, 0.87, 0.79, 0.69, 0.50], ['#008a80', '#ecedef', '#ea1466'], [0.145, 0.346, 0.64], [0.106, 0.84], {shoulder:[D, 2.76, 1.97, 1.7, 1.55, 1.4, 1.29], tip:0.085, mid:0.87, big:0.82});
    train('bergwald', 'N700S', 'n7', 10.7, [D, 3.49, 2.63, 2.09, 1.81, 1.59, 1.4], [1, 0.99, 0.97, 0.94, 0.9, 0.82, 0.62], [white, blue, blue], [0.125, 0.36, 0.64], [0.46, 0.35], {shoulder:[D, 2.94, 2.18, 2, 1.8, 1.59, 1.4], tip:0.125, mid:0.92, n:5});
    train('mitternacht', 'Serie 500', 'jet', 15, [D, 3.51, 2.87, 2.32, 1.95, 1.56, 1.19], [1, 0.97, 0.89, 0.76, 0.6, 0.43, 0.24], ['#919daa', '#c4ccd4', '#173ba1'], [0.11, 0.34, 0.68], [0.39, 0.42], {shoulder:[D, 3.04, 2.57, 2.24, 1.94, 1.56, 1.19], n:2.55, tip:0.073, mid:0.88, win:[0.64, 0.7, 1.02]});
    train('bluete', 'E6 Komachi', 'e6', 13, [D, 3.49, 2.46, 1.99, 1.77, 1.52, 1.28], [1, 0.995, 0.98, 0.92, 0.82, 0.66, 0.47], ['#d70928', '#e7e9ed', '#414554'], [0.13, 0.345, 0.62], [0.41, 0.29], {shoulder:[D, 2.85, 2.17, 1.9, 1.76, 1.52, 1.28], half:1.47, tip:0.09});
    train('herbst', 'E7 Kagayaki', 'e7', 9.1, [D, 3.54, 3.06, 2.38, 1.94, 1.62, 1.38], [1, 0.99, 0.96, 0.93, 0.87, 0.78, 0.62], ['#1450a7', '#f7f4e9', '#b96937'], [0.16, 0.47, 0.77], [0.55, 0.37], {mid:0.92, tip:0.12});
    train('regenbogen', 'Serie 700', 'duck', 9.2, [D, 3.53, 2.75, 2.08, 1.77, 1.65, 1.49], [1, 1, 0.97, 0.92, 0.89, 0.87, 0.73], [white, blue, blue], [0.14, 0.42, 0.71], [0.52, 0.43], {shoulder:[D, 3.05, 2.26, 1.93, 1.77, 1.65, 1.49], mid:1, tip:0.145, n:5, win:[0.7, 0.69, 1.04]});
    train('abendrot', 'E2 Hayate', 'e2', 9.5, [D, 3.54, 3.04, 2.39, 1.94, 1.52, 1.25], [1, 0.98, 0.94, 0.86, 0.76, 0.64, 0.48], [white, '#28265e', '#e52977'], [0.135, 0.425, 0.76], [0.54, 0.36], {win:[1.44, 0.72, 1.86], mid:0.89});
    train('eisvogel', '800 Tsubame', 'kyushu', 9, [D, 3.56, 3.14, 2.52, 1.94, 1.42, 1.05], [1, 0.99, 0.96, 0.91, 0.86, 0.79, 0.64], ['#fffdf5', '#a41122', '#c42429'], [0.14, 0.45, 0.74], [0.59, 0.41], {dach:'#45464b', mid:0.74, tip:0.1});
    train('sonnenfeld', 'Doctor Yellow', 'test', 9.2, [D, 3.53, 2.75, 2.08, 1.77, 1.65, 1.49], [1, 1, 0.97, 0.92, 0.89, 0.87, 0.73], ['#ffcd00', '#142e7e', '#142e7e'], [0.14, 0.42, 0.71], [0.52, 0.43], {shoulder:[D, 3.05, 2.26, 1.93, 1.77, 1.65, 1.49], mid:1, tip:0.145, n:5, win:[0.66, 0.68, 2.28]});
    for(const green of [false, true])train(green?'smaragd':'stadt', green?'Serie 200':'Serie 0', 'round', green?5.8:5.5, [D, 3.6, 3.37, 2.88, 2.43, 2.27, 2.23], [1, 0.99, 0.95, 0.87, 0.74, 0.56, 0.4], ['#fff8e6', green?'#037553':'#153c88', '#f1eee1'], [0.21, 0.55, 0.76], [0.785, 0.155], {tip:0.18, mid:1.52, win:[1.4, 0.74, 1.85], big:1.6, n:3.4});
    train('panorama', 'E4 Max', 'max', 11.6, [4.45, 4.32, 3.49, 2.55, 2.05, 1.77, 1.43], [1, 0.99, 0.95, 0.91, 0.84, 0.75, 0.49], [white, '#1b326b', '#eb6299'], [0.14, 0.39, 0.78], [0.51, 0.36], {roof:4.45, deck:2, shoulder:[4.45, 3.65, 2.79, 2.22, 2.02, 1.77, 1.43], mid:0.98, tip:0.11});
    return series;
  })(),
  berg: { name: 'Zahnradbahn', line: 'berg', cars: 2, len: 15, nose: 1.5, half: 1.36, n: 7, vmax: 13, show: 2.2, acc: 2.4, horn: [622, 784], roof: D, tip: 0.1, mid: 2, bogie: 5.7, gap: 0.8, top: t => lerp(3.6, 3.15, t * t), w: t => 1 - 0.1 * t * t, glass: [0.05, 1.03, 1.5], lamp: [0, 0], own: ['#d8322c', '#fbf4e6', '#1d5c3f'], deco: 'berg' },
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
    const t = clamp((z - z0) / k.nose), on = nose && i > 0, u = on ? lerp(1.25, Math.PI / 2, smooth(0, 0.16, t)) : 1.25;
    for (let j = 0; j <= J; j++) { const [x, y] = skin(k, t, lerp(Math.PI + u, -u, j / J), on); pos.push(x, y, z); uv.push((z + k.len / 2) / k.len, y / YM); if (i < zs.length - 1 && j < J) { const a = i * (J + 1) + j, b = a + J + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); } }
  });
  if (nose && k.berg) { const last = (zs.length - 1) * (J + 1), mid = pos.length / 3; pos.push(0, (3.15 + BOT) / 2, k.len / 2); uv.push(1, (3.15 + BOT) / 2 / YM); for (let j = 0; j < J; j++) idx.push(last + j, mid, last + j + 1); idx.push(last + J, mid, last); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

// Hoehe des Dachs bei Abstand x von der Mitte und Breite der Seitenwand auf Hoehe y (gerader Teil des Wagens)
const roofY = (k, x) => { const c = (k.roof + BOT) / 2, h = (k.roof - BOT) / 2; return c + h * Math.pow(Math.max(0, 1 - Math.pow(Math.min(1, Math.abs(x) / k.half), k.n)), 1 / k.n); };
const sideX = (k, y) => { const c = (k.roof + BOT) / 2, h = (k.roof - BOT) / 2; return k.half * Math.pow(Math.max(0, 1 - Math.pow(Math.min(1, Math.abs(y - c) / h), k.n)), 1 / k.n); };
const flat = (pos, idx) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); const f = g.toNonIndexed(); f.computeVertexNormals(); return f; };
// Flaches Bauteil mit Fase, das der Dachrundung folgt
function raised(k, xa, xb, za, zb, h, bev = 0.05, seg = 4) {
  const pos = [], idx = [], cr = [[xa, 0]]; for (let i = 0; i <= seg; i++) cr.push([lerp(xa + bev, xb - bev, i / seg), 1]); cr.push([xb, 0]); const n = cr.length;
  for (const [z, on] of [[za, 0], [za + bev, 1], [zb - bev, 1], [zb, 0]]) for (const [x, u] of cr) pos.push(x, roofY(k, x) + (on && u ? h : -0.03), z);
  for (let i = 0; i < 3; i++) for (let j = 0; j < n - 1; j++) { const a = i * n + j, c = a + n; idx.push(a, c, a + 1, a + 1, c, c + 1); }
  return flat(pos, idx);
}
const outline = (k, J, q = 1) => { const yc = (k.roof + BOT) / 2; return Array.from({ length: J + 1 }, (_, j) => { const [x, y] = skin(k, 0, lerp(Math.PI + 1.25, -1.25, j / J), false); return [x * q, yc + (y - yc) * q]; }); };
// Faltenbalg rund um den ganzen Wagenkasten: haengt an beiden Wagen und biegt sich in der Kurve mit, z laeuft von 0 (hinterer Wagen) bis 1 (vorderer)
function bellows(k) {
  const J = 44, N = 10, yc = (k.roof + BOT) / 2, pos = [], idx = []; for (let i = 0; i <= N; i++) { const q = i === 0 || i === N ? 0.985 : i % 2 ? 0.93 : 0.978; for (let j = 0; j <= J; j++) { const [x, y] = skin(k, 0, lerp(Math.PI * 1.5, -Math.PI / 2, j / J), false); pos.push(x * q, yc + (y - yc) * q, i / N); } }
  for (let i = 0; i < N; i++) for (let j = 0; j < J; j++) { const a = i * (J + 1) + j, b = a + J + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = merge([[flat(pos.map((v, i) => i % 3 === 2 ? v * 0.62 : v), idx), '#454c59']]), p = g.attributes.position, c = g.attributes.color; for (let i = 0; i < p.count; i++) { p.setZ(i, p.getZ(i) / 0.62); if (Math.round(p.getZ(i) * N) % 2) c.setXYZ(i, 0.022, 0.026, 0.034); } g.boundingSphere = new T.Sphere(new T.Vector3(0, 2, 0.3), 4.5); return g;
}
function bellowsMat() {
  const m = snowy(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, side: T.DoubleSide }), 0), old = m.onBeforeCompile, B = m.userData.B = { value: new T.Matrix4() };
  m.onBeforeCompile = s => { old(s); s.uniforms.uB = B; s.vertexShader = 'uniform mat4 uB;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = mix(vec3(position.xy, 0.), (uB * vec4(position.xy, 0., 1.)).xyz, position.z);'); }; m.customProgramCacheKey = () => 'balg'; return m;
}
const endWall = (k, z, dir) => { const o = outline(k, 40, 0.995), pos = [0, 2, z], idx = []; for (const [x, y] of o) pos.push(x, y, z); for (let j = 1; j < o.length; j++) idx.push(...(dir > 0 ? [0, j + 1, j] : [0, j, j + 1])); idx.push(...(dir > 0 ? [0, 1, o.length] : [0, o.length, 1])); return flat(pos, idx); };

// Lack als Seitenansicht. art: 0 Farbe, 1 Nachtlicht, 2 Glanz (gruen = Rauheit, rot = Fenster), 3 Sitze und Fahrgaeste hinter den Fenstern
function paint(k, nose, col, art, fine = false) {
  const W = art === 1 ? 768 : art === 2 ? 1536 : (TOUCH ? 1536 : 2048) * (fine ? 2 : 1), H = W / 8, F = W / 2048, YM = k.roof + 0.15, [ca, cb, cc] = col, q = rng(nose ? 5 : 9);
  return texture(W, H, g => {
    const X = z => (z + k.len / 2) / k.len * W, Y = y => H - y / YM * H, sx = W / k.len, sy = H / YM, z0 = k.len / 2 - k.nose, zt = z => clamp((z - z0) / k.nose), berg = k.berg, h = k.len / 2;
    const rr = (z, y, w, hh, r) => { g.beginPath(); g.roundRect(X(z - w / 2), Y(y + hh / 2), w * sx, hh * sy, r * sy); g.fill(); };
    const line = (f, a = -h, b = h) => { g.beginPath(); g.moveTo(X(a), Y(0)); for (let z = a; z <= b + 0.01; z += 0.1) g.lineTo(X(z), Y(f(z))); g.lineTo(X(b), Y(0)); g.closePath(); g.fill(); };
    const ell = (z, y, a, b, r = 0) => { g.beginPath(); g.ellipse(X(z), Y(y), a * sx, b * sy, r, 0, 6.29); g.fill(); };
    const band = (f, t) => { g.beginPath(); for (let z = -h; z <= h + 0.01; z += 0.1) g.lineTo(X(z), Y(f(z) + t)); for (let z = h; z >= -h - 0.01; z -= 0.1) g.lineTo(X(z), Y(f(z))); g.closePath(); g.fill(); };
    const fill = c => { g.fillStyle = c; g.fillRect(0, 0, W, H); };
    if (art === 1) fill('#000'); else if (art === 2) fill('#005500'); else if (art === 3) { g.globalAlpha = 0.012; fill('#2b3550'); g.globalAlpha = 1; } else {
      fill(ca);
      if (!berg) {
        const kind = k.kind, fade = (z, a, b) => smooth(a, b, nose ? zt(z) : 0);
        const strip = (c, lo, hi) => { g.fillStyle = c; g.beginPath(); for (let j = 0; j <= 300; j++) { const z = -h + k.len * j / 300; g.lineTo(X(z), Y(hi(z))); } for (let j = 300; j >= 0; j--) { const z = -h + k.len * j / 300; g.lineTo(X(z), Y(lo(z))); } g.closePath(); g.fill(); };
        const below = (c, f) => strip(c, () => 0, f), stripe = (c, f, w) => strip(c, f, z => f(z) + w);
        switch (kind) {
          case 'e5': case 'e2': case 'max': { const f = z => lerp(kind === 'max' ? 2.34 : 1.61, kind === 'max' ? 1.05 : 0.87, fade(z, 0.01, 0.94)); below(cb, f); stripe(cc, f, kind === 'max' ? 0.18 : 0.125); break; }
          case 'e6': { const f = z => 2.79 - 0.81 * fade(z, 0, 0.32) - 1.12 * fade(z, 0.27, 0.95); below(cb, f); stripe(cc, f, 0.105); break; }
          case 'jet': { const f = z => 1.69 - 0.79 * fade(z, 0.06, 0.96); below(cb, f); strip(cc, f, z => f(z) + 1.02 * (1 - fade(z, 0.13, 0.69))); stripe(cc, z => f(z) - 0.14, 0.052); break; }
          case 'e7': { const f = z => 2.84 - 0.74 * fade(z, 0, 0.38) - 1.19 * fade(z, 0.32, 0.94); below(cb, f); stripe(cc, f, 0.19); strip(ca, z => 1.37 - 0.5 * fade(z, 0, 0.72), z => 1.59 - 0.72 * fade(z, 0, 0.72)); strip(cc, z => 1.28 - 0.46 * fade(z, 0, 0.72), z => 1.33 - 0.51 * fade(z, 0, 0.72)); break; }
          case 'round': below(cb, () => 1.03); strip(cb, z => 1.68 - 0.71 * fade(z, 0.48, 0.86), z => 2.73 - 0.46 * fade(z, 0.48, 0.87)); if (nose) { g.fillStyle = cc; g.fillRect(X(h - 0.76), 0, sx, H); } break;
          default: { const flat = z => fade(z, 0, kind === 'kyushu' ? 0.88 : 0.51), f = z => 1.29 - 0.48 * flat(z); strip(cb, f, z => f(z) + (kind === 'kyushu' ? 0.115 : 0.26) * (1 - flat(z))); strip(cc, z => f(z) - 0.125, z => f(z) - 0.125 + 0.055 * (1 - flat(z))); if (kind === 'test') strip(cb, () => 1.8, z => 1.8 + 0.92 * (1 - fade(z, 0, 0.19))); }
        }
      } else { g.fillStyle = cb; line(() => 1.5); g.fillStyle = cc; band(() => 1.5, 0.12); g.fillStyle = '#e9ecef'; g.fillRect(0, 0, W, Y(3.4)); }
      if (k.dach) { g.fillStyle = k.dach; g.fillRect(0, 0, nose ? X(z0) : W, Y(k.roof - 0.32)); }
      // Schuerze, Dach, Blechstoesse, leichter Schmutz unten
      g.fillStyle = k.rock || '#39414f'; line(z => nose && !berg ? lerp(0.6, 0.42, smooth(0, 0.6, zt(z))) : 0.6);
      g.fillStyle = 'rgba(20,28,45,.16)'; g.fillRect(0, Y(k.roof - 0.16), W, 2 * F); for (let z = -h + 3.1; z < (nose ? z0 : h); z += 3.1) g.fillRect(X(z), Y(k.roof - 0.2), 1.5 * F, (k.roof - 0.85) * sy);
      // Wartungsklappen und Luftgitter in der Schuerze
      for (let z = -h + 1.6, i = 0; z < (nose ? z0 - 0.5 : h - 1); z += 1.55, i++) { g.strokeStyle = 'rgba(10,14,24,.42)'; g.lineWidth = 1.6 * F; g.strokeRect(X(z - 0.62), Y(0.92), 1.24 * sx, 0.38 * sy); if (i % 3 === 1) { g.fillStyle = 'rgba(10,14,24,.5)'; for (let q = 0; q < 6; q++) g.fillRect(X(z - 0.5 + q * 0.18), Y(0.86), 0.09 * sx, 0.24 * sy); } else { g.fillStyle = 'rgba(230,236,244,.4)'; g.fillRect(X(z + 0.42), Y(0.76), 0.08 * sx, 0.05 * sy); } }
      g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(0, Y(k.roof - 0.2), W, 1.5 * F);
      const gr = g.createLinearGradient(0, Y(1), 0, Y(0.4)); gr.addColorStop(0, 'rgba(40,34,28,0)'); gr.addColorStop(1, 'rgba(40,34,28,.3)'); g.fillStyle = gr; g.fillRect(0, Y(1), W, 0.6 * sy);
      g.strokeStyle = 'rgba(16,22,36,.5)'; g.lineWidth = 2.5 * F; g.strokeRect(X(-h + 0.06), Y(k.roof), k.len * sx, 4 * sy);
    }
    // Fenster mit Sitzen und Koepfen dahinter
    const end = nose ? z0 - 0.55 : h - 1.1, doors = nose ? k.ends : k.mids, dw = berg ? 1.25 : 1.12;
    // Sitz und Fahrgast: gezeichnet in Metern, unten = Fensterkante
    const seat = (z, y0, v) => {
      const E = (c, x, y, a, b, t = 0) => { g.fillStyle = c; ell(z + x, y0 + y, a, b, t); }, B = (c, x, y, w, hh, rad) => { g.fillStyle = c; rr(z + x, y0 + y, w, hh, rad); };
      const st = berg ? ['#a8433a', '#c2564b'] : [['#2f4f86', '#40639f'], ['#7a3b4a', '#93505f'], ['#4a5568', '#5f6c82']][Math.floor((cb.length * 7 + ca.charCodeAt(2)) % 3)];
      for (const x of [-0.27, 0.3]) { B(st[0], x, 0.02, 0.42, 0.86, 0.12); B(st[1], x + 0.02, 0.05, 0.3, 0.72, 0.1); B('#f3f1ea', x + 0.01, 0.36, 0.34, 0.17, 0.05); }
      if (v < 0.3) { if (v < 0.05) { E('#8a5a34', 0, 0.17, 0.12, 0.12); E('#8a5a34', -0.09, 0.27, 0.045, 0.05); E('#8a5a34', 0.09, 0.27, 0.045, 0.05); E('#d9b38a', 0, 0.13, 0.06, 0.05); E('#1b1410', -0.045, 0.19, 0.014, 0.018); E('#1b1410', 0.045, 0.19, 0.014, 0.018); E('#1b1410', 0, 0.15, 0.02, 0.014); } return; } // Teddy am Fenster
      const one = (dx, kid, w) => {
        const sk = ['#f3cba8', '#e2b083', '#bb8157', '#f7dabd', '#8f5d3c'][Math.floor(w * 91) % 5], ha = ['#2b2320', '#5a3a22', '#c99a4b', '#17171c', '#8c4a2b', '#b9b9bd'][Math.floor(w * 57) % 6], cl = ['#d8473a', '#e8b63a', '#4f9a68', '#eef1f4', '#4a86c8', '#e07fa4', '#7a5bb0'][Math.floor(w * 73) % 7], q = kid ? 0.82 : 1, y = kid ? 0.17 : 0.27, hs = Math.floor(w * 37) % 5;
        if (hs === 1) E(ha, dx, y - 0.05, 0.135 * q, 0.18 * q); // lange Haare
        E(cl, dx, y - 0.33 * q, 0.2 * q, 0.2 * q); B(cl, dx, y - 0.45, 0.4 * q, 0.3, 0.08); B(sk, dx, y - 0.135 * q, 0.07, 0.08, 0.02);
        E(sk, dx - 0.1 * q, y, 0.022, 0.032); E(sk, dx + 0.1 * q, y, 0.022, 0.032); E(sk, dx, y, 0.1 * q, 0.122 * q);
        g.save(); g.beginPath(); g.rect(X(z + dx - 0.2), Y(y0 + y + 0.3), 0.4 * sx, (hs === 3 ? 0.235 : 0.262) * sy); g.clip(); E(ha, dx, y + 0.018, 0.112 * q, 0.126 * q); g.restore(); if (hs === 2) E(ha, dx + 0.02, y + 0.14 * q, 0.05, 0.05); if (hs === 4) { B(cl, dx, y + 0.1 * q, 0.22 * q, 0.07, 0.03); B(cl, dx + 0.05, y + 0.07 * q, 0.2 * q, 0.022, 0.01); }
        E('#1c1a20', dx - 0.036 * q, y - 0.004, 0.0125, 0.017); E('#1c1a20', dx + 0.036 * q, y - 0.004, 0.0125, 0.017); E('rgba(226,110,100,.45)', dx - 0.062 * q, y - 0.04, 0.02, 0.014); E('rgba(226,110,100,.45)', dx + 0.062 * q, y - 0.04, 0.02, 0.014);
        g.strokeStyle = '#8a3b30'; g.lineWidth = Math.max(1, 0.013 * sy); g.lineCap = 'round'; g.beginPath(); g.ellipse(X(z + dx), Y(y0 + y - 0.034 * q), 0.034 * q * sx, 0.03 * q * sy, 0, 0.35, 2.8); g.stroke();
        if (Math.floor(w * 29) % 4 === 0) { g.strokeStyle = cl; g.lineWidth = 0.075 * sy; g.beginPath(); g.moveTo(X(z + dx + 0.16), Y(y0 + y - 0.3)); g.lineTo(X(z + dx + 0.21), Y(y0 + y - 0.1)); g.stroke(); E(sk, dx + 0.22, y + 0.0, 0.04, 0.05); } // winkt
      };
      if (v > 0.8) { one(-0.15, false, v); one(0.16, true, (v * 7.3) % 1); } else one((v - 0.55) * 0.2, v < 0.4, v);
    };
    const row = (wy, ww, wh, gap) => {
      if (art === 0 && k.belt !== null) { g.fillStyle = k.belt || 'rgba(14,20,34,.88)'; let s = null; for (let z = -h + 1.1; z <= end + 0.01; z += 0.05) { const free = !doors.some(d => Math.abs(d - z) < dw) && z < end; if (free && s === null) s = z; if ((!free || z + 0.05 > end) && s !== null) { if (z - s > 1) { g.beginPath(); g.roundRect(X(s), Y(wy + wh / 2 + 0.09), (z - s) * sx, (wh + 0.18) * sy, 0.16 * sy); g.fill(); } s = null; } } }
      // Fenster gleichmaessig auf jedes freie Stueck zwischen den Tueren verteilen
      const spots = []; { const cuts = [-h + 1.1, ...[...doors].sort((a, b) => a - b).flatMap(d => [d - dw, d + dw]), end]; for (let i = 0; i < cuts.length; i += 2) { const len = cuts[i + 1] - cuts[i] - 0.2, n = Math.floor((len + gap - ww) / gap); if (len > 1) for (let j = 0; j < n; j++) spots.push(cuts[i] + 0.1 + (len - (n - 1) * gap) / 2 + j * gap); } }
      for (const z of spots) { const v = q();
        if (art === 2) { g.fillStyle = '#ff0c00'; rr(z, wy, ww, wh, 0.12); continue; }
        if (art === 3) { seat(z, wy - wh / 2, v); continue; }
        if (art === 1) continue; // leuchtet aus dem Innenraum
        if (k.belt === null) { g.fillStyle = 'rgba(16,20,28,.9)'; rr(z, wy, ww + 0.1, wh + 0.1, 0.16); } const gl = g.createLinearGradient(0, Y(wy + wh / 2), 0, Y(wy - wh / 2)); gl.addColorStop(0, '#24394f'); gl.addColorStop(0.3, '#5684a8'); gl.addColorStop(0.62, '#2c4866'); gl.addColorStop(1, '#17263a'); g.fillStyle = gl; rr(z, wy, ww, wh, 0.12);
        g.save(); g.beginPath(); g.roundRect(X(z - ww / 2), Y(wy + wh / 2), ww * sx, wh * sy, 0.12 * sy); g.clip();
        g.fillStyle = '#33557a'; rr(z - ww * 0.22, wy - wh * 0.34, ww * 0.34, wh * 0.5, 0.06); if (v > 0.5) { g.fillStyle = ['#c98f6a', '#e0b08a', '#9a6a48'][Math.floor(v * 30) % 3]; ell(z + ww * 0.12, wy - wh * 0.04 + (v - 0.7) * 0.1, 0.105, 0.125); if (v > 0.8) ell(z - ww * 0.2, wy - wh * 0.16, 0.08, 0.1); g.fillStyle = ['#d8473a', '#e8b63a', '#4f9a68', '#d7dde4'][Math.floor(v * 40) % 4]; ell(z + ww * 0.12, wy - wh * 0.5, 0.2, 0.2); }
        g.globalAlpha = 0.25; g.fillStyle = '#e8f5ff'; g.beginPath(); g.moveTo(X(z - ww * 0.1), Y(wy + wh)); g.lineTo(X(z + ww * 0.25), Y(wy + wh)); g.lineTo(X(z - ww * 0.15), Y(wy - wh)); g.lineTo(X(z - ww * 0.5), Y(wy - wh)); g.fill(); g.restore();
      }
    };
    if (berg) row(2.42, 1.35, 1.25, 1.5); else if (k.deck === 2) { row(3.3, 0.95, 0.68, 1.16); row(1.62, 0.95, 0.66, 1.16); } else row(2.2, ...k.win);
    if (art === 3) return;
    for (const d of doors) {
      if (art === 0) { if (k.tuer) { g.fillStyle = k.tuer; rr(d, 2.08, 1.04, 2, 0.1); } g.strokeStyle = 'rgba(12,18,32,.75)'; g.lineWidth = 3 * F; g.beginPath(); g.roundRect(X(d - 0.52), Y(3.08), 1.04 * sx, 2 * sy, 0.1 * sy); g.stroke(); g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1.4 * F; g.beginPath(); g.roundRect(X(d - 0.49), Y(3.05), 0.98 * sx, 1.94 * sy, 0.09 * sy); g.stroke(); g.fillStyle = 'rgba(12,18,32,.5)'; rr(d + 0.36, 1.95, 0.1, 0.38, 0.03); g.fillStyle = '#eef2f5'; rr(d + 0.36, 1.95, 0.045, 0.32, 0.02); g.fillStyle = '#ffd23f'; rr(d, 1.1, 1, 0.05, 0.01); }
      g.fillStyle = art === 1 ? '#ffdf9c' : art === 2 ? '#000c00' : '#22374f'; rr(d - 0.06, 2.45, 0.5, 0.75, 0.12); if (!art) { g.fillStyle = 'rgba(190,225,250,.35)'; rr(d - 0.14, 2.56, 0.18, 0.42, 0.06); }
    }
    if (nose) {
      const [a, b, dep] = k.glass, lo = i => { const t = lerp(a, b, i / 40); return [X(z0 + t * k.nose), k.top(t) - dep * Math.pow(Math.sin(Math.PI * lerp(0.06, berg ? 0.6 : 0.94, i / 40)), 0.55)]; };
      const path = (d = 0) => { g.beginPath(); g.moveTo(X(z0 + a * k.nose) - d * sx, 0); for (let i = 0; i <= 40; i++) { const [x, y] = lo(i); g.lineTo(x + (i < 20 ? -1 : 1) * d * sx * (Math.abs(i - 20) / 20), Y(y - d)); } g.lineTo(X(z0 + b * k.nose) + d * sx, 0); g.closePath(); g.fill(); };
      if (art === 0) { g.fillStyle = 'rgba(10,14,24,.9)'; path(0.07); const gl = g.createLinearGradient(0, 0, 0, Y(1.8)); gl.addColorStop(0, '#0d1626'); gl.addColorStop(1, '#2b4560'); g.fillStyle = gl; path(); g.strokeStyle = 'rgba(8,12,20,.9)'; g.lineWidth = 5; }
      else { g.fillStyle = art === 1 ? '#171206' : '#000a00'; path(); }
      if (art === 0 && !berg) { g.fillStyle = '#22374f'; rr(z0 - 0.1 + 0.02 * k.nose, 2.35, 0.55, 0.52, 0.1); g.strokeStyle = 'rgba(16,22,36,.34)'; g.lineWidth = 2 * F; g.beginPath(); for (let t = 0.62; t <= 1; t += 0.02) g.lineTo(X(z0 + t * k.nose), Y(lerp(k.mid + 0.12, k.mid, smooth(0.6, 1, t)))); g.stroke(); }
    }
  }, { srgb: art !== 2 });
}

const underShade = new T.MeshBasicMaterial({ transparent: true, depthWrite: false, map: texture(32, 128, g => { const im = g.createImageData(32, 128); for (let y = 0; y < 128; y++) for (let x = 0; x < 32; x++) { const u = Math.min(1, (1 - Math.abs(x / 15.5 - 1)) * 2.2), v = Math.min(1, Math.min(y, 127 - y) / 10); im.data.set([6, 8, 14, 190 * u * v], (y * 32 + x) * 4); } g.putImageData(im, 0, 0); }) });
// Nach unten zeigende Flaechen sehen das Gleisbett und nicht die Wiese: Licht von unten ohne Gruenstich
const belly = '#include <lights_fragment_maps>\n { float dn = smoothstep(.35, -.5, wn.y); irradiance = mix(irradiance, vec3(dot(irradiance, vec3(.3, .4, .3))) * vec3(.8, .79, .78), dn); iblIrradiance = mix(iblIrradiance, vec3(dot(iblIrradiance, vec3(.3, .4, .3))) * vec3(.8, .79, .78), dn); }';
const dark = snowy(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.35 }), 0);
{ const old = dark.onBeforeCompile; dark.onBeforeCompile = s => { old(s); s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_maps>', belly); }; dark.customProgramCacheKey = () => 'zugteile'; }
// Schattenwurf des Wagenkastens aus einer etwas schmaleren Form: so faellt sein Schatten nie streifig auf ihn selbst
const slim = new T.MeshDepthMaterial(); slim.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = vec3(position.x * .8, (position.y - 1.9) * .84 + 1.9, position.z * .985);'); };
const lampMat = new T.MeshStandardMaterial({ color: '#ffffff', emissive: '#fff0c4', emissiveIntensity: 2.2, roughness: 0.1 }), housing = new T.MeshPhysicalMaterial({ color: '#10141c', roughness: 0.15, clearcoat: 1 });
const tailMat = new T.MeshStandardMaterial({ color: '#ff3b30', emissive: '#ff2015', emissiveIntensity: 2 });
// Blick in den Einstieg bei offener Tuer: der Sehstrahl laeuft in den Vorraum weiter (Tuerstock, Boden, Decke mit Licht, Glastueren zum Abteil, Tuer gegenueber)
const roomMat = new T.MeshBasicMaterial({ color: '#ffffff' }); roomMat.customProgramCacheKey = () => 'einstieg';
roomMat.onBeforeCompile = s => {
  s.uniforms.uSky = skyU.uHor; s.vertexShader = 'varying vec3 vLD; varying vec3 vR;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vLD = mat3(inverse(modelMatrix)) * ((modelMatrix * vec4(position, 1.)).xyz - cameraPosition); vR = vec3(position.x, uv);');
  s.fragmentShader = 'varying vec3 vLD; varying vec3 vR; uniform vec3 uSky;\n' + s.fragmentShader.replace('#include <color_fragment>', `
    { vec3 d = normalize(vLD); d.x = max(-sign(vR.x) * d.x, .02); vec2 p = vR.yz, j = p + d.zy * (.12 / d.x); vec3 c; const float D = 2.9, W = .92; float far = D / d.x, wz = ((d.z > 0. ? W : -W) - p.x) / (abs(d.z) < 1e-4 ? 1e-4 : d.z), hy = ((d.y > 0. ? 3.14 : 1.09) - p.y) / (abs(d.y) < 1e-4 ? 1e-4 : d.y), t = min(far, min(wz, hy)); vec2 q = p + d.zy * t; float u = t * d.x;
      if (j.y < 1.1) c = mix(vec3(.75, .5, .03), vec3(.3, .31, .33), step(.5, fract(p.x * 9.))) * .8;
      else if (abs(j.x) > .5 || j.y > 3.04) c = vec3(.05, .055, .065) + .1 * smoothstep(.06, .0, abs(abs(p.x) - .47));
      else if (t == hy) { if (d.y < 0.) { c = vec3(.2, .215, .25) * (.86 + .28 * step(.5, fract(q.x * 6.) + .0) * step(.5, fract(u * 6.))); c = mix(c, vec3(.8, .52, .03), step(u, .26) * step(.15, u)); } else c = mix(vec3(.72, .69, .62), vec3(2.2, 2.05, 1.7), smoothstep(.17, .14, abs(u - D * .5)) * step(abs(q.x), .8)); }
      else if (t == wz) { float m = abs(u - D * .5); c = vec3(.64, .56, .45); if (m < .5 && q.y < 2.95) c = m > .44 || q.y > 2.89 ? vec3(.33, .35, .38) : mix(vec3(.16, .2, .27), vec3(.75, .66, .5), smoothstep(1.7, 2.9, q.y) * .7); if (abs(u - .34) < .022 && q.y > 1.7 && q.y < 2.7) c = vec3(.9, .62, .05); }
      else { c = vec3(.6, .57, .52); if (abs(q.x) < .52) { c = vec3(.5, .5, .5); if (abs(q.x) > .49) c = vec3(.1); if (abs(q.x) < .27 && q.y > 1.95 && q.y < 2.78) c = uSky * 1.25; if (abs(q.x) < .02) c *= .4; } }
      vec3 e = vec3(min(u, D - u), W - abs(q.x), min(q.y - 1.09, 3.14 - q.y)); c *= .62 + .38 * smoothstep(0., .5, min(max(min(e.x, e.y), min(max(e.x, e.y), e.z)), .5)); diffuseColor.rgb = c; }`);
};
// Wandstueck bei einer Tuer, folgt der Woelbung. Das Blatt verschwindet beim Oeffnen in der Wand
function doorSkin(k, side, z, lift, room) {
  const N = 12, pos = [], nor = [], uv = [], idx = [], ya = 1.075, yb = 3.085; for (let i = 0; i <= N; i++) { const y = lerp(ya, yb, i / N), x = sideX(k, y) + lift, dx = (sideX(k, y + 0.01) - sideX(k, y - 0.01)) / 0.02, l = Math.hypot(1, dx); for (const q of [-0.52, 0.52]) { pos.push(side * x, y, z + q); nor.push(side / l, -dx / l, 0); if (room) uv.push(q, y); else uv.push((z + q + k.len / 2) / k.len, y / (k.roof + 0.15)); } if (i < N) { const a = i * 2; if (side > 0) idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); else idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}

// Farbe aufhellen (> 1) oder abdunkeln
const tone = (c, f) => { const q = new T.Color(c); return f > 1 ? q.lerp(new T.Color('#ffffff'), f - 1) : q.multiplyScalar(f); };
const disc = new T.CylinderGeometry(0.115, 0.115, 0.045, 12), rodI = new T.CylinderGeometry(0.05, 0.05, 0.34, 8);
const insul = (x, y, z) => [[rodI, '#7a3420', x, y + 0.17, z], ...[0.06, 0.14, 0.22].map(d => [disc, '#b5502f', x, y + d, z]), [new T.CylinderGeometry(0.06, 0.06, 0.05, 8), '#c3cad3', x, y + 0.33, z]];
// Dach: Blechstoesse, Klimageraete mit Lueftungsschlitzen, Klappen, Kabelkanal, Antennen
function roofParts(k, nose, col) {
  const p = [], h = k.len / 2, a = -h + 0.35, b = nose ? h - k.nose - 0.3 : h - 0.35, base = k.dach || (k.berg ? '#e9ecef' : col[0]), dk = tone(base, 0.62), md = tone(base, 0.86), hi = tone(base, 1.22), w = k.half;
  const put = (c, xa, xb, za, zb, hh, bev, seg) => p.push([raised(k, xa, xb, za, zb, hh, bev, seg), c]), old = k.kind === 'round';
  for (let z = a + 0.5; z < b; z += 3.1) put(dk, -w * 0.69, w * 0.69, z - 0.03, z + 0.03, 0.012, 0.01, 8);
  for (const s of [-1, 1]) put(md, s > 0 ? w * 0.7 : -w * 0.76, s > 0 ? w * 0.76 : -w * 0.7, a, b, 0.035, 0.015, 1); // Regenrinnen
  const klima = (z, l, x = 0.62, hh = 0.13) => { put(md, -x, x, z - l / 2, z + l / 2, hh, 0.09, 4); put(hi, -x + 0.14, x - 0.14, z - l / 2 + 0.16, z + l / 2 - 0.16, hh + 0.02, 0.02, 3); const n = Math.floor((l - 0.7) / 0.17); for (const s of [-1, 1]) for (let i = 0; i < n; i++) put('#2a313d', s > 0 ? 0.08 : -x + 0.2, s > 0 ? x - 0.2 : -0.08, z - n * 0.085 + i * 0.17, z - n * 0.085 + i * 0.17 + 0.085, hh + 0.032, 0.012, 1); };
  const klappe = (x, z, s = 0.34) => { put(dk, x - s, x + s, z - s, z + s, 0.028, 0.02, 2); put(hi, x - s + 0.05, x + s - 0.05, z - s + 0.05, z + s - 0.05, 0.042, 0.015, 2); };
  if (old) for (let z = a + 1.6; z < b - 0.8; z += 2.45) klima(z, 1.7, 0.5, 0.17); // Baujahr 1964: viele kleine Geraete
  else if (!k.berg) { for (const z of nose ? [-7.4, Math.min(1.5, b - 2.6)] : [-7.9, 7.9]) klima(z, 3.1); klappe(-0.55, nose ? -4 : -4.6); klappe(0.55, nose ? -4 : -4.6); if (!nose) { klappe(-0.55, 4.6); klappe(0.55, 4.6); } }
  // Kabelkanal mit Verteilerkaesten, Hochspannungskabel zum Nachbarwagen
  if (!k.berg) {
    put('#8d97a4', w * 0.5, w * 0.5 + 0.13, a, b, 0.06, 0.02, 1); for (let z = a + 1.2; z < b - 0.6; z += 4.2) put('#aab3bf', w * 0.5 - 0.06, w * 0.5 + 0.2, z, z + 0.42, 0.1, 0.03, 1);
    for (const z of nose ? [a + 0.35] : [a + 0.35, b - 0.35]) { const x = -w * 0.42, y = roofY(k, x) - 0.02, e = Math.sign(z) * h; p.push(...insul(x, y, z)); p.push([new T.TubeGeometry(new T.CatmullRomCurve3([[x, y + 0.34, z - Math.sign(z) * 0.5], [x, y + 0.36, z], [x, y + 0.27, (z + e) / 2], [x, y + 0.24, e + Math.sign(z) * 0.3]].map(q => new T.Vector3(...q))), 10, 0.035, 6), '#20252f']); }
  }
  const fin = (z, x = 0) => { const s = new T.Shape(); s.moveTo(-0.26, 0); s.lineTo(0.22, 0); s.lineTo(0.05, 0.24); s.lineTo(-0.12, 0.24); s.closePath(); p.push([new T.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false }), '#2a303b', x + 0.025, roofY(k, x) - 0.02, z, 0, -Math.PI / 2]); };
  if (nose) { fin(b - 0.7); if (!old) fin(b - 1.7); } else if (!k.berg) fin(0.9);
  if (k.kind === 'test' && !nose) for (const z of [-2.6, 2.6]) p.push([new T.CylinderGeometry(0.62, 0.7, 0.16, 24), '#d9a800', 0, k.roof + 0.03, z], [new T.SphereGeometry(0.52, 20, 10, 0, 6.29, 0, 1.5708).scale(1, 0.72, 1), '#1d3550', 0, k.roof + 0.09, z], [new T.TorusGeometry(0.53, 0.035, 6, 24), '#e8edf2', 0, k.roof + 0.11, z, Math.PI / 2]); // Beobachtungskuppeln vom Doctor Yellow
  return p;
}
// Stirnseite der Zahnradbahn: geteilte Scheibe, Wischer, Kupplung mit Schlaeuchen, Schneepflug, Griffstangen, Spiegel
function bergFront(k) {
  const z = k.len / 2 + 0.01, p = [], rohr = (pts, r, c) => p.push([new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(q => new T.Vector3(...q))), 12, r, 6), c]);
  p.push([box(0.07, 1.22, 0.05), '#10141c', 0, 2.34, z], [box(2.06, 0.045, 0.05), '#10141c', 0, 1.7, z], [box(2.12, 0.05, 0.06), '#c3cad3', 0, 1.62, z]);
  for (const s of [-1, 1]) { rohr([[s * 0.92, 1.72, z + 0.03], [s * 0.72, 1.95, z + 0.06], [s * 0.5, 2.22, z + 0.05]], 0.014, '#0c1017'); p.push([box(0.028, 0.86, 0.03), '#0c1017', s * 0.5, 2.24, z + 0.03, 0, 0, s * -0.12], [new T.CylinderGeometry(0.045, 0.045, 0.07, 10), '#59636f', s * 0.92, 1.72, z + 0.02, Math.PI / 2]);
    rohr([[s * 1.13, 0.95, z - 0.1], [s * 1.15, 1.02, z + 0.07], [s * 1.15, 1.5, z + 0.07], [s * 1.13, 1.57, z - 0.1]], 0.02, '#dfe5ea'); p.push([box(0.34, 0.05, 0.2), '#59636f', s * 1.0, 0.8, z + 0.05], [new T.TorusGeometry(0.2, 0.026, 8, 26), '#c3cad3', s * 0.86, 1.22, z + 0.02], [box(0.05, 0.36, 0.2), '#20252f', s * 1.47, 2.4, z - 0.72], [box(0.16, 0.035, 0.035), '#59636f', s * 1.38, 2.56, z - 0.72], [box(0.26, 0.09, 0.05), '#e2392b', s * 0.86, 0.96, z + 0.02]);
    rohr([[s * 0.34, 0.86, z], [s * 0.36, 0.66, z + 0.16], [s * 0.3, 0.52, z + 0.2], [s * 0.2, 0.6, z + 0.24]], 0.026, '#15181e'); p.push([new T.CylinderGeometry(0.04, 0.04, 0.1, 8), s > 0 ? '#e2392b' : '#ffc531', s * 0.34, 0.88, z + 0.02, Math.PI / 2], [new T.CylinderGeometry(0.17, 0.17, 0.08, 18), '#4d5768', s * 0.72, 0.72, z + 0.2, Math.PI / 2], [new T.CylinderGeometry(0.07, 0.09, 0.24, 12), '#343c4a', s * 0.72, 0.72, z + 0.06, Math.PI / 2]); }
  p.push([box(0.34, 0.26, 0.2), '#343c4a', 0, 0.74, z + 0.02], [box(0.2, 0.2, 0.34), '#59636f', 0, 0.74, z + 0.2], [new T.CylinderGeometry(0.1, 0.1, 0.24, 12), '#8d97a4', 0, 0.76, z + 0.38], [new T.CylinderGeometry(0.24, 0.24, 0.03, 28), '#ffd23f', 0, 1.24, z + 0.01, Math.PI / 2], [new T.CylinderGeometry(0.2, 0.2, 0.035, 28), '#1d5c3f', 0, 1.24, z + 0.012, Math.PI / 2], [new T.ConeGeometry(0.12, 0.17, 3).rotateY(Math.PI / 6).scale(1, 1, 0.12), '#ffffff', 0.03, 1.245, z + 0.035], [new T.ConeGeometry(0.08, 0.11, 3).rotateY(Math.PI / 6).scale(1, 1, 0.12), '#ffffff', -0.08, 1.215, z + 0.035]);
  for (let i = 0; i < 9; i++) p.push([box(0.245, 0.36, 0.06), i % 2 ? '#1a1f29' : '#ffc531', -0.96 + i * 0.24, 0.36, z - 0.02 + 0.12 * (1 - Math.abs(i - 4) / 4), 0.3, (4 - i) * 0.03]); // Schneepflug
  return p;
}
function wipers(k) {
  const z0 = k.len / 2 - k.nose, [a, b] = k.glass, p = []; if (k.berg) return bergFront(k);
  for (const s of [-1, 1]) { const pts = [0, 0.25, 0.5, 0.75, 1].map(q => { const t = lerp(b - 0.012, lerp(a, b, 0.5), q), f = lerp(1.5, 1.16, q), [x, y] = skin(k, t, f, true); return new T.Vector3(x * s, y + 0.03, z0 + t * k.nose); }); p.push([new T.TubeGeometry(new T.CatmullRomCurve3(pts), 10, 0.016, 5), '#0c1017'], [new T.CylinderGeometry(0.045, 0.045, 0.06, 8), '#2a303b', pts[0].x, pts[0].y, pts[0].z]); }
  return p;
}
function under(k, nose, col) {
  const parts = [], L = k.len, W = k.half * 1.72, z0 = L / 2 - k.nose, wheel = new T.CylinderGeometry(0.45, 0.45, 0.13, 20), hub = new T.CylinderGeometry(0.16, 0.16, 0.17, 10), spring = new T.CylinderGeometry(0.11, 0.11, 0.34, 8);
  const front = nose ? z0 + k.nose * (k.berg ? 0.8 : 0.3) : L / 2 - 0.02; parts.push([box(W, 0.39, front + L / 2 - 0.02), '#262c38', 0, 0.605, (front - L / 2 + 0.02) / 2]);
  for (const b of [-k.bogie, k.bogie * (nose && !k.berg ? 0.72 : 1)]) {
    parts.push([box(1.9, 0.26, 2.6), '#343c4a', 0, 0.6, b]); for (const x of [-1, 1]) { parts.push([box(0.14, 0.34, 3.3), '#2e3543', x * 1.0, 0.56, b], [box(0.18, 0.3, 0.5), '#222835', x * 1.02, 0.46, b - 1.15], [box(0.18, 0.3, 0.5), '#222835', x * 1.02, 0.46, b + 1.15], [spring, '#c7a53a', x * 1.04, 0.75, b - 0.32], [spring, '#c7a53a', x * 1.04, 0.75, b + 0.32]); for (const dz of [-1.15, 1.15]) parts.push([wheel, '#6d7684', x * 0.75, 0.45, b + dz, 0, 0, Math.PI / 2], [hub, '#59636f', x * 0.8, 0.45, b + dz, 0, 0, Math.PI / 2]); }
    if (k.berg) parts.push([new T.CylinderGeometry(0.4, 0.4, 0.18, 14), '#d9a441', 0, 0.36, b, 0, 0, Math.PI / 2]);
  }
  for (let z = -L / 2 + 5.8; z < Math.min(front, L / 2 - 5) - 1; z += 2.3) if (Math.abs(z) < k.bogie - 2) parts.push([box(W * 0.94, 0.36, 1.7), z % 2 > 0 ? '#3a4252' : '#454e5e', 0, 0.44, z]);
  parts.push([endWall(k, -L / 2 + 0.01, -1), '#1a1f29']); if (!nose) parts.push([endWall(k, L / 2 - 0.01, 1), '#1a1f29']);
  parts.push(...roofParts(k, nose, col)); if (nose) parts.push(...wipers(k));
  const R = k.roof, y = R + 0.02; if (k.berg) for (const z of [-2.4, 2.3]) { parts.push([box(k.half * 1.05, 0.2, 2.9), '#bcc4ce', 0, y, z], [box(k.half * 0.86, 0.04, 2.6), '#6f7986', 0, y + 0.11, z]); for (let i = -2; i <= 2; i++) parts.push([box(k.half * 0.8, 0.03, 0.12), '#49525f', 0, y + 0.14, z + i * 0.45]); }
  const m = new T.Mesh(merge(parts), dark); return m;
}
// Einholm-Stromabnehmer aus vier Teilen: Grundrahmen, Unterarm, Oberarm, Wippe. Die Gelenke werden so gestellt, dass die Schleifleiste genau am Fahrdraht liegt
const ARM = [1.42, 1.6], FUSS = 0.3, KOPF = 0.27, stange = (p, x1, y1, z1, x2, y2, z2, r, c = '#4d5768') => { const a = new T.Vector3(x1, y1, z1), b = new T.Vector3(x2, y2, z2), g = new T.CylinderGeometry(r * 0.82, r, a.distanceTo(b), 10); g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize())); p.push([g, c, (x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2]); };
function pantograph(k, col) {
  const y = k.roof, b = y + 0.36, p = [], u = [], o = [], w = [], [l1, l2] = ARM, quer = (l, r, c, yy, z = 0) => [new T.CylinderGeometry(r, r, l, 12), c, 0, yy, z, 0, 0, Math.PI / 2];
  for (const x of [-0.45, 0.45]) for (const z of [-0.95, 0.35]) p.push(...insul(x, roofY(k, x) - 0.02, z));
  p.push([box(1.1, 0.08, 0.12), '#4b5567', 0, b, -0.95], [box(1.1, 0.08, 0.12), '#4b5567', 0, b, 0.35], quer(0.56, 0.07, '#2b3242', b + 0.02, FUSS)); for (const x of [-0.36, 0.36]) stange(p, x, b, -0.95, x, b, 0.35, 0.05); for (const x of [-0.24, 0.24]) p.push([box(0.05, 0.22, 0.24), '#39434f', x, b + 0.02, FUSS]);
  stange(p, 0.2, b, -0.85, 0.2, b + 0.02, 0.1, 0.045, '#8d97a4'); // Hubfeder
  stange(u, 0, 0, 0, 0, l1, 0, 0.078); stange(u, 0.13, 0.05, 0.16, 0.07, l1 - 0.06, 0.1, 0.024, '#8d97a4'); u.push(quer(0.3, 0.1, '#2b3242', l1), quer(0.36, 0.045, '#8d97a4', l1));
  stange(o, 0, 0, 0, 0, l2, 0, 0.055); stange(o, 0.09, 0.1, -0.1, 0.05, l2 - 0.02, -0.05, 0.02, '#8d97a4'); o.push(quer(0.66, 0.036, '#39434f', l2));
  // Wippe: Oberkante der beiden Kohleschleifleisten liegt auf y = 0
  for (const z of [-0.16, 0.16]) w.push([box(1.12, 0.045, 0.075), '#39434f', 0, -0.052, z], [box(1.06, 0.03, 0.055), '#17181c', 0, -0.015, z]); for (const x of [-0.31, 0.31]) w.push([box(0.045, 0.05, 0.36), '#5a6475', x, -0.085, 0], [new T.CylinderGeometry(0.03, 0.03, 0.12, 8), '#8d97a4', x, -0.11, 0]);
  for (const s of [-1, 1]) for (const z of [-0.16, 0.16]) w.push([new T.TubeGeometry(new T.CatmullRomCurve3([[0.53, -0.03, 0], [0.7, -0.045, 0], [0.83, -0.11, 0], [0.9, -0.25, 0]].map(([x, yy]) => new T.Vector3(x * s, yy, z))), 10, 0.024, 7), '#ff9a3c']);
  if (!k.berg) for (const x of [-1, 1]) { // Schallschutz: schraeg auslaufende Seitenwaende
    const s = new T.Shape(), c = k.dach || col[0]; s.moveTo(-2.5, 0); s.lineTo(2.5, 0); s.lineTo(1.75, 0.6); s.quadraticCurveTo(1.68, 0.66, 1.56, 0.66); s.lineTo(-1.56, 0.66); s.quadraticCurveTo(-1.68, 0.66, -1.75, 0.6); s.closePath();
    const X = k.half * 0.76, g = new T.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1 }).rotateY(-Math.PI / 2); p.push([g, tone(c, 0.95), x * X + 0.025, roofY(k, X) - 0.08, -0.4]);
    for (const z of [-1.1, 0, 1.1]) p.push([box(0.05, 0.5, 0.07), tone(c, 0.6), x * (X - 0.05), roofY(k, X) + 0.14, z - 0.4]);
  }
  return [p, u, o, w].map(l => merge(l));
}
function mountPantograph(k, parts, z) {
  const g = new T.Group(), [, u, o, w] = parts.map(q => { const m = new T.Mesh(q, dark); g.add(m); return m; }), b = k.roof + 0.38; g.position.z = z; w.position.z = KOPF;
  g.userData.stell = h => { const dy = h - 0.11 - b, dz = KOPF - FUSS, d = Math.min(Math.hypot(dy, dz), ARM[0] + ARM[1] - 0.02), a = Math.atan2(dz, dy) - Math.acos(clamp((d * d + ARM[0] ** 2 - ARM[1] ** 2) / (2 * d * ARM[0]), -1, 1)); u.position.set(0, b, FUSS); u.rotation.x = a; o.position.set(0, b + Math.cos(a) * ARM[0], FUSS + Math.sin(a) * ARM[0]); o.rotation.x = Math.atan2(KOPF - o.position.z, h - 0.11 - o.position.y); w.position.y = h; };
  g.userData.stell(DRAHT[k.line]); return g;
}

// Scheinwerfer in die Aussenhaut eingelassen: Achsen aus Laengs- und Umfangsrichtung der Oberflaeche
function cabLights(to, k, z0, last) {
  for (const s of [-1, 1]) {
    const [t, hgt] = k.lamp, f = hgt * Math.PI / 2, at = (tt, ff = f) => { const [x, y] = skin(k, tt, ff, true); return new T.Vector3(x * s, y, z0 + tt * k.nose); }, dt = 0.45 / k.nose, g = new T.Group();
    const az = at(t + dt).sub(at(t - dt)).normalize(), ax = at(t, f + 0.05).sub(at(t, f - 0.05)).normalize(), ay = new T.Vector3().crossVectors(az, ax).normalize(); if (ay.y < 0) ay.negate(); ax.crossVectors(ay, az).normalize();
    const h = new T.Mesh(new T.SphereGeometry(1, 22, 14), housing), l = new T.Mesh(new T.SphereGeometry(1, 18, 12), last ? tailMat : lampMat), bg = k.big || 1;
    h.scale.set(0.17 * bg, 0.05 * bg * bg, 0.5 / Math.sqrt(bg)); l.scale.set(0.095 * bg, 0.05 * bg * bg, 0.27 / Math.sqrt(bg)); l.position.set(0, 0.012 * bg * bg, 0.1 / bg);
    if (k.kind === 'round') { h.scale.set(0.31, 0.1, 0.32); l.scale.set(0.23, 0.095, 0.23); l.position.set(0, 0.036, 0); }
    g.add(h, l); g.setRotationFromMatrix(new T.Matrix4().makeBasis(ax, ay, az)); g.position.copy(at(t)).addScaledVector(ay, -0.012); to.add(g);
  }
}

// Blick ins Abteil: in den Fensterflaechen wird der Sehstrahl in den Wagen weiterverfolgt (Rueckwand, Decke mit Licht, Boden, zwei Sitzreihen).
// So verschieben sich Sitze und Fahrgaeste beim Vorbeifahren richtig gegeneinander, ohne ein einziges Dreieck mehr
function inside(m, k, tex) {
  const old = m.onBeforeCompile, lv = { value: 0.4 }; m.userData.level = lv; m.userData.seats = tex;
  m.onBeforeCompile = s => {
    old(s); Object.assign(s.uniforms, { uIn: { value: tex }, uCar: { value: new T.Vector4(k.len, k.roof + 0.15, k.half, k.deck === 2 ? 1 : k.berg ? 2 : 0) }, uLv: lv, uNi: mood.night, uSky: skyU.uHor });
    s.vertexShader = 'varying vec3 vLD;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vLD = mat3(inverse(modelMatrix)) * ((modelMatrix * vec4(position, 1.)).xyz - cameraPosition);');
    s.fragmentShader = 'varying vec3 vLD; uniform sampler2D uIn; uniform vec4 uCar; uniform float uLv, uNi; uniform vec3 uSky;\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float wm = texture2D(roughnessMap, vRoughnessMapUv).r; vec3 inC = vec3(0.);
      if (wm > .02) {
        vec3 d = normalize(vLD); float ax = max(abs(d.x), .1), z0 = (vMapUv.x - .5) * uCar.x, y0 = vMapUv.y * uCar.y; vec2 dx = dFdx(vMapUv), dy = dFdy(vMapUv);
        vec2 lim = uCar.w > 1.5 ? vec2(1., 3.2) : uCar.w > .5 ? (y0 > 2.5 ? vec2(2.55, 4.12) : vec2(.85, 2.38)) : vec2(1.15, 3.02), q = vec2(z0, y0) + d.zy * (2. * uCar.z - .3) / ax;
        if (q.y > lim.y) { float t = (lim.y - y0) / max(d.y, .001), x = uCar.z - ax * t; inC = vec3(.86, .82, .74) * (.6 + 1.5 * smoothstep(.2, .12, abs(abs(x) - .62))); }
        else if (q.y < lim.x) { float t = (lim.x - y0) / min(d.y, -.001), x = uCar.z - ax * t; inC = mix(vec3(.2, .24, .33), vec3(.5, .42, .32), smoothstep(.36, .3, abs(x))); }
        else { float w2 = textureGrad(roughnessMap, vec2(q.x / uCar.x + .5, q.y / uCar.y), dx, dy).r; inC = mix(vec3(.66, .6, .5) * (.7 + .3 * (q.y - lim.x)), mix(uSky * 1.5, vec3(.02, .035, .08), uNi), w2); }
        vec4 f = textureGrad(uIn, vec2((z0 + d.z * uCar.z * 1.35 / ax) / uCar.x + .5 + .017, (y0 + d.y * uCar.z * 1.35 / ax) / uCar.y), dx, dy); inC = mix(inC, f.rgb * .5, f.a);
        f = textureGrad(uIn, vec2((z0 + d.z * .3 / ax) / uCar.x + .5, (y0 + d.y * .3 / ax) / uCar.y), dx, dy); inC = mix(inC, f.rgb, f.a);
        inC *= mix(vec3(.8, .92, 1.), vec3(1., .9, .74), clamp(uLv, 0., 1.)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.012, .016, .022), wm);
      }`).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance = mix(totalEmissiveRadiance, inC * uLv, wm);').replace('#include <lights_fragment_maps>', belly);
  };
  m.customProgramCacheKey = () => 'abteil'; return m;
}
// Wagennummer und Zugname neben den Tueren, lesbar auf beiden Seiten
const signs = {};
function plates(k, id, n, nose) {
  const tex = signs[id] ||= texture(512, 128, g => { g.fillStyle = '#0b0e13'; g.fillRect(0, 0, 512, 64); g.fillStyle = '#ffb02e'; g.font = '800 44px "M PLUS Rounded 1c", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(k.name, 256, 35, 490); for (let i = 0; i < 8; i++) { g.fillStyle = '#ffffff'; g.beginPath(); g.arc(32 + i * 64, 96, 30, 0, 7); g.fill(); g.fillStyle = '#17306b'; g.fillText(i + 1, 32 + i * 64, 99); } });
  const mat = signs[id + '*'] ||= new T.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: 0.35, roughness: 0.4, transparent: true, alphaTest: 0.3 }), h = k.len / 2, pos = [], nor = [], uv = [];
  const put = (s, z, y, w, hh, [u0, v0, u1, v1]) => { const ya = y - hh / 2, yb = y + hh / 2, xa = sideX(k, ya) + 0.012, xb = sideX(k, yb) + 0.012, A = [s * xa, ya, z + s * w / 2], B = [s * xa, ya, z - s * w / 2], C = [s * xb, yb, z - s * w / 2], D = [s * xb, yb, z + s * w / 2]; pos.push(...A, ...B, ...C, ...A, ...C, ...D); uv.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1); for (let i = 0; i < 6; i++) nor.push(s, 0, 0); };
  for (const s of [-1, 1]) for (const z of k.berg ? [] : nose ? [-h + 1.35] : [-h + 1.35, h - 1.35]) { put(s, z, 2.62, 1.36, 0.17, [0.03, 0.5, 0.97, 1]); put(s, z, 2.12, 0.42, 0.42, [n / 8, 0, (n + 1) / 8, 0.5]); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); const o = new T.Mesh(g, mat); o.layers.set(1); o.userData.flat = true; return o;
}

// Fensterlicht neben dem Gleis, nur bei Nacht
const bodenLicht = new T.MeshBasicMaterial({ map: texture(32, 256, (g, w, h) => { const im = g.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const u = x / w, k = (0.55 + 0.45 * Math.cos(y / h * 6.2832 * 11)) * Math.pow(Math.sin(Math.min(1, u * 1.02) * Math.PI), 1.4) * Math.min(1, Math.min(y, h - y) / 14), i = (y * w + x) * 4; im.data[i] = 255 * k; im.data[i + 1] = 214 * k; im.data[i + 2] = 150 * k; im.data[i + 3] = 255; } g.putImageData(im, 0, 0); }), blending: T.AdditiveBlending, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }); bodenLicht.visible = false;

// lite: Zug fuer den Gegenverkehr, ohne bewegliche Tueren
export function buildTrain(id, col, { lite = false } = {}) {
  const k = TYPES[id], root = new T.Group(), shells = [shell(k, false), shell(k, true)], unders = [under(k, false, col), under(k, true, col)], gap = k.gap || 0.55, fold = bellows(k), pan = pantograph(k, col), folds = [], pans = [];
  const mats = [false, true].map(n => inside(snowy(new T.MeshPhysicalMaterial({ map: paint(k, n, col, 0, !lite), emissiveMap: paint(k, n, col, 1), roughnessMap: paint(k, n, col, 2), emissive: '#ffffff', emissiveIntensity: 0, roughness: 1, metalness: 0.06, clearcoat: lite ? 0 : 0.85, clearcoatRoughness: 0.06 }), 0), k, paint(k, n, col, 3, !lite)));
  const cars = [], doors = [], z0 = k.len / 2 - k.nose;
  for (let i = 0; i < k.cars; i++) {
    const nose = i === 0 || i === k.cars - 1, last = i === k.cars - 1, car = new T.Group(), inner = new T.Group(); if (last) inner.rotation.y = Math.PI; car.add(inner);
    const m = mats[nose ? 1 : 0], body = new T.Mesh(shells[nose ? 1 : 0], m); body.customDepthMaterial = slim; inner.add(body, unders[nose ? 1 : 0].clone());
    if (k.berg ? i === 0 : i === 1 || i === 4) { const p = mountPantograph(k, pan, k.berg ? -5.62 : 0); inner.add(p); pans.push([p, i]); }
    if (nose && k.berg) for (const [x, y] of [[-0.85, 1.05], [0.85, 1.05], [0, 3.22]]) { const r = new T.Mesh(new T.CylinderGeometry(0.21, 0.21, 0.08, 20), housing), l = new T.Mesh(new T.CylinderGeometry(0.15, 0.15, 0.12, 18), last ? tailMat : lampMat), z = k.len / 2 + (y > 2 ? 0 : 0.03); r.rotation.x = l.rotation.x = Math.PI / 2; r.position.set(x, y, z - 0.01); l.position.set(x, y, z); inner.add(r, l); }
    if (nose && !k.berg) cabLights(inner, k, z0, last); if (i) { const b = new T.Mesh(fold, bellowsMat()); b.position.z = k.len / 2 - 0.03; b.userData.flat = true; b.receiveShadow = true; car.add(b); folds.push(b); }
    if (!lite && !k.berg) inner.add(plates(k, id, i, nose));
    if (!lite) for (const z of nose ? k.ends : k.mids) for (const side of [-1, 1]) {
      const room = new T.Mesh(doorSkin(k, side, z, 0.007, true), roomMat), leaf = new T.Mesh(doorSkin(k, side, z, 0.014), m), x = k.half + 0.015; room.visible = false; room.userData.flat = leaf.userData.innen = true; inner.add(room, leaf);
      if (last ? side < 0 : side > 0) doors.push({ leaf, room, z, car, o: 0, dir: z > 0 ? -1 : 1, local: new T.Vector3(side * x, 1.2, z), inner }); // aussen = Bahnsteigseite
    }
    { const m = new T.Mesh(new T.PlaneGeometry(k.half * 2.1, k.len + 0.4).rotateX(-Math.PI / 2), underShade); m.position.y = k.berg ? -0.17 : -0.29; m.renderOrder = 1; m.userData.flat = true; inner.add(m); }
    if (!k.berg) { const g = new T.PlaneGeometry(2.3, k.len - (nose ? k.nose : 1)).rotateX(-Math.PI / 2); for (const s of [-1, 1]) { const o = new T.Mesh(g, bodenLicht); o.position.set(s * (k.half + 1.15), -0.24, nose ? -k.nose / 2 : 0); o.userData.flat = true; o.renderOrder = 2; o.layers.set(1); inner.add(o); } }
    car.traverse(o => { if (o.isMesh && !o.userData.flat) { o.castShadow = !o.userData.innen; o.receiveShadow = true; } }); root.add(car); cars.push(car);
  }
  const P = new T.Vector3(), Q = new T.Vector3(), M = new T.Matrix4(), M2 = new T.Matrix4(), I = new T.Quaternion(), length = k.cars * k.len + (k.cars - 1) * gap;
  return {
    id, k, root, cars, doors, mats, length,
    place(line, s, dir = 1, off = 0) { cars.forEach((car, i) => { const c = i * (k.len + gap) + k.len / 2; line.at(s - dir * (c - k.bogie), off, 0, P); line.at(s - dir * (c + k.bogie), off, 0, Q); car.position.copy(P).add(Q).multiplyScalar(0.5); car.lookAt(P); car.updateMatrix(); });
      folds.forEach((b, i) => { M.copy(cars[i + 1].matrix).multiply(M2.makeTranslation(0, 0, k.len / 2 - 0.03)).invert(); b.material.userData.B.value.copy(M).multiply(cars[i].matrix).multiply(M2.makeTranslation(0, 0, 0.03 - k.len / 2)); });
      for (const [p, i] of pans) { const car = cars[i], z = p.position.z + KOPF; I.copy(car.quaternion).invert(); let q = s - dir * (i * (k.len + gap) + k.len / 2 - z); for (let n = 0; n < 3; n++) { line.at(q, off, DRAHT[k.line], P).sub(car.position).applyQuaternion(I); q += dir * (z - P.z); } p.userData.stell(P.y); p.userData.seitlich = P.x; } },
    setDoors(o) { for (const d of doors) { if (d.o === o) continue; d.o = o; d.room.visible = o > 0.004; d.leaf.visible = o < 0.996; const h = d.dir * o * 1.04, a = Math.max(-0.52, -0.52 + h), b = Math.min(0.52, 0.52 + h), p = d.leaf.geometry.attributes.position, uv = d.leaf.geometry.attributes.uv; for (let i = 0; i < p.count; i++) { const z = d.z + (i % 2 ? b : a); p.setZ(i, z); uv.setX(i, (z - h + k.len / 2) / k.len); } p.needsUpdate = uv.needsUpdate = true; } },
    setGlow(n) { bodenLicht.visible = n > 0.05; bodenLicht.color.setScalar(n * 0.42); for (const m of mats) { m.emissiveIntensity = n; m.userData.level.value = lerp(0.42, 1.35, clamp(n / 1.6)); } },
    lampPos(i, out) { const f = k.lamp[1] * Math.PI / 2, [x, y] = k.berg ? [0.85, 1.05] : skin(k, k.lamp[0] + 0.05, f, true); return cars[0].localToWorld(out.set((i ? 1 : -1) * x, y + 0.04, k.berg ? k.len / 2 + 0.2 : z0 + (k.lamp[0] + 0.06) * k.nose)); },
    dispose() { const used = new Set(); root.traverse(o => { if (o.geometry) used.add(o.geometry); }); used.forEach(g => g.dispose()); mats.forEach(m => { m.map.dispose(); m.emissiveMap.dispose(); m.roughnessMap.dispose(); m.userData.seats.dispose(); m.dispose(); }); folds.forEach(b => b.material.dispose()); root.removeFromParent(); },
  };
}

// Bild vom Zug fuer die Auswahlkarten: kurz auf die Leinwand zeichnen und abkopieren
export function portrait(renderer, id, col, env) {
  const k = TYPES[id], berg = k.berg, s = new T.Scene(), cam = new T.PerspectiveCamera(berg ? 15 : 17, 2, 0.1, 300), z = k.len / 2, col1 = [paint(k, true, col, 0), paint(k, false, col, 0)];
  s.environment = env; s.environmentIntensity = 0.7; s.add(new T.HemisphereLight('#ffffff', '#9fb4d0', 1)); const l = new T.DirectionalLight('#fff', 2.6); l.position.set(12, 18, 16); s.add(l);
  [true, false].forEach((n, i) => { const c = new T.Group(); c.position.z = -i * (k.len + 0.55); c.add(new T.Mesh(shell(k, n), new T.MeshPhysicalMaterial({ map: col1[i], roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.08 })), under(k, n, col)); if (i) { const b = new T.Mesh(bellows(k).scale(1, 1, 0.61), dark); b.position.z = k.len / 2 - 0.03; c.add(b); } s.add(c); });
  if (!berg) cabLights(s, k, z - k.nose, false);
  { const sw = []; for (let i = 0; i < 44; i++) sw.push([box(2.5, 0.12, 0.34), '#8d949c', 0, -0.33, z + 3 - i * 0.95]); const L = 46, g = merge([[box(3.3, 0.16, L), '#c3cad2', 0, -0.44, z + 4 - L / 2], ...sw, ...[-0.72, 0.72].map(x => [box(0.1, 0.16, L), '#5d6671', x, -0.22, z + 4 - L / 2])]); s.add(new T.Mesh(g, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }))); const sh = new T.Mesh(new T.PlaneGeometry(k.half * 2.3, L).rotateX(-Math.PI / 2), underShade); sh.position.set(0, -0.2, z - 1.5 - L / 2); s.add(sh); }
  cam.position.set(berg ? 17 : 19, berg ? 5 : 6, z + (berg ? 19 : 21)); cam.lookAt(0, berg ? 2 : 1.9, z - (berg ? 6.6 : 9.4));
  renderer.setPixelRatio(1); renderer.setSize(560, 280, false); renderer.setRenderTarget(null); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(s, cam);
  const c = canvas(560, 280, g => g.drawImage(renderer.domElement, 0, 0)); col1.forEach(t => t.dispose());
  const shared = [dark, lampMat, housing, tailMat, roomMat, underShade]; s.traverse(o => { if (o.isMesh) { o.geometry.dispose(); if (!shared.includes(o.material)) o.material.dispose(); } });
  return c;
}
