// Sound. Recorded sounds (Kenney, CC0, and a public-domain rain recording) play through Howler. The music is
// in score.ts: sampled real instruments. The fire and the lab hum are built from filtered noise with Tone.js.
// The bell tree on the stars and the glockenspiel on the controls are recordings from VSCO 2 CE (CC0).

import { Howl, Howler } from "howler";
import * as Tone from "tone";
import { Score } from "./score";

const BASE = import.meta.env.BASE_URL;
// recorded sounds, all Kenney (CC0): fetched up front so the first play has no delay
const NAMES = [
  "k_book_flip_1", "k_book_flip_2", "k_cloth_1", "k_door_open_1", "star_1", "star_2", "star_3", "star_4", "bell_G4", "bell_C5", "bell_G5", "bell_C6", "bell_G6",
  "k_force_field_000", "k_low_frequency_explosion_000", "k_low_frequency_explosion_001", "k_metal_click",
] as const;
export type Sfx = (typeof NAMES)[number];

export class Sound {
  on = false;
  private started = false;
  private howls = new Map<string, Howl>();
  score?: Score;
  private master!: Tone.Gain;
  private verb!: Tone.Reverb;
  private dreamFilter!: Tone.Filter;
  private crusher!: Tone.BitCrusher;
  private crushMix!: Tone.CrossFade;
  private fireGain!: Tone.Gain;
  private droneGain!: Tone.Gain;
  private howlerFilter?: BiquadFilterNode;
  private fire = 0;   // the fire roar only belongs in the room, so it starts silent in space

  constructor() {
    for (const n of NAMES) this.howls.set(n, new Howl({ src: [`${BASE}sfx/${n}.mp3`], preload: true, volume: 0.5 }));
  }

  /** Start the sound the first time the visitor touches the page. Sound is on by default. */
  get begun() { return this.started; }
  async ensure() { if (!this.started) await this.start(); }

  private built?: Promise<void>;
  /**
   * Build the whole sound chain and decode every recording while the loader is still up. Browsers allow this
   * before the first click; only playing has to wait. Doing it later is what made the opening music stutter.
   */
  prepare() { return (this.built ??= this.build()); }

  async start() {
    if (this.started) { this.setOn(true); return; }
    this.started = true;
    const resumed = Tone.start();                 // must be asked for inside the click itself
    this.prepare();
    await resumed;
    this.setOn(true);
  }

  private async build() {
    // the chain everything designed runs through: dream filter, optional bit crush (the vat), a shared room reverb
    // a bigger audio buffer: a few hundredths of a second later, and no gaps when the graphics are busy
    Tone.setContext(new Tone.Context({ latencyHint: "playback", lookAhead: 0.15 }));
    this.master = new Tone.Gain(0).connect(new Tone.Limiter(-1).toDestination());   // nothing can clip, however loud the build gets
    this.crusher = new Tone.BitCrusher(6);
    this.crushMix = new Tone.CrossFade(0);
    this.dreamFilter = new Tone.Filter({ frequency: 18000, type: "lowpass", rolloff: -24, Q: 0.6 });
    this.verb = new Tone.Reverb({ decay: 5.5, preDelay: 0.03, wet: 0.34 });
    this.dreamFilter.connect(this.crushMix.a);
    this.dreamFilter.connect(this.crusher); this.crusher.connect(this.crushMix.b);
    this.crushMix.connect(this.verb); this.verb.connect(this.master);

    // the fire: a low roar (brown noise) and crackles
    this.fireGain = new Tone.Gain(0.45 * this.fire).connect(this.dreamFilter);
    const roar = new Tone.Noise("brown").start();
    roar.connect(new Tone.Filter(480, "lowpass").connect(this.fireGain));
    this.score = new Score(this.dreamFilter);

    // room tone: two slow sine drones a little apart, so they beat gently
    this.droneGain = new Tone.Gain(0.02).connect(this.dreamFilter);
    for (const [f, v] of [[55, 0.5], [55.35, 0.5], [82.5, 0.22]] as const) new Tone.Oscillator(f, "sine").connect(new Tone.Gain(v).connect(this.droneGain)).start();

    // let the recorded sounds share the dream filter too, by routing Howler's master through a lowpass
    const ctx = Howler.ctx;
    if (ctx && Howler.masterGain) {
      this.howlerFilter = ctx.createBiquadFilter();
      this.howlerFilter.type = "lowpass"; this.howlerFilter.frequency.value = 20000;
      Howler.masterGain.disconnect();
      Howler.masterGain.connect(this.howlerFilter).connect(ctx.destination);
    }
    await Promise.all([this.score.ready, this.verb.ready]);
  }

  setOn(on: boolean) {
    this.on = on;
    Howler.mute(!on);
    if (this.master) this.master.gain.rampTo(on ? 0.9 : 0, 0.4);
  }

