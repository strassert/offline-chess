// Spielablauf: Auswahl, Fahren, Bahnhof, Kamera, Stimmung
import * as T from './three.js';
import { lerp, clamp, smooth, mod, texture, mood } from './util.js';
import { makeSky, makePost, skyU } from './sky.js';
import { buildTrain, portrait, TYPES, FAST, colors } from './trains.js';
import { buildWorld, lines, tunnel, STATIONS, ICONS, GAUGE, ground } from './world.js';
import * as snd from './sound.js';

const $ = id => document.getElementById(id);
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const svg = (id, extra = '') => `<svg viewBox="0 0 64 64" ${extra}>${ICONS[id]}</svg>`;

const S = { fahrt: false, id: 'nordlicht', lever: 0, v: 0, s: 0, cam: 0, wetter: 0, stamps: {}, riders: 0, yaw: 0, pitch: 0, door: 'zu', open: 0, at: null, said: null, t: 0 };
try { const m = JSON.parse(localStorage.getItem('zugfahrt') || '{}'); if (TYPES[m.id]) S.id = m.id; } catch { /* ohne Merker */ }
const save = () => { try { localStorage.setItem('zugfahrt', JSON.stringify({ id: S.id })); } catch { /* egal */ } };

let renderer;
try { renderer = new T.WebGLRenderer({ canvas: $('view'), antialias: true, alpha: true, powerPreference: 'high-performance' }); } catch {
  $('fehler').hidden = false; $('fehler').textContent = 'Dieses Gerät kann die 3D-Ansicht leider nicht anzeigen. Bitte auf einem anderen Tablet oder PC öffnen.'; throw new Error('kein WebGL');
}
renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.92;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap;
const scene = new T.Scene(), camera = new T.PerspectiveCamera(48, 1, 0.3, 5200); camera.layers.enable(1);
// Guete: 3 alles, 2 ohne Eckenschatten, 1 ohne Spiegelbild, 0 ohne Nachbearbeitung
let ratio = Math.min(devicePixelRatio || 1, 1.6), guete = (navigator.hardwareConcurrency || 4) >= 6 ? 3 : 2, tick = 0;
let post = null; try { if (renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float')) post = makePost(renderer); } catch { /* ohne Nachbearbeitung */ }
if (!post) guete = Math.min(guete, 0);
function resize() { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); const c = renderer.domElement; post?.size(Math.max(4, c.width), Math.max(4, c.height)); camera.aspect = w / h; lens(); shift(); }
function lens() { const b = !S.fahrt ? 44 : [40, 54, 48, 46][S.cam], h = innerWidth / innerHeight; camera.fov = clamp(b / Math.min(1, Math.max(0.62, h)), b, 68); }
function shift() { const w = innerWidth, h = innerHeight; if (S.fahrt) camera.clearViewOffset(); else camera.setViewOffset(w, h, 0, h * 0.2, w, h); camera.updateProjectionMatrix(); }
function draw() {
  tick++; const sea = world.sea, sm = renderer.shadowMap; world.sicht = [0.5, 0.65, 0.85, 1][guete];
  sm.autoUpdate = false; sm.needsUpdate = false; // Schatten nur einmal je Bild, bei schwachen Geraeten jedes zweite
  if (guete >= 2 && camera.position.z > 240 && !(S.tun > 0.5)) { if (guete === 3 || tick % 2 || !sea.done) { camera.updateMatrixWorld(); sea.reflect(renderer, scene, camera); sea.done = true; } } else sea.plain();
  sm.needsUpdate = guete > 1 || tick % 2 === 0;
  if (guete > 0) post.render(scene, camera, guete === 3); else { renderer.setRenderTarget(null); renderer.render(scene, camera); }
  sm.autoUpdate = true;
}
// Alles einmal uebersetzen und hochladen, damit es unterwegs nicht ruckelt
async function warm() {
  try { if (guete > 0) post.target(); await Promise.race([renderer.compileAsync(scene, camera), new Promise(r => setTimeout(r, 6000))]); } catch { /* dann eben unterwegs */ }
  const back = []; scene.traverse(o => { if (o.isMesh || o.isPoints) { back.push([o, o.frustumCulled]); o.frustumCulled = false; } }); for (const [o] of world.near) o.visible = true;
  draw(); for (const [o, f] of back) o.frustumCulled = f;
}

// ---------- Himmel und Licht ----------
const MOODS = [
  { top: '#165cc4', hor: '#b2d8f0', sun: '#ffeccc', dir: [0.5, 0.62, 0.6], si: 4.6, hi: 0.8, gr: '#8d907c', fog: [700, 4200], env: 0.68, night: 0, snow: 0, cloud: 0.5, glow: 0.16, bo: '#6f8a58' },
  { top: '#3d58a8', hor: '#ffb98a', sun: '#ff9d52', dir: [0.6, 0.32, 0.72], si: 4.6, hi: 1.7, gr: '#8f8790', fog: [450, 3400], env: 1.05, night: 0.22, snow: 0, cloud: 0.54, glow: 0.75, bo: '#7a6a4c' },
  { top: '#0a1645', hor: '#3a5096', sun: '#a9c0ff', dir: [0.42, 0.62, 0.66], si: 2.1, hi: 2.4, gr: '#3a4a78', fog: [380, 2600], env: 1.3, night: 1, snow: 0, cloud: 0.44, glow: 0.05, bo: '#141d2c' },
  { top: '#6f9ac6', hor: '#cbdae8', sun: '#fff0d8', dir: [0.62, 0.42, 0.62], si: 3.5, hi: 0.85, gr: '#9fb4cc', fog: [320, 2700], env: 0.62, night: 0, snow: 1, cloud: 0.68, glow: 0.2, bo: '#c8d2dd' },
];
const sunDir = skyU.uSun.value, sky = makeSky(); scene.add(sky);
scene.fog = new T.Fog('#b9dcf0', 500, 3400);
const hemi = new T.HemisphereLight('#ffffff', '#8fae6a', 1), sun = new T.DirectionalLight('#fff1d6', 3);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.05; sun.shadow.radius = 2.2; sun.shadow.camera.layers.enable(1);
Object.assign(sun.shadow.camera, { left: -90, right: 90, top: 90, bottom: -90, near: 20, far: 520 });
scene.add(hemi, sun, sun.target);
const spot = new T.SpotLight('#ffe9b8', 0, 120, 0.2, 0.9, 1); scene.add(spot, spot.target);
const pm = new T.PMREMGenerator(renderer), envScene = new T.Scene(), envGround = new T.Mesh(new T.CircleGeometry(4000, 24), new T.MeshBasicMaterial());
envGround.rotation.x = -Math.PI / 2; envGround.position.y = -60; envScene.add(new T.Mesh(sky.geometry, sky.material), envGround);
let env, world, moodT = 1, from = MOODS[0];
const c1 = new T.Color(), C = (a, b, k, out) => out.set(a).lerp(c1.set(b), k), v1 = V();
function applyMood(a, b, k) {
  const n = lerp(a.night, b.night, k), L = key => lerp(a[key], b[key], k);
  mood.night.value = n; mood.snow.value = L('snow'); skyU.uCloud.value = L('cloud'); skyU.uGlow.value = L('glow');
  C(a.top, b.top, k, skyU.uTop.value); C(a.hor, b.hor, k, skyU.uHor.value); C(a.hor, b.hor, k, scene.fog.color); C(a.sun, b.sun, k, skyU.uSunC.value); C(a.bo, b.bo, k, envGround.material.color);
  sunDir.set(...a.dir).lerp(v1.set(...b.dir), k).normalize();
  scene.fog.near = lerp(a.fog[0], b.fog[0], k); scene.fog.far = lerp(a.fog[1], b.fog[1], k);
  sun.color.copy(skyU.uSunC.value); sun.intensity = L('si'); hemi.intensity = L('hi'); hemi.color.copy(skyU.uTop.value).lerp(skyU.uHor.value, 0.65); if (n > 0.05 && n < 0.9) hemi.color.lerp(c1.set('#b9c4dc'), 0.55); C(a.gr, b.gr, k, hemi.groundColor);
  scene.environmentIntensity = L('env'); world?.setNight(n); for (const t of allTrains()) t.setGlow(n * 1.6);
}
function bakeEnv() { const old = env; env = pm.fromScene(envScene, 0, 1, 9000); scene.environment = env.texture; old?.dispose(); }

// Glanzlichter der Scheinwerfer, Schneeflocken, Feuerwerk
const glowTex = texture(64, 64, g => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,246,214,.75)'); r.addColorStop(1, 'rgba(255,240,190,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
const beams = [-1, 1].map(() => { const s = new T.Sprite(new T.SpriteMaterial({ map: glowTex, blending: T.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 })); s.scale.setScalar(1.5); scene.add(s); return s; });
const flakes = (() => { const n = 1500, a = new Float32Array(n * 3); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 70; const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(a, 3)); const p = new T.Points(g, new T.PointsMaterial({ map: glowTex, size: 0.42, transparent: true, depthWrite: false, color: '#fff', opacity: 1 })); p.frustumCulled = false; p.visible = false; scene.add(p); return p; })();
const sparks = (() => { const n = 900, g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3).fill(-999), 3)); g.setAttribute('color', new T.BufferAttribute(new Float32Array(n * 3), 3)); const p = new T.Points(g, new T.PointsMaterial({ map: glowTex, size: 3.2, vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending })); p.frustumCulled = false; scene.add(p); return { p, g, n, i: 0, vel: Array.from({ length: n }, () => V()), life: new Float32Array(n) }; })();
function firework(pos) {
  const c = new T.Color().setHSL(Math.random(), 0.95, 0.6), P = sparks.g.attributes.position, K = sparks.g.attributes.color;
  for (let k = 0; k < 110; k++) { const i = sparks.i = (sparks.i + 1) % sparks.n; P.setXYZ(i, pos.x, pos.y, pos.z); sparks.vel[i].randomDirection().multiplyScalar(13 + Math.random() * 9); sparks.life[i] = 1.7 + Math.random() * 0.5; K.setXYZ(i, c.r, c.g, c.b); }
  K.needsUpdate = true; snd.boom();
}
let party = 0;

