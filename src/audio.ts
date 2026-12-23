// Sound, in plain Web Audio.
//
// The music is by Scott Buckley (www.scottbuckley.com.au), released under CC BY 4.0. Each chapter has its own
// track, cut and level-matched in advance. Long tracks stream from <audio> elements and crossfade into each other.
// The three that have to hit a picture exactly (walking out of the cave, the room falling away, "I think") are
// decoded into memory, so the film can run on the audio clock and never drift.
//
// Everything else is a recording: fire, cave, wind, clock and bubbles by Joseph Sardin (BigSoundBank, CC0), chapter
// hits built from VSCO 2 Community Edition orchestra samples (CC0), harp from tonejs-instruments (CC BY 3.0),
// small interface sounds by Kenney (CC0), rain from Wikimedia Commons (public domain).

const BASE = import.meta.env.BASE_URL;

export type Track = "opening" | "stars" | "cave" | "study" | "dream" | "demon" | "after" | "dawn" | "return" | "lab" | "out" | "result";
export type Piece = "climb" | "fall" | "think" | "run";
export type Loop = "fire" | "campfire" | "cave" | "clock" | "bubbles" | "wind" | "rain" | "engine";

// the notes that belong to each track (0 = C), so a bell or a harp on top is always in tune with the music
const SCALE: Record<Track | Piece, number[]> = {
  opening: [5, 8, 10, 0, 3], stars: [10, 1, 3, 5, 8], cave: [0, 3, 5, 7, 10], climb: [11, 2, 4, 6, 9], study: [0, 2, 4, 7, 11], dream: [2, 6, 7, 9, 11],
  demon: [9, 0, 2, 4, 7], fall: [9, 0, 4, 5, 8], think: [1, 4, 6, 8, 11], after: [4, 6, 8, 11, 3], dawn: [1, 3, 5, 8, 10], run: [4, 6, 9, 11, 3],
  return: [5, 7, 10, 0, 2], lab: [11, 1, 4, 6, 9], out: [7, 9, 11, 2, 4], result: [1, 3, 5, 8, 10],
};
// how long each seamless loop is, in seconds (the files carry a little extra on both ends to hide mp3 padding)
const LOOP_LEN: Record<Loop, number> = { fire: 60, campfire: 34, cave: 64, clock: 17.32, bubbles: 36, wind: 60, rain: 40, engine: 21 };
const FILES: Record<string, string> = Object.fromEntries([
  ...["title_1", "title_2", "title_3", "title_4", "title_5", "title_6", "title_7", "title_8", "finale", "sub", "whoosh_up", "whoosh_down", "whoosh_light", "fire", "campfire", "cave", "clock", "bubbles", "wind", "rain", "engine",
    "star_1", "star_2", "star_3", "star_4", "bell_G4", "bell_C5", "bell_G5", "bell_C6", "bell_G6", "harp_A2", "harp_C3", "harp_E3", "harp_G3", "harp_D4", "harp_A4", "harp_C5", "harp_E5",
    "tick", "tock", "page_1", "page_2", "cloth", "door", "latch", "creak_1", "creak_2", "creak_3", "snap_1", "snap_2", "snap_3", "snap_4"].map((n) => [n, `snd/${n}.mp3`]),
  ...["climb", "fall", "think", "run"].map((n) => [n, `music/${n}.mp3`]),
]);
/** Bells, harp, stars and swishes: small, and wanted at any moment. */
const ALWAYS = Object.keys(FILES).filter((n) => /^(bell|harp|star|whoosh)_|^sub$/.test(n));
const PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const midi = (n: string) => PC[n[0]] + 12 * (+n[1] + 1);
const BELLS = ["G4", "C5", "G5", "C6", "G6"].map((n) => ({ f: "bell_" + n, m: midi(n) }));
const HARPS = ["A2", "C3", "E3", "G3", "D4", "A4", "C5", "E5"].map((n) => ({ f: "harp_" + n, m: midi(n) }));