  /** A recorded sound, with a little random pitch so repeats don't sound mechanical. */
  sfx(name: Sfx, { rate = 1, volume = 0.5, vary = 0.04, cut = 0 }: { rate?: number; volume?: number; vary?: number; cut?: number } = {}) {
    if (!this.on) return;
    let h = this.howls.get(name);
    if (!h) { h = new Howl({ src: [`${BASE}sfx/${name}.mp3`], volume: 0.5 }); this.howls.set(name, h); }
    const hh = h, id = hh.play();
    hh.rate(rate * (1 + (Math.random() * 2 - 1) * vary), id);
    hh.volume(volume, id);
    // `cut` plays only a short slice from a random place in a long recording
    if (cut > 0) { hh.seek(Math.random() * 3, id); setTimeout(() => { hh.fade(volume, 0, 50, id); setTimeout(() => hh.stop(id), 70); }, cut * 1000); }
  }

  /** A star arriving: a real bell tree, brushed. */
  star(volume = 0.5) { this.sfx(`star_${1 + Math.floor(Math.random() * 4)}` as Sfx, { volume, rate: 0.9, vary: 0.08 }); }
  /** A soft glockenspiel note, 0 low to 4 high, for choices and controls. */
  bell(i = 0, volume = 0.25) { this.sfx((["bell_G4", "bell_C5", "bell_G5", "bell_C6", "bell_G6"] as const)[Math.max(0, Math.min(4, i))], { volume, rate: 0.5, vary: 0 }); }

  /**
   * Air moving past as the scene changes: a real note played backwards (the old film trick), with a breath
   * of filtered noise under it.
   */
  whoosh(dur = 1.2, { up = true, gain = 0.5 } = {}) {
    if (!this.on || !this.started) return;
    this.score?.rise(dur, gain * 0.9, !up);
    const now = Tone.now();
    const n = new Tone.Noise("pink");
    const bp = new Tone.Filter({ type: "bandpass", Q: 0.9, frequency: up ? 300 : 1800 });
    const g = new Tone.Gain(0);
    n.connect(bp); bp.connect(g); g.connect(this.dreamFilter);
    bp.frequency.setValueAtTime(up ? 220 : 1800, now);
    bp.frequency.exponentialRampToValueAtTime(up ? 1500 : 240, now + dur * 0.9);
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(gain * 0.09, now + dur * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    n.start(now).stop(now + dur + 0.05);
    setTimeout(() => { n.dispose(); bp.dispose(); g.dispose(); }, (dur + 0.4) * 1000);
  }

  /** A soft held chord on real cello and horn that blooms and fades in the reverb. */
  swell(root = 110, dur = 4, chord = [1, 1.5, 2.01]) {
    if (!this.on || !this.started) return;
    this.score?.pad(chord.map((m) => root * m), dur, 0.3);
  }

  /**
   * The cogito: the organ figure from the score builds as the camera pulls back, with a clock that ticks
   * faster and faster, then a hard cut to silence. Returns a function that makes the cut.
   */
  cinematic(dur = 20) {
    if (!this.on || !this.started || !this.score) return () => {};
    const stop = this.score.cinema(dur);
    this.fireGain?.gain.rampTo(0, 2); this.droneGain?.gain.rampTo(0, 3);
    return () => { stop(); };
  }

  /** One deep hit after the silence: the lowest organ, bass and piano notes over a recorded low boom. */
  boom() {
    if (!this.on || !this.started) return;
    this.sfx("k_low_frequency_explosion_000", { volume: 0.9, rate: 0.8, vary: 0 });
    this.score?.finale();
  }

  private rainHowl?: Howl;
  /** Real rain against a window (a public-domain field recording), looped. */
  setRain(v: number) {
    if (!this.rainHowl) this.rainHowl = new Howl({ src: [`${BASE}sfx/rain_loop.mp3`], loop: true, volume: 0 });
    const h = this.rainHowl;
    if (v > 0 && !h.playing()) h.play();
    h.fade(h.volume(), 0.55 * v, 1500);
  }
  setFire(v: number) { this.fire = v; this.fireGain?.gain.rampTo(0.45 * v, 0.8); }
  setDrone(v: number) { this.droneGain?.gain.rampTo(0.02 * v, 1.2); }
  private labHowls?: Howl[];
  /** The lab: one low engine rumble, slowed until it is more felt than heard. No beeps. */
  setVat(v: number) {
    if (!this.labHowls) this.labHowls = ["engine_loop"].map((n) => new Howl({ src: [`${BASE}sfx/${n}.wav`], loop: true, volume: 0 }));
    this.labHowls.forEach((h) => { if (v > 0 && !h.playing()) h.play(); h.rate(0.6); h.fade(h.volume(), 0.3 * v, 1800); });
    
  }
  /** The dream: everything goes muffled and wide, as if heard through water. */
  setDream(v: number) {
    if (!this.started) return;
    const f = 18000 * Math.pow(1 - v, 2) + 900 * v;
    this.dreamFilter.frequency.rampTo(f, 1.2);
    this.verb.wet.rampTo(0.28 + v * 0.5, 1.2);
    if (this.howlerFilter) this.howlerFilter.frequency.setTargetAtTime(20000 * Math.pow(1 - v, 2) + 1400 * v, Howler.ctx.currentTime, 0.4);
  }
}