// ---------- Zuege ----------
let zug = null, bergAi = null, lead = null; const gegen = [];
const allTrains = () => [zug, bergAi, lead?.t, ...gegen.map(g => g.t)].filter(Boolean);
const line = () => lines[TYPES[S.id].line], off = () => (TYPES[S.id].line === 'main' ? GAUGE : 0), T0 = () => zug;
const stopS = st => st.s + T0().length / 2;
const myStations = () => STATIONS.filter(s => s.line === TYPES[S.id].line);
function nextStation() { const L = line().L; let b, bd = 1e9; for (const st of myStations()) { const d = mod(stopS(st) - S.s + 0.6, L) - 0.6; if (d < bd) { bd = d; b = st; } } return { st: b, d: bd }; }
const make = (id, o) => { const t = buildTrain(id, colors(id), o); scene.add(t.root); t.setGlow(mood.night.value * 1.6); return t; };
// Gegenverkehr: drei Zuege auf dem anderen Gleis und einer weit vor uns, jeder ein anderes Modell
function traffic() {
  const pool = FAST.filter(f => f !== S.id), used = () => [lead?.t.id, ...gegen.map(g => g.t.id)], pick = () => { const f = pool.filter(q => !used().includes(q)); return f[Math.floor(Math.random() * f.length)]; }, L = lines.main.L;
  while (gegen.length < 3) gegen.push({ t: make(pick(), { lite: true }), s: L * (gegen.length / 3 + 0.12), v: 50, wait: 0, done: null });
  if (!lead) lead = { t: make(pick(), { lite: true }), s: L * 0.55, v: 55 };
  for (const g of [...gegen, lead]) if (g.t.id === S.id) { g.t.dispose(); g.t = make(pick(), { lite: true }); }
  if (!bergAi) bergAi = { ...make('berg', { lite: true }), s: 0 };
}
function drive2(dt) {
  const L = lines.main.L, mainRide = S.id !== 'berg';
  for (const g of gegen) {
    let want = 62; const others = gegen.filter(o => o !== g), gap = Math.min(...others.map(o => mod(g.s - o.s, L))) - 170;
    if (g.wait > 0) { g.wait -= dt; g.v = 0; continue; }
    let st, d = 1e9; for (const q of STATIONS) if (q.line === 'main') { const e = mod(g.s - (q.s - g.t.length / 2), L); if (e < d) { d = e; st = q; } }
    if (g.done !== st.id && d < 460) { want = Math.sqrt(2 * 5.2 * Math.max(d, 0.02)); if (d < 0.6) { g.wait = 9; g.done = st.id; g.v = 0; continue; } } else if (d > 700 && g.done === st.id) g.done = null;
    if (gap < 260) want = Math.min(want, Math.max(0, (gap - 60) * 0.3));
    g.v += clamp(want - g.v, -9 * dt, 4 * dt); if (want < g.v && d < 460) g.v = Math.max(want, 0.5); g.s = mod(g.s - g.v * dt, L);
  }
  if (mainRide) { const ahead = mod(lead.s - lead.t.length - S.s, L), behind = mod(S.s - zug.length - lead.s, L); let want = 58; if (ahead < 1300) want = Math.max(want, S.v + 14); if (behind < 900) want = Math.min(want, Math.max(0, S.v - 6)); lead.v += clamp(want - lead.v, -12 * dt, 9 * dt); } else lead.v += clamp(58 - lead.v, -9 * dt, 4 * dt);
  lead.s = mod(lead.s + lead.v * dt, L); bergAi.s = mod(bergAi.s + 9 * dt, lines.berg.L);
}
function choose(id) {
  const same = zug && zug.id === id; S.id = id; S.v = 0; S.lever = 0; S.open = 0; S.door = 'zu'; S.said = null; S.riders = 0;
  for (const st of STATIONS) resetPeople(st);
  if (!same) { zug?.dispose(); zug = make(id); }
  traffic(); zug.setDoors(0); bergAi.root.visible = id !== 'berg';
  const st = myStations()[0], L = lines.main.L; S.s = stopS(st); S.at = st; if (id !== 'berg') { lead.s = mod(S.s + L * 0.5, L); } 
  place(); menu(); hud(true); save();
}
function place() {
  zug.place(line(), S.s, 1, off()); for (const g of gegen) g.t.place(lines.main, g.s, -1, -GAUGE); lead.t.place(lines.main, lead.s, 1, GAUGE); if (S.id !== 'berg') bergAi.place(lines.berg, bergAi.s, 1, 0);
}

