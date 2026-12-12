// Background music: three original tunes in Greek dance styles, played live with Web Audio
// (no audio files, nothing to license). They rotate in this order while the game is on:
//   1. "Tsifteteli"       – hijaz on D over a doumbek groove.
//   2. "Kalamatianos"     – the 7/8 (3+2+2) circle dance, G major.
//   3. "Village Sirtaki"  – hasapiko/sirtaki in 2/4, D minor. Starts slow and speeds up every time round,
//                           with handclaps once it gets fast, then starts over slowly.
// Instruments: bouzouki (double-course pluck with tremolo on long notes), rhythm bouzouki, bass,
// doumbek (dum / tek) and claps.
const VOL = 0.34;
let ctx = null, master = null, bus = null, rev = null, timer = null;
let wanted = false, ducked = false, muted = false;
try { muted = localStorage.getItem("reelgreek-mute") === "1" } catch (e) { }

const D4 = 293.66, hz = st => D4 * Math.pow(2, st / 12);
const MIN = [0, 3, 7], MAJ = [0, 4, 7];

// ---- the tunes. Notes are semitones from D4 (D=0 E=2 F=3 F#=4 G=5 A=7 Bb=8 B=9 C=10 D5=12 ...).
// Each bar: melody as [note, length in units] (null = rest) and its chord [root, quality].
const SONGS = [
  { name: "Tsifteteli", unitsPerBar: 16, unit: 1 / 4, bpm: 112, loops: 4,
    drums: "D..tt.t.D.t.tt..", bass: [0, 6, 8], chordAt: [4, 12],
    bars: [
      [[[12, 2], [13, 2], [16, 4], [17, 2], [16, 2], [13, 4]], [0, MAJ]],
      [[[12, 4], [10, 2], [8, 2], [7, 8]], [0, MAJ]],
      [[[8, 2], [7, 2], [5, 2], [4, 2], [5, 4], [7, 4]], [5, MIN]],
      [[[1, 2], [4, 2], [1, 2], [0, 2], [0, 8]], [0, MAJ]],
      [[[7, 2], [8, 2], [10, 2], [12, 2], [13, 4], [12, 4]], [10, MIN]],
      [[[10, 2], [8, 2], [7, 2], [8, 2], [7, 8]], [0, MAJ]],
      [[[5, 2], [7, 2], [8, 2], [7, 2], [5, 2], [4, 2], [1, 4]], [5, MIN]],
      [[[4, 2], [1, 2], [0, 4], [0, 8]], [0, MAJ]]] },
  { name: "Kalamatianos", unitsPerBar: 7, unit: 1 / 2, bpm: 168, loops: 4,
    drums: "D..t.t.", bass: [0], chordAt: [3, 5],
    bars: [
      [[[5, 1], [9, 1], [12, 1], [14, 2], [12, 2]], [5, MAJ]],
      [[[10, 1], [9, 1], [7, 1], [9, 2], [5, 2]], [5, MAJ]],
      [[[7, 1], [9, 1], [10, 1], [12, 2], [9, 2]], [0, MAJ]],
      [[[7, 3], [5, 2], [4, 2]], [0, MAJ]],
      [[[5, 1], [9, 1], [12, 1], [17, 2], [16, 2]], [5, MAJ]],
      [[[14, 1], [16, 1], [17, 1], [14, 2], [10, 2]], [10, MAJ]],
      [[[9, 1], [10, 1], [12, 1], [10, 2], [7, 2]], [0, MAJ]],
      [[[5, 3], [5, 4]], [5, MAJ]]] },
  { name: "Village Sirtaki", unitsPerBar: 16, unit: 1 / 4, bpm: 88, accel: 10, maxBpm: 152, loops: 7,
    drums: "D...t.t.D...t.tt", bass: [0, 8], chordAt: [4, 12],
    bars: [
      [[[7, 4], [12, 2], [10, 2], [8, 2], [7, 2], [5, 2], [7, 2]], [0, MIN]],
      [[[3, 4], [5, 2], [3, 2], [2, 4], [0, 4]], [0, MIN]],
      [[[7, 2], [7, 2], [12, 2], [14, 2], [15, 4], [14, 2], [12, 2]], [0, MIN]],
      [[[10, 2], [8, 2], [7, 4], [7, 8]], [7, MAJ]],
      [[[5, 2], [7, 2], [8, 4], [7, 2], [5, 2], [3, 4]], [5, MIN]],
      [[[2, 2], [3, 2], [5, 4], [3, 2], [2, 2], [0, 4]], [0, MIN]],
      [[[2, 2], [3, 2], [2, 2], [0, 2], [-1, 4], [2, 4]], [7, MAJ]],
      [[[0, 8], [null, 4], [7, 2], [9, 2]], [0, MIN]],
      // second half: higher, answering phrase
      [[[12, 4], [12, 2], [14, 2], [15, 2], [14, 2], [12, 4]], [10, MAJ]],
      [[[10, 4], [10, 2], [12, 2], [14, 2], [12, 2], [10, 4]], [3, MAJ]],
      [[[8, 2], [10, 2], [12, 4], [10, 2], [8, 2], [7, 4]], [5, MIN]],
      [[[5, 2], [7, 2], [8, 2], [7, 2], [7, 8]], [7, MAJ]],
      [[[7, 2], [12, 2], [10, 2], [8, 2], [7, 2], [5, 2], [3, 2], [5, 2]], [0, MIN]],
      [[[7, 4], [5, 2], [3, 2], [2, 4], [3, 4]], [5, MIN]],
      [[[2, 2], [3, 2], [2, 2], [0, 2], [-1, 2], [0, 2], [2, 4]], [7, MAJ]],
      [[[0, 12], [null, 4]], [0, MIN]]] }
];

