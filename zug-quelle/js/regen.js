// Regen: Striche rund um die Kamera, Tropfen auf der Scheibe, Regenbogen danach
import * as T from './three.js';
import { clamp, rng, smooth } from './util.js';

export function regen(scene, touch) {
  const n = touch ? 1500 : 3000, q = rng(9), p = new Float32Array(n * 6), e = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const a = [q() * 48, q() * 34, q() * 48]; for (const k of [0, 1]) { p.set(a, i * 6 + k * 3); e[i * 2 + k] = k; } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('ende', new T.BufferAttribute(e, 1));
  const u = { uC: { value: new T.Vector3() }, uV: { value: new T.Vector3(0, -0.8, 0) }, uT: { value: 0 }, uA: { value: 0 }, uF: { value: new T.Color('#e6f0fa') } };
  const m = new T.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, vertexShader: `attribute float ende; uniform vec3 uC, uV; uniform float uT; varying float vA;
    void main(){ vec3 B = vec3(48., 34., 48.), p = position; p.y -= uT * (15. + 5. * fract(position.x * 7.13)); p = uC + mod(p - uC, B) - B * .5; float d = distance(p, uC); vA = smoothstep(24., 12., d) * smoothstep(1.2, 4., d) * (1. - ende * .75); gl_Position = projectionMatrix * viewMatrix * vec4(p + uV * ende, 1.); }`,
    fragmentShader: 'uniform float uA; uniform vec3 uF; varying float vA; void main(){ gl_FragColor = vec4(uF, vA * uA); }' });
  const l = new T.LineSegments(g, m); l.frustumCulled = false; l.visible = false; l.layers.set(1); l.renderOrder = 8; scene.add(l);
  // Regenbogen: sieben Baender mit weichen Raendern
  const bg = new T.RingGeometry(212, 240, 90, 14, 0, Math.PI), a = bg.attributes.position, c = new Float32Array(a.count * 4), f = ['#8a4fd8', '#4a5ee0', '#2ba6e8', '#35c45e', '#ffe23f', '#ff9330', '#f03a3a'].map(x => new T.Color(x)), t = new T.Color(); for (let i = 0; i < a.count; i++) { const k = (Math.hypot(a.getX(i), a.getY(i)) - 212) / 28, s = clamp(k * 8 - 1, 0, 5.999), j = Math.floor(s); t.copy(f[j]).lerp(f[j + 1], s - j); c.set([t.r, t.g, t.b, smooth(0, 0.16, k) * smooth(1, 0.84, k)], i * 4); } bg.setAttribute('color', new T.BufferAttribute(c, 4));
  const bogen = new T.Mesh(bg, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false, fog: false, side: T.DoubleSide, toneMapped: false })); bogen.visible = false; bogen.renderOrder = 1; bogen.frustumCulled = false; scene.add(bogen);
  const alt = new T.Vector3(1e9, 0, 0), v = new T.Vector3(), ri = new T.Vector3(); let rest = 0;
  // Tropfen fuer Fuehrerstand und Seitenfenster
  const blatt = (menge, r0, r1, lauf) => { const S = 420, k = document.createElement('canvas'); k.width = k.height = S; const x = k.getContext('2d'), w = rng(menge); for (let i = 0; i < menge; i++) { const r = r0 + w() * w() * (r1 - r0), X = r + w() * (S - 2 * r), Y = r * 1.4 + w() * (S - 2.8 * r), h = r * (1.1 + w() * 0.5); if (lauf && r > r1 * 0.35) { const s = x.createLinearGradient(0, Y - h * 9, 0, Y); s.addColorStop(0, 'rgba(255,255,255,0)'); s.addColorStop(1, 'rgba(235,245,255,.28)'); x.fillStyle = s; x.fillRect(X - r * 0.4, Math.max(0, Y - h * 9), r * 0.8, Math.min(Y, h * 9)); } const o = x.createRadialGradient(X, Y - h * 0.3, r * 0.1, X, Y, h); o.addColorStop(0, 'rgba(200,220,240,.12)'); o.addColorStop(0.7, 'rgba(60,85,120,.3)'); o.addColorStop(1, 'rgba(240,248,255,.6)'); x.fillStyle = o; x.beginPath(); x.ellipse(X, Y, r, h, 0, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,.9)'; x.beginPath(); x.ellipse(X - r * 0.35, Y - h * 0.4, r * 0.22, r * 0.3, 0.5, 0, 7); x.fill(); } return `url(${k.toDataURL()})`; };
  let gemalt = false; const malen = () => { if (gemalt) return; gemalt = true; const a1 = blatt(120, 1.5, 5, false), a2 = blatt(26, 3, 8, true); for (const d of document.querySelectorAll('.tropfen')) d.style.backgroundImage = a2 + ',' + a1; };
  return {
    l, malen, bogenAn(dir) { rest = 55; ri.copy(dir).setY(0).normalize().applyAxisAngle(new T.Vector3(0, 1, 0), 0.16); },
    tick(dt, t0, cam, k, tun) {
      const an = k * (1 - tun); u.uA.value = an * 0.95; l.visible = an > 0.02; u.uT.value = t0; v.copy(cam.position).sub(alt).divideScalar(Math.max(dt, 0.001)); if (alt.x > 1e8 || v.length() > 140) v.set(0, 0, 0); alt.copy(cam.position); u.uC.value.copy(cam.position); u.uV.value.lerp(v.multiplyScalar(-0.5).setY(-17).clampLength(0, 42).multiplyScalar(0.085), 0.2);
      rest = Math.max(0, rest - dt); const b = Math.min(1, rest / 8) * smooth(55, 50, rest) * (1 - k) * (1 - tun); bogen.visible = b > 0.01; bogen.material.opacity = b * 0.62; if (bogen.visible) { bogen.position.copy(cam.position).addScaledVector(ri, 900).setY(cam.position.y - 78); bogen.lookAt(cam.position.x, cam.position.y - 78, cam.position.z); }
    },
  };
}