// ---------- Fahrgaeste ----------
function resetPeople(st) { if (!st.people) return; st.busy = false; for (const p of st.people) { p.state = 'wartet'; p.m.visible = !p.exit; p.m.position.copy(p.home); } }
const W1 = V();
function doorSpots(st) { return T0().doors.map(d => { d.inner.updateWorldMatrix(true, false); const w = d.inner.localToWorld(d.local.clone()); st.group.worldToLocal(w); w.y = st.floor; return w; }); }
function openDoors() {
  S.door = 'auf'; snd.doorOpen(); const st = S.at; st.busy = true; const spots = doorSpots(st);
  for (const p of st.people) {
    if (p.exit) { const d = spots[Math.floor(Math.random() * spots.length)]; p.m.visible = true; p.m.position.copy(d).setX(d.x - 0.7); p.goal = p.home.clone(); p.via = d.clone().setX(d.x + 0.9); p.state = 'steigt aus'; p.wait = 0.8 + Math.random() * 1.2; if (S.riders > 0) S.riders--; }
    else { let b = spots[0]; for (const d of spots) if (d.distanceToSquared(p.home) < b.distanceToSquared(p.home)) b = d; p.via = b.clone().setX(b.x + 0.8); p.goal = b.clone().setX(b.x - 0.9); p.state = 'steigt ein'; p.wait = 1.8 + Math.random() * 2.5; }
  }
  if (!S.stamps[st.id]) { S.stamps[st.id] = 1; stamps(); snd.jingle(4); if (myStations().every(q => S.stamps[q.id])) party = 9; }
}
function closeDoors() { S.door = 'zu'; snd.doorClose(); for (const p of S.at?.people || []) if (p.state === 'steigt ein') { p.goal = p.home.clone(); p.via = null; p.state = 'zurück'; } }
function people(dt) {
  for (const st of myStations()) {
    if (st.group.getWorldPosition(W1).distanceToSquared(camera.position) > 250000) continue;
    for (const p of st.people) {
      p.t += dt; const m = p.m;
      if (p.state === 'wartet') { if (!st.busy) m.position.y = p.home.y + Math.max(0, Math.sin(p.t * 1.3)) * 0.02 + (S.wave > 0 ? Math.abs(Math.sin(p.t * 8)) * 0.16 : 0); continue; }
      if ((p.wait -= dt) > 0) continue;
      const g = p.via || p.goal, dx = g.x - m.position.x, dz = g.z - m.position.z, d = Math.hypot(dx, dz), v = 2.7 * dt;
      if (d > 0.01) { m.rotation.y = Math.atan2(dx, dz); m.position.x += dx / d * Math.min(v, d); m.position.z += dz / d * Math.min(v, d); m.position.y = st.floor + Math.abs(Math.sin(p.t * 9)) * 0.07; }
      if (d <= v + 0.02) { if (p.via) p.via = null; else { if (p.state === 'steigt ein') { m.visible = false; S.riders++; snd.board(S.riders); } p.state = 'fertig'; p.wait = 1e9; m.position.y = st.floor; } }
    }
  }
}