let song = 0, bar = 0, loop = 0, bpm = SONGS[0].bpm, nextBarT = 0;

function impulse(sec, decay) { const r = ctx.sampleRate, l = Math.floor(r * sec), b = ctx.createBuffer(2, l, r); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < l; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / l, decay) } return b }
let noiseBuf = null;
function noise() { if (noiseBuf) return noiseBuf; const l = ctx.sampleRate; noiseBuf = ctx.createBuffer(1, l, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < l; i++) d[i] = Math.random() * 2 - 1; return noiseBuf }

// Bouzouki: three metal courses (two detuned saws + an octave), bright attack, quick decay.
function pluck(f, t, dur, gain, bright = 5200) {
  const g = ctx.createGain(), lp = ctx.createBiquadFilter();
  lp.type = "lowpass"; lp.Q.value = 3; lp.frequency.setValueAtTime(bright, t); lp.frequency.exponentialRampToValueAtTime(900, t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + .003); g.gain.exponentialRampToValueAtTime(.0004, t + dur);
  [[f, -5, "sawtooth", .45], [f, 6, "sawtooth", .45], [f * 2, 0, "triangle", .3]].forEach(([fr, dt, type, v]) => {
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = fr; o.detune.value = dt;
    const og = ctx.createGain(); og.gain.value = v; o.connect(og); og.connect(lp); o.start(t); o.stop(t + dur + .05);
  });
  lp.connect(g); g.connect(bus);
}
// A melody note: short notes are single picks; long notes get the bouzouki tremolo.
function melodyNote(n, t, sec) {
  const f = hz(n + 12);
  if (sec < .32) { pluck(f, t, Math.max(.18, sec * 1.4), .17); return }
  const step = .065; let k = 0;
  for (let x = 0; x < sec - .02; x += step, k++) pluck(f, t + x, .16, k ? .1 + .03 * Math.sin(k) : .18);
}
function bass(f, t, gain = .5) {
  const o = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter(); o.type = "triangle"; o.frequency.value = f; lp.type = "lowpass"; lp.frequency.value = 700;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + .008); g.gain.exponentialRampToValueAtTime(.001, t + .34);
  o.connect(lp); lp.connect(g); g.connect(bus); o.start(t); o.stop(t + .4);
}
function chord([root, q], t, gain = .055) { q.forEach((iv, i) => pluck(hz(root + iv), t + i * .008, .2, gain, 3200)) }
// Doumbek: "dum" is the deep centre hit, "tek" the bright rim hit.
function dum(t, gain = .5) {
  const o = ctx.createOscillator(), g = ctx.createGain(); o.type = "sine";
  o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(58, t + .18);
  g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(.001, t + .3); o.connect(g); g.connect(bus); o.start(t); o.stop(t + .32);
}
function tek(t, gain = .22, f = 4200) {
  const s = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise();
  bp.type = "bandpass"; bp.frequency.value = f; bp.Q.value = 1.4;
  g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(.001, t + .06);
  s.connect(bp); bp.connect(g); g.connect(bus); s.start(t, Math.random() * .5); s.stop(t + .08);
}
function clap(t, gain = .16) { [0, .012, .024].forEach(d => tek(t + d, gain, 1500)) }

