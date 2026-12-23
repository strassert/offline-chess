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
  motor = { a: osc('sawtooth', 50), b: osc('triangle', 100), wind: noise('bandpass', 400, 0.6), roll: noise('lowpass', 160, 0.4), echo: noise('bandpass', 180, 1.4) };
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