// ---------- Physik ----------
function drive(dt) {
  const k = TYPES[S.id], L = line().L, target = [0, 0.34, 0.66, 1][S.lever] * k.vmax, { st, d } = nextStation(), berg = k.line === 'berg', brake = berg ? 3.4 : 10;
  if (S.lever > 0 && S.door === 'auf') closeDoors();
  S.open = clamp(S.open + (S.door === 'auf' ? dt : -dt) * 1.1); T0().setDoors(S.open * S.open * (3 - 2 * S.open));
  let pull = 0;
  if (S.lever > 0) {
    if (S.open === 0) { const f = berg ? 1 : 1.25 - 0.75 * S.v / k.vmax; if (S.v < target) { S.v = Math.min(target, S.v + k.acc * f * dt); pull = 1; } else S.v = Math.max(target, S.v - brake * 0.6 * dt); }
  } else if (S.v > 0 || (S.at === null && S.roll)) {
    // Hebel auf Stopp: liegt ein Bahnhof in Reichweite, rollt der Zug genau bis zur Haltestelle
    const reach = S.v * S.v / (2 * brake), help = berg ? 75 : 420;
    if (d > 0.02 && d < reach + help && reach < d * (berg ? 2 : 2.5)) {
      S.roll = true; const need = S.v * S.v / (2 * d), creep = berg ? 4.5 : 26;
      if (need >= brake * 0.62) S.v = Math.max(0.5, S.v - need * dt); else S.v += clamp(creep - S.v, -brake * 0.55 * dt, brake * 0.55 * dt);
    }
    else { S.roll = false; S.v = Math.max(0, S.v - brake * dt); }
  }
  let step = S.v * dt;
  if (S.lever === 0 && S.roll && step >= d - 0.03) { step = d; S.v = 0; S.roll = false; S.s = mod(S.s + step, L); arrive(st); step = 0; }
  if (S.v > 0.4 && S.at && S.lever > 0) { S.at = null; }
  S.s = mod(S.s + step, L);
  // Ansage
  const say = berg ? 130 : 850;
  if (S.lever >= 0 && d < say && d > (berg ? 20 : 120) && S.said !== st.id && S.at !== st) { S.said = st.id; snd.jingle(STATIONS.indexOf(st)); setTimeout(() => S.fahrt && snd.say('Nächster Halt: ' + st.name + '!'), 1300); }
  if (S.said && S.said !== st.id && d > say) S.said = null;
  for (const q of myStations()) if (q.busy && S.at !== q && mod(S.s - stopS(q), L) > T0().length + (berg ? 40 : 160)) resetPeople(q);
  // Begegnung
  const g = !berg; drive2(dt);
  if (g) { const q = Math.min(...gegen.map(o => mod(o.s - S.s, L))); if (q < 70 && !S.met) { S.met = true; if (S.fahrt && S.v > 8) snd.pass(); } if (q > 300) S.met = false; }
  const tun = g ? smooth(-60, 20, S.s - tunnel.a) * smooth(-20, 60, tunnel.b - S.s + 40) : 0; S.tun = tun;
  if (berg && S.v > 0.3) { S.cog = (S.cog || 0) + step; if (S.cog > 3.2) { S.cog = 0; if (S.fahrt) snd.tick(); } if (Math.random() < dt * 0.5 && S.fahrt) snd.bell(); }
  S.wave = Math.max(0, (S.wave || 0) - dt);
  snd.drive(S.fahrt ? S.v / k.vmax : 0, pull, tun, berg);
}
function arrive(st) { S.at = st; if (S.fahrt) { snd.say(st.name + '! Bitte aussteigen!'); } hud(true); }

