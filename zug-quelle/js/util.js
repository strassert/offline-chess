// Gemeinsame Helfer: Mathe, Rauschen, Gleis-Kurve, Geometrie-Bau
import * as T from './three.js';

export const lerp = (a, b, k) => a + (b - a) * k;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
export const mod = (a, n) => ((a % n) + n) % n;

// Zufall mit festem Startwert, damit die Welt immer gleich aussieht
export function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
export function noise(x, z) {
  const i = Math.floor(x), j = Math.floor(z), u = smooth(0, 1, x - i), v = smooth(0, 1, z - j);
  return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v);
}
export const fbm = (x, z) => noise(x, z) * 0.55 + noise(x * 2.1 + 7, z * 2.1 + 3) * 0.29 + noise(x * 4.3 + 1, z * 4.3 + 9) * 0.16;

// Geschlossene Strecke, gleichmaessig abgetastet. s = Meter entlang der Strecke.
export class Line {
  constructor(points, n) {
    const c = new T.CatmullRomCurve3(points, true, 'centripetal');
    c.arcLengthDivisions = n * 3;
    this.n = n;
    this.L = c.getLength();
    this.p = c.getSpacedPoints(n).slice(0, n);
    this.finish();
  }
  finish() {
    const { n, p } = this;
    this.t = p.map((_, i) => p[(i + 1) % n].clone().sub(p[(i - 1 + n) % n]).normalize());
    this.nrm = this.t.map(t => new T.Vector3(t.z, 0, -t.x).normalize());
  }
  // Punkt bei s, seitlich um off versetzt (+ = aussen/links), um up angehoben
  at(s, off = 0, up = 0, out = new T.Vector3()) {
    const f = mod(s, this.L) / this.L * this.n, i = Math.floor(f) % this.n, j = (i + 1) % this.n, k = f - Math.floor(f);
    const a = this.p[i], b = this.p[j], m = this.nrm[i], q = this.nrm[j];
    return out.set(lerp(a.x, b.x, k) + lerp(m.x, q.x, k) * off, lerp(a.y, b.y, k) + up, lerp(a.z, b.z, k) + lerp(m.z, q.z, k) * off);
  }
  dir(s, out = new T.Vector3()) {
    const f = mod(s, this.L) / this.L * this.n, i = Math.floor(f) % this.n;
    return out.copy(this.t[i]).lerp(this.t[(i + 1) % this.n], f - Math.floor(f)).normalize();
  }
  side(s, out = new T.Vector3()) {
    const f = mod(s, this.L) / this.L * this.n, i = Math.floor(f) % this.n;
    return out.copy(this.nrm[i]).lerp(this.nrm[(i + 1) % this.n], f - Math.floor(f)).normalize();
  }
  near(x, z, stride = 4) {
    let best = 1e12, bi = 0;
    for (let i = 0; i < this.n; i += stride) {
      const p = this.p[i], dx = p.x - x, dz = p.z - z, d = dx * dx + dz * dz;
      if (d < best) { best = d; bi = i; }
    }
    // genau nachfassen: naechster Punkt auf den zwei angrenzenden Stuecken
    if (stride > 1) for (let q = bi - stride, e = bi + stride; q <= e; q++) { const i = mod(q, this.n), p = this.p[i], d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < best) { best = d; bi = i; } }
    const p = this.p[bi], t = this.t[bi], along = clamp(((x - p.x) * t.x + (z - p.z) * t.z) / (t.x * t.x + t.z * t.z), -this.L / this.n, this.L / this.n);
    return { d: Math.sqrt(best), i: bi, s: bi / this.n * this.L + along, y: p.y + t.y * along };
  }
  sOf(x, z) { return this.near(x, z, 1).s; }
}