/**
 * A volume that can be faded and re-faded at any moment without a jump. It remembers its own ramp. The ramps are
 * curves, not straight lines: a sound that comes in under another rises as the other sinks, so together they stay
 * equally loud, and a sound that goes to nothing slows down as it gets there, so the ear never catches it stopping.
 */
class Fader {
  private a = 0; private b = 0; private t0 = 0; private t1 = 0;
  constructor(private ctx: AudioContext, private param: AudioParam, v = 0) { this.a = this.b = v; param.value = v; }
  private at(k: number) { const { a, b } = this; if (b >= a) return a + (b - a) * Math.sin((k * Math.PI) / 2); const c = Math.cos((k * Math.PI) / 2); return b + (a - b) * Math.pow(c, 1.35); }
  get value() { const t = this.ctx.currentTime; if (t >= this.t1) return this.b; return this.at(Math.max(0, (t - this.t0) / (this.t1 - this.t0))); }
  to(v: number, dur = 1) {
    const t = this.ctx.currentTime, from = this.value, d = Math.max(0.005, dur);
    this.a = from; this.b = v; this.t0 = t; this.t1 = t + d;
    this.param.cancelScheduledValues(t); this.param.setValueAtTime(from, t);
    const n = d < 0.08 ? 1 : 14; for (let i = 1; i <= n; i++) this.param.linearRampToValueAtTime(this.at(i / n), t + (d * i) / n);
  }
}
type Bed = { el: HTMLAudioElement; fade: Fader; id: Track | null; busy: boolean; looping: boolean; off?: ReturnType<typeof setTimeout> };

export class Sound {
  on = false;
  private started = false;
  private ctx!: AudioContext;
  private master!: Fader; private musicBus!: GainNode; private musicLow!: BiquadFilterNode; private fxBus!: GainNode; private fxLow!: BiquadFilterNode; private hall!: GainNode; private duckF!: Fader; private echo!: Fader; private echoIn!: Fader;
  private pieceBus!: GainNode;
  private beds: Bed[] = [];
  private bed: Bed | null = null;
  private want: { id: Track; at?: number; fade: number; vol: number } | null = null;
  private where: Partial<Record<Track, number>> = {};      // where each track had got to when we left it
  private blobs = new Map<Track, Promise<string>>();
  private bytes = new Map<string, Promise<ArrayBuffer>>();   // fetched, and still packed
  private bufs = new Map<string, Promise<AudioBuffer | null>>();
  private ready = new Map<string, AudioBuffer>();
  private loops = new Map<Loop, { src: AudioBufferSourceNode; fade: Fader; rate: number }>();
  private levels = new Map<Loop, number>();
  private key: number[] = SCALE.stars;
  private rate = 1;                                          // the dream slows the music like a tape
  private token = 0;

  /** True once the first click has started the sound. */
  get begun() { return this.started; }

