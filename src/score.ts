// The score, played live by code on recordings of a real orchestra and a real church pipe organ.
//
// Samples: VSCO 2 Community Edition by Versilian Studios (CC0): violin and cello sections (held, short
// spiccato and tremolo), double bass, French horn, tenor trombone, tuba, concert bass drum, a giant hand drum
// and a gong; the pipe organ of the Rode church, sampled by Simon Dalzell (Ivy Audio) for VSCO. Piano and harp
// from tonejs-instruments (CC BY 3.0). Each cue is a few lines of rules that choose notes and when to play
// them, timed on the audio clock. The rules, and so the music, were written with an AI assistant.
//
// The language it borrows from film scores of this kind: a pipe organ for space; a held note that swells
// instead of starting; a short, fast string figure that never stops while everything else builds around it;
// low brass and drums arriving one layer at a time; a hard cut to silence; then one enormous chord.

import * as Tone from "tone";

const BASE = import.meta.env.BASE_URL;
const NOTES = {
  organ: ["A1", "C2", "D#2", "F#2", "A2", "C3", "D#3", "F#3", "A3", "C4", "D#4", "F#4", "A4", "C5", "D#5"],
  cellos: ["C2", "E2", "G2", "B2", "D3", "F3", "A3", "C4", "E4", "G4", "B4", "D5", "F5"],
  cspic: ["C2", "E2", "G2", "B2", "D3", "F3", "A3", "C4", "E4", "G4", "B4", "D5", "F5"],
  violins: ["G3", "A3", "B3", "D4", "F#4", "A4", "C5", "E5", "G5", "B5", "D6"],
  vspic: ["G3", "A3", "B3", "D4", "F#4", "A4", "C5", "E5", "G5", "B5", "D6"],
  vtrem: ["G3", "A3", "B3", "D4", "A4", "C5", "E5", "G5", "B5", "D6"],
  basses: ["F#1", "G1", "A#1", "C2", "D2", "E2", "F#2", "G#2", "A2", "C#3", "E3", "G#3", "B3"],
  horns: ["C2", "D#2", "G2", "A#2", "D3", "F3", "A3", "C4"],
  trombone: ["D#2", "F2", "A#2", "D3", "F3", "C4", "C#4", "D#4", "F4"],
  tuba: ["A#1", "D#2", "F2", "A#2", "D3", "F3", "A#3"],
  piano: ["A1", "C2", "E2", "G2", "A2", "C3", "E3", "G3", "A3", "C4", "E4", "G4", "A4", "C5"],
  harp: ["A2", "C3", "E3", "G3", "D4", "A4", "C5", "E5"],
};
type Inst = keyof typeof NOTES;
const DIR: Record<Inst, string> = { organ: "orch", cellos: "orch", cspic: "orch", violins: "orch", vspic: "orch", vtrem: "orch", basses: "orch", horns: "orch", trombone: "orch", tuba: "orch", piano: "inst", harp: "inst" };
// the level of each set of recordings, measured once, so every instrument starts equal; then the mix on top
const LEVEL: Record<Inst, number> = { organ: 14.7, cellos: -1.4, cspic: 6.8, violins: 11, vspic: 10.7, vtrem: 3, basses: 8, horns: 11.6, trombone: 13, tuba: 4.9, piano: -3, harp: -1.8 };
const MIX: Record<Inst, number> = { organ: -9, cellos: -7, cspic: -8, violins: -9, vspic: -11, vtrem: -14, basses: -7, horns: -9, trombone: -11, tuba: -10, piano: -6, harp: -8 };
const DRUMS = { bd3: 17, bd5: 10, bd7: 5, bdfff: 3, roll: 11, taiko_ff: 3, taiko_f: 7, gong: 24 } as const;
type Drum = keyof typeof DRUMS;

export type Cue = "stars" | "room" | "dream" | "demon" | "lab" | "out" | "none";
const file = (i: Inst, n: string) => `${DIR[i]}/${i}_${n.replace("#", "s")}`;
/** Every sound file the score uses, as paths under sfx/, so the page can fetch them early. */
export const INSTRUMENT_FILES = [
  ...(Object.keys(NOTES) as Inst[]).flatMap((k) => NOTES[k].map((n) => file(k, n))),
  ...Object.keys(DRUMS).map((d) => `orch/drum_${d}`),
];