function scheduleBar(t) {
  const S = SONGS[song], [mel, ch] = S.bars[bar];
  const u = 60 / bpm * S.unit; // seconds per unit
  // melody
  let x = 0; mel.forEach(([n, d]) => { if (n !== null) melodyNote(n, t + x * u, d * u); x += d });
  // bass (root, and the fifth on later hits) and offbeat chords
  S.bass.forEach((pos, i) => bass(hz(ch[0] - 24 + (i % 2 ? 7 : 0)), t + pos * u));
  S.chordAt.forEach(pos => chord(ch, t + pos * u));
  if (S.unitsPerBar === 16) [2, 6, 10, 14].forEach(pos => chord(ch, t + pos * u, .03));
  // drums
  [...S.drums].forEach((c, i) => { if (c === "D") dum(t + i * u); else if (c === "t") tek(t + i * u) });
  // the sirtaki gets claps on the off-beats once it's going fast
  if (S.accel && bpm >= 126) [4, 12].forEach(pos => clap(t + pos * u));
  // advance
  const len = S.unitsPerBar * u;
  bar++;
  if (bar >= S.bars.length) {
    bar = 0; loop++;
    if (S.accel && bpm < S.maxBpm) bpm = Math.min(S.maxBpm, bpm + S.accel);
    if (loop >= S.loops) { song = (song + 1) % SONGS.length; loop = 0; bpm = SONGS[song].bpm; return len + 60 / bpm } // a beat's breath between tunes
  }
  return len;
}
function tick() { while (nextBarT < ctx.currentTime + .4) nextBarT += scheduleBar(nextBarT) }
function init() {
  if (ctx) return true;
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = 0;
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3; master.connect(comp); comp.connect(ctx.destination);
  bus = ctx.createGain(); bus.gain.value = 1;
  const dry = ctx.createGain(); dry.gain.value = .9; const wet = ctx.createGain(); wet.gain.value = .18; rev = ctx.createConvolver(); rev.buffer = impulse(1.4, 3);
  bus.connect(dry); bus.connect(rev); rev.connect(wet); dry.connect(master); wet.connect(master);
  nextBarT = ctx.currentTime + .3;
  return true;
}
function apply() {
  if (!ctx) return;
  const on = wanted && !ducked && !muted && !document.hidden, t = ctx.currentTime;
  master.gain.cancelScheduledValues(t); master.gain.setValueAtTime(master.gain.value, t);
  if (on) {
    if (ctx.state === "suspended") ctx.resume();
    if (!timer) { nextBarT = Math.max(nextBarT, ctx.currentTime + .1); timer = setInterval(tick, 120) }
    master.gain.linearRampToValueAtTime(VOL, t + 1.2);
  } else {
    master.gain.linearRampToValueAtTime(0, t + .6);
    if (timer) { const tm = timer; timer = null; setTimeout(() => clearInterval(tm), 700) }
  }
}
// Browsers only allow sound after the first tap or key press (the "Ela mesa!" button counts).
function unlock() { if (init()) { if (ctx.state === "suspended") ctx.resume(); apply() } }
["pointerdown", "keydown", "touchstart"].forEach(e => window.addEventListener(e, unlock, { capture: true, passive: true }));
document.addEventListener("visibilitychange", apply);

const listeners = new Set();
export const music = {
  // Should music be playing on this screen?
  want(on) { wanted = !!on; apply() },
  // Pause while a clip plays.
  duck(on) { ducked = !!on; apply() },
  isMuted: () => muted,
  setMuted(m) { muted = !!m; try { localStorage.setItem("reelgreek-mute", muted ? "1" : "0") } catch (e) { } listeners.forEach(f => f(muted)); if (!muted) unlock(); apply() },
  toggle() { music.setMuted(!muted) },
  onChange(f) { listeners.add(f) },
  // Skip to the next tune (handy for testing: __music.next()).
  next() { song = (song + 1) % SONGS.length; bar = 0; loop = 0; bpm = SONGS[song].bpm },
  state: () => ({ playing: !!timer, gain: master ? +master.gain.value.toFixed(3) : 0, wanted, ducked, muted, tune: SONGS[song].name, bpm, bar, loop })
};
window.__music = music;
