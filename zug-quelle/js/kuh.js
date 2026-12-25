// Kuehe: Koerper aus Querschnitten geformt, drei Haltungen. Das Fell malt der Shader, dadurch hat jedes Tier andere Flecken
import * as T from './three.js';
import { box, merge, mood, snowy } from './util.js';

const FELL = '#ff00ff', KOPF = '#ff0080', BEIN = '#ff0000', PI = Math.PI;
const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
// Schlauch durch Querschnitte [x, y, z, halbe Breite, Hoehe nach oben, nach unten]; quer zur Laufrichtung in der y-z-Ebene
function schlauch(S, seg = 14, k = 4) {
  const R = [], pos = [], idx = []; for (let i = 0; i + 1 < S.length; i++) for (let j = 0; j < k; j++) R.push(S[i].map((v, q) => { const w = cr(S[Math.max(0, i - 1)][q], v, S[i + 1][q], S[Math.min(S.length - 1, i + 2)][q], j / k); return q > 2 ? Math.max(0.004, w) : w; })); R.push(S[S.length - 1]);
  R.forEach((r, i) => { const a = R[Math.max(0, i - 1)], b = R[Math.min(R.length - 1, i + 1)], l = Math.hypot(b[1] - a[1], b[2] - a[2]) || 1, ty = (b[1] - a[1]) / l, tz = (b[2] - a[2]) / l; for (let j = 0; j < seg; j++) { const w = j / seg * 2 * PI, c = Math.cos(w), s = Math.sin(w), h = s * (s > 0 ? r[4] : r[5]); pos.push(r[0] + c * r[3], r[1] + tz * h, r[2] - ty * h); if (i) { const p = (i - 1) * seg + j, q = (i - 1) * seg + (j + 1) % seg; idx.push(p, q, p + seg, q, q + seg, p + seg); } } });
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const sp = (r, x = 1, y = 1, z = 1, n = 10) => new T.SphereGeometry(r, n, Math.max(4, Math.round(n * 0.7))).scale(x, y, z), cy = (a, b, h, n = 8) => new T.CylinderGeometry(a, b, h, n);

// art: 0 steht und schaut, 1 grast, 2 liegt. fein: 0 ist die einfache Fassung fuer weiter weg
function kuh(art, fein, glocke) {
  const n = fein ? 18 : 7, k = fein ? 4 : 1, p = [], tief = art === 2 ? -0.6 : 0, dun = '#2b2421', rosa = '#d99a88';
  // Rumpf mit Huefte, Bauch, Widerrist und Brust
  p.push([schlauch([[0, 1.17, -1.02, 0.03, 0.03, 0.03], [0, 1.16, -1.0, 0.13, 0.12, 0.17], [0, 1.14, -0.9, 0.25, 0.23, 0.32], [0, 1.09, -0.7, 0.31, 0.33, 0.36], [0, 1.04, -0.38, 0.335, 0.34, 0.42], [0, 1.0, 0, 0.385, 0.365, 0.45], [0, 1.02, 0.34, 0.355, 0.365, 0.43], [0, 1.06, 0.62, 0.28, 0.375, 0.42], [0, 1.1, 0.82, 0.2, 0.29, 0.38], [0, 1.13, 0.95, 0.1, 0.17, 0.24], [0, 1.14, 0.99, 0.02, 0.03, 0.05]], n, k), FELL, 0, tief]);
  // Hals mit Wamme, danach der Kopf in eigenem Mass (Genick im Nullpunkt, Maul nach vorn)
  const hals = art === 1 ? [[0, 1.14, 0.58, 0.19, 0.24, 0.3], [0, 1.03, 0.92, 0.135, 0.17, 0.23], [0, 0.8, 1.17, 0.1, 0.13, 0.17], [0, 0.55, 1.31, 0.085, 0.11, 0.13], [0, 0.46, 1.35, 0.05, 0.06, 0.07]] : [[0, 1.15, 0.56, 0.19, 0.24, 0.34], [0, 1.27, 0.86, 0.14, 0.18, 0.32], [0, 1.44, 1.08, 0.105, 0.135, 0.22], [0, 1.57, 1.22, 0.09, 0.1, 0.14], [0, 1.6, 1.27, 0.05, 0.05, 0.07]];
  p.push([schlauch(hals, fein ? 14 : 6, k), FELL, 0, tief]);
  const gen = art === 1 ? [0.5, 1.3, 1.36] : [1.6 + tief, 1.2, 0.62], M = new T.Matrix4().makeRotationX(gen[2]).setPosition(0, gen[0], gen[1]), kopf = (g, c, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const f = g.clone().applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, rz)).setPosition(x, y, z)).applyMatrix4(M); p.push([f, c]); };
  kopf(schlauch([[0, 0, -0.07, 0.03, 0.03, 0.04], [0, 0.01, -0.03, 0.09, 0.075, 0.11], [0, 0.015, 0.08, 0.118, 0.085, 0.15], [0, 0.005, 0.2, 0.108, 0.078, 0.145], [0, -0.01, 0.33, 0.076, 0.062, 0.1], [0, -0.02, 0.44, 0.07, 0.055, 0.075], [0, -0.025, 0.5, 0.05, 0.04, 0.05]], fein ? 14 : 6, k), KOPF);
  kopf(schlauch([[0, -0.018, 0.425, 0.06, 0.05, 0.07], [0, -0.022, 0.47, 0.082, 0.058, 0.076], [0, -0.028, 0.52, 0.078, 0.05, 0.066], [0, -0.034, 0.55, 0.045, 0.028, 0.04], [0, -0.034, 0.558, 0.01, 0.006, 0.01]], fein ? 14 : 6, fein ? 3 : 1), rosa);
  for (const s of [-1, 1]) {
    kopf(sp(0.115, 1.15, 0.52, 0.3, fein ? 10 : 6), KOPF, s * 0.2, 0.01, -0.01, 0.2, s * 0.35, s * -0.32);
    if (fein) { kopf(sp(0.085, 1.1, 0.4, 0.2, 8), '#c98f7f', s * 0.205, 0.004, 0.012, 0.2, s * 0.35, s * -0.32); kopf(sp(0.028, 0.6, 1, 1.15), '#17120f', s * 0.105, 0.03, 0.17); kopf(sp(0.007), '#ffffff', s * 0.12, 0.042, 0.18); kopf(sp(0.045, 0.5, 0.35, 1), KOPF, s * 0.098, 0.066, 0.17); kopf(sp(0.017, 0.8, 1, 0.6), '#7a4a42', s * 0.044, -0.005, 0.548, 0.3);
      kopf(new T.TubeGeometry(new T.CatmullRomCurve3([[0.07, 0.05, -0.03], [0.14, 0.09, -0.02], [0.19, 0.15, 0.03], [0.185, 0.22, 0.08]].map(q => new T.Vector3(q[0] * s, q[1], q[2]))), 8, 0.021, 7), '#e4d9c0'); kopf(new T.ConeGeometry(0.021, 0.06, 7), '#3a322c', s * 0.18, 0.245, 0.095, 0.5, 0, s * 0.1); }
    else kopf(new T.ConeGeometry(0.03, 0.2, 4), '#e4d9c0', s * 0.13, 0.13, 0, 0.2, 0, s * -0.6);
  }
  if (fein) { kopf(sp(0.075, 1.1, 0.6, 0.9, 8), KOPF, 0, 0.075, -0.01); kopf(box(0.1, 0.006, 0.02), '#8a4f46', 0, -0.066, 0.536);
    for (const s of [-1, 1]) kopf(box(0.05, 0.06, 0.004), '#ffd23f', s * 0.27, -0.045, 0.03, 0.2, s * 0.35, s * -0.32); } // Ohrmarken
  if (glocke) { const a = art === 1 ? [0.76, 1.19, 0.95] : [1.36 + tief, 1.0, -0.95]; p.push([new T.TorusGeometry(0.155, 0.017, 5, fein ? 18 : 8).scale(0.82, 1.18, 1.5), '#7a2f22', 0, a[0], a[1], a[2]]); const u = art === 1 ? [0.55, 1.02] : [1.02 + tief, 1.06]; p.push([cy(0.045, 0.085, 0.13, fein ? 12 : 6), '#d8a83a', 0, u[0], u[1]], [sp(0.025), '#8a6a24', 0, u[0] - 0.075, u[1]]); }
  // Beine: Schulter, Knie, Roehre, Fessel, Klaue
  const huf = (x, z) => fein ? [-1, 1].map(q => [cy(0.024, 0.036, 0.075, 7).scale(1, 1, 1.45), dun, x + q * 0.026, 0.037, z + 0.018, -0.12]) : [[cy(0.05, 0.06, 0.08, 5), dun, x, 0.04, z]];
  if (art < 2) for (const s of [-1, 1]) {
    const v = s * 0.06, h = s * -0.07, x = s * 0.165, m = fein ? 10 : 5;
    p.push([schlauch([[s * 0.15, 1.08, 0.6, 0.1, 0.17, 0.17], [s * 0.18, 0.82, 0.62, 0.095, 0.125, 0.125], [x, 0.62, 0.63 + v * 0.5, 0.062, 0.075, 0.075], [x, 0.45, 0.635 + v, 0.056, 0.06, 0.06], [x, 0.37, 0.625 + v, 0.04, 0.043, 0.045], [x, 0.2, 0.615 + v, 0.036, 0.04, 0.042], [x, 0.125, 0.615 + v, 0.047, 0.05, 0.052], [x, 0.07, 0.635 + v, 0.044, 0.05, 0.05]], m, fein ? 3 : 1), BEIN], ...huf(x, 0.64 + v));
    p.push([schlauch([[s * 0.15, 1.16, -0.7, 0.14, 0.22, 0.24], [s * 0.2, 0.9, -0.7, 0.115, 0.2, 0.2], [s * 0.19, 0.68, -0.74 + h * 0.5, 0.075, 0.115, 0.11], [x, 0.51, -0.83 + h, 0.052, 0.07, 0.06], [x, 0.4, -0.82 + h, 0.04, 0.047, 0.047], [x, 0.21, -0.785 + h, 0.037, 0.042, 0.042], [x, 0.125, -0.775 + h, 0.047, 0.052, 0.052], [x, 0.07, -0.755 + h, 0.044, 0.05, 0.05]], m, fein ? 3 : 1), BEIN], ...huf(x, -0.75 + h));
  } else for (const s of [-1, 1]) { // liegend: Beine angewinkelt neben dem Bauch
    p.push([schlauch([[s * 0.17, 0.42, 0.55, 0.1, 0.12, 0.14], [s * 0.22, 0.2, 0.82, 0.075, 0.07, 0.08], [s * 0.22, 0.1, 0.95, 0.06, 0.05, 0.06], [s * 0.21, 0.07, 0.8, 0.042, 0.035, 0.04], [s * 0.2, 0.06, 0.6, 0.044, 0.04, 0.04]], fein ? 10 : 5, k > 1 ? 3 : 1), BEIN], [schlauch([[s * 0.2, 0.5, -0.72, 0.15, 0.2, 0.2], [s * 0.34, 0.28, -0.5, 0.12, 0.15, 0.17], [s * 0.42, 0.12, -0.24, 0.07, 0.07, 0.08], [s * 0.42, 0.07, -0.4, 0.045, 0.04, 0.05], [s * 0.43, 0.06, -0.62, 0.042, 0.04, 0.04]], fein ? 10 : 5, k > 1 ? 3 : 1), BEIN], [cy(0.05, 0.055, 0.09, 6).rotateX(PI / 2), dun, s * 0.2, 0.06, 0.55], [cy(0.05, 0.055, 0.09, 6).rotateX(PI / 2), dun, s * 0.43, 0.06, -0.67]); }
  // Euter und Schwanz mit Quaste
  if (art < 2) { p.push([sp(0.2, 0.95, 0.72, 1.15, fein ? 14 : 6), '#e6b3a2', 0, 0.63, -0.52]); if (fein) for (const a of [-1, 1]) for (const b of [-0.6, -0.44]) p.push([cy(0.02, 0.014, 0.08, 6), '#d9917f', a * 0.07, 0.48, b]); }
  p.push([schlauch(art === 2 ? [[0, 0.72, -0.96, 0.035, 0.035, 0.035], [0.05, 0.5, -1.08, 0.022, 0.022, 0.022], [0.2, 0.12, -1.12, 0.016, 0.016, 0.016], [0.34, 0.05, -1.0, 0.014, 0.014, 0.014]] : [[0, 1.33, -0.93, 0.035, 0.04, 0.04], [0, 1.27, -1.06, 0.03, 0.03, 0.03], [0, 1.0, -1.1, 0.02, 0.02, 0.02], [0, 0.62, -1.09, 0.015, 0.015, 0.015]], fein ? 7 : 4, fein ? 4 : 1), FELL], [sp(0.05, 0.8, 2.2, 0.8, fein ? 8 : 5), '#efe6d6', ...(art === 2 ? [0.4, 0.06, -0.94, PI / 2] : [0, 0.52, -1.09])]);
  return merge(p);
}
// Fell: ein Drittel Fleckvieh mit weissem Kopf, ein Drittel schwarzbunt, der Rest braun mit hellem Bauch
export const fellMat = () => {
  const m = snowy(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, envMapIntensity: 0.6 }), 0.35), alt = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = s => {
    alt(s); s.uniforms.uTime = mood.time;
    s.vertexShader = 'varying vec3 vP; varying float vS; uniform float uTime;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vP = position; vS = 0.;
      #ifdef USE_INSTANCING
      vS = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453);
      #endif
      { float q = smoothstep(-1.03, -1.08, position.z) * max(0., 1.3 - position.y); transformed.x += q * .34 * sin(uTime * (1.5 + vS) + vS * 40.) * smoothstep(-.3, .8, sin(uTime * .37 + vS * 90.)); }`);
    s.fragmentShader = `varying vec3 vP; varying float vS;
      float kh(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float kn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(kh(i), kh(i + vec3(1,0,0)), f.x), mix(kh(i + vec3(0,1,0)), kh(i + vec3(1,1,0)), f.x), f.y), mix(mix(kh(i + vec3(0,0,1)), kh(i + vec3(1,0,1)), f.x), mix(kh(i + vec3(0,1,1)), kh(i + vec3(1,1,1)), f.x), f.y), f.z); }\n` + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      if (vColor.r > .985 && vColor.g < .02) {
        float r = fract(vS * 7.13), w = fract(vS * 31.7), teil = vColor.b; vec3 q = vP * vec3(1.7, 1.9, 1.75) + vec3(vS * 91., vS * 37., vS * 63.), weiss = vec3(.86, .81, .73);
        float f = kn(q) + .28 * kn(q * 2.7) + .07 * kn(q * 9.) - .17, haar = .86 + .28 * kn(vP * vec3(60., 60., 16.)), k; vec3 c;
        if (r < .4) { c = mix(vec3(.42, .14, .05), vec3(.56, .25, .1), w); k = smoothstep(.36, .4, f); if (teil > .1 && teil < .5) k = 0.; else k *= smoothstep(.5, .68, vP.y + .16 * (f - .5)); }
        else if (r < .75) { c = vec3(.028, .024, .024); k = smoothstep(.45, .485, f); if (teil > .1 && teil < .5) k = smoothstep(.022, .035, abs(vP.x + .02 * (f - .5))); else if (teil < .1) k *= smoothstep(.45, .6, vP.y); }
        else { c = mix(vec3(.27, .17, .1), vec3(.4, .27, .17), w); c *= mix(1.35, .92, smoothstep(.55, 1.2, vP.y)); k = 1.; }
        diffuseColor.rgb = mix(weiss, c, k) * haar;
      }
      diffuseColor.rgb *= mix(.62, 1., smoothstep(.1, 1.15, vP.y));`);
  };
  m.customProgramCacheKey = () => 'kuh' + key; return m;
};
// Eine Herde: liste mit x, y, z, r, k. Von jeder Haltung gibt es eine mit und eine ohne Glocke
let teile = null, mat = null;
export function herdeKuehe(inst, liste, { range = 520, nah = 60, layer = 0, ziel = 'kuh' } = {}) {
  teile ||= [[1, 1], [0, 0], [1, 0], [2, 0], [0, 1]].map(([a, g]) => [kuh(a, 1, g), kuh(a, 0, g)]); mat ||= fellMat();
  teile.forEach(([f, e], i) => { const l = liste.filter((_, j) => j % teile.length === i); if (l.length) inst(f, mat, l, { grid: 120, range, layer, fern: e, ab: nah, ziel }); });
}
