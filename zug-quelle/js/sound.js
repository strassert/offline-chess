// Alle Geraeusche entstehen im Browser, es werden keine Tondateien geladen
let ac, master, motor, on = true;
const now = () => ac.currentTime;

export function start() {
  if (ac) { if (ac.state !== 'running') ac.resume().catch(() => {}); return; }
  const C = window.AudioContext || window.webkitAudioContext;
  if (!C) return;
  ac = new C(); master = ac.createGain(); master.gain.value = on ? 0.8 : 0;
  const comp = ac.createDynamicsCompressor(); master.connect(comp); comp.connect(ac.destination);
  const len = ac.sampleRate * 2, buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const noise = (type, f, q) => { const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = buf; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.value = 0; s.connect(b); b.connect(g); g.connect(master); s.start(); return { b, g }; };
  const osc = (type, f) => { const o = ac.createOscillator(), l = ac.createBiquadFilter(), g = ac.createGain(); o.type = type; o.frequency.value = f; l.type = 'lowpass'; l.frequency.value = 700; g.gain.value = 0; o.connect(l); l.connect(g); g.connect(master); o.start(); return { o, l, g }; };
  motor = { a: osc('sawtooth', 50), b: osc('triangle', 100), wind: noise('bandpass', 400, 0.6), roll: noise('lowpass', 160, 0.4), echo: noise('bandpass', 180, 1.4), regen: noise('highpass', 1500, 0.3), dach: noise('bandpass', 520, 0.5) };
  motor.buf = buf;
  if (ac.state !== 'running') ac.resume().catch(() => {});
}
export function mute(m) { on = !m; if (ac) master.gain.setTargetAtTime(on ? 0.8 : 0, now(), 0.05); if (m) try { speechSynthesis.cancel(); } catch { /* nicht vorhanden */ } }
export const isOn = () => on;
export function pause(p) { if (ac) (p ? ac.suspend() : ac.resume()).catch(() => {}); }

// k = Tempo 0..1, pull = Beschleunigen 0..1
export function drive(k, pull, tunnel, berg) {
  if (!motor) return;
  const t = now(), s = (p, v) => p.setTargetAtTime(v, t, 0.08), go = k > 0.004 ? 1 : 0;
  const f = berg ? 46 + k * 70 : 60 + k * 420;
  s(motor.a.o.frequency, f); s(motor.b.o.frequency, f * (berg ? 3 : 2.02));
  s(motor.a.g.gain, go * (0.018 + 0.05 * pull) * (berg ? 1.7 : 1)); s(motor.b.g.gain, go * (0.012 + 0.03 * pull));
  s(motor.a.l.frequency, 300 + k * 1500);
  s(motor.wind.b.frequency, 300 + k * 1100); s(motor.wind.g.gain, k * k * (berg ? 0.03 : 0.17));
  s(motor.roll.g.gain, Math.min(1, k * 3) * 0.32); s(motor.echo.g.gain, tunnel * k * 0.9);
}

// Regen: Rauschen und dumpfes Trommeln auf dem Dach
export function regen(k) { if (!motor) return; motor.regen.g.gain.setTargetAtTime(k * 0.07, now(), 0.3); motor.dach.g.gain.setTargetAtTime(k * 0.13, now(), 0.3); }

function tone(f, at, dur, vol, type = 'triangle', a = 0.02) {
  if (!ac) return;
  const o = ac.createOscillator(), g = ac.createGain(), t = now() + at;
  o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + a); g.gain.setValueAtTime(vol, t + Math.max(a, dur * 0.55)); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
}
function hiss(at, dur, vol, f, type = 'bandpass', sweep = 1) {
  if (!ac) return;
  const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(), t = now() + at;
  s.buffer = motor.buf; s.loop = true; b.type = type; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(f * sweep, t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + dur * 0.25); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  s.connect(b); b.connect(g); g.connect(master); s.start(t); s.stop(t + dur + 0.05);
}
export const horn = notes => { for (const f of notes) { tone(f, 0, 0.95, 0.13, 'sawtooth', 0.05); tone(f * 0.5, 0, 0.95, 0.09, 'square', 0.05); } };
export const doorOpen = () => { hiss(0, 0.5, 0.3, 2600, 'bandpass', 0.5); tone(784, 0.1, 0.5, 0.16, 'sine'); tone(988, 0.35, 0.7, 0.16, 'sine'); };
export const doorClose = () => { [0, 0.28, 0.56].forEach(t => { tone(988, t, 0.2, 0.13, 'sine'); }); hiss(0.75, 0.5, 0.3, 1500, 'bandpass', 1.6); tone(110, 1.2, 0.18, 0.3, 'sine', 0.005); };
export const jingle = i => { const s = [[659, 784, 988, 880, 1175], [587, 880, 784, 1047, 880], [784, 659, 880, 988, 784], [523, 659, 784, 1047, 784], [698, 880, 1047, 1319, 1397]][i % 5]; s.forEach((f, n) => { tone(f, n * 0.2, 0.75, 0.13, 'triangle', 0.01); tone(f * 2, n * 0.2, 0.5, 0.03, 'sine', 0.01); }); };
export const board = n => tone([523, 587, 659, 784, 880, 1047][n % 6], 0, 0.22, 0.13, 'sine', 0.01);
export const pass = () => { hiss(0, 1.8, 0.7, 500, 'bandpass', 0.6); hiss(0, 1.6, 0.5, 120, 'lowpass', 0.7); };
export const click = () => tone(240, 0, 0.07, 0.25, 'square', 0.003);
export const tick = () => { tone(150, 0, 0.05, 0.16, 'square', 0.002); hiss(0, 0.04, 0.12, 1900); };
export const boom = () => { hiss(0, 0.9, 0.5, 700, 'lowpass', 0.2); for (let i = 0; i < 5; i++) tone(1300 + Math.random() * 1500, 0.15 + i * 0.07, 0.25, 0.04, 'sine', 0.005); };
export const bell = () => { tone(1480, 0, 0.6, 0.04, 'sine', 0.004); tone(2210, 0, 0.4, 0.02, 'sine', 0.004); };