// Querschnitt (Kanten [x1,y1,x2,y2], x = links/aussen) entlang der Strecke ziehen
export function sweep(line, edges, { from = 0, to = line.L, step = 5, uvLen = 5, off = 0 } = {}) {
  const n = Math.max(2, Math.ceil((to - from) / step)), pos = [], nor = [], uv = [], idx = [];
  const P = new T.Vector3(), N = new T.Vector3();
  for (const [x1, y1, x2, y2] of edges) {
    const base = pos.length / 3, len = Math.hypot(x2 - x1, y2 - y1), nx = -(y2 - y1) / len, ny = (x2 - x1) / len;
    for (let i = 0; i <= n; i++) {
      const s = from + (to - from) * i / n;
      line.side(s, N);
      line.at(s, off + x1, y1, P); pos.push(P.x, P.y, P.z);
      line.at(s, off + x2, y2, P); pos.push(P.x, P.y, P.z);
      nor.push(N.x * nx, ny, N.z * nx, N.x * nx, ny, N.z * nx);
      uv.push(0, s / uvLen, 1, s / uvLen);
      if (i < n) { const a = base + i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

// Mehrere Grundkoerper zu einem verschmelzen, Farbe je Teil: [geometrie, farbe, x,y,z, rx,ry,rz]
export function merge(parts) {
  let n = 0; for (const [g] of parts) n += g.index ? g.index.count : g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), uvs = new Float32Array(n * 2), c = new T.Color(), m = new T.Matrix4(), e = new T.Euler(); let v = 0;
  for (const [geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0] of parts) {
    const M = m.makeRotationFromEuler(e.set(rx, ry, rz)).elements, I = geo.index?.array, A = geo.attributes, P = A.position.array, N = A.normal.array, U = A.uv?.array, k = I ? I.length : P.length / 3;
    c.set(color);
    for (let i = 0; i < k; i++, v++) {
      const q = I ? I[i] : i, a = q * 3, o = v * 3, px = P[a], py = P[a + 1], pz = P[a + 2], nx = N[a], ny = N[a + 1], nz = N[a + 2];
      pos[o] = M[0] * px + M[4] * py + M[8] * pz + x; pos[o + 1] = M[1] * px + M[5] * py + M[9] * pz + y; pos[o + 2] = M[2] * px + M[6] * py + M[10] * pz + z;
      nor[o] = M[0] * nx + M[4] * ny + M[8] * nz; nor[o + 1] = M[1] * nx + M[5] * ny + M[9] * nz; nor[o + 2] = M[2] * nx + M[6] * ny + M[10] * nz;
      col[o] = c.r; col[o + 1] = c.g; col[o + 2] = c.b; if (U) { uvs[v * 2] = U[q * 2]; uvs[v * 2 + 1] = U[q * 2 + 1]; }
    }
  }
  const g = new T.BufferGeometry();
  for (const [k, a, d] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 3], ['uv', uvs, 2]]) g.setAttribute(k, new T.BufferAttribute(a, d));
  return g;
}

export const box = (w, h, d) => new T.BoxGeometry(w, h, d);

export function canvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  return c;
}
export function texture(w, h, draw, { srgb = true, repeat = false, aniso = 8 } = {}) {
  const t = new T.CanvasTexture(canvas(w, h, draw));
  if (srgb) t.colorSpace = T.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = T.RepeatWrapping;
  t.anisotropy = aniso;
  return t;
}

// Globale Stimmung, von allen Materialien geteilt
export const mood = { snow: { value: 0 }, night: { value: 0 }, rain: { value: 0 }, time: { value: 0 } };
// Licht von unten kommt vom hellen Boden zurueck: Unterseiten sind grau statt gruenlich dunkel
const UNTEN = `#include <lights_fragment_maps>
 { float dn = smoothstep(.3, -.6, wn.y); irradiance = mix(irradiance, vec3(dot(irradiance, vec3(.3, .4, .3))) * vec3(1.16, 1.12, 1.06), dn); iblIrradiance = mix(iblIrradiance, vec3(dot(iblIrradiance, vec3(.3, .4, .3))) * vec3(1.16, 1.12, 1.06), dn); }`;