  private build() {
    if (this.ctx) return;
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = (this.ctx = new AC({ latencyHint: "playback" }));
    // everything ends in one volume knob and a limiter, so nothing can ever clip
    const limit = ctx.createDynamicsCompressor(); limit.threshold.value = -5; limit.knee.value = 5; limit.ratio.value = 14; limit.attack.value = 0.003; limit.release.value = 0.22;
    // a limiter also turns the quiet parts up a little, which can push the very loudest hits over the top; a last touch down keeps them clean
    const last = ctx.createGain(); last.gain.value = 0.85; limit.connect(last).connect(ctx.destination);
    const out = ctx.createGain(); out.connect(limit); this.master = new Fader(ctx, out.gain, 0);
    const low = () => { const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 20000; f.Q.value = 0.4; return f; };
    this.musicBus = ctx.createGain(); this.musicLow = low(); const duck = ctx.createGain(); this.duckF = new Fader(ctx, duck.gain, 1); this.musicBus.connect(this.musicLow).connect(duck).connect(out);
    this.fxBus = ctx.createGain(); this.fxLow = low(); this.fxBus.connect(this.fxLow).connect(out);
    // a big hall for bells, harp and hits: noise that dies away over four seconds is what a large room sounds like
    const len = Math.floor(ctx.sampleRate * 3.8), ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let l = 0; for (let i = 0; i < len; i++) { const t = i / len; l += ((Math.random() * 2 - 1) - l) * (0.55 - 0.45 * t); d[i] = l * Math.pow(1 - t, 3.2); } }
    const verb = ctx.createConvolver(); verb.buffer = ir; this.hall = ctx.createGain(); this.hall.gain.value = 0.5; this.hall.connect(verb).connect(this.fxLow);
    // and a far larger one for the music. Nothing comes out of it until a piece is cut off: then it goes on ringing by itself
    const L2 = Math.floor(ctx.sampleRate * 6), ir2 = ctx.createBuffer(2, L2, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir2.getChannelData(c); let l = 0; for (let i = 0; i < L2; i++) { const t = i / L2; l += ((Math.random() * 2 - 1) - l) * (0.42 - 0.36 * t); d[i] = l * Math.min(1, i / 900) * Math.pow(1 - t, 2.6); } }
    const big = ctx.createConvolver(); big.buffer = ir2; const eg = ctx.createGain(); this.echo = new Fader(ctx, eg.gain, 0); this.pieceBus = ctx.createGain(); this.pieceBus.connect(this.musicBus); const ei = ctx.createGain(); this.echoIn = new Fader(ctx, ei.gain, 1); this.pieceBus.connect(ei).connect(big).connect(eg).connect(out);
    for (let i = 0; i < 4; i++) {
      const el = new Audio(); el.preload = "auto"; el.crossOrigin = "anonymous";
      const g = ctx.createGain(); ctx.createMediaElementSource(el).connect(g).connect(this.pieceBus);
      this.beds.push({ el, fade: new Fader(ctx, g.gain, 0), id: null, busy: false, looping: false });
    }
    // near the end of a track, fold it back into its own beginning
    setInterval(() => {
      const b = this.bed; if (!b || !b.id || b.looping || b.el.paused || !isFinite(b.el.duration)) return;
      if (b.el.duration - b.el.currentTime < 7) { b.looping = true; const id = b.id; this.bed = null; this.begin(id, 0, 6.5, this.want?.vol ?? 1); this.release(b, 6.5); }
    }, 300);
    document.addEventListener("visibilitychange", () => {
      if (!this.started) return;
      if (document.hidden) { void ctx.suspend(); this.beds.forEach((b) => { if (b.busy) b.el.pause(); }); }
      else { void ctx.resume(); if (this.on) { this.master.to(0, 0.005); this.master.to(1, 1.5); } this.beds.forEach((b) => { if (b.busy) void b.el.play().catch(() => {}); }); }
    });
  }

  // ---------------------------------------------------------------- loading

  /** Fetch a track whole, so it can never stall halfway and can start from any point. */
  private blob(id: Track) {
    let p = this.blobs.get(id);
    if (!p) { p = fetch(`${BASE}music/${id}.mp3`).then((r) => { if (!r.ok) throw new Error(id); return r.blob(); }).then((b) => URL.createObjectURL(b.type ? b : new Blob([b], { type: "audio/mpeg" }))); p.catch(() => this.blobs.delete(id)); this.blobs.set(id, p); }
    return p;
  }
  private load(name: string) {
    let p = this.bufs.get(name);
    if (!p) {
      const raw = this.bytes.get(name) ?? this.fetch(name); this.bytes.delete(name);
      p = raw.then((a) => this.ctx.decodeAudioData(a)).then((b) => { if (this.bufs.has(name)) this.ready.set(name, b); return b; }).catch((e) => { console.warn("sound", name, e); this.bufs.delete(name); return null; });
      this.bufs.set(name, p);
    }
    return p;
  }
  private fetch(name: string) { return fetch(BASE + FILES[name]).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); }); }
  /** Fetch what the next part will want, but leave it packed: a minute of sound takes one megabyte packed, and twenty-three unpacked. */
  ahead(sounds: string[] = [], tracks: Track[] = []) { sounds.forEach((n) => { if (this.bufs.has(n) || this.bytes.has(n)) return; const p = this.fetch(n); p.catch(() => this.bytes.delete(n)); this.bytes.set(n, p); }); tracks.forEach((t) => void this.blob(t).catch(() => {})); }
  /** Let go of every sound and every track the story has finished with. The small ones that turn up everywhere stay. */
  keepOnly(sounds: string[], tracks: Track[]) {
    const want = new Set([...sounds, ...ALWAYS]); [...this.bufs.keys(), ...this.bytes.keys()].forEach((n) => { if (!want.has(n)) { this.bufs.delete(n); this.ready.delete(n); this.bytes.delete(n); } });
    // the track that is still fading out keeps its file until it is silent
    [...this.blobs.keys()].forEach((t) => { if (tracks.includes(t)) return; const p = this.blobs.get(t)!; this.blobs.delete(t); void p.then((u) => setTimeout(() => { if (!this.beds.some((b) => b.busy && b.el.src === u)) URL.revokeObjectURL(u); }, 30000)).catch(() => {}); });
  }
  /** Get sounds and tracks ready before they are needed. */
  need(sounds: string[] = [], tracks: Track[] = []) { this.build(); return Promise.all([...sounds.map((n) => this.load(n)), ...tracks.map((t) => this.blob(t).catch(() => ""))]).then(() => {}); }
  /** Everything the first chapter uses, decoded while the loader is still up. Browsers allow this before a click. */
  prepare() {
    return this.need(["title_1", ...ALWAYS], ["opening"]);
  }

  /** Called inside the first click: browsers only let a page make sound after one. */
  async start() {
    this.build();
    if (!this.started) {
      this.started = true;
      const silent = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";
      this.beds.forEach((b) => { b.el.src = silent; void b.el.play().then(() => { if (!b.busy) b.el.pause(); }).catch(() => {}); });   // unlocks each player for later
    }
    await this.ctx.resume();
    this.setOn(true);
    const w = this.want; if (w && !this.bed) this.begin(w.id, w.at ?? this.where[w.id] ?? 0, 1.5, w.vol);
    this.levels.forEach((v, n) => this.amb(n, v));
  }
  setOn(on: boolean) { this.on = on; if (this.ctx) this.master.to(on ? 1 : 0, 0.8); }

  // ---------------------------------------------------------------- time

  /** The clock to use when there is no sound. The page swaps in the story's own, which stops while the tab is hidden. */
  clock = () => performance.now() / 1000;

  /** A stopwatch that runs on the audio clock when there is sound, so picture and music can't drift apart. */
  stopwatch(delay = 0) {
    const live = this.started && this.ctx.state === "running";
    if (!live) { const t0 = this.clock() + delay; return () => this.clock() - t0; }
    const c = this.ctx, t0 = c.currentTime + delay + (c.outputLatency || c.baseLatency || 0); return () => c.currentTime - t0;
  }

  // ---------------------------------------------------------------- music

  private release(b: Bed, fade: number) {
    b.fade.to(0, fade); if (b.id) this.where[b.id] = b.el.currentTime;
    clearTimeout(b.off); b.off = setTimeout(() => { b.el.pause(); b.busy = false; b.id = null; b.looping = false; }, fade * 1000 + 60);
  }
  private async begin(id: Track, at: number, fade: number, vol: number) {
    const my = ++this.token, url = await this.blob(id).catch(() => "");
    if (!url || my !== this.token || !this.started) return;
    const b = this.beds.find((x) => !x.busy) ?? this.beds.find((x) => x !== this.bed)!;
    clearTimeout(b.off); b.busy = true; b.looping = false; b.id = id; this.bed = b;
    b.el.src = url; b.el.loop = false;
    (b.el as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch = false; b.el.playbackRate = this.rate;
    if (at > 0.05) { const seek = () => { b.el.currentTime = at; }; if (b.el.readyState >= 1) seek(); else b.el.addEventListener("loadedmetadata", seek, { once: true }); }
    b.fade.to(0, 0.005);
    await b.el.play().catch(() => {});
    if (this.bed === b) b.fade.to(vol, fade);
  }
  /**
   * Change the music. The old track fades out under the new one. `at` starts from a given second; leave it out
   * and a track picks up where it stopped last time.
   */
  async music(id: Track | null, { at, fade = 5, under = Math.max(fade, 4), vol = 1, fresh = false }: { at?: number; fade?: number; /** how long the old track takes to go */ under?: number; vol?: number; fresh?: boolean } = {}) {
    if (id === null) { this.want = null; this.token++; if (this.bed) { this.release(this.bed, fade); this.bed = null; } return; }
    this.key = SCALE[id];
    if (this.bed?.id === id && at === undefined) { this.want = { id, fade, vol }; this.bed.fade.to(vol, fade); return; }
    this.want = { id, at, fade, vol };
    if (!this.started) return;
    const old = this.bed; this.bed = null;
    if (old) this.release(old, under);
    await this.begin(id, at ?? (fresh ? 0 : this.where[id] ?? 0), fade, vol);
  }
  /** Stop the music. It is gone in a moment, but the hall it was playing in goes on ringing and dies away. */
  cut(ring = 0.8) { this.want = null; this.token++; if (this.bed) { this.release(this.bed, 0.12); this.bed = null; } this.ring(ring); }
  private ring(v: number) { if (!this.ctx || v <= 0) return; this.echo.to(v, 0.06); this.echoIn.to(0, 0.1); clearTimeout(this.ringOff); this.ringOff = setTimeout(() => { this.echo.to(0, 0.8); this.ringOff = setTimeout(() => this.echoIn.to(1, 0.3), 1000); }, 5600); }
  private ringOff?: ReturnType<typeof setTimeout>;
  /** Lean the music back under something important, then let it return. */
  duck(v: number, dur = 0.8) { if (this.ctx) this.duckF.to(v, dur); }

  /** Fade out the piece that is playing, if there is one. */
  endPiece: (d: number) => void = () => {};
  /** A piece that has to land on the picture. It rises out of whatever was playing. Returns its stopwatch, a cut that leaves the hall ringing, and a fade. */
  piece(name: Piece, { at = 0, vol = 1, rise = 1.2, under = 3.5 } = {}) {
    this.build(); this.key = SCALE[name]; void this.music(null, { fade: under });
    const buf = this.ready.get(name); let stopAt: (d: number) => void = () => {}; this.endPiece(0.5);
    const time = this.stopwatch(0.08);
    if (buf && this.started) {
      const c = this.ctx, src = c.createBufferSource(), g = c.createGain(); src.buffer = buf; src.connect(g).connect(this.pieceBus);
      const f = new Fader(c, g.gain, rise > 0 ? 0 : vol); if (rise > 0) f.to(vol, rise); src.start(c.currentTime + 0.08, at);
      stopAt = (d) => { f.to(0, d); try { src.stop(c.currentTime + d + 0.05); } catch { /* already finished */ } };
    }
    this.endPiece = (d) => stopAt(d);
    return { time: () => time() + at, cut: (ring = 0.8) => { stopAt(0.09); this.ring(ring); }, fade: (d = 2) => stopAt(d) };
  }

  // ---------------------------------------------------------------- places: sounds that loop under a scene

  amb(name: Loop, level: number, fade = 3, rate = 1) {
    this.levels.set(name, level);
    if (!this.started) return;
    const have = this.loops.get(name);
    if (have) { have.fade.to(level, fade); if (level === 0) { this.loops.delete(name); try { have.src.stop(this.ctx.currentTime + fade + 0.1); } catch { /* gone */ } } return; }
    if (level === 0) return;
    void this.load(name).then((b) => {
      if (!b || this.loops.has(name) || !this.levels.get(name)) return;
      const src = this.ctx.createBufferSource(), g = this.ctx.createGain(); src.buffer = b; src.loop = true; src.playbackRate.value = rate;
      const L = LOOP_LEN[name]; if (L) { src.loopStart = 0.22; src.loopEnd = 0.22 + L; }
      src.connect(g).connect(this.fxBus); const f = new Fader(this.ctx, g.gain, 0); f.to(this.levels.get(name)!, fade); src.start(0, L ? 0.22 + Math.random() * L * 0.8 : 0);
      this.loops.set(name, { src, fade: f, rate });
    });
  }
  /** Turn off every place at once. */
  quiet(fade = 3.5) { [...this.levels.keys()].forEach((n) => this.amb(n, 0, fade)); }

  // ---------------------------------------------------------------- single sounds

  play(name: string, { vol = 0.5, rate = 1, vary = 0.03, wet = 0, pan = 0, delay = 0 } = {}) {
    if (!this.on || !this.started || ![vol, rate, wet, pan, delay].every(Number.isFinite)) return;     // a sound that can't be played must never stop the story
    const go = (b: AudioBuffer | null) => {
      if (!b) return;
      const c = this.ctx, s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * vary); g.gain.value = vol;
      let n: AudioNode = s.connect(g); if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; n = n.connect(p); }
      n.connect(this.fxBus); if (wet) { const w = c.createGain(); w.gain.value = wet; n.connect(w).connect(this.hall); }
      s.start(c.currentTime + delay);
    };
    const b = this.ready.get(name); if (b) go(b); else void this.load(name).then(go);
  }
  /** Note number i of the scale that belongs to the current music, counting up from around `from`. */
  private note(i: number, from: number) { const up = this.key.map((p) => from + ((p - from) % 12 + 12) % 12).sort((a, b) => a - b); return up[i % up.length] + 12 * Math.floor(i / up.length); }
  private tuned(bank: { f: string; m: number }[], m: number, o: Parameters<Sound["play"]>[1]) { const s = bank.reduce((a, b) => (Math.abs(b.m - m) < Math.abs(a.m - m) ? b : a)); this.play(s.f, { ...o, rate: Math.pow(2, (m - s.m) / 12), vary: 0 }); }

  /** A soft low bell, in tune with the music, for buttons and choices. */
  bell(i = 0, vol = 0.22) { this.tuned(BELLS, this.note(i, 60), { vol, wet: vol * 0.9 }); }
  /** A harp note, climbing the music's own scale: one step for each reason that reaches the sky. */
  pluck(i = 0, vol = 0.5) { this.tuned(HARPS, this.note(i, 53), { vol, wet: vol }); }
  /** Two or three harp notes at once. */
  chord(i = 0, vol = 0.4) { [0, 2, 4].forEach((k, j) => this.tuned(HARPS, this.note(i + k, 50), { vol: vol * (1 - j * 0.15), wet: vol, delay: j * 0.09 })); }
  /** A star arriving: a real bell tree, brushed. */
  star(vol = 0.5) { this.play(`star_${1 + Math.floor(Math.random() * 4)}`, { vol, rate: 0.85, vary: 0.08, wet: vol * 0.8 }); }
  whoosh(kind: "up" | "down" | "light" = "up", vol = 0.5) { this.play("whoosh_" + kind, { vol, vary: 0.06 }); }
  /** The hit under a chapter title, tuned to the chapter that follows. */
  title(n: number) { this.duck(0.42, 1.4); this.play(`title_${n + 1}`, { vol: 0.85, vary: 0 }); setTimeout(() => this.duck(1, 4.5), 1900); }

  // ---------------------------------------------------------------- the dream

  /** Everything goes muffled and slow, as if heard through water and a tired tape. */
  dream(v: number) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, f = 20000 * Math.pow(1 - v, 2.4) + 1500 * v;
    [this.musicLow, this.fxLow].forEach((n) => { n.frequency.cancelScheduledValues(t); n.frequency.setTargetAtTime(f, t, 0.6); });
    const from = this.rate, to = 1 - 0.09 * v, t0 = performance.now();
    const step = () => { const k = Math.min(1, (performance.now() - t0) / 1800); this.rate = from + (to - from) * k; this.beds.forEach((b) => { if (b.busy) b.el.playbackRate = this.rate; }); if (k < 1) requestAnimationFrame(step); };
    step();
  }
}