// Stimme: Tonhoehe laeuft durch die Stuetzpunkte [Anteil, Hz], zit = Zittern [Hz, Anteil], fil = Klangfarbe [Hz, Guete]
function stimme(at, dur, vol, pts, { type = 'sawtooth', zit, fil = [900, 0.8], art = 'lowpass', beb } = {}) {
  if (!ac) return;
  const o = ac.createOscillator(), b = ac.createBiquadFilter(), g = ac.createGain(), t = now() + at, ende = t + dur + 0.05; o.type = type; b.type = art; b.frequency.value = fil[0]; b.Q.value = fil[1];
  pts.forEach(([k, f], i) => { if (i) o.frequency.exponentialRampToValueAtTime(f, t + k * dur); else o.frequency.setValueAtTime(f, t); });
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + dur * 0.12); g.gain.setValueAtTime(vol, t + dur * 0.65); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  const lfo = (hz, tiefe, ziel) => { const l = ac.createOscillator(), q = ac.createGain(); l.frequency.value = hz; q.gain.value = tiefe; l.connect(q); q.connect(ziel); l.start(t); l.stop(ende); };
  if (zit) lfo(zit[0], pts[0][1] * zit[1], o.frequency); if (beb) lfo(beb[0], vol * beb[1], g.gain);
  o.connect(b); b.connect(g); g.connect(master); o.start(t); o.stop(ende);
}
// Was man draussen antippen kann, hat seine eigene Stimme
export const laut = {
  kuh: () => { stimme(0, 1.35, 0.3, [[0, 105], [0.25, 158], [0.7, 146], [1, 96]], { fil: [520, 3], zit: [5, 0.015] }); stimme(0, 1.35, 0.1, [[0, 210], [0.25, 316], [0.7, 292], [1, 192]], { fil: [900, 2] }); tone(1240, 0.2, 0.5, 0.05, 'sine', 0.004); tone(1240, 0.75, 0.5, 0.04, 'sine', 0.004); },
  schaf: () => { for (const [t, f] of [[0, 430], [0.75, 360]]) stimme(t, 0.62, 0.17, [[0, f], [0.2, f * 1.12], [1, f * 0.86]], { fil: [1300, 2.2], art: 'bandpass', beb: [19, 0.75] }); },
  pferd: () => { stimme(0, 1.15, 0.13, [[0, 760], [0.15, 1350], [0.5, 1020], [1, 480]], { zit: [13, 0.13], fil: [1700, 1.4], art: 'bandpass', type: 'square' }); for (let i = 0; i < 6; i++) hiss(1.05 + i * 0.17 + (i % 2) * 0.03, 0.07, 0.4, 900, 'bandpass', 0.6); },
  reh: () => { for (let i = 0; i < 4; i++) hiss(i * 0.15, 0.09, 0.3, 700, 'bandpass', 0.6); stimme(0.65, 0.2, 0.1, [[0, 900], [1, 520]], { type: 'triangle' }); },
  delfin: () => { for (let i = 0; i < 9; i++) tone(2500 + i * 130, i * 0.045, 0.04, 0.07, 'square', 0.002); stimme(0.5, 0.42, 0.12, [[0, 1500], [0.4, 3200], [1, 2300]], { type: 'sine', fil: [6000, 0.5] }); hiss(0.95, 0.8, 0.35, 1800, 'bandpass', 0.4); },
  wal: () => { stimme(0, 1.9, 0.26, [[0, 130], [0.35, 330], [0.6, 250], [1, 480]], { type: 'sine', fil: [1200, 1], zit: [4, 0.03] }); hiss(0.7, 1.9, 0.5, 1500, 'bandpass', 0.5); },
  boot: () => { for (const [t, d] of [[0, 0.45], [0.62, 1.1]]) for (const f of [174, 220, 261]) stimme(t, d, 0.1, [[0, f], [1, f * 0.985]], { fil: [900, 1] }); },
  leuchtturm: () => { stimme(0, 1.7, 0.32, [[0, 92], [1, 88]], { fil: [360, 2] }); stimme(0, 1.7, 0.12, [[0, 138], [1, 132]], { fil: [420, 2] }); },
  ballon: () => { hiss(0, 1.1, 0.55, 480, 'lowpass', 1.4); hiss(1.4, 0.7, 0.45, 480, 'lowpass', 1.3); },
  flugzeug: () => { stimme(0, 2.6, 0.16, [[0, 110], [0.35, 190], [0.7, 150], [1, 105]], { fil: [700, 1.2], beb: [27, 0.5] }); hiss(0, 2.4, 0.2, 600, 'bandpass', 0.7); },
  riesenrad: () => { [784, 659, 784, 1047, 988, 784, 880, 1047, 1319, 1175, 1047].forEach((f, i) => { tone(f, i * 0.19, 0.34, 0.1, 'triangle', 0.006); tone(f / 2, i * 0.19, 0.16, i % 2 ? 0.03 : 0.07, 'square', 0.005); }); },
  burg: () => { [0, 0.24, 0.48, 0.6, 0.72].forEach((t, i) => { tone(i < 3 ? 72 : 88, t, 0.42, 0.45, 'sine', 0.004); hiss(t, 0.09, 0.3, 260, 'lowpass', 0.5); }); },
  muehle: () => { for (let i = 0; i < 6; i++) hiss(i * 0.24, 0.32, 0.28 - i * 0.03, 420, 'bandpass', 1.7); tone(196, 0, 0.12, 0.1, 'square', 0.005); },
  traktor: () => { for (let i = 0; i < 11; i++) { tone(64, i * 0.1, 0.08, 0.36, 'square', 0.004); hiss(i * 0.1, 0.05, 0.12, 380, 'lowpass', 0.6); } for (const t of [0.35, 0.72]) stimme(t, 0.24, 0.13, [[0, 392], [1, 385]], { fil: [1500, 1] }); },
  kirche: () => { for (const [t, f] of [[0, 392], [0.55, 330], [1.1, 392], [1.65, 294]]) for (const [m, v] of [[1, 0.17], [2.01, 0.08], [2.42, 0.06], [3.03, 0.03], [0.5, 0.1]]) tone(f * m, t, 1.9, v, 'sine', 0.004); },
  schneemann: () => { [660, 784, 660, 880, 1047].forEach((f, i) => stimme(i * 0.13, 0.13, 0.13, [[0, f], [1, f * 1.12]], { type: 'triangle', fil: [3000, 0.6] })); hiss(0.7, 0.3, 0.2, 2600, 'highpass', 0.7); },
};
export const foto = () => { hiss(0, 0.05, 0.5, 4200, 'highpass', 0.8); tone(1900, 0, 0.03, 0.14, 'square', 0.002); hiss(0.1, 0.07, 0.35, 2600, 'highpass', 0.7); [1047, 1319, 1568].forEach((f, i) => tone(f, 0.28 + i * 0.09, 0.4, 0.09, 'triangle', 0.006)); };
export const plop = () => stimme(0, 0.12, 0.12, [[0, 420], [1, 760]], { type: 'sine', fil: [3000, 0.5] });
export const schranke = k => { tone(1180, 0, 0.5, 0.12 * k, 'sine', 0.003); tone(2370, 0, 0.3, 0.05 * k, 'sine', 0.003); tone(990, 0.42, 0.5, 0.12 * k, 'sine', 0.003); tone(1990, 0.42, 0.3, 0.05 * k, 'sine', 0.003); };
export const pfiff = () => { stimme(0, 0.42, 0.12, [[0, 2300], [0.1, 2750], [1, 2700]], { type: 'sine', fil: [6000, 0.5], beb: [32, 0.8] }); };
export const antwort = notes => { for (const f of notes) { tone(f * 0.94, 0, 0.7, 0.045, 'sawtooth', 0.09); tone(f * 0.47, 0, 0.7, 0.04, 'square', 0.09); } };

// Ansagen spricht die Stimme des Geraets, falls es eine deutsche hat
let voice;
export function say(text) {
  if (!on || !ac) return;
  try {
    const v = speechSynthesis.getVoices(); voice ??= v.find(x => /^de[-_]AT/i.test(x.lang)) || v.find(x => /^de/i.test(x.lang));
    if (v.length && !voice) return;
    const u = new SpeechSynthesisUtterance(text); u.lang = voice?.lang || 'de-DE'; if (voice) u.voice = voice; u.rate = 0.95; u.pitch = 1.1; u.volume = 1;
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  } catch { /* dann eben ohne Ansage */ }
}