// Material mit Wetter. amount: Schnee auf Oberseiten, wind: Blaetter wiegen sich, uv: Textur bleibt bei jeder Hausgroesse gleich gross,
// frost: 1 Nadelbaum (innen dunkel, aussen weiss), 2 Laub und Blueten (im Winter kahl und bereift), wet: dunkler Rand an der Wasserlinie
export function snowy(mat, amount = 1, { wind = 0, uv = null, frost = 0, wet = 0 } = {}) {
  mat.onBeforeCompile = s => {
    s.uniforms.uSnow = mood.snow; s.uniforms.uTime = mood.time; s.uniforms.uRain = mood.rain;
    // Blattkarten: Rueckseite bekommt dieselbe Beleuchtung wie die Vorderseite
    if (wind) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
    if (wind) s.vertexShader = 'uniform float uTime;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
      { float ph = instanceMatrix[3].x * .13 + instanceMatrix[3].z * .17, k = max(position.y, 0.) * ${wind.toFixed(4)}; transformed.x += sin(uTime * 1.5 + ph + position.y * .3) * k; transformed.z += cos(uTime * 1.1 + ph * 1.3 + position.x * .4) * k * .7; }
      #endif`);
    if (uv) s.vertexShader = s.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
      #ifdef USE_INSTANCING
      { vec3 q = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)); vec2 k = abs(normal.y) > .5 ? vec2(0.) : vec2(abs(normal.x) > .5 ? q.z : q.x, q.y) / vec2(${uv[0].toFixed(1)}, ${uv[1].toFixed(1)}); k = max(floor(k * ${uv[2].toFixed(1)} + .5) / ${uv[2].toFixed(1)}, vec2(0.)); vec2 ver = floor(fract(sin(vec2(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233)), dot(instanceMatrix[3].xz, vec2(39.346, 11.135)))) * 43758.5453) * ${uv[2].toFixed(1)}) / ${uv[2].toFixed(1)}; vMapUv = uv * k + ver + .0005; vEmissiveMapUv = vMapUv;
      #ifdef USE_NORMALMAP
      vNormalMapUv = vMapUv;
      #endif
      #ifdef USE_ROUGHNESSMAP
      vRoughnessMapUv = vMapUv;
      #endif
      #ifdef USE_METALNESSMAP
      vMetalnessMapUv = vMapUv;
      #endif
      }
      #endif`);
    if (wet) s.vertexShader = 'varying float vWy;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
      vWy = (modelMatrix * instanceMatrix * vec4(position, 1.)).y;
      #else
      vWy = (modelMatrix * vec4(position, 1.)).y;
      #endif`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uSnow, uRain;' + (wet ? '\nvarying float vWy;' : ''))
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${wet ? 'diffuseColor.rgb *= mix(vec3(.36, .42, .38), vec3(1.), smoothstep(.12, .5, vWy)); diffuseColor.rgb *= mix(.82, 1., smoothstep(.4, 4., vWy));' : ''}
        vec3 wn = normalize((vec4(vNormal, 0.) * viewMatrix).xyz);
        ${frost ? `{ float m = smoothstep(${frost === 1 ? '.74, 1.02' : '.55, 1.'}, vColor.r); ${frost === 1 ? '' : 'm = max(m * .7, smoothstep(-.25, .5, wn.y + vColor.r * .5 - .35));'} vec3 base = ${frost === 1 ? 'diffuseColor.rgb * vec3(.5, .72, .78)' : 'vec3(.3, .265, .25) * (.6 + diffuseColor.g)'}; diffuseColor.rgb = mix(diffuseColor.rgb, mix(base, vec3(.84, .9, .97), m * ${frost === 1 ? '.78' : '.92'}), uSnow); }`
    : `diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86, .92, 1.), uSnow * smoothstep(.45, .85, wn.y) * ${amount.toFixed(2)});`}
        diffuseColor.rgb *= 1. - uRain * ${wind || frost ? '.12' : '.26 * smoothstep(-.1, .8, wn.y)'};`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, roughnessFactor * .42, uRain * smoothstep(.55, .95, wn.y));')
      .replace('#include <lights_fragment_maps>', UNTEN);
  };
  mat.customProgramCacheKey = () => 'snow' + [amount, wind, uv, frost, wet];
  return mat;
}
