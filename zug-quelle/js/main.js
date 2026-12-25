// Spielablauf: Auswahl, Fahren, Bahnhof, Kamera, Stimmung
import * as T from './three.js';
import { lerp, clamp, smooth, mod, texture, mood } from './util.js';
import { makeSky, makePost, skyU } from './sky.js';
import { buildTrain, portrait, TYPES, FAST, colors } from './trains.js';
import { buildWorld, lines, tunnel, STATIONS, ICONS, GAUGE, ground } from './world.js';
import * as snd from './sound.js';
import { regen } from './regen.js';
import { entdecken } from './entdecken.js';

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
const scene = new T.Scene(), camera = new T.PerspectiveCamera(48, 1, 0.3, 5200); camera.layers.enable(1); camera.layers.enable(2);
// Guete: 3 alles, 2 ohne Eckenschatten, 1 ohne Spiegelbild, 0 ohne Nachbearbeitung
const TOUCH = navigator.maxTouchPoints > 0;
let ratio = Math.min(devicePixelRatio || 1, TOUCH ? 1.35 : 1.6), guete = TOUCH ? 1 : (navigator.hardwareConcurrency || 4) >= 6 ? 3 : 2, tick = 0;
let post = null; try { if (renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float')) post = makePost(renderer); } catch { /* ohne Nachbearbeitung */ }
if (!post) guete = Math.min(guete, 0); if (TOUCH) post?.samples(0);
function resize() { const w = innerWidth, h = innerHeight; if (w < 1 || h < 1) return; renderer.setPixelRatio(Math.min(ratio, Math.sqrt((TOUCH ? 1270000 : 3200000) / Math.max(1, w * h)))); renderer.setSize(w, h, false); const c = renderer.domElement; post?.size(Math.max(4, c.width), Math.max(4, c.height)); camera.aspect = w / h; lens(); shift(); }
function lens() { const b = !S.fahrt ? 44 : [42, 58, 51, 48, 55][S.cam], h = innerWidth / innerHeight; camera.fov = clamp(b / Math.min(1, Math.max(0.62, h)), b, 68); }
function shift() { const w = innerWidth, h = innerHeight; if (S.fahrt) camera.clearViewOffset(); else camera.setViewOffset(w, h, 0, h * 0.2, w, h); camera.updateProjectionMatrix(); }
const seaP = new T.Vector3(1e9, 0, 0), seaQ = new T.Quaternion(); // Kamera beim letzten Spiegelbild
function draw() {
  tick++; const sea = world.sea, sm = renderer.shadowMap; world.sicht = [0.5, 0.65, 0.85, 1][guete];
  sm.autoUpdate = false; sm.needsUpdate = false; // Schatten nur einmal je Bild, bei schwachen Geraeten jedes zweite
  if (guete >= 2 && camera.position.z > 240 && !(S.tun > 0.5)) { const jump = seaP.distanceToSquared(camera.position) > 36 || Math.abs(seaQ.dot(camera.quaternion)) < 0.998; if (guete === 3 || tick % 2 || jump) { camera.updateMatrixWorld(); sea.reflect(renderer, scene, camera); seaP.copy(camera.position); seaQ.copy(camera.quaternion); } } else sea.plain();
  sm.needsUpdate = guete > 1 || tick % 2 === 0;
  if (guete > 0) post.render(scene, camera, guete === 3); else { renderer.setRenderTarget(null); renderer.render(scene, camera); }
  sm.autoUpdate = true;
}
// Alles einmal uebersetzen und hochladen, damit es unterwegs nicht ruckelt
async function warm() {
  if (TOUCH) { resize(); draw(); return; }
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
  { top: '#5d7893', hor: '#aebfcb', sun: '#e4ebf2', dir: [0.45, 0.72, 0.5], si: 1.15, hi: 1.45, gr: '#8c9296', fog: [120, 1500], env: 0.9, night: 0.04, snow: 0, rain: 1, cloud: 0.86, glow: 0.02, bo: '#66795c' },
].map(m => ({ rain: 0, ...m }));
const sunDir = skyU.uSun.value, sky = makeSky(); scene.add(sky);
scene.fog = new T.Fog('#b9dcf0', 500, 3400);
const hemi = new T.HemisphereLight('#ffffff', '#8fae6a', 1), sun = new T.DirectionalLight('#fff1d6', 3);
sun.castShadow = true; sun.shadow.mapSize.set(...(TOUCH ? [1024, 1024] : [3072, 3072])); sun.shadow.bias = -0.0004; sun.shadow.normalBias = TOUCH ? 0.3 : 0.13; // gut eine Schattenkachel, sonst Streifen auf den Waenden
 sun.shadow.radius = 1.6; sun.shadow.camera.layers.enable(1);
Object.assign(sun.shadow.camera, { left: -90, right: 90, top: 90, bottom: -90, near: 20, far: 520 });
scene.add(hemi, sun, sun.target);
const spot = new T.SpotLight('#ffe9b8', 0, 170, 0.27, 0.85, 1); scene.add(spot, spot.target);
const pm = new T.PMREMGenerator(renderer), envScene = new T.Scene(), envGround = new T.Mesh(new T.CircleGeometry(4000, 24), new T.MeshBasicMaterial());
envGround.rotation.x = -Math.PI / 2; envGround.position.y = -60; envScene.add(new T.Mesh(sky.geometry, sky.material), envGround);
let env, world, moodT = 1, from = MOODS[0];
const c1 = new T.Color(), C = (a, b, k, out) => out.set(a).lerp(c1.set(b), k), v1 = V();
function applyMood(a, b, k) {
  const n = lerp(a.night, b.night, k), L = key => lerp(a[key], b[key], k);
  mood.night.value = n; mood.snow.value = L('snow'); mood.rain.value = L('rain'); skyU.uCloud.value = L('cloud'); skyU.uGlow.value = L('glow');
  C(a.top, b.top, k, skyU.uTop.value); C(a.hor, b.hor, k, skyU.uHor.value); C(a.hor, b.hor, k, scene.fog.color); C(a.sun, b.sun, k, skyU.uSunC.value); C(a.bo, b.bo, k, envGround.material.color);
  sunDir.set(...a.dir).lerp(v1.set(...b.dir), k).normalize();
  scene.fog.near = lerp(a.fog[0], b.fog[0], k); scene.fog.far = lerp(a.fog[1], b.fog[1], k);
  sun.color.copy(skyU.uSunC.value); sun.intensity = L('si'); hemi.intensity = L('hi'); hemi.color.copy(skyU.uTop.value).lerp(skyU.uHor.value, 0.65); hemi.color.lerp(c1.set('#b9c4dc'), 0.55 * smooth(0.02, 0.23, n) * smooth(1, 0.75, n)); C(a.gr, b.gr, k, hemi.groundColor);
  scene.environmentIntensity = L('env'); world?.setNight(n); for (const t of allTrains()) t.setGlow(n * 1.6);
}
function bakeEnv() { const old = env; env = pm.fromScene(envScene, 0, 1, 9000); scene.environment = env.texture; old?.dispose(); }

// Glanzlichter der Scheinwerfer, Schneeflocken, Feuerwerk
const glowTex = texture(64, 64, g => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,246,214,.75)'); r.addColorStop(1, 'rgba(255,240,190,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
const beams = [-1, 1].map(() => { const s = new T.Sprite(new T.SpriteMaterial({ map: glowTex, blending: T.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 })); s.scale.setScalar(1.5); scene.add(s); return s; });
const flakes = (() => { const n = 1500, a = new Float32Array(n * 3); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 70; const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(a, 3)); const p = new T.Points(g, new T.PointsMaterial({ map: glowTex, size: 0.42, transparent: true, depthWrite: false, color: '#fff', opacity: 1 })); p.frustumCulled = false; p.visible = false; scene.add(p); return p; })();
const sparks = (() => { const n = 900, g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3).fill(-999), 3)); g.setAttribute('color', new T.BufferAttribute(new Float32Array(n * 3), 3)); const p = new T.Points(g, new T.PointsMaterial({ map: glowTex, size: 3.2, vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending })); p.frustumCulled = false; scene.add(p); return { p, g, n, i: 0, vel: Array.from({ length: n }, () => V()), life: new Float32Array(n) }; })();
function firework(pos, k = 1) {
  sparks.p.material.size = 3.2 * k;
  const c = new T.Color().setHSL(Math.random(), 0.95, 0.6), P = sparks.g.attributes.position, K = sparks.g.attributes.color;
  for (let k = 0; k < 110; k++) { const i = sparks.i = (sparks.i + 1) % sparks.n; P.setXYZ(i, pos.x, pos.y, pos.z); sparks.vel[i].randomDirection().multiplyScalar((13 + Math.random() * 9) * k); sparks.life[i] = 1.7 + Math.random() * 0.5; K.setXYZ(i, c.r, c.g, c.b); }
  K.needsUpdate = true; snd.boom();
}
let party = 0, nass = null, album = null;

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
  const same = zug && zug.id === id; S.id = id; S.v = 0; S.lever = 0; S.open = 0; S.door = 'zu'; S.said = null; S.roll = false; S.riders = 0; S.met = false; S.idle = 0; S.wave = 0;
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
function resetPeople(st) { if (!st.people) return; st.busy = false; st.focus = null; for (const p of st.people) { p.state = 'wartet'; p.m.visible = !p.exit; p.m.position.copy(p.home); p.m.morphTargetInfluences[0] = 0; } }
const W1 = V();
function doorSpots(st) { return T0().doors.map(d => { d.inner.updateWorldMatrix(true, false); const w = d.inner.localToWorld(d.local.clone()); st.group.worldToLocal(w); w.y = st.floor; return w; }); }
function openDoors() {
  const st = S.at; if (!st || S.v || S.door === 'auf' || S.open > 0) return;
  S.door = 'auf'; snd.doorOpen(); st.busy = true; const exits = doorSpots(st), loads = exits.map(() => 0);
  for (const q of st.people) {
    if (q.state === 'fertig' || q.state === 'steigt aus') continue; const p = q.m;
    if (q.exit) {
      if (!S.riders) { q.state = 'fertig'; continue; }
      const d = exits[Math.floor(Math.random() * exits.length)]; p.visible = true; p.position.copy(d); p.position.x -= 0.4;
      q.goal = q.home.clone(); q.via = d.clone(); q.via.x += 1.05; q.state = 'steigt aus'; q.wait = 0.86 + Math.random() * 0.55; S.riders--;
    } else { // zur naechsten Tuer, dort einer nach dem anderen
      let i = 0; for (let j = 1; j < exits.length; j++) if (exits[j].distanceToSquared(p.position) < exits[i].distanceToSquared(p.position)) i = j;
      const d = exits[i]; q.via = d.clone(); q.via.x += 0.85; q.goal = d.clone(); q.goal.x -= 0.48; q.state = 'steigt ein';
      const walk = q.via.distanceTo(p.position) / 2.7, eta = Math.max(walk + 0.22, (S.riders ? 2.45 : 1.35) + loads[i] * 0.65, (d.last || 0) + 0.7); d.last = eta; loads[i]++; q.wait = eta - walk;
    }
  }
  if (st.focus == null) { let i = 0; for (let j = 1; j < loads.length; j++) if (loads[j] > loads[i]) i = j; st.focus = exits[i].z - T0().length / 2; } // hierhin schaut die Kamera beim Einsteigen
  if (!S.stamps[st.id]) { S.stamps[st.id] = 1; stamps(); snd.jingle(4); if (myStations().every(q => S.stamps[q.id])) party = 9; }
}
function closeDoors() { S.door = 'zu'; snd.doorClose(); if (S.at) { const c = world.schaffner.find(q => q.st === S.at); if (c && S.lever > 0) { c.hoch = 5; setTimeout(() => S.fahrt && snd.pfiff(), 650); } } for (const p of S.at?.people || []) if (p.state === 'steigt ein') { p.goal = p.home.clone(); p.via = null; p.wait = 0; p.state = 'zurück'; } }
function people(dt) {
  for (const st of myStations()) {
    if (st.group.getWorldPosition(W1).distanceToSquared(camera.position) > 250000) continue;
    for (const p of st.people) {
      p.t += dt; const m = p.m; if (p.state === 'fertig') continue;
      if (p.state === 'wartet') { if (!st.busy) m.position.y = p.home.y + Math.max(0, Math.sin(p.t * 1.3)) * 0.02 + (S.wave > 0 ? Math.abs(Math.sin(p.t * 8)) * 0.16 : 0); continue; }
      if ((p.wait -= dt) > 0) continue;
      const g = p.via || p.goal, dx = g.x - m.position.x, dz = g.z - m.position.z, d = Math.hypot(dx, dz), v = 2.7 * dt;
      if (d > 0.01) { m.rotation.y = Math.atan2(dx, dz); m.position.x += dx / d * Math.min(v, d); m.position.z += dz / d * Math.min(v, d); m.position.y = st.floor + Math.abs(Math.sin(p.t * 9)) * 0.045; m.morphTargetInfluences[0] = Math.sin(p.t * 9); }
      if (d <= v + 0.02) { if (p.via) p.via = null; else { if (p.state === 'steigt ein') { m.visible = false; S.riders++; snd.board(S.riders); $('leute').classList.add('boarded'); } p.state = 'fertig'; p.wait = 1e9; m.position.y = st.floor; m.morphTargetInfluences[0] = 0; } }
    }
  }
}

