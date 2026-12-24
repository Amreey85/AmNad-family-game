// All sound is made on the spot: soft arcade effects and a little looping tune. No audio files.

let ctx: AudioContext | null = null;
let out: GainNode;
let tune: GainNode;
let muted = false;
let engine: { gain: GainNode; filter: BiquadFilterNode } | null = null;

function ac() {
  if (!ctx) {
    try {
      ctx = new AudioContext();
    } catch {
      return null;
    }
    out = ctx.createGain();
    const comp = ctx.createDynamicsCompressor();
    out.connect(comp).connect(ctx.destination);
    tune = ctx.createGain();
    tune.gain.value = 0.5;
    tune.connect(out);
    out.gain.value = muted ? 0 : 1;
    // Thruster: filtered noise that opens up while you hold.
    const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 300;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    src.connect(filter).connect(gain).connect(out);
    src.start();
    engine = { gain, filter };
  }
  if (ctx.state === "suspended" && !document.hidden) void ctx.resume();
  return ctx;
}

function tone(f: number, at: number, len: number, type: OscillatorType, vol: number, to?: number, dest: AudioNode = out) {
  if (!ctx) return;
  const t = ctx.currentTime + at;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(dest);
  o.start(t);
  o.stop(t + len + 0.03);
}

const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
const note = (n: number) => 440 * 2 ** ((n - 9) / 12);

export const sound = {
  /** Call from a tap: browsers keep audio locked until then. */
  unlock: () => void ac(),
  mute(m: boolean) {
    muted = m;
    if (ctx) out.gain.setTargetAtTime(m ? 0 : 1, ctx.currentTime, 0.04);
  },
  thrust(k: number, turbo: boolean) {
    if (!ctx || !engine) return;
    engine.gain.gain.setTargetAtTime(k * (turbo ? 0.16 : 0.075), ctx.currentTime, 0.05);
    engine.filter.frequency.setTargetAtTime(turbo ? 2400 : 380 + k * 700, ctx.currentTime, 0.08);
  },
  tap: () => tone(520, 0, 0.07, "triangle", 0.1, 700),
  coin(streak: number) {
    const f = note(12 + PENTA[Math.min(streak - 1, PENTA.length - 1)]);
    tone(f, 0, 0.1, "sine", 0.1);
    tone(f * 1.5, 0.05, 0.14, "sine", 0.07);
  },
  power: () => [0, 4, 7, 12].forEach((n, i) => tone(note(12 + n), i * 0.055, 0.22, "triangle", 0.12)),
  heart: () => [7, 12, 16].forEach((n, i) => tone(note(12 + n), i * 0.09, 0.3, "sine", 0.13)),
  near: () => tone(900, 0, 0.12, "sine", 0.06, 1500),
  smash: () => (tone(180, 0, 0.25, "sawtooth", 0.1, 60), tone(900, 0, 0.12, "triangle", 0.09, 300)),
  hurt: () => (tone(320, 0, 0.3, "triangle", 0.17, 110), tone(160, 0.04, 0.3, "square", 0.05, 70)),
  saved: () => tone(500, 0, 0.3, "sine", 0.13, 1200),
  warn: () => [0, 0.16].forEach((t) => tone(740, t, 0.1, "square", 0.045)),
  whoosh: () => tone(1100, 0, 0.55, "sawtooth", 0.05, 120),
  beam: () => tone(140, 0, 0.9, "sawtooth", 0.055, 190),
  jump: () => tone(300, 0, 0.18, "triangle", 0.12, 720),
  turbo: () => tone(150, 0, 0.8, "sawtooth", 0.08, 900),
  world: () => [0, 7, 12, 16, 19].forEach((n, i) => tone(note(n + 12), i * 0.08, 0.4, "sine", 0.09)),
  over: () => [12, 9, 5, 4].forEach((n, i) => tone(note(n), i * 0.16, 0.34, "triangle", 0.12)),
  win: () => [0, 4, 7, 12, 16, 19, 24].forEach((n, i) => tone(note(n + 12), i * 0.09, 0.45, "triangle", 0.11)),
  star: (i: number) => (tone(note(19 + i * 4), 0, 0.4, "sine", 0.15), tone(note(31 + i * 4), 0.03, 0.3, "sine", 0.07)),
};

// --- The tune: eight bars, four chords, written as steps ---------------------------------------------

const CHORDS = [[0, 4, 7], [9, 12, 16], [5, 9, 12], [7, 11, 14]];
const LEAD = [12, -1, 16, 14, 12, -1, 7, -1, 9, -1, 12, 16, 14, -1, 12, -1, 17, -1, 16, 14, 12, -1, 9, 12, 14, -1, 19, -1, 16, 14, 11, -1];
let timer = 0;
let step = 0;
let nextAt = 0;
let mode: "menu" | "run" | null = null;

function schedule() {
  if (!ctx || !mode) return;
  const len = 60 / (mode === "run" ? 124 : 98) / 4;
  if (nextAt < ctx.currentTime) nextAt = ctx.currentTime + 0.06;
  while (nextAt < ctx.currentTime + 0.25) {
    const at = nextAt - ctx.currentTime;
    const s = step % 64;
    const chord = CHORDS[Math.floor(s / 16)];
    if (s % 8 === 0) tone(note(chord[0] - 12), at, len * 6, "triangle", 0.16, undefined, tune);
    if (mode === "run" && s % 8 === 4) tone(note(chord[0]), at, len * 2, "triangle", 0.09, undefined, tune);
    if (s % 2 === 0) tone(note(chord[(s / 2) % 3] + 12), at, len * 2.2, "sine", 0.045, undefined, tune);
    const l = LEAD[Math.floor(s / 2) % 32];
    if (s % 2 === 0 && l >= 0 && (mode === "run" || step % 128 >= 64)) tone(note(l + 12), at, len * 3, "triangle", 0.055, undefined, tune);
    if (mode === "run") {
      if (s % 8 === 0) tone(130, at, 0.14, "sine", 0.24, 45, tune);
      if (s % 4 === 2) tone(6500, at, 0.03, "square", 0.012, 4000, tune);
    }
    nextAt += len;
    step++;
  }
}

export const music = {
  play(m: "menu" | "run" | null) {
    if (m === mode) return;
    mode = m;
    if (m === "run") step = 0;
    clearInterval(timer);
    if (m) timer = window.setInterval(schedule, 90);
  },
};

document.addEventListener("visibilitychange", () => {
  if (ctx) void (document.hidden ? ctx.suspend() : ctx.resume());
});