// ---------- Kamera ----------
const eye = V(), look = V(), a = V(), b = V(), e2 = V(), l2 = V(); let camInit = false;
function cameraPose(dt) {
  const k = TYPES[S.id], l = line(), o = off(), berg = k.line === 'berg', s = S.s;
  const P = (f, lat, up, out) => l.at(s + f, o + lat, up, out);
  let snap = 14;
  if (!S.fahrt) {
    const w = Math.sin(S.t * 0.16) * 0.5 + 0.5;
    if (berg) { P(lerp(8, 14, w), lerp(3.4, 5.4, w), 2.5, eye); P(-5, 0.4, 1.7, look); } else { P(lerp(7, 17, w), lerp(5.2, 7.6, w), 3.2, eye); P(-9, 0.2, 1.5, look); }
    snap = 3;
  } else if (S.cam === 1) { const h = berg ? 2.75 : k.top(0.42) + 0.55; P(-k.nose * 0.5, 0, h, eye); P(berg ? 22 : 60, 0, berg ? 2.2 : 2, look); snap = 40; }
  else if (S.cam === 2) { const back = berg ? 9 : 36; P(-back, -0.75, 2.42, eye); P(-back + 16, -36, 4.6, look); snap = 40; }
  else if (S.cam === 3) { P(berg ? -30 : -95, berg ? 26 : 62, berg ? 26 : 66, eye); P(berg ? 4 : 12, 0, 0, look); }
  else {
    const hoch = clamp((1.15 - camera.aspect) / 0.6); // Hochformat: naeher an die Nase schauen
    const w1 = Math.sin(s / l.L * 6.283 * (berg ? 3 : 5) + 0.6), w2 = Math.sin(s / l.L * 6.283 * (berg ? 2 : 3) + 2);
    if (berg) { P(11 + 5 * w1, 18 + 2 * w2, 5.8 + 1.8 * w2, eye); P(lerp(-6.5, -3, hoch), 0, 2.2, look); }
    else { P(lerp(15 + 9 * w1, 20 + 7 * w1, hoch), lerp(29, 34, hoch) - 3 * w1, 8 + 3 * w2, eye); P(lerp(-12, -5, hoch), 0, 2.6, look); }
    if (S.tun > 0) { P(19, 2.1, 3.7, a); P(-6, -0.6, 1.8, b); eye.lerp(a, S.tun); look.lerp(b, S.tun); }
    const n = S.at || nextStation().st, L = l.L, q = mod(s - stopS(n) + L / 2, L) - L / 2, w = smooth(berg ? 34 : 150, berg ? 6 : 25, Math.abs(q)) * smooth(berg ? 11 : 30, berg ? 5 : 12, S.v);
    if (w > 0) { berg ? P(8.5, 3.7, 2.9, a) : P(9, 5.7, 3.7, a); berg ? P(-9, 0.6, 1.7, b) : P(-14, 0.8, 1.7, b); eye.lerp(a, w); look.lerp(b, w); }
  }
  if (S.fahrt && (S.yaw || S.pitch)) {
    if (S.cam === 1 || S.cam === 2) { look.sub(eye).applyAxisAngle(V(0, 1, 0), S.yaw); look.y += S.pitch * -30; look.add(eye); }
    else { eye.sub(look); eye.applyAxisAngle(V(0, 1, 0), S.yaw); eye.y = Math.max(eye.y + S.pitch * eye.length(), 0.5); eye.add(look); }
  }
  if (S.cam !== 1 && S.cam !== 2 && !S.tun) eye.y = Math.max(eye.y, ground(eye.x, eye.z) + 2, 2.5);
  // Kamera im Zugsystem nachziehen, damit sie bei Tempo nicht zurueckfaellt
  l.at(s, o, 0, a); e2.copy(eye).sub(a); l2.copy(look).sub(a);
  if (!camInit) { camInit = true; cameraPose.e = e2.clone(); cameraPose.l = l2.clone(); }
  const q = 1 - Math.exp(-dt * (snap === 14 ? 4.5 : snap)); cameraPose.e.lerp(e2, q); cameraPose.l.lerp(l2, q);
  camera.position.copy(a).add(cameraPose.e); b.copy(a).add(cameraPose.l); camera.lookAt(b);
  if (!drag) { const z = Math.exp(-dt * 0.35); S.yaw *= z; S.pitch *= z; if (Math.abs(S.yaw) < 0.002) S.yaw = 0; if (Math.abs(S.pitch) < 0.002) S.pitch = 0; }
}