// ---------- Physik ----------
// Auto-Halt: der Zug bremst von selbst an jedem Bahnhof
let stationHelp = false; try { stationHelp = localStorage.getItem('tobias.auto') === '1'; } catch { /* ohne Merker */ }
const showHelp = () => { $('assist').setAttribute('aria-pressed', String(stationHelp)); $('assist').title = stationHelp ? 'Der Zug bremst an jedem Bahnhof' : 'Zum Anhalten den Hebel auf Rot stellen'; };
showHelp(); $('assist').onclick = () => { stationHelp = !stationHelp; showHelp(); try { localStorage.setItem('tobias.auto', String(+stationHelp)); } catch { /* egal */ } };
function drive(dt) {
  const k = TYPES[S.id], L = line().L, berg = k.berg, brake = berg ? 3.4 : 10, { st, d } = nextStation(); let pull = 0, step = 0;
  if (S.lever > 0 && S.door === 'auf') closeDoors();
  if (S.lever === 0 && S.v === 0 && S.door === 'zu' && S.fahrt) S.idle = (S.idle || 0) + dt; else S.idle = 0;
  S.open = clamp(S.open + (S.door === 'auf' ? dt : -dt) * 1.1); T0().setDoors(S.open * S.open * (3 - 2 * S.open));
  const v0 = S.v, reach = v0 * v0 / (2 * brake);
  if (stationHelp && S.fahrt && !S.at && S.lever > 0 && v0 > 0 && d > 0.05 && d <= reach + v0 * (berg ? 0.85 : 1.15)) { delete $('hebel').dataset.on; lever(0); S.roll = true; }
  if (S.lever > 0) {
    S.roll = false;
    if (S.open === 0) { const goal = [0, 0.34, 0.66, 1][S.lever] * k.vmax; if (v0 < goal) { S.v = Math.min(goal, v0 + k.acc * (berg ? 1 : 1.25 - 0.75 * v0 / k.vmax) * dt); pull = 1; } else S.v = Math.max(goal, v0 - brake * 0.6 * dt); }
  } else if (v0 > 0) {
    // Hebel auf Stopp: liegt ein Bahnhof in Reichweite, rollt der Zug genau bis zur Haltestelle, ohne schneller zu werden
    if (!S.at && d > 0 && d <= reach + Math.min(berg ? 75 : 420, v0 * 6) && reach <= d * 2.6) S.roll = true;
    S.v = Math.max(0, v0 - (S.roll && d > 0 ? v0 * v0 / (2 * d) : brake) * dt);
  }
  step = (v0 + S.v) * 0.5 * dt;
  if (S.lever === 0 && S.roll && (step >= d - 0.025 || S.v < 0.001)) { S.v = 0; S.roll = false; S.s = mod(stopS(st), L); arrive(st); step = 0; }
  if (S.at && S.lever > 0 && step > 0) S.at = null;
  S.s = mod(S.s + step, L);
  // Ansage
  const say = berg ? 130 : 850;
  if (S.lever >= 0 && d < say && d > (berg ? 20 : 120) && S.said !== st.id && S.at !== st) { S.said = st.id; snd.jingle(STATIONS.indexOf(st)); setTimeout(() => S.fahrt && S.said === st.id && S.at !== st && snd.say('Nächster Halt: ' + st.name + '!'), 1300); }
  if (S.said && S.said !== st.id && d > say) S.said = null;
  for (const q of myStations()) if (q.busy && S.at !== q && mod(S.s - stopS(q), L) > T0().length + (berg ? 40 : 160)) resetPeople(q);
  // Begegnung
  const g = !berg; drive2(dt);
  if (g) { const q = Math.min(...gegen.map(o => mod(o.s - S.s, L))); if (q < 70 && !S.met) { S.met = true; if (S.fahrt && S.v > 8) snd.pass(); } if (q > 300) S.met = false; }
  const tun = g ? smooth(-57, -15, S.s - tunnel.a) * smooth(-70, -12, tunnel.b - S.s) : 0; S.tun = tun; T0().setGlow(Math.max(mood.night.value * 1.6, tun * 0.93));
  if (berg && S.v > 0.3) { S.cog = (S.cog || 0) + step; if (S.cog > 3.2) { S.cog = 0; if (S.fahrt) snd.tick(); } if (Math.random() < dt * 0.5 && S.fahrt) snd.bell(); }
  S.wave = Math.max(0, (S.wave || 0) - dt);
  snd.drive(S.fahrt ? S.v / k.vmax : 0, pull, tun, berg); snd.regen(S.fahrt ? mood.rain.value * (1 - tun) : 0);
  // Schranke am Bahnuebergang und Schaffner am Bahnsteig
  const u = world.uebergang, B = lines.berg.L, naht = (kopf, lang, steht) => !steht && mod(kopf - (u.s - 62), B) < 62 + lang + 5; u.soll = berg ? naht(S.s, T0().length, S.v === 0 && !!S.at) : naht(bergAi.s, bergAi.length, false);
  for (const c of world.schaffner) { if (c.st.line !== k.line) continue; c.hoch = Math.max(0, c.hoch - dt); const h = smooth(0, 0.5, c.hoch), hier = S.at === c.st; c.o.position.set(c.st.edge + 1.5, c.st.floor, Math.min(k.line === 'main' ? 86 : 23, T0().length / 2 + 2.6)); c.o.rotation.y = hier ? Math.PI + 0.35 : -Math.PI / 2 - 0.4; c.a.rotation.z = h * 2.85 + (h > 0.9 ? Math.sin(S.t * 7) * 0.16 : 0) + 0.08; }
}
function arrive(st) { S.idle = 0; delete $('hebel').dataset.on; S.at = st; if (S.fahrt) { snd.say(st.name + '! Bitte aussteigen!'); } hud(true); }

