// Himmel mit Wolken, Meer mit Spiegelung, und die Nachbearbeitung (Leuchten, weiche Schatten in Ecken)
import * as T from './three.js';
import { mood } from './util.js';

const TOUCH = navigator.maxTouchPoints > 0;
export const skyU = {
  uTop: { value: new T.Color('#2b86e3') }, uHor: { value: new T.Color('#c9e9f8') }, uSunC: { value: new T.Color('#fff1d6') }, uSun: { value: new T.Vector3(0.62, 0.62, 0.48).normalize() },
  uNight: mood.night, uCloud: { value: 0.5 }, uGlow: { value: 0.2 }, uT: { value: 0 }, uMir: { value: 0 }, // uMir: im Spiegelbild sind die Wolken weicher
};
const SKY = `
  uniform vec3 uTop, uHor, uSunC, uSun; uniform float uNight, uCloud, uGlow, uT, uMir;
  float h2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + 1.), f.x), f.y); }
  float fb(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * vn(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= .5; } return s; }
  vec3 skyBase(vec3 n){
    float k = clamp(n.y, 0., 1.); vec3 c = mix(uHor, uTop, pow(smoothstep(-.02, .7, k), .6));
    float s = max(dot(n, uSun), 0.); c += uSunC * (pow(s, 6.) * uGlow + pow(s, 48.) * uGlow * .9) * (1. - uNight * .8);
    return c;
  }
  float puff(vec2 p){ float s = 0., a = .5; for (int i = 0; i < PUFF; i++) { s += a * abs(vn(p) * 2. - 1.); p = mat2(1.7, 1.2, -1.2, 1.7) * p; a *= .5; } return s; }
  float cloud(vec2 p){ return fb(p) - puff(p * 2.6) * .17 + .06; } // grosse Form, am Rand in Ballen aufgeloest
  vec3 stars(vec3 n, float f, float cut, float big){ // jeder Stern mit eigener Lage, Groesse, Farbe und eigenem Funkeln
    vec3 q = n * f, id = floor(q); float h = fract(sin(dot(id, vec3(127.1, 311.7, 74.7))) * 43758.5453); if (h < cut) return vec3(0.);
    float g = fract(h * 917.3), k = fract(h * 5231.7), m = .25 + 1.9 * pow(g, 7.); vec3 o = .5 + .5 * (vec3(k, fract(k * 17.), fract(k * 71.)) - .5);
    return mix(vec3(1., .82, .62), vec3(.72, .84, 1.), k) * m * smoothstep(big * (.6 + g), 0., length(q - id - o)) * (.78 + .22 * sin(uT * (1.5 + 2. * k) + g * 40.)) * 2.6;
  }
  vec3 skyFull(vec3 n){
    vec3 c = skyBase(n); float s = max(dot(n, uSun), 0.), nt = smoothstep(.35, .95, uNight);
    c += (1. - uNight) * uSunC * (pow(s, 1800.) * 14. + pow(s, 320.) * .5);
    if (n.y > .012) {
      float hz = smoothstep(.012, .1, n.y); vec3 nc = vec3(0.);
      if (nt > .01) {
        float mw = dot(n, normalize(vec3(.62, .38, -.68))), bd = exp(-mw * mw * 30.), f = fb(vec2(dot(n, normalize(vec3(.62, -1.8, -.44))), dot(n, normalize(vec3(-.7, 0., -.64)))) * 7. + 5.);
        nc += (stars(n, 210., .988, .3) * .8 + stars(n, 95., .985, .24)) * smoothstep(.04, .22, n.y) + stars(n, 330., .97, .34) * .45 * bd;
        nc += vec3(.3, .34, .56) * bd * smoothstep(.3, .72, f) * .3 * (1. - .75 * smoothstep(.055, .0, abs(mw + (f - .5) * .16)) );
        vec3 md = normalize(vec3(-.5, .42, -.62)); float m = dot(n, md);
        if (m > .985) { vec3 mx = normalize(cross(vec3(0., 1., 0.), md)), my = cross(md, mx); vec2 e = vec2(dot(n, mx), dot(n, my)) / .0385; float rr = length(e), disc = smoothstep(1., .965, rr), sea = smoothstep(.45, .68, fb(e * 1.5 + 4.)), cr = smoothstep(.2, .05, abs(length(fract(e * 2.6 + 2. * vn(e * 3.)) - .5) - .22));
          nc = mix(nc, vec3(1.5, 1.46, 1.3) * (1. - .34 * sea) * (.93 + .1 * cr) * (1. - .28 * rr * rr) * (.94 + .12 * vn(e * 14.)), disc); }
        nc += vec3(.5, .56, .8) * (pow(max(m, 0.), 160.) * .5 + pow(max(m, 0.), 18.) * .07);
        c += nc * nt;
      }
      // hohe Schleierwolken
      vec2 w = n.xz / (n.y + .2) * vec2(.55, 1.5) + vec2(uT * .002, 3.); w += .5 * vec2(vn(w * .7), vn(w * .7 + 9.));
      float ci = smoothstep(.52, .95, fb(w * vec2(1.1, 2.6))) * smoothstep(.03, .3, n.y) * .5 * smoothstep(.05, .4, uCloud); c = mix(c, mix(uHor * 1.05, uSunC, .4) * mix(1.05, .16, uNight), ci);
      // Haufenwolken: oben hell, unten schattig, zur Sonne hin leuchtender Rand
      vec2 p = n.xz / (n.y + .12) * 1.15 + vec2(uT * .004, uT * .0015);
      float d = cloud(p), cov = 1. - uCloud, a = smoothstep(cov, cov + .1, d);
      if (a > .003) {
        vec2 up = normalize(n.xz + .0001); float th = smoothstep(cov, cov + .34, d), l = clamp((d - fb(p - up * .17 + uSun.xz * .1) + .03) * 3.4 + .56, 0., 1.), l2 = clamp((d - cloud(p + uSun.xz * .07)) * 4. + .5, 0., 1.);
        l = clamp(l * .62 + l2 * .5 - th * .16, 0., 1.);
        vec3 lit = mix(mix(uTop, uHor, .6) * .66, mix(vec3(1.), uSunC, .55) * 1.16, l) * mix(1., .2, uNight);
        lit += uSunC * (pow(s, 10.) * .5 + pow(s, 40.) * 1.4 * (1. - th)) * (1. - uNight) * (1. - a * .5);
        c = mix(c, lit, a * hz * (.8 + .2 * th) * mix(.97, .34, uMir));
      }
    }
    return c;
  }`.replace('PUFF', TOUCH ? '3' : '5');
const OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';

export function makeSky() {
  const m = new T.Mesh(new T.SphereGeometry(4200, 32, 20), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: skyU,
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 d; ${SKY} void main(){ gl_FragColor = vec4(skyFull(normalize(d)), 1.); ${OUT} }` }));
  m.frustumCulled = false; m.renderOrder = -1; return m;
}

// ---------- Meer ----------
export function makeSea(normalMap, heightMap, span, fog) {
  const u = { ...skyU, nMap: { value: normalMap }, hMap: { value: heightMap }, uSpan: { value: span }, refl: { value: null }, uMat: { value: new T.Matrix4() }, uUse: { value: 0 }, uDeep: { value: new T.Color('#124a6e') }, uMid: { value: new T.Color('#1f7f9a') }, uShal: { value: new T.Color('#67c9bf') }, uFog: { value: fog.color }, uNear: { value: 1 }, uFar: { value: 2 }, uSnow: mood.snow };
  const mat = new T.ShaderMaterial({ uniforms: u, transparent: true, fog: false,
    vertexShader: 'varying vec3 w; varying vec4 pr; uniform mat4 uMat; void main(){ vec4 q = modelMatrix * vec4(position, 1.); w = q.xyz; pr = uMat * q; gl_Position = projectionMatrix * viewMatrix * q; }',
    fragmentShader: `varying vec3 w; varying vec4 pr; ${SKY}
      uniform sampler2D nMap, hMap, refl; uniform float uSpan, uUse, uNear, uFar, uSnow; uniform vec3 uDeep, uMid, uShal, uFog;
      vec2 nn(vec2 p){ return texture2D(nMap, p).xy * 2. - 1.; }
      void main(){
        vec3 V = cameraPosition - w; float dist = length(V); V /= dist;
        vec2 huv = w.xz / uSpan + .5; float depth = 30.; if (huv.x > 0. && huv.x < 1. && huv.y > 0. && huv.y < 1.) depth = (.75 - texture2D(hMap, huv).r) * 26.;
        depth = mix(depth, 30., smoothstep(.46, .5, max(abs(huv.x - .5), abs(huv.y - .5))));
        float far = smoothstep(60., 900., dist);
        mat2 r1 = mat2(.819, .574, -.574, .819), r2 = mat2(.574, -.819, .819, .574); // Wellenzuege um rund 55 Grad gedreht
        float nah = smoothstep(130., 12., dist); vec2 a = nn(r2 * w.xz / 2.3 + uT * vec2(.07, -.05)) * .38 * nah + nn(r1 * w.xz / 6. + uT * vec2(.05, .03)) * .6 * (1. - far) + nn(r2 * w.xz / 19. - uT * vec2(.018, .024)) + nn(w.xz / 73. + uT * vec2(.009, -.006)) * 1.1;
        vec3 N = normalize(vec3(a.x * .16, 1., a.y * .16) * vec3(mix(1., .45, far), 1., mix(1., .45, far)));
        float F = .025 + .975 * pow(1. - max(dot(N, V), 0.), 5.); F = mix(F, min(F, .62), far);
        vec3 body = mix(uShal, uMid, smoothstep(.2, 4.5, depth)); body = mix(body, uDeep, smoothstep(3.5, 15., depth));
        body *= mix(1., .16, uNight); body += uShal * .1 * max(a.x + a.y, 0.) * (1. - uNight) * (1. - far);
        vec3 R = reflect(-V, N); R.y = abs(R.y); vec3 rc = skyBase(normalize(R + vec3(0, .06, 0)));
        vec4 q = pr; q.xy += N.xz * q.w * vec2(.075, .11); vec4 rt = texture2DProj(refl, q); rc = mix(rc, rt.rgb, uUse);
        vec3 c = mix(body, rc, F);
        vec3 H = normalize(V + uSun); float sp = pow(max(dot(N, H), 0.), mix(420., 160., far)); c += uSunC * sp * mix(5., 1.4, uNight) * (1. - uSnow * .6);
        { vec2 g = r1 * w.xz; g += 1.4 * (vec2(vn(g * .31), vn(g * .31 + 7.)) - .5); float gr = 1. - abs(vn(g * vec2(.17, .52) + uT * vec2(.05, .32)) * 2. - 1.), bo = smoothstep(.86, .99, gr) * smoothstep(.5, .74, vn(g * vec2(.21, .33) + 11. + uT * .16)) * smoothstep(.36, .7, vn(g * 2.7)) * smoothstep(.42, .62, vn(w.xz / 70.)) * smoothstep(520., 60., dist) * smoothstep(4., 9., depth); c = mix(c, vec3(.9, .96, 1.) * mix(1., .2, uNight), bo * .62); } // kleine Schaumkronen
        float n = vn(w.xz * .55 + uT * .25) * .6 + vn(w.xz * 1.9 - uT * .4) * .4, line = sin(depth * 4.2 - uT * 1.1 + n * 3.) * .5 + .5;
        float patchy = smoothstep(.42, .66, vn(w.xz / 26. + 3.)), foam = (smoothstep(1.5, .05, depth) * smoothstep(.42, .8, line * .55 + n * .6) + smoothstep(.35, .02, depth) * .7) * mix(.12, 1., patchy);
        c = mix(c, vec3(.95, .98, 1.) * mix(1., .25, uNight), clamp(foam, 0., 1.) * .85);
        float alpha = clamp(.42 + depth * .32 + foam + F * .6, 0., 1.);
        c = mix(c, uFog, smoothstep(uNear, uFar, dist)); gl_FragColor = vec4(c, alpha); ${OUT} }` });
  const m = new T.Mesh(new T.PlaneGeometry(9000, 9000), mat); m.rotation.x = -Math.PI / 2; m.renderOrder = 2;
  // Spiegelbild: Szene einmal von unten gespiegelt rendern
  const rt = new T.WebGLRenderTarget(512, 288, { type: T.HalfFloatType }), cam = new T.PerspectiveCamera(), rot = new T.Matrix4(), pl = new T.Plane(), cp = new T.Vector4(), qv = new T.Vector4(), look = new T.Vector3(), P = new T.Vector3();
  u.refl.value = rt.texture; cam.layers.set(0);
  m.reflect = (renderer, scene, c) => {
    u.uNear.value = fog.near; u.uFar.value = fog.far; P.setFromMatrixPosition(c.matrixWorld);
    rot.extractRotation(c.matrixWorld); look.set(0, 0, -1).applyMatrix4(rot).add(P);
    cam.position.set(P.x, -P.y, P.z); cam.up.set(0, 1, 0).applyMatrix4(rot); cam.up.y *= -1; cam.lookAt(look.x, -look.y, look.z);
    cam.near = c.near; cam.far = c.far; cam.updateMatrixWorld(); cam.projectionMatrix.copy(c.projectionMatrix);
    u.uMat.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    pl.set(new T.Vector3(0, 1, 0), 0.05).applyMatrix4(cam.matrixWorldInverse); cp.set(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant);
    const e = cam.projectionMatrix.elements; qv.set((Math.sign(cp.x) + e[8]) / e[0], (Math.sign(cp.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); cp.multiplyScalar(2 / cp.dot(qv)); e[2] = cp.x; e[6] = cp.y; e[10] = cp.z + 1; e[14] = cp.w; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    const w = Math.round(renderer.domElement.width * 0.5), h = Math.round(renderer.domElement.height * 0.5); if (rt.width !== w || rt.height !== h) rt.setSize(w, h);
    const sh = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; m.visible = false;
    skyU.uMir.value = 1; renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam); renderer.setRenderTarget(null); skyU.uMir.value = 0; m.visible = true; renderer.shadowMap.autoUpdate = sh; u.uUse.value = 0.92;
  };
  m.plain = () => { u.uUse.value = 0; u.uNear.value = fog.near; u.uFar.value = fog.far; };
  return m;
}

// ---------- Nachbearbeitung ----------
export function makePost(renderer) {
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2)), qs = new T.Scene(), qc = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false; qs.add(quad);
  const vs = 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }', px = new T.Vector2();
  const mk = (fs, u) => new T.ShaderMaterial({ vertexShader: vs, fragmentShader: 'varying vec2 v;' + fs, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false });
  const H = { type: T.HalfFloatType, depthBuffer: false };
  const A = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: 4, depthTexture: new T.DepthTexture(4, 4) }), b1 = new T.WebGLRenderTarget(4, 4, H), b2 = new T.WebGLRenderTarget(4, 4, H), c1 = new T.WebGLRenderTarget(4, 4, H), c2 = new T.WebGLRenderTarget(4, 4, H), ao = new T.WebGLRenderTarget(4, 4, { ...H, minFilter: T.NearestFilter, magFilter: T.NearestFilter });
  const bright = mk('uniform sampler2D t; void main(){ vec3 c = min(texture2D(t, v).rgb, vec3(12.)); float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(1.05, 2.2, l), 1.); }', { t: { value: null } });
  const blur = mk('uniform sampler2D t; uniform vec2 d; void main(){ vec3 c = texture2D(t, v).rgb * .227; for (int i = 1; i < 5; i++) { float w = i == 1 ? .1945 : i == 2 ? .1216 : i == 3 ? .054 : .0162; vec2 o = d * float(i); c += (texture2D(t, v + o).rgb + texture2D(t, v - o).rgb) * w; } gl_FragColor = vec4(c, 1.); }', { t: { value: null }, d: { value: new T.Vector2() } });
  // Ecken dunkler: 12 Proben je Punkt, in jedem 4x4-Feld anders gedreht und danach kantentreu gemittelt
  const occ = mk(`uniform highp sampler2D z; uniform mat4 pi, p; uniform vec2 s;
    vec3 pos(vec2 u){ vec4 q = pi * vec4(vec3(u, texture2D(z, u).r) * 2. - 1., 1.); return q.xyz / q.w; }
    float b2(vec2 a){ return mod(2. * a.x + 3. * a.y, 4.); }
    void main(){ vec2 g = floor(gl_FragCoord.xy), c = (g * 2. + .5) * s; vec3 P = pos(c); if (-P.z > 190.) { gl_FragColor = vec4(1., -P.z, 0., 1.); return; }
      vec3 l = P - pos(c - vec2(2., 0.) * s), r = pos(c + vec2(2., 0.) * s) - P, d = P - pos(c - vec2(0., 2.) * s), u = pos(c + vec2(0., 2.) * s) - P;
      vec3 N = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(d.z) < abs(u.z) ? d : u)); float R = clamp(-P.z * .035, .35, 2.4), o = 0., a = (4. * b2(mod(g, 2.)) + b2(floor(mod(g, 4.) * .5)) + .5) / 16.; vec2 k = vec2(p[0][0], p[1][1]) * .5 / -P.z;
      for (int i = 0; i < 12; i++) { float f = (float(i) + a) / 12., t = a * 6.2832 + float(i) * 2.4; vec3 D = pos((floor((c + vec2(cos(t), sin(t)) * (f * R + .02) * k) / s) + .5) * s) - P; float m = length(D) + .001; o += max(dot(N, D / m) - .12 - .0012 * -P.z, 0.) * smoothstep(R * 1.6, R * .3, m); }
      gl_FragColor = vec4(mix(clamp(1. - o * .22, 0., 1.), 1., smoothstep(120., 190., -P.z)), -P.z, 0., 1.); }`, { z: { value: A.depthTexture }, pi: { value: new T.Matrix4() }, p: { value: new T.Matrix4() }, s: { value: px } });
  const mix = mk(`uniform sampler2D t, b, c, o; uniform highp sampler2D z; uniform vec2 s; uniform mat4 p; uniform float aoK, night;
    void main(){ vec3 q = texture2D(t, v).rgb;
      if (aoK > 0.) { float D = p[3][2] / (texture2D(z, v).r * 2. - 1. + p[2][2]), w = .0001, k = .0001; for (int i = 0; i < 4; i++) for (int j = 0; j < 4; j++) { vec2 e = texture2D(o, v + s * 2. * (vec2(float(i), float(j)) - 1.5)).rg; float g = max(1. - abs(e.y - D) / (.12 + D * .03), .0); k += e.x * g; w += g; } q *= k / w; }
      q += texture2D(b, v).rgb * .3 + texture2D(c, v).rgb * mix(.28, .42, night); gl_FragColor = vec4(q, 1.);
      #include <tonemapping_fragment>
      gl_FragColor.rgb = mix(vec3(dot(gl_FragColor.rgb, vec3(.3, .59, .11))), gl_FragColor.rgb, 1.16); gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * gl_FragColor.rgb * (3. - 2. * gl_FragColor.rgb), .22); vec2 e = v - .5; gl_FragColor.rgb *= 1. - dot(e, e) * .28;
      #include <colorspace_fragment>
    }`, { t: { value: A.texture }, b: { value: b1.texture }, c: { value: c1.texture }, o: { value: ao.texture }, z: { value: A.depthTexture }, p: occ.uniforms.p, s: { value: px }, aoK: { value: 1 }, night: mood.night });
  mix.toneMapped = true;
  const pass = (m, rt) => { quad.material = m; renderer.setRenderTarget(rt); renderer.render(qs, qc); };
  let samples = 4;
  return {
    size(w, h) { A.setSize(w, h); px.set(1 / w, 1 / h); ao.setSize(w >> 1, h >> 1); for (const r of [b1, b2]) r.setSize(w >> 2, h >> 2); for (const r of [c1, c2]) r.setSize(w >> 4, h >> 4); },
    target() { renderer.setRenderTarget(A); },
    samples(n) { if (n !== samples) { samples = n; A.samples = n; A.dispose(); } },
    render(scene, cam, useAo) {
      renderer.setRenderTarget(A); renderer.clear(); renderer.render(scene, cam); const auto = renderer.autoClear; renderer.autoClear = false;
      mix.uniforms.aoK.value = useAo ? 1 : 0; if (useAo) { occ.uniforms.pi.value.copy(cam.projectionMatrixInverse); occ.uniforms.p.value.copy(cam.projectionMatrix); pass(occ, ao); }
      bright.uniforms.t.value = A.texture; pass(bright, b1);
      const bl = (x, y, w, h) => { blur.uniforms.t.value = x.texture; blur.uniforms.d.value.set(w, 0); pass(blur, y); blur.uniforms.t.value = y.texture; blur.uniforms.d.value.set(0, h); pass(blur, x); };
      bl(b1, b2, 1 / b1.width, 1 / b1.height); bright.uniforms.t.value = b1.texture; blur.uniforms.t.value = b1.texture; blur.uniforms.d.value.set(1 / c1.width, 0); pass(blur, c1); bl(c1, c2, 1 / c1.width, 1 / c1.height); bl(c1, c2, 1.6 / c1.width, 1.6 / c1.height);
      pass(mix, null); renderer.autoClear = auto;
    },
  };
}