// ---------- Bild fuer Bild ----------
function update(dt) {
  S.t += dt; drive(dt); place(); people(dt); cameraPose(dt); world.tick(dt, S.t, camera); skyU.uT.value = S.t;
  if (moodT < 1) { moodT = Math.min(1, moodT + dt / 1.6); applyMood(from, MOODS[S.wetter], moodT); if (moodT === 1) bakeEnv(); }
  const l = line(), k = TYPES[S.id], n = Math.max(mood.night.value, S.tun || 0);
  sky.position.set(camera.position.x, 0, camera.position.z);
  l.at(S.s - (S.fahrt ? 26 : 8), off(), 0, a); if (S.cam === 3) l.at(S.s - 60, off(), 0, a);
  { const right = b.set(0, 1, 0).cross(sunDir).normalize(), up = v1.copy(sunDir).cross(right), q = 180 / 2048, x = a.dot(right), y = a.dot(up); a.addScaledVector(right, Math.round(x / q) * q - x).addScaledVector(up, Math.round(y / q) * q - y); } // Schatten flimmern nicht
  sun.target.position.copy(a); sun.position.copy(a).addScaledVector(sunDir, 260);
  const head = T0().cars[0]; head.updateMatrixWorld();
  beams.forEach((g, i) => { T0().lampPos(i, g.position); g.material.opacity = S.cam === 1 ? 0 : 0.12 + n * 0.5; g.scale.setScalar(0.55 + n * 0.55); });
  head.localToWorld(spot.position.set(0, 2, k.len / 2 + 0.6)); l.at(S.s + 34, off(), -0.4, spot.target.position); spot.intensity = n * 300;
  flakes.visible = mood.snow.value > 0.3 && !(S.tun > 0.5);
  if (flakes.visible) { const p = flakes.geometry.attributes.position, c = camera.position; for (let i = 0; i < p.count; i++) { let y = p.getY(i) - dt * 5.5, x = p.getX(i) + Math.sin(S.t + i) * dt * 0.9, z = p.getZ(i); x = c.x - 35 + mod(x - c.x + 35, 70); y = c.y - 35 + mod(y - c.y + 35, 70); z = c.z - 35 + mod(z - c.z + 35, 70); p.setXYZ(i, x, y, z); } p.needsUpdate = true; }
  if (party > 0) { const q = Math.floor(party * 1.6); party -= dt; if (Math.floor(party * 1.6) !== q) { l.at(S.s - 25 + Math.random() * 40, -30 - Math.random() * 30, 34 + Math.random() * 18, a); firework(a); } }
  { const p = sparks.g.attributes.position; let any = false; for (let i = 0; i < sparks.n; i++) if (sparks.life[i] > 0) { any = true; sparks.life[i] -= dt; const v = sparks.vel[i]; v.y -= 7 * dt; v.multiplyScalar(1 - 0.9 * dt); if (sparks.life[i] <= 0) p.setXYZ(i, 0, -999, 0); else p.setXYZ(i, p.getX(i) + v.x * dt, p.getY(i) + v.y * dt, p.getZ(i) + v.z * dt); } if (any) p.needsUpdate = true; sparks.p.visible = any; }
  if (S.fahrt) hud();
}
let last = 0, slow = 0, frames = 0, running = true, raf = 0;
function loop(t) {
  raf = requestAnimationFrame(loop); if (!running) return;
  const real = Math.max(0, (t - last) / 1000); last = t; if (real > 0.5) return; // der erste Zeitstempel kann vor dem Ladeende liegen
  update(Math.min(real, 0.05)); draw();
  // zu langsam? Dann schrittweise einfacher zeichnen
  frames++; slow += real; if (frames >= 70 || slow > 1.8) { const ms = slow / frames * 1000; frames = 0; slow = 0; if (ms > 27) { if (guete === 3) guete = ms > 60 ? 1 : 2; else if (ratio > 1) { ratio = Math.max(1, ratio * 0.8); resize(); } else if (guete > 0) { guete--; if (guete === 1) post.samples(0); } else if (ratio > 0.7) { ratio *= 0.82; resize(); } else sun.castShadow = false; } }
}