// ---------- Kamera ----------
const eye = V(), look = V(), a = V(), b = V(), e2 = V(), l2 = V(), UP = V(0, 1, 0); let camInit = false;
const viewOrder = [4, 0, 1, 2, 3], viewNames = ['Außenansicht', 'Führerstand', 'Seitenfenster', 'Vogelperspektive', 'Über dem Zug'];
try { const c = Number(localStorage.getItem('tobias.camera') ?? 4); S.cam = viewOrder.includes(c) ? c : 4; } catch { S.cam = 4; }
function changeView(id) {
  drag = null; S.cam = id; S.yaw = S.pitch = 0; camInit = false; frame(); try { localStorage.setItem('tobias.camera', String(id)); } catch { /* egal */ }
  const l = $('viewname'); l.textContent = viewNames[id]; l.classList.add('show'); clearTimeout(changeView.timer); changeView.timer = setTimeout(() => l.classList.remove('show'), 1250);
}
function cameraPose(dt) {
  const k = TYPES[S.id], l = line(), s = S.s, o = off(), berg = k.berg, cam = S.cam, hoch = clamp((1.23 - camera.aspect) / 0.72), P = (f, lat, up, out) => l.at(s + f, o + lat, up, out);
  // Das Portal steht 30 m vor dem Einschnitt: rechtzeitig absenken, bevor das Auge dort ist
  const rein = tunnel.a - 30, raus = tunnel.b + 30, tun = !berg && S.fahrt ? smooth(rein - (cam === 3 ? 335 : 210), rein - 50, s) * smooth(raus + (cam === 3 ? 365 : 245), raus + (cam === 3 ? 120 : 42), s) : 0, frei = 1 - tun; let snap = 10;
  if (!S.fahrt) {
    const w = Math.sin(S.t * 0.14) * 0.5 + 0.5; P(berg ? lerp(8, 14, w) : lerp(8, 16, w), berg ? 4.6 : lerp(6.7, 9, w), berg ? 2.8 : 3.75, eye); P(berg ? -5 : -8, 0.2, berg ? 1.7 : 1.55, look); snap = 3;
  } else if (cam === 1) { P(-k.nose * 0.52, 0, berg ? 3.74 : k.top(0.48) + 0.48, eye); P(berg ? 19 : 45, 0, berg ? 2 : 1.4, look); snap = 28; }
  else if (cam === 2) { P(berg ? -9 : -36, k.half + 0.3, 2.38, eye); P(berg ? -2 : -20, 35, 3.8, look); snap = 24; } // knapp ausserhalb der Seitenwand, auch in der Kurve
  else if (cam === 4 || cam === 3) {
    if (cam === 3) { P(berg ? -32 : -95, berg ? 25 : 58, berg ? 27 : 69, eye); P(berg ? 3 : 12, 0, 1.3, look); }
    else { P(berg ? -15 : lerp(-23, -20, hoch), 0, berg ? 9.6 : lerp(12.6, 13.8, hoch), eye); P(berg ? 9 : lerp(14, 10, hoch), 0, berg ? 2.3 : 2.55, look); }
    if (tun > 0) { P(cam === 3 ? -21 : -16, cam === 3 ? -1.35 : -0.42, cam === 3 ? 6.22 : 5.24, a); P(19, 0, 1.85, b); eye.lerp(a, tun); look.lerp(b, tun); }
    snap = cam === 4 ? 15 : 9;
  } else {
    const w1 = Math.sin(s / l.L * 6.283 * (berg ? 3 : 5) + 0.6), w2 = Math.sin(s / l.L * 6.283 * (berg ? 2 : 3) + 2);
    P(berg ? 11 + 4 * w1 : lerp(16 + 6 * w1, 23 + 5 * w1, hoch), berg ? 17 + 2 * w2 : lerp(28, 32, hoch) - 3 * w1, berg ? 6 + 1.6 * w2 : 9 + 2.7 * w2, eye); P(berg ? lerp(-6.5, -3, hoch) : lerp(-12, -5, hoch), 0, 2.2, look);
    const n = S.at || nextStation().st, q = Math.abs(mod(s - stopS(n) + l.L / 2, l.L) - l.L / 2), w = smooth(berg ? 34 : 150, berg ? 6 : 25, q) * smooth(berg ? 11 : 30, berg ? 5 : 12, S.v);
    if (w) { P(berg ? 8.5 : 10, berg ? 4.3 : 6.5, berg ? 3 : 4, a); P(berg ? -9 : -13, 0.45, 1.75, b); eye.lerp(a, w); look.lerp(b, w); }
    if (tun) { P(15, 1.55, 3.65, a); P(-7, -0.1, 1.7, b); eye.lerp(a, tun); look.lerp(b, tun); }
  }
  // Beim Einsteigen an die Tuer heran
  const boarding = !!(S.fahrt && S.at && cam === 4 && (S.open > 0 || S.door === 'auf'));
  if (boarding) { const f = S.at.focus ?? (berg ? -9 : -20); P(f + (berg ? 4.7 : 6.5), berg ? 4.25 : 5.72, berg ? 2.45 : 3.24, eye); P(f - 1.6, berg ? 1.54 : 2.22, berg ? 1.55 : 1.9, look); }
  if (boarding !== cameraPose.boarding) { cameraPose.boarding = boarding; camInit = false; S.yaw = S.pitch = 0; }
  if (S.fahrt && (S.yaw || S.pitch)) {
    if (cam === 1 || cam === 2) { look.sub(eye).applyAxisAngle(UP, S.yaw); look.y -= S.pitch * 22; look.add(eye); }
    else { const f = frei * frei; eye.sub(look).applyAxisAngle(UP, S.yaw * f); eye.y = Math.max(eye.y + S.pitch * eye.length() * f, cam === 4 && !boarding ? 4.9 : 1); eye.add(look); }
  }
  if ((!S.fahrt || (cam !== 1 && cam !== 2)) && tun < 1) eye.y = Math.max(eye.y, lerp(ground(eye.x, eye.z) + 2, eye.y, tun), 2.5);
  // Kamera im Zugsystem nachziehen, damit sie bei Tempo nicht zurueckfaellt
  P(0, 0, 0, a); e2.copy(eye).sub(a); l2.copy(look).sub(a);
  if (!camInit) { camInit = true; cameraPose.e = e2.clone(); cameraPose.l = l2.clone(); }
  const q = 1 - Math.exp(-dt * snap); cameraPose.e.lerp(e2, q); cameraPose.l.lerp(l2, q);
  camera.position.copy(a).add(cameraPose.e); b.copy(a).add(cameraPose.l); camera.lookAt(b);
  if (!drag) { const z = Math.exp(-dt * 0.68); S.yaw *= z; S.pitch *= z; if (Math.abs(S.yaw) < 0.002) S.yaw = 0; if (Math.abs(S.pitch) < 0.002) S.pitch = 0; }
}

