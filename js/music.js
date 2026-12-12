// Background music: a light taverna groove, synthesised live with Web Audio.
// A plucked, bouzouki-style melody in the hijaz mode over an "oom-pah" bass and soft offbeat chords.
// No audio files, so there is nothing to license. Soft by default.
const VOL = 0.14;
let ctx = null, master = null, bus = null, timer = null, nextT = 0, step = 0;
let wanted = false, ducked = false, muted = false;
try { muted = localStorage.getItem("reelgreek-mute") === "1" } catch (e) { }

const BPM = 104, S16 = 60 / BPM / 4;          // one sixteenth note
const D4 = 293.66, hz = st => D4 * Math.pow(2, st / 12);
// D hijaz: D Eb F# G A Bb C D
const HIJ = [0, 1, 4, 5, 7, 8, 10, 12, 13, 16, 17, 19];
// Chord roots for an 8-bar loop (semitones from D): D D Gm D, D C(Cm feel) D A, …
const PROG = [0, 0, 5, 0, 0, -2, 0, 7];

function impulse(sec, decay) { const r = ctx.sampleRate, l = Math.floor(r * sec), b = ctx.createBuffer(2, l, r); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < l; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / l, decay) } return b }

// A plucked double-course string: two slightly detuned saws an octave-ish pair, bright attack, quick decay.
function pluck(f, t, dur, gain) {
  const g = ctx.createGain(), lp = ctx.createBiquadFilter();
  lp.type = "lowpass"; lp.Q.value = 2; lp.frequency.setValueAtTime(5200, t); lp.frequency.exponentialRampToValueAtTime(1100, t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + .004); g.gain.exponentialRampToValueAtTime(.0005, t + dur);
  [[f, -4], [f, 5], [f * 2, 0]].forEach(([fr, dt], i) => {
    const o = ctx.createOscillator(); o.type = i === 2 ? "triangle" : "sawtooth"; o.frequency.value = fr; o.detune.value = dt;
    const og = ctx.createGain(); og.gain.value = i === 2 ? .35 : .5; o.connect(og); og.connect(lp); o.start(t); o.stop(t + dur + .05);
  });
  lp.connect(g); g.connect(bus);
}
function bass(f, t, gain) {
  const o = ctx.createOscillator(), g = ctx.createGain(); o.type = "triangle"; o.frequency.value = f;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + .01); g.gain.exponentialRampToValueAtTime(.001, t + .32);
  o.connect(g); g.connect(bus); o.start(t); o.stop(t + .4);
}
function chord(root, t, gain) {
  [0, 4, 7].forEach(iv => pluck(hz(root + iv - 12), t, .22, gain));
}
// Melody: a phrase per bar, wandering through the hijaz scale and landing near the chord.
let deg = 4, phrase = [];
function makePhrase(root) {
  const out = []; // 16 slots, null = rest, number = scale degree, "t" = tremolo (repeat previous)
  const rhythm = [[1, 0, 1, 1, 1, 0, 1, 0, 1, 1, 1, 0, 1, 0, 0, 0], [1, 1, 1, 1, 1, 0, 1, 0, 1, 0, 1, 1, 1, 0, 0, 0], [1, 0, 0, 1, 1, 0, 1, 1, 1, 0, 0, 0, 1, 1, 1, 0]][Math.floor(Math.random() * 3)];
  for (let i = 0; i < 16; i++) {
    if (!rhythm[i]) { out.push(null); continue }
    deg = Math.max(0, Math.min(HIJ.length - 1, deg + [-1, 1, -1, 1, 0, -2, 2, -1][Math.floor(Math.random() * 8)]));
    out.push(deg);
  }
  // land on a chord tone at the end of the phrase
  const tones = HIJ.map((s, i) => [s, i]).filter(([s]) => [0, 4, 7].includes(((s - root) % 12 + 12) % 12));
  if (tones.length) { const [, i] = tones[Math.floor(Math.random() * tones.length)]; for (let k = 15; k >= 0; k--) if (out[k] !== null) { out[k] = i; deg = i; break } }
  return out;
}
function schedule(t) {
  const bar = Math.floor(step / 16) % PROG.length, s = step % 16, root = PROG[bar];
  if (s === 0) phrase = makePhrase(root);
  // oom-pah: bass on the beat, chord on the off-beat (2/4 feel)
  if (s % 4 === 0) bass(hz(root - 24 + (s % 8 === 4 ? 7 : 0)), t, .55);
  if (s % 4 === 2) chord(root, t, .07);
  const n = phrase[s];
  if (n !== null && n !== undefined) {
    // long notes get the bouzouki tremolo-pick
    const longNote = s + 1 < 16 && phrase[s + 1] === null;
    if (longNote) { for (let k = 0; k < 4; k++) pluck(hz(HIJ[n]), t + k * S16 / 2, .14, k ? .11 : .16) }
    else pluck(hz(HIJ[n]), t, .3, .16);
  }
  step++;
}
function tick() { while (nextT < ctx.currentTime + .25) { schedule(nextT); nextT += S16 } }
function init() {
  if (ctx) return true;
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = 0;
  const comp = ctx.createDynamicsCompressor(); master.connect(comp); comp.connect(ctx.destination);
  bus = ctx.createGain(); bus.gain.value = 1;
  const dry = ctx.createGain(); dry.gain.value = .85; const wet = ctx.createGain(); wet.gain.value = .22; const cv = ctx.createConvolver(); cv.buffer = impulse(1.6, 3);
  bus.connect(dry); bus.connect(cv); cv.connect(wet); dry.connect(master); wet.connect(master);
  nextT = ctx.currentTime + .3;
  return true;
}
function apply() {
  if (!ctx) return;
  const on = wanted && !ducked && !muted && !document.hidden, t = ctx.currentTime;
  master.gain.cancelScheduledValues(t); master.gain.setValueAtTime(master.gain.value, t);
  if (on) {
    if (ctx.state === "suspended") ctx.resume();
    if (!timer) { nextT = Math.max(nextT, ctx.currentTime + .1); timer = setInterval(tick, 100) }
    master.gain.linearRampToValueAtTime(VOL, t + 1.5);
  } else {
    master.gain.linearRampToValueAtTime(0, t + .6);
    if (timer) { const tm = timer; timer = null; setTimeout(() => clearInterval(tm), 700) }
  }
}
// Browsers only allow sound after the first tap or key press.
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
  state: () => ({ playing: !!timer, gain: master ? +master.gain.value.toFixed(3) : 0, wanted, ducked, muted, style: "taverna" })
};
window.__music = music;