const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const tr = (n: string, semis: number) => Tone.Frequency(n).transpose(semis).toNote();
const up1 = (n: string) => n.replace("1", "2");          // a bass note an octave up, into the double basses' range

/** A minor, F, C, G, and the E major that pulls back to A minor at the end of a phrase. */
const CH = [
  { bass: "A1", low: ["A2", "E3", "A3", "C3"], mid: ["A3", "C4", "E4"], hi: ["E5", "A5", "C5"], organ: ["A2", "E3", "A3", "C4", "E4"] },
  { bass: "F1", low: ["F2", "C3", "F3", "A2"], mid: ["A3", "C4", "F4"], hi: ["C5", "F5", "A5"], organ: ["F2", "C3", "F3", "A3", "C4"] },
  { bass: "C2", low: ["C3", "G3", "C4", "E3"], mid: ["G3", "C4", "E4"], hi: ["E5", "G5", "C5"], organ: ["C3", "G3", "C4", "E4", "G4"] },
  { bass: "G1", low: ["G2", "D3", "G3", "B2"], mid: ["G3", "B3", "D4"], hi: ["D5", "G5", "B5"], organ: ["G2", "D3", "G3", "B3", "D4"] },
  { bass: "E2", low: ["E3", "B3", "E4", "G#3"], mid: ["G#3", "B3", "E4"], hi: ["E5", "G#5", "B5"], organ: ["E2", "B2", "E3", "G#3", "B3"] },
];
// the short-string figure, 3+3+2: which chord note each sixteenth plays, and the accents
const FIG = [0, 1, 2, 0, 1, 2, 0, 1, 0, 1, 2, 0, 1, 2, 3, 1];
const ACC = [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0];

type Bank = "cue" | "one" | "swell";

export class Score {
  private banks = { cue: {}, one: {}, swell: {} } as Record<Bank, Partial<Record<Inst, Tone.Sampler>>>;
  private drums: Partial<Record<Drum, Tone.ToneAudioBuffer>> = {};
  private rev: Record<string, Tone.ToneAudioBuffer> = {};
  private bus: Tone.Gain;
  private cueGain: Tone.Gain;      // the running cue fades through this
  private oneShot: Tone.Gain;      // single hits ignore cue fades
  private token = 0;
  private current: Cue = "none";
  private _tension = 0;
  ready: Promise<void>;

  constructor(out: Tone.ToneAudioNode) {
    // a big hall, a little weight in the lows, glue, and a limiter so the loudest moment never clips
    const limit = new Tone.Limiter(-1.5).connect(out);
    const glue = new Tone.Compressor({ threshold: -20, ratio: 2.5, attack: 0.05, release: 0.4 }).connect(limit);
    const eq = new Tone.EQ3({ low: 2.5, mid: -1, high: 0, lowFrequency: 150, highFrequency: 6000 }).connect(glue);
    const hall = new Tone.Reverb({ decay: 7.5, preDelay: 0.04, wet: 0.3 }).connect(eq);
    this.bus = new Tone.Gain(1.8).connect(hall);
    this.cueGain = new Tone.Gain(0).connect(this.bus);
    this.oneShot = new Tone.Gain(1).connect(this.bus);

    // every file is loaded once and shared by all the samplers that play it
    const buf: Record<string, Tone.ToneAudioBuffer> = {};
    for (const f of INSTRUMENT_FILES) buf[f] = new Tone.ToneAudioBuffer(`${BASE}sfx/${f}.mp3`);
    this.ready = Tone.loaded().then(() => {
      (Object.keys(NOTES) as Inst[]).forEach((k) => {
        const urls: Record<string, Tone.ToneAudioBuffer> = {};
        NOTES[k].forEach((n) => { const b = buf[file(k, n)]; if (b?.loaded) urls[n] = b; });
        const short = k === "cspic" || k === "vspic", plucked = k === "piano" || k === "harp";
        const rel = short ? 0.25 : plucked ? 3 : 1.8, vol = LEVEL[k] + MIX[k];
        this.banks.cue[k] = new Tone.Sampler({ urls, release: rel, volume: vol }).connect(this.cueGain);
        this.banks.one[k] = new Tone.Sampler({ urls, release: rel + 0.8, volume: vol }).connect(this.oneShot);
        if (!short && !plucked) this.banks.swell[k] = new Tone.Sampler({ urls, attack: 1.4, release: 2.6, volume: vol + 1 }).connect(this.cueGain);
      });
      (Object.keys(DRUMS) as Drum[]).forEach((d) => { const b = buf[`orch/drum_${d}`]; if (b?.loaded) this.drums[d] = b; });
      // a few sounds copied and played backwards, so they swell out of nothing: a gong, the strings, the piano
      for (const [name, src] of [["gong", "orch/drum_gong"], ["strings", file("cellos", "A3")], ["violins", file("violins", "E5")], ["piano", file("piano", "A1")]]) {
        const b = buf[src]; if (!b?.loaded) continue;
        const copy = Tone.ToneAudioBuffer.fromArray(b.toArray() as Float32Array | Float32Array[]);
        copy.reverse = true; this.rev[name] = copy;
      }
    });
  }