// ---------- Bild fuer Bild ----------
function update(dt) {
  S.t += dt; drive(dt); place(); people(dt); cameraPose(dt); world.tick(dt, S.t, camera); album?.tick(dt); nass.tick(dt, S.t, camera, mood.rain.value, S.tun || 0); skyU.uT.value = S.t;
  if (moodT < 1) { moodT = Math.min(1, moodT + dt / 1.6); applyMood(from, MOODS[S.wetter], moodT); if (moodT === 1) bakeEnv(); }
  const l = line(), k = TYPES[S.id], n = Math.max(mood.night.value, S.tun || 0);
  sky.position.set(camera.position.x, 0, camera.position.z);
  l.at(S.s - (S.fahrt ? 26 : 8), off(), 0, a); if (S.fahrt && S.cam === 3) l.at(S.s - 60, off(), 0, a);
  { const right = b.set(0, 1, 0).cross(sunDir).normalize(), up = v1.copy(sunDir).cross(right), q = 180 / sun.shadow.mapSize.x, x = a.dot(right), y = a.dot(up); a.addScaledVector(right, Math.round(x / q) * q - x).addScaledVector(up, Math.round(y / q) * q - y); } // Schatten flimmern nicht
  sun.target.position.copy(a); sun.position.copy(a).addScaledVector(sunDir, 260);
  const head = T0().cars[0]; head.updateMatrixWorld();
  beams.forEach((g, i) => { T0().lampPos(i, g.position); g.material.opacity = S.fahrt && (S.cam === 1 || S.cam === 4) ? 0 : 0.1 + n * 0.38; g.scale.setScalar(0.55 + n * 0.55); });
  head.localToWorld(spot.position.set(0, 2, k.len / 2 + 0.6)); l.at(S.s + 34, off(), -0.4, spot.target.position); spot.intensity = n * 620;
  flakes.material.opacity = mood.snow.value * (1 - S.tun); flakes.visible = flakes.material.opacity > 0.03;
  if (flakes.visible) { const p = flakes.geometry.attributes.position, c = camera.position; for (let i = 0; i < p.count; i++) { let y = p.getY(i) - dt * 5.5, x = p.getX(i) + Math.sin(S.t + i) * dt * 0.9, z = p.getZ(i); x = c.x - 35 + mod(x - c.x + 35, 70); y = c.y - 35 + mod(y - c.y + 35, 70); z = c.z - 35 + mod(z - c.z + 35, 70); p.setXYZ(i, x, y, z); } p.needsUpdate = true; }
  if (party > 0 && S.door === 'zu' && S.open === 0) { const q = Math.floor(party * 1.6); party -= dt; if (Math.floor(party * 1.6) !== q) { l.at(S.s + (S.cam === 4 ? 44 : -24) + Math.random() * 20, (S.cam === 4 ? -13 : -25) + Math.random() * 26 - 13, 11 + Math.random() * 10, a); firework(a); } }
  { const p = sparks.g.attributes.position; let any = false; for (let i = 0; i < sparks.n; i++) if (sparks.life[i] > 0) { any = true; sparks.life[i] -= dt; const v = sparks.vel[i]; v.y -= 7 * dt; v.multiplyScalar(1 - 0.9 * dt); if (sparks.life[i] <= 0) p.setXYZ(i, 0, -999, 0); else p.setXYZ(i, p.getX(i) + v.x * dt, p.getY(i) + v.y * dt, p.getZ(i) + v.z * dt); } if (any) p.needsUpdate = true; sparks.p.visible = any; }
  if (S.fahrt) hud();
}
let last = 0, slow = 0, frames = 0, running = true, raf = 0;
function loop(t) {
  raf = requestAnimationFrame(loop); if (!running) return; if (album.offen) { last = t; return; } // das Album ist aufgeschlagen: die Welt wartet
  const real = clamp((t - last) / 1000, 0, 0.25); last = t; // der erste Zeitstempel kann vor dem Ladeende liegen
  update(Math.min(real, 0.06)); draw();
  // zu langsam? Dann schrittweise einfacher zeichnen
  frames++; slow += real; if (frames >= 70 || slow > 1.8) { const ms = slow / frames * 1000; frames = 0; slow = 0; if (ms > 35) { if (guete === 3) guete = ms > 60 ? 1 : 2; else if (ratio > 1) { ratio = Math.max(1, ratio * 0.8); resize(); } else if (guete > 0) { guete--; if (guete === 1) post.samples(0); } else if (ratio > 0.7) { ratio *= 0.82; resize(); } else sun.castShadow = false; } }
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
  set('uhrm', 'r', Math.floor(Date.now() / 60000), e => { const t = new Date(), m = t.getMinutes(); e.setAttribute('transform', `rotate(${m * 6} 522 872)`); $('uhrh').setAttribute('transform', `rotate(${t.getHours() % 12 * 30 + m / 2} 522 872)`); }); // Taschenuhr am Fuehrerstand: echte Uhrzeit
  set('anzahl', 't', S.riders, (e, v) => { e.textContent = v; });
  set('halt', 'i', (here ? S.at : st).id, (e, v) => { e.innerHTML = svg(v); });
  set('stopname', 'n', (here ? S.at : st).name, (e, v) => { e.textContent = v; }); set('karte', 's', here ? 2 : S.roll ? 1 : 0, (e, v) => { e.classList.toggle('arrived', v === 2); e.classList.toggle('braking', v === 1); });
  set('fort', 'w', Math.round(p * 200) / 2, (e, v) => { e.style.width = v + '%'; $('zugpunkt').style.left = 8 + v * 0.92 + '%'; });
  set('karte', 'n', !here && d < (k.line === 'berg' ? 110 : 700), (e, v) => e.classList.toggle('nah', v));
  set('tuer', 'h', !(here && (S.door === 'auf' || S.open === 0)), (e, v) => { e.hidden = v; });
  set('tuer', 'o', S.door === 'auf', (e, v) => { e.classList.toggle('offen', v); e.setAttribute('aria-label', v ? 'Türen schließen' : 'Türen öffnen'); });
  set('tipp', 'h', !(S.lever === 0 && S.v === 0 && S.door === 'zu' && S.idle > 2.25), (e, v) => { e.hidden = v; });
}
function stamps() { $('stempel').innerHTML = myStations().map(s => `<span class="${S.stamps[s.id] ? 'da' : ''}">${svg(s.id)}</span>`).join(''); }
function lever(n) { n = clamp(n, 0, 3); const h = $('hebel'); h.style.setProperty('--p', n); $('griff').style.setProperty('--p', n); h.setAttribute('aria-valuenow', n); h.setAttribute('aria-valuetext', ['Stopp', 'Langsam', 'Mittel', 'Schnell'][n]); if (n !== S.lever) { S.lever = n; snd.click(); if (n > 0 && S.at && S.v === 0) snd.say('Abfahrt!'); } }
function horn() { snd.start(); snd.horn(TYPES[S.id].horn); S.wave = 1.6; if (S.fahrt && S.id !== 'berg') { const L = lines.main.L, g = gegen.find(o => { const d = mod(o.s - S.s, L); return d < 420 || d > L - 160; }); if (g) setTimeout(() => S.fahrt && snd.antwort(TYPES[g.t.id].horn), 1150); } $('hupe').classList.add('an'); setTimeout(() => $('hupe').classList.remove('an'), 220); }
function frame() { lens(); camera.updateProjectionMatrix(); $('rahmen').className = ['', 'kabine', 'fenster', '', ''][S.cam] + (S.wetter === 2 ? ' nacht' : '') + (S.wetter === 4 ? ' regen' : ''); const i = viewOrder.indexOf(S.cam); $('kamera').style.setProperty('--index', i); $('kamera').setAttribute('aria-label', viewNames[S.cam] + ' · Weiter zu ' + viewNames[viewOrder[(i + 1) % 5]]); }
const WI = ['<circle cx="24" cy="24" r="10"/><path d="M24 3v6M24 39v6M3 24h6M39 24h6M9 9l4 4M35 35l4 4M9 39l4-4M35 13l4-4" stroke="currentColor" stroke-width="5" stroke-linecap="round"/>', '<path d="M12 32a12 12 0 0 1 24 0z"/><path d="M4 32h40M10 41h28M24 6v7M7 17l5 4M41 17l-5 4" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"/>', '<path d="M31 5a20 20 0 1 0 13 27A17 17 0 0 1 31 5z"/>', '<path d="M24 4v40M6.700 14l34.600 20M41.300 14 6.700 34M17 7l7 6 7-6M17 41l7-6 7 6" fill="none" stroke="currentColor" stroke-width="4.500" stroke-linecap="round" stroke-linejoin="round"/>', '<path d="M13 28a9 9 0 0 1 0-18 12 12 0 0 1 22 2 8 8 0 0 1 0 16z"/><path d="M14 34l-3 8M25 34l-3 8M36 34l-3 8" stroke="currentColor" stroke-width="5" stroke-linecap="round"/>'];
function weatherIcon() { $('wetter').innerHTML = `<svg viewBox="0 0 48 48" fill="currentColor">${WI[S.wetter]}</svg>`; $('wetter').setAttribute('aria-label', ['Abend', 'Nacht', 'Schnee', 'Regen', 'Tag'][S.wetter] + ' einschalten'); }
function soundIcon() { const o = snd.isOn(); $('ton').setAttribute('aria-pressed', o); $('ton').innerHTML = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M6 18v12h8l12 9V9L14 18z" fill="currentColor"/>${o ? '<path d="M34 17q5 7 0 14M41 11q9 13 0 26"/>' : '<path d="m34 18 11 12M45 18 34 30" stroke="#e2392b"/>'}</svg>`; }
function setMood(n) {
  const src = MOODS[S.wetter]; // mitten im Wechsel vom gerade sichtbaren Stand aus weiter
  if (moodT < 1) from = Object.fromEntries(Object.entries(src).map(([k, v]) => { const o = from[k]; return [k, Array.isArray(v) ? v.map((q, j) => lerp(o[j], q, moodT)) : typeof v === 'number' ? lerp(o, v, moodT) : new T.Color(o).lerp(new T.Color(v), moodT)]; })); else from = src;
  if (S.wetter === 4 && n === 0) nass.bogenAn(line().dir(S.s)); S.wetter = n; moodT = 0; weatherIcon(); $('rahmen').classList.toggle('nacht', n === 2); $('rahmen').classList.toggle('regen', n === 4); if (n === 4) nass.malen(); // nach dem Regen kommt der Regenbogen
}
function menu() { for (const e of $('zuege').children) e.setAttribute('aria-pressed', e.dataset.id === S.id); $('schild').textContent = TYPES[S.id].name; }
// Bilder fuer die Karten entstehen nach und nach, die aktive Karte zuerst
const pics = {}; let queue = [];
function picture(id) { pics[id] = 1; const c = portrait(renderer, id, colors(id), env.texture); [...$('zuege').children].find(e => e.dataset.id === id).replaceChildren(c); }
function repaintCards(ids) { for (const id of ids) picture(id); resize(); }
function nextPic() { if (S.fahrt || document.hidden) { if (queue.length) setTimeout(nextPic, 1200); return; } const id = queue.shift(); if (!id) return; if (!pics[id] && !S.fahrt) { repaintCards([id]); draw(); } setTimeout(nextPic, S.fahrt ? 1500 : 60); }
const showCard = smoothly => { const c = [...$('zuege').children].find(e => e.dataset.id === S.id), z = $('zuege'); z.scrollTo({ left: c.offsetLeft - (z.clientWidth - c.offsetWidth) / 2, behavior: smoothly ? 'smooth' : 'auto' }); };

function go(on) {
  S.fahrt = on; $('start').classList.toggle('weg', on); $('start').inert = on; $('hud').hidden = !on; lever(0); S.yaw = S.pitch = 0; S.idle = 0; shift(); frame(); camInit = false;
  if (!on) { party = 0; drag = null; try { speechSynthesis.cancel(); } catch { /* ohne Sprache */ } }
  if (on) { stamps(); hud(true); snd.jingle(STATIONS.indexOf(S.at)); snd.say('Alle einsteigen!'); }
}

// ---------- Bedienung ----------
let drag = null;
function bind() {
  $('leute').addEventListener('animationend', () => $('leute').classList.remove('boarded'));
  const select = id => { if (id === S.id) return; choose(id); camInit = false; showCard(true); if (!pics[id]) repaintCards([id]); };
  $('zuege').addEventListener('click', e => { const q = e.target.closest('button'); if (q) select(q.dataset.id); });
  const ids = Object.keys(TYPES), go1 = d => select(ids[mod(ids.indexOf(S.id) + d, ids.length)]);
  $('vor').addEventListener('click', () => go1(1)); $('zurueck').addEventListener('click', () => go1(-1));
  $('los').addEventListener('click', () => { snd.start(); go(true); });
  $('heim').addEventListener('click', () => { snd.click(); go(false); choose(S.id); showCard(false); });
  $('hupe').addEventListener('pointerdown', horn);
  $('hupe').addEventListener('click', e => { if (e.detail === 0) horn(); });
  $('tuer').addEventListener('click', () => { if (S.v || !S.at) return; S.door === 'auf' ? closeDoors() : openDoors(); });
  $('kamera').addEventListener('click', () => { snd.click(); changeView(viewOrder[(viewOrder.indexOf(S.cam) + 1) % 5]); });
  $('wetter').addEventListener('click', () => { snd.click(); setMood((S.wetter + 1) % MOODS.length); });
  $('ton').addEventListener('click', () => { snd.start(); snd.mute(snd.isOn()); soundIcon(); });
  const h = $('hebel'), pull = e => { const r = h.getBoundingClientRect(), q = h.clientTop + parseFloat(getComputedStyle(h).paddingTop); lever(Math.floor(clamp((r.bottom - q - e.clientY) / (r.height - 2 * q), 0, 0.999) * 4)); };
  h.addEventListener('pointerdown', e => { if (h.dataset.on) return; snd.start(); try { h.setPointerCapture(e.pointerId); } catch { /* ohne Fang geht es auch */ } h.dataset.on = String(e.pointerId); pull(e); });
  h.addEventListener('pointermove', e => { if (h.dataset.on === String(e.pointerId)) pull(e); });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) h.addEventListener(n, e => { if (h.dataset.on === String(e.pointerId)) delete h.dataset.on; });
  const v = $('view');
  v.addEventListener('pointerdown', e => { if (S.fahrt && !drag) { drag = { x: e.clientX, y: e.clientY, yaw: S.yaw, pitch: S.pitch, id: e.pointerId, t: performance.now(), weit: 0 }; } });
  addEventListener('pointermove', e => { if (drag && e.pointerId === drag.id) { drag.weit = Math.max(drag.weit, Math.hypot(e.clientX - drag.x, e.clientY - drag.y)); if (drag.weit < 9) return; S.yaw = drag.yaw - (e.clientX - drag.x) * 0.005; S.pitch = clamp(drag.pitch + (e.clientY - drag.y) * 0.003, -0.35, 0.9); } });
  for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => { if (drag?.id !== e.pointerId) return; const d = drag; drag = null; if (n === 'pointerup' && d.weit < 14 && performance.now() - d.t < 700 && S.fahrt) { snd.start(); if (!album.tippen(e.clientX, e.clientY) && S.at) S.wave = 1.6; } }); // kurz angetippt: entdecken
  addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey) return; if (e.target === h && ['ArrowUp', 'ArrowDown'].includes(e.key)) e.preventDefault(); if (album.offen) return; if (!S.fahrt) { if (e.key === 'ArrowRight') go1(1); if (e.key === 'ArrowLeft') go1(-1); return; } if (/^[1-5]$/.test(e.key)) { changeView(viewOrder[+e.key - 1]); return; } const f = { ArrowUp: () => lever(S.lever + 1), ArrowDown: () => lever(S.lever - 1), ' ': horn, t: () => !$('tuer').hidden && $('tuer').click(), k: () => $('kamera').click(), w: () => $('wetter').click() }[e.key]; if (f && !(e.key === ' ' && e.target.tagName === 'BUTTON')) { e.preventDefault(); if (!e.repeat) f(); } });
  addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('resize', resize); window.visualViewport?.addEventListener('resize', resize); addEventListener('pageshow', () => { last = performance.now(); resize(); });
  document.addEventListener('visibilitychange', () => { drag = null; delete h.dataset.on; running = !document.hidden; last = performance.now(); snd.pause(document.hidden); });
}
async function boot(kept) {
  if (kept?.id && TYPES[kept.id]) { S.id = kept.id; S.stamps = kept.stamps || {}; }
  const bar = async k => { $('laden').style.width = k * 100 + '%'; await new Promise(r => setTimeout(r, 0)); };
  $('zuege').innerHTML = Object.entries(TYPES).map(([id, k]) => `<button data-id="${id}" aria-label="${k.name}" aria-pressed="false"></button>`).join('');
  menu(); weatherIcon(); soundIcon(); await bar(0.1);
  try { await Promise.race([document.fonts.load('800 74px "M PLUS Rounded 1c"', 'Stadt'), new Promise(r => setTimeout(r, 1500))]); } catch { /* Ersatzschrift */ }
  applyMood(MOODS[0], MOODS[0], 1);
  world = await buildWorld(scene, bar);
  nass = regen(scene, TOUCH); world.laeuten = p => { const d = p.distanceTo(camera.position); if (S.fahrt && d < 170) snd.schranke(1 - d / 185); };
  album = entdecken({ zeichnen: () => draw(), W: world, scene, camera, renderer, S, snd, sun, sky, firework, fertig: () => { party = 9; snd.jingle(4); snd.say('Super! Alles gefunden!'); }, regenAus: () => { const a = nass.l.visible, b = flakes.visible; nass.l.visible = flakes.visible = false; return () => { nass.l.visible = a; flakes.visible = b; }; } });
  applyMood(MOODS[0], MOODS[0], 1); bakeEnv(); choose(S.id); await bar(0.95); update(0.001); await warm();
  const ids = Object.keys(TYPES), at = ids.indexOf(S.id), first = [-1, 0, 1, 2].map(d => ids[mod(at + d, ids.length)]); repaintCards(first); update(0.001); draw(); showCard(); bind(); queue = ids.filter(q => !first.includes(q));
  $('los').disabled = false; $('los').innerHTML = '<svg viewBox="0 0 64 32"><path d="M23 3.500v25q0 4 4 2l22-12q3-2.500 0-5L27 1.500q-4-2-4 2z" fill="#fff"/></svg>';
  last = performance.now(); raf = requestAnimationFrame(loop); setTimeout(nextPic, 400);
  if (kept?.fahrt) { S.s = kept.s; S.at = null; go(true); }
}
const hot = window.claude?.hot;
const view = renderer.domElement;
view.addEventListener('webglcontextlost', e => { e.preventDefault(); running = false; snd.pause(true); const m = $('fehler'); m.hidden = false; m.innerHTML = '<button onclick="location.reload()">Spiel neu starten ↻</button>'; });
view.addEventListener('webglcontextrestored', () => location.reload());
hot?.snapshot?.(() => ({ id: S.id, stamps: S.stamps, fahrt: S.fahrt, s: S.s }));
hot?.ready ? hot.ready(boot) : boot(hot?.data);

// fuer Tests: Zeit von Hand weiterdrehen
self.zug = { get W() { return world; }, get album() { return album; }, get nass() { return nass; }, S, scene, camera, renderer, lines, tunnel, STATIONS, gegen, lever, go, choose, setMood, openDoors, nextStation, get lead() { return lead; }, get train() { return zug; }, guete: n => { guete = n; }, pics: () => repaintCards(Object.keys(TYPES)), stop: () => { cancelAnimationFrame(raf); queue = []; }, step: (sec, dt = 1 / 30) => { for (let t = 0; t < sec; t += dt) update(dt); }, draw };
