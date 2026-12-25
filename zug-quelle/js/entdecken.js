// Entdecken: ueber Tieren, Booten, Burg und Co. schwebt ein Stern. Wer draufdrueckt, bekommt eine Antwort und ein Foto fuers Album
import * as T from './three.js';
import { clamp, texture } from './util.js';

const $ = id => document.getElementById(id), V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), PI = Math.PI, GROSS = 256;
const bild = (n, mal) => texture(n, n, g => { g.translate(n / 2, n / 2); g.scale(n / 64, n / 64); g.lineJoin = 'round'; mal(g); });
const sternform = (g, r, q) => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -PI / 2 + i * PI / 5, d = i % 2 ? q : r; g.lineTo(Math.cos(a) * d, Math.sin(a) * d); } g.closePath(); };

export function entdecken({ W, scene, camera, renderer, S, snd, sun, sky, firework, fertig, regenAus, zeichnen }) {
  const P = q => q.o ? q.o.position : q, M = (k, q) => q.mitte ?? k.mitte, laeuft = [], tu = (dauer, f, ab = 0) => laeuft.push({ t: -ab, dauer, f }), schub = (id, v) => { const s = W.schub(id); s.v = Math.max(s.v, v); };
  // ---------- Reaktionen ----------
  let matrizen = null;
  const huepfen = (id, q, weit = 13, hoch = 0.7) => { // das Tier und seine Nachbarn machen zwei Luftspruenge
    if (!matrizen) { matrizen = []; const da = new Set(); scene.traverse(o => { if (o.isInstancedMesh && o.castShadow && !da.has(o.instanceMatrix)) { da.add(o.instanceMatrix); matrizen.push(o); } }); }
    const orte = new Set(W.stellen[id].map(p => p.x.toFixed(1) + '|' + p.z.toFixed(1)));
    for (const o of matrizen) { if (o.boundingSphere.center.distanceTo(P(q)) > o.boundingSphere.radius + weit) continue; const m = o.instanceMatrix, a = m.array;
      for (let i = 0; i < o.count; i++) { const k = i * 16, d = Math.hypot(a[k + 12] - q.x, a[k + 14] - q.z); if (d > weit || !orte.has(a[k + 12].toFixed(1) + '|' + a[k + 14].toFixed(1)) || m.huepft?.has(i)) continue; const y0 = a[k + 13]; (m.huepft ||= new Set()).add(i); tu(1.15, u => { a[k + 13] = y0 + (u < 1 ? Math.abs(Math.sin(u * PI * 2)) * hoch * (u < 0.5 ? 1 : 0.6) : 0); m.needsUpdate = true; if (u >= 1) m.huepft.delete(i); }, d * 0.045); } }
  };
  const flamme = new T.Mesh(new T.ConeGeometry(0.55, 3.4, 10, 1, true).translate(0, 1.7, 0), new T.MeshBasicMaterial({ color: new T.Color('#ff9a30').multiplyScalar(2), transparent: true, opacity: 0.85, depthWrite: false, side: T.DoubleSide, fog: false })); flamme.visible = false; flamme.position.y = -13.2; let strahl = 0;
  const alle = [
    { id: 'kuh', name: 'Kuh', r: 1.5, mitte: 0.9, stern: 3, weit: 120, foto: [6.4, 1.7, 0.9], tun: q => huepfen('kuh', q) },
    { id: 'schaf', name: 'Schaf', r: 1.2, mitte: 0.8, stern: 2.6, weit: 240, foto: [5.4, 1.5, 0.8], tun: q => huepfen('schaf', q, 16, 0.8) },
    { id: 'pferd', name: 'Pferd', r: 1.8, mitte: 1.5, stern: 4, weit: 240, foto: [7.4, 1.8, 1.4], tun: q => huepfen('pferd', q, 14, 0.9) },
    { id: 'reh', name: 'Reh', r: 1.2, mitte: 1, stern: 3, weit: 230, foto: [5.6, 1.4, 1], tun: q => huepfen('reh', q, 14, 1.1) },
    { id: 'delfin', name: 'Delfin', r: 6, mitte: 1, stern: 6, weit: 260, foto: [15, 3, 1.4], tun: () => schub('delfin', 2.2) },
    { id: 'wal', name: 'Wal', r: 8, mitte: 1.4, stern: 9, weit: 330, foto: [25, 4.5, 2.4], von: 0.95, warte: 1350, orte: () => [W.wal], tun: () => W.wal.auf(true) },
    { id: 'boot', name: 'Boot', r: 6, mitte: 2.4, stern: 12, weit: 330, foto: [21, 5, 3.4], orte: () => W.boats.map(o => ({ o })), tun: q => tu(4, (u, dt, t) => { const k = Math.exp(-t * 0.8) * Math.sin(t * 5); q.o.rotation.z += k * 0.3; q.o.position.y += Math.abs(k) * 0.5; }) },
    { id: 'leuchtturm', name: 'Leuchtturm', r: 9, mitte: 13, stern: 29, weit: 620, foto: [40, 9, 12], tun: q => { if (q.klein) W.hafenlicht = 6; else strahl = 7; } },
    { id: 'ballon', name: 'Ballon', r: 11, mitte: 0, stern: 16, weit: 900, foto: [41, -4, -2], orte: () => W.balloons.map(o => ({ o })), tun: q => { q.o.add(flamme); let y = 0; tu(9, u => { const h = 15 * Math.sin(Math.min(1, u) * PI); q.o.position.y += h - y; y = h; flamme.visible = (u > 0 && u < 0.13) || (u > 0.17 && u < 0.26); flamme.scale.y = 0.8 + Math.random() * 0.5; }); } },
    { id: 'flugzeug', name: 'Flugzeug', r: 14, mitte: 0, stern: 12, weit: 700, foto: [47, 3, 0, -9], von: 0.8, orte: () => [{ o: W.flieger }], tun: () => { if (!W.schub('flugzeug').v) schub('flugzeug', 2.83); } },
    { id: 'riesenrad', name: 'Riesenrad', r: 25, mitte: 0, stern: 29, weit: 900, foto: [78, -8, -3], tun: () => schub('riesenrad', 1.1) },
    { id: 'burg', name: 'Burg', r: 26, mitte: 16, stern: 44, weit: 900, foto: [84, 24, 15], tun: q => { for (let i = 0; i < 6; i++) tu(0.05, u => { if (u >= 1) firework(V(q.x + Math.sin(i * 2.4) * 24, q.y + 48 + (i % 3) * 9, q.z + Math.cos(i * 2.4) * 18), 1.7); }, 0.5 + i * 0.42); } },
    { id: 'muehle', name: 'Windmühle', r: 12, mitte: 9, stern: 25, weit: 620, foto: [36, 9, 9.5], tun: () => schub('muehle', 4.6) },
    { id: 'traktor', name: 'Traktor', r: 4, mitte: 1.6, stern: 6, weit: 320, foto: [12, 3.6, 1.3], orte: () => [W.tractor, W.traktor, W.maehdrescher].filter(Boolean).map(o => ({ o })), tun: q => { tu(1.5, u => { q.o.scale.y = u < 1 ? 1 + Math.sin(u * PI * 9) * 0.07 * (1 - u) : 1; }); wolke(q, 5); } },
    { id: 'kirche', name: 'Kirche', r: 11, mitte: 12, stern: 39, weit: 700, foto: [46, 10, 13], tun: () => schub('kirche', 1) },
    { id: 'schneemann', name: 'Schneemann', r: 2, mitte: 1.6, stern: 4.6, weit: 130, foto: [7.6, 1.5, 1.95], von: 0.3, orte: () => [W.schneemann], tun: () => { W.schneemann.gruss = 3; } },
  ].map(k => ({ ...k, liste: k.orte ? k.orte() : W.stellen[k.id] || [] })).filter(k => k.liste.length && k.liste[0]);

  // ---------- Sterne und Herzen ----------
  const sternT = bild(128, g => { g.shadowColor = 'rgba(20,30,70,.55)'; g.shadowBlur = 5; g.shadowOffsetY = 3; sternform(g, 26, 12.5); g.fillStyle = '#fff'; g.strokeStyle = '#fff'; g.lineWidth = 8; g.stroke(); g.fill(); g.shadowColor = 'transparent'; const q = g.createLinearGradient(0, -24, 0, 24); q.addColorStop(0, '#ffe36b'); q.addColorStop(1, '#ffb400'); g.fillStyle = q; sternform(g, 24, 11.5); g.fill(); g.fillStyle = 'rgba(23,48,107,.9)'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * 5, -2, 1.9, 2.8, 0, 0, 7); g.fill(); } g.strokeStyle = 'rgba(23,48,107,.9)'; g.lineWidth = 2; g.lineCap = 'round'; g.beginPath(); g.arc(0, 2, 5, 0.35, PI - 0.35); g.stroke(); });
  const sterne = alle.map(() => { const s = new T.Sprite(new T.SpriteMaterial({ map: sternT, sizeAttenuation: false, transparent: true, depthWrite: false, fog: false })); s.visible = false; s.renderOrder = 9; s.layers.set(1); scene.add(s); return s; });
  const motive = [bild(64, g => { g.fillStyle = '#ff4d74'; g.strokeStyle = '#fff'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, 22); g.bezierCurveTo(-34, -2, -18, -27, 0, -11); g.bezierCurveTo(18, -27, 34, -2, 0, 22); g.stroke(); g.fill(); }), bild(64, g => { g.fillStyle = '#ffd23f'; g.strokeStyle = '#fff'; g.lineWidth = 5; sternform(g, 23, 10); g.stroke(); g.fill(); }), bild(64, g => { for (const [f, w] of [['#fff', 6], ['#2b6fb0', 0]]) { g.strokeStyle = g.fillStyle = f; g.lineWidth = 4 + w; g.beginPath(); g.moveTo(-9, 15); g.lineTo(-9, -17); g.lineTo(14, -21); g.lineTo(14, 11); g.stroke(); for (const [x, y] of [[-15, 16], [8, 12]]) { g.beginPath(); g.ellipse(x, y, 7 + w / 2.4, 5 + w / 2.4, -0.3, 0, 7); g.fill(); } } })];
  const puffT = bild(64, g => { const q = g.createRadialGradient(0, 0, 2, 0, 0, 30); q.addColorStop(0, 'rgba(255,255,255,.9)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(-32, -32, 64, 64); });
  const teile = Array.from({ length: 16 }, () => { const s = new T.Sprite(new T.SpriteMaterial({ map: motive[0], sizeAttenuation: false, transparent: true, depthWrite: false, depthTest: false, fog: false })); s.visible = false; s.renderOrder = 10; s.layers.set(1); scene.add(s); return s; }); let ti = 0;
  const herzen = (q, k) => { for (let i = 0; i < 7; i++) { const s = teile[ti = (ti + 1) % teile.length], p0 = P(q), x = (Math.random() - 0.5) * 0.13, h = 0.1 + Math.random() * 0.1; s.material.map = motive[(i + k.id.length) % 3]; tu(1.7, u => { s.visible = u > 0 && u < 1; const d = camera.position.distanceTo(p0); s.position.set(p0.x, p0.y + M(k, q) + (0.04 + u * h) * d, p0.z).addScaledVector(rechts, (x + Math.sin(u * 7 + i) * 0.012) * d); s.scale.setScalar(0.052 * Math.min(1, u * 7)); s.material.opacity = clamp((1 - u) * 3); }, i * 0.09); } };
  function wolke(q, n) { for (let i = 0; i < n; i++) { const s = new T.Sprite(new T.SpriteMaterial({ map: puffT, transparent: true, depthWrite: false, color: '#5b5f66' })), p = P(q).clone(); s.layers.set(1); scene.add(s); s.visible = false; tu(1.6, u => { s.visible = u > 0; s.position.set(p.x + Math.sin(i) * u * 0.6, p.y + 3 + u * 4, p.z + 0.8); s.scale.setScalar(0.7 + u * 2.4); s.material.opacity = 0.7 * (1 - u); if (u >= 1) { scene.remove(s); s.material.dispose(); } }, i * 0.16); } }

  // ---------- Suchen am Bildschirm ----------
  const rechts = V(1, 0, 0), v = V(), w = V(), blick = V(); let H = 1, B = 1;
  const amSchirm = (x, y, z) => { v.set(x, y, z).project(camera); return v.z < 1 && w.set(x, y, z).sub(camera.position).dot(blick) > 1 ? [(v.x + 1) / 2 * B, (1 - v.y) / 2 * H] : null; };
  const frei = p => { const c = camera.position; for (let i = 1; i < 14; i++) { const k = i / 14, x = c.x + (p.x - c.x) * k, z = c.z + (p.z - c.z) * k; if (W.y(x, z) > c.y + (p.y - c.y) * k + 1.5) return false; } return true; }, ziel = V();
  const messen = () => { B = innerWidth; H = innerHeight; camera.updateMatrixWorld(); camera.getWorldDirection(blick); rechts.set(1, 0, 0).applyQuaternion(camera.quaternion); };
  function treffer(mx, my) {
    messen(); let best = null, wert = 1; const px = H / 2 / Math.tan(camera.fov * PI / 360);
    alle.forEach((k, i) => { for (const q of k.liste) { const p = P(q), d = camera.position.distanceTo(p); if (d > k.weit * 1.15) continue; const a = amSchirm(p.x, p.y + M(k, q), p.z); if (a) { const g = Math.max(40, k.r / d * px * 1.1), e = Math.hypot(a[0] - mx, a[1] - my) / g; if (e < wert && frei(ziel.set(p.x, p.y + M(k, q), p.z))) { wert = e; best = [k, q]; } } }
      const s = sterne[i]; if (s.visible) { const a = amSchirm(s.position.x, s.position.y, s.position.z); if (a) { const e = Math.hypot(a[0] - mx, a[1] - my) / 52; if (e < wert) { wert = e; best = [k, s.userData.q]; } } } });
    return best;
  }

  // ---------- Album ----------
  const da = new Set(), fotos = {}; try { for (const id of JSON.parse(localStorage.getItem('tobias.album') || '[]')) if (alle.some(k => k.id === id)) da.add(id); } catch { /* ohne Merker */ }
  const merken = () => { try { localStorage.setItem('tobias.album', JSON.stringify([...da])); } catch { /* egal */ } }, zahl = () => { $('fotozahl').textContent = da.size; $('album').classList.toggle('voll', da.size === alle.length); };
  const linse = new T.PerspectiveCamera(34, 1, 0.3, 4200); linse.layers.enable(1);
  const hindernis = [...W.schatten, ...W.buesche.map(b => ({ x: b.x, z: b.z, k: b.k || 1 }))], freieSicht = (p, d, a0) => { let best = a0, wert = -1; for (const w of [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1, 1.6, -1.6, 2.2, -2.2]) { const sx = Math.sin(a0 + w), sz = Math.cos(a0 + w); let f = 3; for (const t of hindernis) { const x = t.x - p.x, z = t.z - p.z, l = x * sx + z * sz; if (l > 0.7 && l < d + 2.5 && Math.abs(z * sx - x * sz) < 5) f = Math.min(f, Math.abs(z * sx - x * sz) / t.k); } f -= Math.abs(w) * 0.12; if (f > wert) { wert = f; best = a0 + w; } if (f > 1.2) break; } return best; }; // kein Busch vor der Linse
  function knipsen(k, q, vonHier) { // richtiges Foto: eine zweite Kamera geht naeher heran
    const tauch = !vonHier && k.id === 'wal' && q.o, ty = tauch && tauch.position.y, tr = tauch && tauch.rotation.x; if (tauch) { tauch.position.y = 0.4; tauch.rotation.x = -0.12; } // fuers Album taucht der Wal kurz auf
    if (k.id === 'delfin') W.delfinFoto(q); const p = P(q), [d, hoch, mitte, seit = 0] = q.foto || k.foto, a0 = k.von ? q.o.rotation.y + k.von : vonHier ? Math.atan2(camera.position.x - p.x, camera.position.z - p.z) : 1.05, a = k.von || d > 12 ? a0 : freieSicht(p, d, a0), r = renderer, pr = r.getPixelRatio(), gr = r.getSize(new T.Vector2()), weg = [...sterne, ...teile].filter(s => s.visible), hell = W.sicht, st = sun.target.position.clone(), so = sun.position.clone(), sk = sky.position.clone();
    linse.position.set(p.x + Math.sin(a) * d, p.y + mitte + hoch, p.z + Math.cos(a) * d); linse.position.y = Math.max(linse.position.y, W.y(linse.position.x, linse.position.z) + 1.3, 1.6); linse.lookAt(p.x, p.y + mitte, p.z); if (seit) linse.lookAt(ziel.set(0, 0, seit).applyQuaternion(q.o.quaternion).add(p).setY(p.y + mitte));
    for (const s of weg) s.visible = false; const regen = regenAus(), licht = W.beam.visible; W.beam.visible = false; W.sicht = 1; W.sehen(linse.position); W.sea.plain(); sky.position.set(linse.position.x, 0, linse.position.z); sun.target.position.copy(p); sun.position.copy(p).add(so).sub(st); sun.target.updateMatrixWorld(); sun.updateMatrixWorld();
    r.shadowMap.needsUpdate = true; r.setPixelRatio(1); r.setSize(GROSS, GROSS, false); r.setRenderTarget(null); r.render(scene, linse);
    const c = document.createElement('canvas'); c.width = c.height = GROSS; c.getContext('2d').drawImage(r.domElement, 0, 0); fotos[k.id] = c;
    if (k.id === 'delfin') W.delfinFoto(null); if (tauch) { tauch.position.y = ty; tauch.rotation.x = tr; } r.setPixelRatio(pr); r.setSize(gr.x, gr.y, false); for (const s of weg) s.visible = true; regen(); W.beam.visible = licht; W.sicht = hell; W.sehen(camera.position); sky.position.copy(sk); sun.target.position.copy(st); sun.position.copy(so); sun.target.updateMatrixWorld(); return c;
  }
  function seite() { $('seiten').replaceChildren(...[...alle.map(k => { const b = document.createElement('button'); b.dataset.id = k.id; b.className = da.has(k.id) ? 'da' : ''; b.setAttribute('aria-label', da.has(k.id) ? k.name : 'Noch nicht gefunden'); if (fotos[k.id]) b.append(fotos[k.id]); return b; }), $('albumzu')]); }
  let offen = false, frisch = null;
  const nach = () => { if (!offen) return; const k = alle.find(q => !fotos[q.id]); if (!k) return; const q = k.liste[Math.floor(k.liste.length / 2)]; knipsen(k, q, false); const b = $('seiten').querySelector(`[data-id="${k.id}"]`); b.replaceChildren(fotos[k.id]); setTimeout(nach, 40); };
  const auf = an => { offen = an; if (an) { zeichnen(); const h = document.createElement('canvas'); h.width = 320; h.height = Math.round(320 * innerHeight / innerWidth); h.getContext('2d').drawImage(renderer.domElement, 0, 0, h.width, h.height); $('album').style.backgroundImage = `linear-gradient(rgba(16,34,78,.62),rgba(16,34,78,.62)),url(${h.toDataURL('image/jpeg', 0.8)})`; } $('album').hidden = !an; if (an) { snd.drive(0, 0, 0, false); seite(); if (frisch) $('seiten').querySelector(`[data-id="${frisch}"]`)?.classList.add('neu'); frisch = null; setTimeout(nach, 60); $('albumzu').focus({ preventScroll: true }); } };
  const wackeln = (e, stark) => e.animate?.([{ rotate: '0deg' }, { rotate: stark + 'deg', scale: 1.08 }, { rotate: -stark + 'deg', scale: 1.08 }, { rotate: stark / 2 + 'deg' }, { rotate: '0deg' }], { duration: 480 });
  $('albumknopf').addEventListener('click', () => { snd.start(); snd.click(); auf(true); }); $('albumzu').addEventListener('click', () => { snd.click(); auf(false); });
  $('album').addEventListener('click', e => { if (e.target === $('album')) auf(false); }); addEventListener('keydown', e => { if (offen && e.key === 'Escape') auf(false); });
  $('seiten').addEventListener('click', e => { const b = e.target.closest('button[data-id]'); if (!b) return; if (da.has(b.dataset.id)) { snd.laut[b.dataset.id]?.(); snd.say(alle.find(k => k.id === b.dataset.id).name + '!'); wackeln(b, 7); } else { snd.plop(); wackeln(b, 3); } });
  function gefunden(k, q) {
    const c = knipsen(k, q, true), neu = !da.has(k.id); da.add(k.id); merken(); zahl(); if (neu) frisch = k.id;
    const z = document.createElement('canvas'); z.width = z.height = GROSS; z.getContext('2d').drawImage(c, 0, 0); const p = $('polaroid'); p.replaceChildren(z); p.hidden = false; $('blitz').animate?.([{ opacity: 0.85 }, { opacity: 0 }], { duration: 420, easing: 'ease-out' });
    const a = $('albumknopf').getBoundingClientRect(), dx = a.left + a.width / 2 - innerWidth / 2, dy = a.top + a.height / 2 - innerHeight * 0.42;
    p.getAnimations?.().forEach(n => n.cancel()); const lauf = p.animate?.([{ transform: 'translate(-50%,-50%) scale(.3) rotate(-14deg)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1.06) rotate(-4deg)', opacity: 1, offset: 0.12 }, { transform: 'translate(-50%,-50%) scale(1) rotate(-5deg)', opacity: 1, offset: 0.72 }, { transform: `translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px)) scale(.12) rotate(8deg)`, opacity: 0.9 }], { duration: 2300, easing: 'ease-in-out' });
    if (lauf) lauf.onfinish = () => { p.hidden = true; wackeln($('albumknopf'), 12); }; else setTimeout(() => { p.hidden = true; }, 1800);
    snd.foto(); if (neu && da.size === alle.length) setTimeout(fertig, 1800);
  }
  zahl();
  let takt = 0;
  return {
    get offen() { return offen; }, alle, da, knipsen, fotos, sterne,
    zu: () => auf(false),
    tippen(x, y) {
      const t = treffer(x, y); if (!t) { const e = $('tupfer'); e.style.left = x + 'px'; e.style.top = y + 'px'; e.animate?.([{ opacity: 0.9, transform: 'translate(-50%,-50%) scale(.3)' }, { opacity: 0, transform: 'translate(-50%,-50%) scale(1.3)' }], { duration: 420 }); return null; }
      const [k, q] = t; snd.laut[k.id]?.(); k.tun(q); herzen(q, k); if (!da.has(k.id)) setTimeout(() => gefunden(k, q), k.warte || 520); return k.id;
    },
    tick(dt) {
      for (let i = laeuft.length - 1; i >= 0; i--) { const l = laeuft[i]; l.t += dt; if (l.t < 0) continue; l.f(Math.min(1, l.t / l.dauer), dt, l.t); if (l.t >= l.dauer) laeuft.splice(i, 1); }
      if (strahl > 0) { strahl -= dt; W.beam.visible = true; W.beam.material.opacity = Math.max(W.beam.material.opacity, 0.3 * clamp(strahl)); }
      const an = S.fahrt && !(S.tun > 0.4); if ((takt -= dt) <= 0) { takt = 0.18; messen(); const oben = B < 560 ? 106 : 66; // darueber liegen die Knoepfe
        // je Art ein Stern: ueber dem naechsten, das man gerade sieht
        alle.forEach((k, i) => { const s = sterne[i]; s.userData.q = null; if (!an || da.has(k.id)) return; let bd = k.weit; for (const q of k.liste) { const p = P(q), d = camera.position.distanceTo(p); if (d >= bd) continue; for (const h of [q.stern ?? k.stern, M(k, q)]) { const a = amSchirm(p.x, p.y + h, p.z); if (!a || a[0] < 30 || a[0] > B - 30 || a[1] < oben || a[1] > H - 30 || !frei(ziel.set(p.x, p.y + h, p.z))) continue; bd = d; s.userData.q = q; s.userData.h = h; break; } } }); }
      alle.forEach((k, i) => { const s = sterne[i], q = s.userData.q; s.visible = !!q && an; if (!q) return; const p = P(q); const h = s.userData.hz = s.userData.wer === q ? s.userData.hz + (s.userData.h - s.userData.hz) * Math.min(1, dt * 3) : s.userData.h; s.userData.wer = q; s.position.set(p.x, p.y + h + Math.sin(S.t * 2.6 + i) * 0.25, p.z); s.scale.setScalar(0.085 + 0.008 * Math.sin(S.t * 5 + i)); s.material.rotation = Math.sin(S.t * 1.7 + i) * 0.16; });
    },
  };
}