  private at(i: Inst, notes: string | string[], dur: number, vel: number, time: number, bank: Bank = "cue") {
    const s = this.banks[bank][i]; if (!s || !s.loaded) return;
    s.triggerAttackRelease(notes, dur, time, Math.min(1, Math.max(0.01, vel)));
  }
  private shot(i: Inst, notes: string | string[], dur: number, vel = 0.5, delay = 0) { this.at(i, notes, dur, vel, Tone.now() + delay, "one"); }

  /** A drum or gong, at an exact time, through the cue (fades with it) or on its own. */
  private drum(d: Drum, time: number, vel = 0.8, bank: "cue" | "one" = "cue") {
    const b = this.drums[d]; if (!b) return;
    const p = new Tone.Player(b).connect(bank === "cue" ? this.cueGain : this.oneShot);
    p.volume.value = DRUMS[d] - 6 + Tone.gainToDb(Math.max(0.01, vel));
    p.onstop = () => setTimeout(() => p.dispose(), 100);
    p.start(time);
  }
  /** A sound played backwards, ending exactly at `end`: the swell that leads into a hit. */
  private swellInto(name: string, end: number, len: number, vel = 0.6, bank: "cue" | "one" = "one") {
    const b = this.rev[name]; if (!b) return;
    const d = Math.min(len, b.duration - 0.05);
    const p = new Tone.Player(b).connect(bank === "cue" ? this.cueGain : this.oneShot);
    p.volume.value = (name === "gong" ? DRUMS.gong - 6 : 0) + Tone.gainToDb(vel);
    p.fadeIn = Math.min(0.5, d * 0.3);
    p.onstop = () => setTimeout(() => p.dispose(), 100);
    p.start(Math.max(Tone.now(), end - d), b.duration - d, d);
  }

  /** Run a pattern on the audio clock, booked well ahead so it stays tight when the page is busy. */
  private seq(my: number, start: number, fn: (time: number, k: number) => number) {
    let next = start, k = 0;
    const id = setInterval(() => {
      if (my !== this.token) { clearInterval(id); return; }
      const now = Tone.now();
      if (next < now - 0.5) next = now + 0.05;
      while (next < now + 0.7) next += Math.max(0.05, fn(next, k++));
    }, 40);
  }

  get tension() { return this._tension; }
  /** The demon cue reads this: every doubt adds a layer, and each step lands with a low hit. */
  set tension(v: number) {
    if (this.current === "demon" && v > this._tension + 0.01) {
      const t = Tone.now() + 0.05, c = CH[Math.round(v * 4) % 4];
      this.at("tuba", up1(c.bass), 3, 0.5 + v * 0.4, t, "one");
      this.at("trombone", c.low.slice(0, 2), 2.5, 0.4 + v * 0.4, t, "one");
      this.drum("taiko_ff", t, 0.5 + v * 0.5, "one");
      if (v > 0.6) this.drum("bdfff", t, 0.4 + v * 0.4, "one");
    }
    this._tension = v;
  }

