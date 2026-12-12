// Background music: three original tunes in Greek dance styles, made in the browser with Web Audio
// (no audio files, nothing to license). They rotate in this order while the game is on:
//   1. "Kalamatianos"     – the 7/8 (3+2+2) circle dance, G major.
//   2. "Tsifteteli"       – hijaz on D over a doumbek groove.
//   3. "Village Sirtaki"  – hasapiko/sirtaki in 2/4, D minor. Starts slow and speeds up every time round,
//                           with handclaps once it gets fast.
// Instruments: bouzouki (double-course pluck with tremolo on long notes), rhythm bouzouki, bass,
// doumbek (dum / tek) and claps.
//
// Smooth playback: each tune (and each Sirtaki tempo) is drawn ONCE into a sound clip, in quiet moments,
// then the clips are simply queued back to back. Nothing is built note-by-note while the game runs,
// so busy screens and slow TV browsers can't make it stutter.
const VOL = 0.34, RATE = 32000;
let ctx = null, master = null, wanted = false, ducked = false, muted = false;
try { muted = localStorage.getItem("reelgreek-mute") === "1" } catch (e) { }

const D4 = 293.66, hz = st => D4 * Math.pow(2, st / 12);
const MIN = [0, 3, 7], MAJ = [0, 4, 7];