// ---------- Anzeige ----------
let shown = {};
const set = (id, key, v, f) => { if (shown[id + key] !== v) { shown[id + key] = v; f($(id), v); } };
function hud(force) {
  if (force) shown = {};
  const k = TYPES[S.id], { st, d } = nextStation(), L = line().L, my = myStations(), i = my.indexOf(st), prev = my[(i - 1 + my.length) % my.length], span = mod(stopS(st) - stopS(prev), L) || L, here = !!S.at && S.v === 0, p = here ? 1 : clamp(1 - d / span);
  set('tempo', 't', Math.round(S.v * k.show), (e, v) => { e.textContent = v; });
  set('nadel', 'r', Math.round(lerp(-125, 125, S.v / k.vmax)), (e, v) => { e.setAttribute('transform', `rotate(${v} 690 900)`); });
  set('nadel2', 'r', Math.round(lerp(-125, 125, S.lever / 3)), (e, v) => { e.setAttribute('transform', `rotate(${v} 910 900)`); });
  set('anzahl', 't', S.riders, (e, v) => { e.textContent = v; });
  set('halt', 'i', (here ? S.at : st).id, (e, v) => { e.innerHTML = svg(v); });
  set('fort', 'w', Math.round(p * 200) / 2, (e, v) => { e.style.width = v + '%'; $('zugpunkt').style.left = 8 + v * 0.92 + '%'; });
  set('karte', 'n', !here && d < (k.line === 'berg' ? 110 : 700), (e, v) => e.classList.toggle('nah', v));
  set('tuer', 'h', !(here && (S.door === 'auf' || S.open === 0)), (e, v) => { e.hidden = v; });
  set('tuer', 'o', S.door === 'auf', (e, v) => e.classList.toggle('offen', v));
  set('tipp', 'h', !(S.lever === 0 && S.v === 0 && S.door === 'zu' && (S.idle = (S.idle || 0) + 1) > 20), (e, v) => { e.hidden = v; });
  if (S.lever) S.idle = 0;
}
function stamps() { $('stempel').innerHTML = STATIONS.map(s => `<span class="${S.stamps[s.id] ? 'da' : ''}">${svg(s.id)}</span>`).join(''); }
function lever(n) { n = clamp(n, 0, 3); const h = $('hebel'); h.style.setProperty('--p', n); $('griff').style.setProperty('--p', n); h.setAttribute('aria-valuenow', n); if (n !== S.lever) { S.lever = n; snd.click(); if (n > 0 && S.at && S.v === 0) snd.say('Abfahrt!'); } }
function horn() { snd.start(); snd.horn(TYPES[S.id].horn); S.wave = 1.6; $('hupe').classList.add('an'); setTimeout(() => $('hupe').classList.remove('an'), 220); }
function frame() { lens(); camera.updateProjectionMatrix(); $('rahmen').className = ['', 'kabine', 'fenster', ''][S.cam]; }
const WI = ['<circle cx="24" cy="24" r="10"/><path d="M24 3v6M24 39v6M3 24h6M39 24h6M9 9l4 4M35 35l4 4M9 39l4-4M35 13l4-4" stroke="currentColor" stroke-width="5" stroke-linecap="round"/>', '<path d="M12 32a12 12 0 0 1 24 0z"/><path d="M4 32h40M10 41h28M24 6v7M7 17l5 4M41 17l-5 4" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"/>', '<path d="M31 5a20 20 0 1 0 13 27A17 17 0 0 1 31 5z"/>', '<path d="M24 4v40M6.700 14l34.600 20M41.300 14 6.700 34M17 7l7 6 7-6M17 41l7-6 7 6" fill="none" stroke="currentColor" stroke-width="4.500" stroke-linecap="round" stroke-linejoin="round"/>'];
function weatherIcon() { $('wetter').innerHTML = `<svg viewBox="0 0 48 48" fill="currentColor">${WI[S.wetter]}</svg>`; }
function soundIcon() { const o = snd.isOn(); $('ton').setAttribute('aria-pressed', o); $('ton').innerHTML = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M6 18v12h8l12 9V9L14 18z" fill="currentColor"/>${o ? '<path d="M34 17q5 7 0 14M41 11q9 13 0 26"/>' : '<path d="m34 18 11 12M45 18 34 30" stroke="#e2392b"/>'}</svg>`; }
function setMood(n) { from = MOODS[S.wetter]; S.wetter = n; moodT = 0; weatherIcon(); }
function menu() { for (const e of $('zuege').children) e.setAttribute('aria-pressed', e.dataset.id === S.id); $('schild').textContent = TYPES[S.id].name; }
// Bilder fuer die Karten entstehen nach und nach, die aktive Karte zuerst
const pics = {}; let queue = [];
function picture(id) { pics[id] = 1; const c = portrait(renderer, id, colors(id), env.texture); [...$('zuege').children].find(e => e.dataset.id === id).replaceChildren(c); }
function repaintCards(ids) { for (const id of ids) picture(id); resize(); }
function nextPic() { const id = queue.shift(); if (!id) return; if (!pics[id] && !S.fahrt) { repaintCards([id]); draw(); } setTimeout(nextPic, S.fahrt ? 1500 : 60); }
const showCard = smoothly => { const c = [...$('zuege').children].find(e => e.dataset.id === S.id), z = $('zuege'); z.scrollTo({ left: c.offsetLeft - (z.clientWidth - c.offsetWidth) / 2, behavior: smoothly ? 'smooth' : 'auto' }); };

function go(on) {
  S.fahrt = on; $('start').classList.toggle('weg', on); $('start').inert = on; $('hud').hidden = !on; lever(0); S.yaw = S.pitch = 0; S.idle = 0; shift(); frame(); camInit = false;
  if (on) { stamps(); hud(true); snd.jingle(STATIONS.indexOf(S.at)); snd.say('Alle einsteigen!'); }
}

// ---------- Bedienung ----------
let drag = null;
function bind() {
  const select = id => { if (id === S.id) return; choose(id); camInit = false; showCard(true); };
  $('zuege').addEventListener('click', e => { const q = e.target.closest('button'); if (q) select(q.dataset.id); });
  const ids = Object.keys(TYPES), go1 = d => select(ids[mod(ids.indexOf(S.id) + d, ids.length)]);
  $('vor').addEventListener('click', () => go1(1)); $('zurueck').addEventListener('click', () => go1(-1));
  $('los').addEventListener('click', () => { snd.start(); go(true); });
  $('heim').addEventListener('click', () => { snd.click(); go(false); choose(S.id); });
  $('hupe').addEventListener('pointerdown', horn);
  $('hupe').addEventListener('click', e => { if (e.detail === 0) horn(); });
  $('tuer').addEventListener('click', () => { if (S.v || !S.at) return; S.door === 'auf' ? closeDoors() : openDoors(); });
  $('kamera').addEventListener('click', () => { snd.click(); S.cam = (S.cam + 1) % 4; S.yaw = S.pitch = 0; camInit = false; frame(); });
  $('wetter').addEventListener('click', () => { snd.click(); setMood((S.wetter + 1) % 4); });
  $('ton').addEventListener('click', () => { snd.start(); snd.mute(snd.isOn()); soundIcon(); });
  const h = $('hebel'), pull = e => { const r = h.getBoundingClientRect(); lever(Math.floor(clamp((r.bottom - 12 - e.clientY) / (r.height - 24), 0, 0.999) * 4)); };
  h.addEventListener('pointerdown', e => { snd.start(); try { h.setPointerCapture(e.pointerId); } catch { /* ohne Fang geht es auch */ } h.dataset.on = 1; pull(e); });
  h.addEventListener('pointermove', e => { if (h.dataset.on) pull(e); });
  for (const n of ['pointerup', 'pointercancel']) h.addEventListener(n, () => { delete h.dataset.on; });
  const v = $('view');
  v.addEventListener('pointerdown', e => { if (S.fahrt) { drag = { x: e.clientX, y: e.clientY, yaw: S.yaw, pitch: S.pitch, id: e.pointerId }; } });
  addEventListener('pointermove', e => { if (drag && e.pointerId === drag.id) { S.yaw = drag.yaw - (e.clientX - drag.x) * 0.005; S.pitch = clamp(drag.pitch + (e.clientY - drag.y) * 0.003, -0.35, 0.9); } });
  for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => { drag = null; });
  addEventListener('keydown', e => { if (!S.fahrt) { if (e.key === 'ArrowRight') go1(1); if (e.key === 'ArrowLeft') go1(-1); return; } const f = { ArrowUp: () => lever(S.lever + 1), ArrowDown: () => lever(S.lever - 1), ' ': horn, t: () => !$('tuer').hidden && $('tuer').click(), k: () => $('kamera').click(), w: () => $('wetter').click() }[e.key]; if (f && !(e.key === ' ' && e.target.tagName === 'BUTTON')) { e.preventDefault(); if (!e.repeat) f(); } });
  addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('resize', resize);
  document.addEventListener('visibilitychange', () => { running = !document.hidden; last = performance.now(); snd.pause(document.hidden); });
}
async function boot(kept) {
  if (kept?.id && TYPES[kept.id]) { S.id = kept.id; S.stamps = kept.stamps || {}; }
  const bar = async k => { $('laden').style.width = k * 100 + '%'; await new Promise(r => setTimeout(r, 0)); };
  $('zuege').innerHTML = Object.entries(TYPES).map(([id, k]) => `<button data-id="${id}" aria-label="${k.name}" aria-pressed="false"></button>`).join('');
  menu(); weatherIcon(); soundIcon(); await bar(0.1);
  try { await Promise.race([document.fonts.load('800 74px "M PLUS Rounded 1c"', 'Stadt'), new Promise(r => setTimeout(r, 1500))]); } catch { /* Ersatzschrift */ }
  applyMood(MOODS[0], MOODS[0], 1);
  world = await buildWorld(scene, bar);
  applyMood(MOODS[0], MOODS[0], 1); bakeEnv(); choose(S.id); await bar(0.95); update(0.001); await warm();
  const ids = Object.keys(TYPES), at = ids.indexOf(S.id), first = [-1, 0, 1, 2].map(d => ids[mod(at + d, ids.length)]); repaintCards(first); showCard(); bind(); queue = ids.filter(q => !first.includes(q));
  $('los').disabled = false; $('los').innerHTML = '<svg viewBox="0 0 64 32"><path d="M23 3.500v25q0 4 4 2l22-12q3-2.500 0-5L27 1.500q-4-2-4 2z" fill="#fff"/></svg>';
  last = performance.now(); raf = requestAnimationFrame(loop); setTimeout(nextPic, 400);
  if (kept?.fahrt) { S.s = kept.s; S.at = null; go(true); }
}
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ id: S.id, stamps: S.stamps, fahrt: S.fahrt, s: S.s }));
hot?.ready ? hot.ready(boot) : boot(hot?.data);

// fuer Tests: Zeit von Hand weiterdrehen
self.zug = { S, scene, camera, renderer, lines, tunnel, STATIONS, gegen, lever, go, choose, setMood, openDoors, nextStation, get lead() { return lead; }, get train() { return zug; }, guete: n => { guete = n; }, pics: () => repaintCards(Object.keys(TYPES)), stop: () => { cancelAnimationFrame(raf); queue = []; }, step: (sec, dt = 1 / 30) => { for (let t = 0; t < sec; t += dt) update(dt); }, draw };