  /** A rise into the next scene: the strings or the gong, played backwards. */
  rise(dur = 2, vel = 0.5, low = false) { this.swellInto(low ? "gong" : Math.random() < 0.5 ? "strings" : "violins", Tone.now() + dur, dur, vel * (low ? 1 : 0.8)); }

  /** One harp note for each reason that reaches the sky, climbing a scale, with a soft violin under it. */
  pluck(i: number) {
    const scale = ["A3", "C4", "D4", "E4", "G4", "A4", "C5", "D5", "E5", "G5"];
    const n = scale[Math.min(i, scale.length - 1)];
    this.shot("harp", n, 3, 1); this.shot("piano", n, 4, 0.35, 0.02);
    this.shot("violins", n, 3, 0.12, 0.05);
  }

  /** Change the music. The old cue fades while the new one comes up. */
  cue(name: Cue) {
    if (name === this.current) return;
    this.current = name;
    const my = ++this.token;
    const g = this.cueGain;
    g.gain.cancelScheduledValues(Tone.now()); g.gain.rampTo(0, 1.6);
    if (name === "none") return;
    const LEAD = 2.0, t0 = Tone.now() + LEAD;
    const LV: Record<Cue, number> = { stars: 1.4, room: 1.2, dream: 1.2, demon: 1.0, lab: 1.3, out: 1.3, none: 0 };
    g.gain.setTargetAtTime(LV[name], t0, 1.4);
    const run = (fn: (time: number, k: number) => number, first = 0) => this.seq(my, t0 + first, fn);

    if (name === "stars") {
      // space: the organ rocking between two notes like a slow pendulum, over a held chord and a low pedal;
      // strings arrive far above and below as it goes on
      run((t, k) => {
        const bar = Math.floor(k / 8), c = CH[[0, 0, 1, 1, 2, 2, 3, 4][bar % 8]], s = k % 8;
        if (s === 0) { this.at("organ", c.organ.slice(0, 3), 4.6, 0.38, t); this.at("organ", tr(c.organ[0], -12), 4.6, 0.3, t); }
        this.at("organ", s % 2 ? c.mid[2] : c.mid[1], 0.62, s === 0 ? 0.32 : 0.22, t);
        if (s === 0 && bar % 2 === 0 && bar >= 2) this.at("violins", c.hi[0], 9, 0.28, t, "swell");
        if (s === 4 && bar % 4 === 1 && bar >= 4) this.at("cellos", c.low.slice(0, 2), 8, 0.3, t, "swell");
        if (s === 0 && bar % 8 === 0) this.at("basses", up1(c.bass), 9, 0.3, t, "swell");
        return 0.58;
      }, 0.3);
    } else if (name === "room") {
      // the study by the fire: a low cello line, held, and a piano that plays a few notes and waits
      run((t, k) => {
        const c = CH[[0, 1, 0, 3, 0, 1, 2, 4][k % 8]];
        this.at("cellos", c.low.slice(0, 2), 7.5, 0.32, t, "swell");
        this.at("piano", c.mid[0], 5, 0.26, t + 0.4); this.at("piano", c.mid[2], 5, 0.2, t + 2.1);
        if (k % 2 === 1) this.at("piano", tr(c.hi[0], -12), 4, 0.16, t + 3.6);
        if (k % 4 === 2) this.at("violins", c.mid[2], 8, 0.14, t + 1, "swell");
        return 6.2;
      }, 0.5);
    } else if (name === "dream") {
      // the dream: a harp turning the notes over, unevenly, under high held violins and a soft organ
      const pat = ["A4", "E5", "C5", "E3", "A4", "G3"];
      run((t, k) => {
        this.at("harp", pat[k % pat.length], 4, 0.45 - (k % 3) * 0.08, t);
        if (k % 14 === 0) { this.at("violins", pick([["E5", "C5"], ["C5", "A5"]]), 9, 0.2, t, "swell"); this.at("organ", ["A2", "E3"], 8, 0.16, t); }
        return 0.72 + Math.sin(k * 0.7) * 0.12;
      }, 0.5);
    } else if (name === "demon") {
      // the demon: short cellos in a 3+3+2 that never stop, tremolo violins high above once doubt sets in,
      // and the drum from halfway
      run((t, k) => {
        const T = this._tension, c = CH[Math.floor(k / 32) % 4], s = k % 16;
        this.at("cspic", c.low[FIG[s]], 0.25, (ACC[s] ? 0.5 : 0.3) + T * 0.3, t);
        if (ACC[s]) this.at("basses", up1(c.bass), 0.4, 0.3 + T * 0.4, t);
        if (T > 0.2 && s === 0 && k % 32 === 0) this.at("vtrem", c.hi.slice(0, 2), 5.5, 0.12 + T * 0.35, t, "swell");
        if (T > 0.45 && (s === 0 || s === 6 || (T > 0.7 && s === 12))) this.drum("taiko_f", t, 0.3 + T * 0.5);
        if (s === 0 && k % 64 === 32) this.at("horns", c.low.slice(0, 2), 4, 0.2 + T * 0.35, t, "swell");
        return 0.19 - T * 0.04;
      }, 0.3);
    } else if (name === "lab") {
      // the lab: a cold tremolo far up in the violins, a low organ, a piano that keeps almost-but-not-quite notes
      run((t) => {
        this.at("vtrem", pick([["E5", "B5"], ["A4", "E5"]]), 7, 0.1, t, "swell");
        this.at("organ", ["A1", "E2"], 8, 0.24, t + 0.5);
        this.at("piano", pick([["A1", "E2"], ["A1", "G2"]]), 8, 0.32, t + 1);
        this.at("piano", pick(["E4", "A4", "C5"]), 6, 0.12, t + 2.5 + Math.random() * 2);
        return 7 + Math.random() * 2;
      }, 0.5);
    } else if (name === "out") {
      // the way out: the same chords turned bright, the organ climbing in eighths, strings and horns singing
      const order = [2, 3, 0, 1];
      run((t, k) => {
        const bar = Math.floor(k / 8), c = CH[order[bar % 4]], s = k % 8;
        if (s === 0) {
          this.at("organ", c.organ, 4.8, 0.34, t);
          this.at("basses", up1(c.bass), 5, 0.3, t, "swell");
          this.at("cellos", c.low.slice(0, 2), 5, 0.3, t, "swell");
          if (bar % 2 === 0) this.at("violins", c.hi.slice(0, 2), 9, 0.26, t, "swell");
          if (bar >= 4 && bar % 2 === 1) this.at("horns", c.low.slice(1, 3), 5, 0.26, t, "swell");
          if (bar >= 4) this.drum("bd5", t, 0.35);
        }
        this.at("organ", c.mid[[0, 1, 2, 1, 2, 1, 0, 1][s]], 0.55, s === 0 ? 0.3 : 0.2, t);
        return 0.6;
      }, 0.5);
    }
  }