// ---- the tunes. Notes are semitones from D4 (D=0 E=2 F=3 F#=4 G=5 A=7 Bb=8 B=9 C=10 D5=12 ...).
// Each bar: melody as [note, length in units] (null = rest) and its chord [root, quality].
const SONGS = [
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
  { name: "Village Sirtaki", unitsPerBar: 16, unit: 1 / 4, bpm: 88, accel: 16, maxBpm: 152, loops: 5,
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

// The running order: Kalamatianos ×4, Tsifteteli ×4, then the Sirtaki once at each tempo (getting faster).
const PLAN = [];
SONGS.forEach((S, si) => {
  if (S.accel) { for (let b = S.bpm; ; b = Math.min(S.maxBpm, b + S.accel)) { PLAN.push({ si, bpm: b, gap: 0 }); if (b >= S.maxBpm) break } }
  else for (let i = 0; i < S.loops; i++) PLAN.push({ si, bpm: S.bpm, gap: 0 });
  PLAN[PLAN.length - 1].gap = 60 / PLAN[PLAN.length - 1].bpm; // a beat's breath between tunes
});

/* ---------- instruments: drawn sample by sample straight into the clip (fast, no audio graph) ---------- */
const TAU = Math.PI * 2;
function kit(buf) {
  const N = buf.length, R = RATE;
  const at = t => Math.round(t * R);
  // Bouzouki: three metal courses (two detuned saws + an octave triangle), bright attack, quick decay,
  // through a lowpass that closes as the note dies.
  function pluck(f, t, dur, gain, bright = 5200) {
    const i0 = at(t), n = Math.min(at(dur + .03), N - i0); if (n <= 0) return;
    const f1 = f * Math.pow(2, -5 / 1200) / R, f2 = f * Math.pow(2, 6 / 1200) / R, f3 = 2 * f / R;
    let p1 = Math.random(), p2 = Math.random(), p3 = 0, y = 0;
    const att = .003 * R, k = Math.log(.0004 / gain) / (dur * R), fc0 = bright, fcK = Math.log(900 / bright) / (dur * R);
    for (let i = 0; i < n; i++) {
      p1 += f1; p2 += f2; p3 += f3; p1 -= p1 | 0; p2 -= p2 | 0; p3 -= p3 | 0;
      const x = .45 * (2 * p1 - 1) + .45 * (2 * p2 - 1) + .3 * (4 * Math.abs(p3 - .5) - 1);
      const fc = fc0 * Math.exp(fcK * Math.min(i, dur * R)); y += (1 - Math.exp(-TAU * fc / R)) * (x - y);
      const env = i < att ? gain * i / att : gain * Math.exp(k * (i - att));
      buf[i0 + i] += y * env;
    }
  }
  function noiseHit(t, gain, dec, lo, hi) {
    const i0 = at(t), n = Math.min(at(dec * 1.3), N - i0); let a = 0, b = 0, prev = 0;
    const al = 1 - Math.exp(-TAU * hi / R), ah = Math.exp(-TAU * lo / R);
    for (let i = 0; i < n; i++) {
      const x = Math.random() * 2 - 1; a += al * (x - a); b = ah * (b + a - prev); prev = a;
      buf[i0 + i] += b * gain * Math.exp(-6.9 * i / (dec * R)) * 2.2;
    }
  }
  return {
    // A melody note: short notes are single picks; long notes get the bouzouki tremolo.
    note(n, t, sec) {
      const f = hz(n + 12);
      if (sec < .32) { pluck(f, t, Math.max(.18, sec * 1.4), .17); return }
      let k = 0; for (let x = 0; x < sec - .02; x += .065, k++) pluck(f, t + x, .16, k ? .1 + .03 * Math.sin(k) : .18);
    },
    bass(f, t, gain = .5) {
      const i0 = at(t), n = Math.min(at(.4), N - i0); let p = 0, y = 0; const al = 1 - Math.exp(-TAU * 700 / R);
      for (let i = 0; i < n; i++) {
        p += f / R; p -= p | 0; const x = 4 * Math.abs(p - .5) - 1; y += al * (x - y);
        const env = i < .008 * R ? gain * i / (.008 * R) : gain * Math.exp(-6.9 * (i - .008 * R) / (.34 * R));
        buf[i0 + i] += y * env;
      }
    },
    chord([root, q], t, gain = .055) { q.forEach((iv, i) => pluck(hz(root + iv), t + i * .008, .2, gain, 3200)) },
    // Doumbek: "dum" is the deep centre hit, "tek" the bright rim hit.
    dum(t, gain = .5) {
      const i0 = at(t), n = Math.min(at(.32), N - i0); let p = 0;
      for (let i = 0; i < n; i++) {
        const f = 58 + 92 * Math.exp(-i / (.06 * R)); p += f / R;
        buf[i0 + i] += Math.sin(TAU * p) * gain * Math.exp(-6.9 * i / (.3 * R));
      }
    },
    tek(t, gain = .22) { noiseHit(t, gain, .06, 2500, 7000) },
    clap(t, gain = .16) { [0, .012, .024].forEach(d => noiseHit(t + d, gain, .07, 900, 2600)) }
  };
}
// A little room: Schroeder reverb (4 combs + 2 allpasses) mixed in quietly.
function reverb(x, wet = .18) {
  const R = RATE, out = new Float32Array(x.length), combs = [.0297, .0371, .0411, .0437].map(d => ({ b: new Float32Array(Math.round(d * R)), i: 0 }));
  const aps = [.005, .0017].map(d => ({ b: new Float32Array(Math.round(d * R)), i: 0 }));
  for (let n = 0; n < x.length; n++) {
    let s = 0; for (const c of combs) { const y = c.b[c.i]; c.b[c.i] = x[n] + y * .77; c.i = (c.i + 1) % c.b.length; s += y }
    s *= .25; for (const a of aps) { const y = a.b[a.i]; const v = s + y * .7; a.b[a.i] = v; s = y - .7 * v; a.i = (a.i + 1) % a.b.length }
    out[n] = x[n] * .9 + s * wet;
  }
  return out;
}
// Length in seconds of one time through a tune at a tempo.
const loopLen = (S, bpm) => S.bars.length * S.unitsPerBar * 60 / bpm * S.unit;
// Record one time through a tune into a sound clip. Rendering waits for a quiet moment so the game never hitches.
const cache = new Map();
const idle = () => new Promise(r => (window.requestIdleCallback ? requestIdleCallback(() => r(), { timeout: 400 }) : setTimeout(r, 30)));
function render(si, bpm) {
  const key = si + "@" + bpm; if (cache.has(key)) return cache.get(key);
  const out = (async () => {
    await idle();
    const S = SONGS[si], len = loopLen(S, bpm), u = 60 / bpm * S.unit, barLen = S.unitsPerBar * u;
    const raw = new Float32Array(Math.ceil((len + 1.2) * RATE)), k = kit(raw);
    for (let b = 0; b < S.bars.length; b++) {
      if (b && b % 4 === 0) await idle(); // a few bars at a time, so the game never pauses
      const [mel, ch] = S.bars[b], t = .02 + b * barLen;
      let x = 0; mel.forEach(([n, d]) => { if (n !== null) k.note(n, t + x * u, d * u); x += d });
      S.bass.forEach((pos, i) => k.bass(hz(ch[0] - 24 + (i % 2 ? 7 : 0)), t + pos * u));
      S.chordAt.forEach(pos => k.chord(ch, t + pos * u));
      if (S.unitsPerBar === 16) [2, 6, 10, 14].forEach(pos => k.chord(ch, t + pos * u, .03));
      [...S.drums].forEach((c2, i) => { if (c2 === "D") k.dum(t + i * u); else if (c2 === "t") k.tek(t + i * u) });
      if (S.accel && bpm >= 126) [4, 12].forEach(pos => k.clap(t + pos * u));
    }
    await idle();
    const wetMix = reverb(raw), buf = ctx.createBuffer(1, wetMix.length, RATE); buf.getChannelData(0).set(wetMix);
    return { buf, len };
  })();
  cache.set(key, out); return out;
}

/* ---------- playback: queue the recorded clips back to back ---------- */
let step = 0, nextAt = 0, live = [], pump = null, gen = 0;
function prefetch(n) { for (let i = 0; i < n; i++) { const it = PLAN[(step + i) % PLAN.length]; render(it.si, it.bpm) } }
async function queueNext(g) {
  const it = PLAN[step % PLAN.length];
  let clip; try { clip = await render(it.si, it.bpm) } catch (e) { return false }
  if (g !== gen || !ctx) return false;
  const src = ctx.createBufferSource(); src.buffer = clip.buf; src.connect(master);
  const at = Math.max(nextAt, ctx.currentTime + .05);
  src.start(at); live.push(src); src.onended = () => { live = live.filter(x => x !== src) };
  nextAt = at + clip.len + it.gap; step++; prefetch(2);
  return true;
}
// Keep at least 3 seconds of music queued ahead (one top-up at a time).
let filling = false;
async function fill(g) {
  if (filling) return; filling = true;
  try { while (g === gen && ctx && nextAt - ctx.currentTime < 3) { if (!(await queueNext(g))) break } } finally { filling = false }
}
function startPlayback() {
  if (pump) return; const g = ++gen; nextAt = ctx.currentTime + .1;
  fill(g); pump = setInterval(() => fill(g), 500);
}
function stopPlayback() {
  gen++; clearInterval(pump); pump = null;
  const t = ctx.currentTime; live.forEach(s => { try { s.stop(t + .05) } catch (e) { } }); live = [];
}
function init() {
  if (ctx) return true;
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = 0;
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3; master.connect(comp); comp.connect(ctx.destination);
  prefetch(2);
  return true;
}
let stopT = null;
function apply() {
  if (!ctx) return;
  const on = wanted && !ducked && !muted && !document.hidden, t = ctx.currentTime;
  master.gain.cancelScheduledValues(t); master.gain.setValueAtTime(master.gain.value, t);
  clearTimeout(stopT);
  if (on) {
    if (ctx.state === "suspended") ctx.resume();
    startPlayback();
    master.gain.linearRampToValueAtTime(VOL, t + 1.2);
  } else {
    master.gain.linearRampToValueAtTime(0, t + .6);
    stopT = setTimeout(stopPlayback, 700);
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
  next() { const cur = PLAN[(step - 1 + PLAN.length) % PLAN.length].si; while (PLAN[step % PLAN.length].si === cur) step++; if (pump) { stopPlayback(); startPlayback() } },
  // Time how long each clip takes to prepare (testing).
  async bench() { init(); const out = []; for (const it of PLAN) { const k = it.si + "@" + it.bpm; if (out.some(o => o.k === k)) continue; const t0 = performance.now(); await render(it.si, it.bpm); out.push({ k, tune: SONGS[it.si].name, bpm: it.bpm, ms: Math.round(performance.now() - t0) }) } return out },
  state: () => { const it = PLAN[(step - 1 + PLAN.length) % PLAN.length]; return { playing: !!pump, gain: master ? +master.gain.value.toFixed(3) : 0, wanted, ducked, muted, tune: SONGS[it.si].name, bpm: it.bpm, queuedAhead: ctx ? +(nextAt - ctx.currentTime).toFixed(1) : 0 } }
};
window.__music = music;