  /**
   * The long pull back from the last light, written like a film build. The tempo never changes; it adds
   * layers. Organ and held low strings first; then fast short violins that climb on every chord; short
   * cellos underneath; the bass drum; swelling horns and trombones; the tuba and giant drum on every chord;
   * held violins at the top; a drum roll and a backwards gong that end exactly on the cut.
   * Returns a function that cuts it dead.
   */
  cinema(dur = 20) {
    this.cue("none");
    const my = ++this.token; this.current = "none";
    const g = this.cueGain, start = Tone.now() + 0.05, end = start + dur;
    g.gain.cancelScheduledValues(Tone.now()); g.gain.setValueAtTime(0.45, start); g.gain.linearRampToValueAtTime(1.05, start + dur * 0.9);
    const order = [0, 1, 2, 3, 0, 1, 2, 4];
    const climb = [0, 2, 3, 5, 7, 8, 10, 12];
    this.swellInto("gong", end, Math.min(6, dur * 0.3), 0.9, "cue");
    this.drum("roll", end - 3.2, 0.8);
    this.seq(my, start, (t, k) => {
      const p = Math.min(1, (t - start) / dur), bar = Math.floor(k / 16), s = k % 16, c = CH[order[bar % order.length]];
      if (t > end - 0.02) return 0.15;
      if (s === 0) {
        this.at("organ", c.organ, 2.6, 0.3 + p * 0.45, t);
        this.at("basses", up1(c.bass), 2.6, 0.32 + p * 0.5, t, "swell");
        this.at("cellos", c.low.slice(0, 2), 2.6, 0.25 + p * 0.45, t, "swell");
        if (p > 0.35) { this.at("horns", c.low.slice(0, 3), 2.6, 0.2 + p * 0.55, t, "swell"); this.at("trombone", c.low.slice(0, 2), 2.6, 0.15 + p * 0.55, t, "swell"); }
        if (p > 0.6) { this.at("tuba", up1(c.bass), 2.4, 0.4 + p * 0.5, t); this.drum("taiko_ff", t, 0.5 + p * 0.5); }
        if (p > 0.5) this.at("violins", c.hi.slice(0, 2), 2.6, 0.2 + p * 0.45, t, "swell");
      }
      // fast short violins on the chord's notes, lifted a step higher every chord, so it keeps climbing
      if (p > 0.12) this.at("vspic", tr(c.mid[FIG[s] % 3], 12 + climb[bar % 8] - (bar % 8 >= 5 ? 12 : 0)), 0.2, (ACC[s] ? 0.42 : 0.24) + p * 0.4, t);
      if (p > 0.25) this.at("cspic", c.low[FIG[s]], 0.22, (ACC[s] ? 0.45 : 0.25) + p * 0.35, t);
      // the bass drum: on the chord, then on the accents
      if (p > 0.2 && s === 0) this.drum(p > 0.6 ? "bd7" : "bd5", t, 0.4 + p * 0.5);
      if (p > 0.55 && (s === 6 || s === 12)) this.drum("bd3", t, 0.4 + p * 0.5);
      return 0.15;
    });
    return () => {
      this.token++;
      const now = Tone.now();
      g.gain.cancelScheduledValues(now); g.gain.setValueAtTime(g.gain.value, now); g.gain.linearRampToValueAtTime(0, now + 0.04);
      Object.values(this.banks.cue).concat(Object.values(this.banks.swell)).forEach((s) => s?.releaseAll());
    };
  }

  /** The chord after the silence: the full organ, every low instrument, the biggest drum and the gong. */
  finale() {
    this.token++; this.current = "none";
    const t = Tone.now() + 0.02;
    this.at("organ", ["A1", "A2", "E3", "A3", "C4", "E4"], 9, 0.9, t, "one");
    this.at("tuba", "A2", 7, 0.9, t, "one");
    this.at("trombone", ["A2", "E3"], 7, 0.8, t, "one");
    this.at("horns", ["A2", "E3", "A3"], 7, 0.75, t, "one");
    this.at("basses", "A2", 8, 0.9, t, "one");
    this.at("cellos", ["A2", "E3"], 8, 0.8, t, "one");
    this.at("violins", ["E5", "A5"], 8, 0.5, t + 0.3, "one");
    this.drum("bdfff", t, 1, "one"); this.drum("taiko_ff", t, 0.9, "one"); this.drum("gong", t + 0.02, 1, "one");
  }
  hit() { this.finale(); }

  /** A held chord on cellos and horn: a soft pad, in hertz. */
  pad(freqs: number[], dur = 4, vel = 0.3) {
    const notes = freqs.map((f) => Tone.Frequency(Math.max(66, Math.min(f, 520))).toNote());
    this.shot("cellos", notes.slice(0, 2), dur, vel);
    if (notes[2]) this.shot("horns", notes[2], dur * 0.9, vel * 0.7, 0.15);
  }

  /** The chord under a chapter title: low brass and strings, the drum, the organ, a backwards gong into it. */
  stab(n: number) {
    const c = CH[[0, 1, 2, 3, 4, 0][n % 6]], t = Tone.now() + 0.6;
    this.swellInto("gong", t, 0.6, 0.6);
    this.at("organ", c.organ.slice(0, 3), 6, 0.6, t, "one");
    this.at("basses", up1(c.bass), 6, 0.7, t, "one");
    this.at("tuba", up1(c.bass), 5, 0.6, t, "one");
    this.at("horns", c.low.slice(0, 2), 5, 0.5, t, "one");
    this.at("cellos", c.low.slice(0, 2), 6, 0.5, t, "one");
    this.drum("bd7", t, 0.8, "one");
  }
}
