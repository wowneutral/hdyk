import "@fontsource/jost/latin-300.css";
import "@fontsource/jost/latin-400.css";
import "@fontsource/jost/latin-500.css";
import "./style.css";
import * as THREE from "three";
import gsap from "gsap";
import * as C from "./copy";
import { buildStage, SHOTS, type Shot } from "./stage";
import { Sound, type Track } from "./audio";
import { makeCard } from "./card";
import { buildSpace, type StarNode } from "./space";
import { mountApple } from "./apple";
import { buildWorld } from "./world";
import { buildLadder, type Ladder } from "./ladder";
import type { Cave, Shape } from "./cave";
import { ALL, buildReel, REEL_FILES, type Reel, type ShotName } from "./reel";
import { lamps } from "./light";
import { BEAT, makeThink } from "./think";
import { makeWords } from "./words";
import { makeEclipse } from "./eclipse";
import { makeHeat } from "./heat";
import { noiseBlock } from "./veil";
import { packed } from "./pictures";
import { small } from "./tidy";

// ====================================================================== setup

const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!;
let canvas = $<HTMLCanvasElement>("#gl"), worldCanvas = $<HTMLCanvasElement>("#world"), reelCanvas = $<HTMLCanvasElement>("#reel");
const spaceCanvas = $<HTMLCanvasElement>("#space");
const story = $("#story");
const rail = $("#rail");
const hot = $("#hot"), sheet = $("#parts");
const veil = $("#veil");
const pain = $("#pain");
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
const sound = new Sound(); sound.clock = () => gsap.globalTimeline.time();
gsap.ticker.lagSmoothing(0);   // keep story timing honest even if a frame stalls
const D = (s: number) => (reduce.matches ? 0.001 : s);
/** Goes up by one each time somebody jumps to another part. Whatever was waiting for something before the jump never hears back. */
let turn = 0;
const still = <T>(p: PromiseLike<T>) => { const my = turn; return new Promise<T>((res, rej) => p.then((v) => { if (my === turn) res(v); }, (e) => { if (my === turn) rej(e); })); };
const later = (f: () => void, ms: number) => { const my = turn; setTimeout(() => { if (my === turn) f(); }, ms); };
/** What a page has switched on, and has to be switched off if somebody leaves in the middle of it. */
const undo = new Set<() => void>();
/** Wait on the story's own clock, so it stops when the page is hidden and carries on when you come back. */
const wait = (s: number) => still(new Promise<void>((r) => { if (reduce.matches || s <= 0) r(); else gsap.delayedCall(s, () => r()); }));
document.addEventListener("visibilitychange", () => gsap.globalTimeline.paused(document.hidden));
/** What each part is called in a link: how-do-you-know.example/#vat goes to the vat. */
const LINK = ["sure", "reasons", "cave", "dream", "demon", "tomorrow", "vat", "ways-out"];
/** Handles for poking at things from the console while building. Left out of the finished page. */
const TESTING = import.meta.env.DEV || import.meta.env.MODE === "qa";
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

type Stage = Awaited<ReturnType<typeof buildStage>>;
let SP!: ReturnType<typeof buildSpace>;
// these two are given back once the story has finished with them, and built again if somebody goes back to an earlier part
let S!: Stage, haveS = false;
let W!: ReturnType<typeof buildWorld>, haveW = false;
let REEL: Reel | null = null;

type State = {
  belief?: C.Belief; chain: string[]; ending?: C.Ending; dreamLeft: boolean; dreamRight?: boolean; sureAwake?: boolean; stance?: C.Stance;
  mathTyped?: string; claims?: boolean[]; mooreYes?: boolean; waxYes?: boolean; seminar?: boolean; maxStake?: number;
  believed?: boolean; sunWhy?: C.SunReason;
};
const blank = (): State => ({ chain: [], dreamLeft: Math.random() < 0.5 });
let st: State = blank();

// ====================================================================== where you are in the story, and getting back to it

type Scene = "think" | "late" | "ladder";                            // "I think", after the count of days, and the ladder: long ways into their parts
type Spot = { part: number; scene?: Scene };
const KEY = "how-do-you-know"; let where: Spot = { part: 0 };
/** Remember how far the story has got. If the page is closed, or the phone closes it, it can be picked up from here. */
function keep(part: number, scene?: Scene) { where = { part, scene }; remember(); }
function remember() { try { localStorage.setItem(KEY, JSON.stringify({ v: 1, ...where, st })); } catch { /* a private window: then it isn't remembered */ } }
function remembered(): (Spot & { st: State }) | null { try { const m = JSON.parse(localStorage.getItem(KEY) ?? "null"); return m?.v === 1 && m.part > 0 && m.part < CHAPTERS.length && Array.isArray(m.st?.chain) ? m : null; } catch { return null; } }
addEventListener("pagehide", () => { if (where.part) remember(); });

/** Canvases that were given back on purpose. If any other one goes dark, the device ran out of memory. */
const given = new WeakSet<HTMLCanvasElement>(); let gone = false;
function guard(c: HTMLCanvasElement) {
  c.addEventListener("webglcontextlost", (e) => {
    if (given.has(c) || gone) return; gone = true; e.preventDefault(); if (where.part) remember(); $("#lost").hidden = false; $("#lost button").focus();
  });
}
$("#lost button").addEventListener("click", () => location.reload());

// ====================================================================== the text layer

const CHAPTERS = ["Sure", "Reasons", "The cave", "The dream", "The demon", "Tomorrow", "The vat", "Ways out"];
const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII"];
const SHORT = ["Sure", "Reasons", "Cave", "Dream", "Demon", "Tomorrow", "Vat", "Ways out"];   // in the bar at the top
function chapter(n: number, theme: "space" | "ember" | "dream" | "ink" | "vat" | "dawn" = "space") {
  rail.innerHTML = SHORT.map((c, i) => `<li class="${i < n ? "done" : ""}"${i === n ? ' aria-current="step"' : ""}><button data-part="${i}">${c}</button></li>`).join("");
  rail.hidden = menu.hidden = n < 0;
  document.body.dataset.theme = theme; document.body.dataset.scrim = theme === "dawn" ? "deep" : "";
}

/**
 * A title card for the start of each part: black bars, a huge outlined numeral, the name set letter by
 * letter, and one low note. The story text steps aside while it plays.
 */
async function titleCard(n: number) {
  const card = $("#card");
  card.innerHTML = `<span class="num">${ROMAN[n]}</span><div class="in"><span class="of">${ROMAN[n]}<i> / ${ROMAN[ROMAN.length - 1]}</i></span>
    <span class="name">${[...CHAPTERS[n]].map((c) => `<b>${c === " " ? "&nbsp;" : c}</b>`).join("")}</span><span class="rule"></span></div>`;
  document.body.classList.add("cinema");
  gsap.to([story, ".top"], { opacity: 0, duration: D(0.45), overwrite: true });
  sound.whoosh("light", 0.35);
  await wait(0.5);
  story.innerHTML = ""; handlers = {};
  sound.title(n);
  const tl = gsap.timeline();
  tl.call(() => SP.hush(true), [], D(0.3)).call(() => SP.hush(false), [], D(3.05));
  tl.to(card, { opacity: 1, duration: D(0.5), ease: "power2.out" }, 0)
    .fromTo(card.querySelector(".num"), { scale: 1.25, opacity: 0 }, { scale: 1, opacity: 1, duration: D(3.2), ease: "power2.out" }, 0)
    .fromTo(card.querySelectorAll(".name b"), { yPercent: 70, opacity: 0, filter: "blur(14px)" }, { yPercent: 0, opacity: 1, filter: "blur(0px)", duration: D(0.9), ease: "power3.out", stagger: D(0.055) }, 0.1)
    .fromTo(card.querySelector(".of"), { opacity: 0, letterSpacing: "0.9em" }, { opacity: 1, letterSpacing: "0.32em", duration: D(1.4), ease: "power2.out" }, 0.2)
    .fromTo(card.querySelector(".rule"), { scaleX: 0 }, { scaleX: 1, duration: D(1.3), ease: "power3.inOut" }, 0.45)
    .to(card.querySelectorAll(".name b"), { yPercent: -40, opacity: 0, filter: "blur(10px)", duration: D(0.6), ease: "power2.in", stagger: D(0.03) }, 2.5)
    .to(card, { opacity: 0, duration: D(0.7), ease: "power2.in" }, 2.8);
  await wait(3.4);
  document.body.classList.remove("cinema");
  gsap.to([story, ".top"], { opacity: 1, duration: D(0.6) });
}

type Handlers = Record<string, (el: HTMLElement) => void>;
let handlers: Handlers = {};
story.addEventListener("click", (e) => {
  const el = (e.target as HTMLElement).closest<HTMLElement>("[data-act]");
  if (!el || (el as HTMLButtonElement).disabled) return;
  const act = el.dataset.act!;
  const key = Object.keys(handlers).find((k) => act === k || act.startsWith(k + ":"));
  if (key && act !== "start") sound.bell(el.classList.contains("cta") ? 0 : 1 + (Math.max(0, Array.from(el.parentElement!.children).indexOf(el)) % 3), 0.2);
  if (key) handlers[key](el);
});
// number keys pick choices
window.addEventListener("keydown", (e) => {
  if (!/^[1-4]$/.test(e.key) || e.metaKey || e.ctrlKey || !sheet.hidden) return;
  const b = story.querySelectorAll<HTMLButtonElement>(".choices button:not(:disabled)")[+e.key - 1];
  b?.click();
});

/** Shrink any headline that is wider than the panel until it fits, so no word is ever cut off at the edge. */
function fit() {
  story.querySelectorAll<HTMLElement>(".title, h2, h3.big, .verdict").forEach((el) => {
    el.style.fontSize = ""; const box = el.parentElement!.clientWidth; let size = parseFloat(getComputedStyle(el).fontSize);
    const widest = () => Math.max(el.scrollWidth, ...Array.from(el.children, (c) => (c as HTMLElement).offsetWidth));
    for (let i = 0; i < 24 && widest() > box && size > 24; i++) { size *= Math.max(0.8, Math.min(0.97, box / widest())); el.style.fontSize = `${size}px`; }
  });
}
addEventListener("resize", fit); void document.fonts?.ready.then(fit);

/** Replace the text: old lines slide away, new lines rise in one after another. */
function show(html: string, h: Handlers = {}, cls = "") {
  handlers = {};
  return new Promise<void>((res) => {
    const old = story.querySelectorAll(".in > *");
    const swap = () => {
      story.className = `story ${cls}`;
      story.innerHTML = `<div class="in">${html}</div>`;
      handlers = h;
      story.scrollTop = 0;
      const kids = story.querySelectorAll(".in > *");
      gsap.fromTo(kids, { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: D(0.9), stagger: D(0.07), ease: "power3.out" });
      fit();
      const f = story.querySelector<HTMLElement>("h1, h2");
      if (f) { f.tabIndex = -1; f.focus({ preventScroll: true }); }
      res();
    };
    if (!old.length) return swap();
    gsap.to(old, { opacity: 0, y: -10, duration: D(0.3), stagger: 0.02, ease: "power2.in", onComplete: swap });
  });
}
const toEnd = () => story.scrollTo({ top: story.scrollHeight, behavior: reduce.matches ? "auto" : "smooth" });
function append(html: string, h: Handlers = {}) {
  const box = story.querySelector(".in")!;
  const tmp = document.createElement("div"); tmp.innerHTML = html;
  const kids = Array.from(tmp.children) as HTMLElement[];
  kids.forEach((k) => box.appendChild(k));
  Object.assign(handlers, h); fit();
  gsap.fromTo(kids, { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: D(0.8), stagger: D(0.07), ease: "power3.out" });
  requestAnimationFrame(toEnd);
  const f = kids.find((k) => /H2|H3|P/.test(k.tagName)); if (f) { f.tabIndex = -1; f.focus({ preventScroll: true }); }
}
// when the text runs past the bottom of the panel, a small button says so, and scrolls down when pressed
const more = $<HTMLButtonElement>("#more"), menu = $<HTMLButtonElement>("#menu");
function checkMore() {
  const left = story.scrollHeight - story.clientHeight - story.scrollTop;
  const on = left > 24 && getComputedStyle(story).opacity !== "0" && story.style.display !== "none";
  more.classList.toggle("on", on); story.classList.toggle("tail", on);
}
story.addEventListener("scroll", checkMore, { passive: true });
addEventListener("resize", checkMore);
new MutationObserver(() => setTimeout(checkMore, 900)).observe(story, { childList: true, subtree: true });
setInterval(checkMore, 1200);
more.addEventListener("click", () => story.scrollBy({ top: story.clientHeight * 0.7, behavior: "smooth" }));
const disable = (sel: string) => story.querySelectorAll<HTMLButtonElement>(sel).forEach((b) => (b.disabled = true));

const label = (s: string) => `<p class="label">${esc(s)}</p>`;
const para = (s: string, cls = "") => `<p class="body ${cls}">${esc(s)}</p>`;
const quote = (q: string, cite: string) => `<blockquote><p>${esc(q)}</p><cite>${esc(cite)}</cite></blockquote>`;
const choices = (items: { text: string; act: string }[]) =>
  `<div class="choices">${items.map((c, i) => `<button data-act="${esc(c.act)}"><span class="n">${i + 1}</span><span class="t">${esc(c.text)}</span></button>`).join("")}</div>`;
const cta = (text: string, act: string) => `<div class="row"><button class="cta" data-act="${act}"><span>${esc(text)}</span></button></div>`;

// ====================================================================== camera helpers

const shot = (s: Shot, d = 2.6, e = "power3.inOut") => S.shot(s, d, e);
const tall = () => innerWidth / innerHeight < 0.8;
function tweenFire(to: number, dur = 2.5) {
  const o = { v: S.room.state.fire };
  sound.amb("fire", 0.55 * to, dur * 0.8);
  return gsap.to(o, { v: to, duration: D(dur), ease: "power2.inOut", onUpdate: () => S.room.setFire(o.v) });
}
/** Move the space camera: where it looks, how far back it sits. */
function look(target: THREE.Vector3, dist: number, dur = 2.6, ease = "power2.inOut") {
  // on a tall phone screen, step back and lean right so the labels beside each star fit
  if (innerWidth / innerHeight < 0.8) { dist *= 1.5; target = target.clone().add(new THREE.Vector3(0.9, 0, 0)); }
  gsap.to(SP.rig.target, { x: target.x, y: target.y, z: target.z, duration: D(dur), ease, overwrite: true });
  return gsap.to(SP.rig, { dist, duration: D(dur), ease, overwrite: "auto" });
}

// ====================================================================== the four places: the stars, the study, the cave, the Earth

type World = "space" | "room" | "cave" | "reel" | "nowhere";
/** A clean sheet in place of a canvas that has been given back. */
function fresh(id: string) { const old = $<HTMLCanvasElement>("#" + id), c = document.createElement("canvas"); c.id = id; c.setAttribute("aria-hidden", "true"); c.style.visibility = "hidden"; old.replaceWith(c); guard(c); return c; }
async function needRoom(onProgress?: (p: number) => void) {
  if (haveS) return; haveS = true;
  // only somebody who goes back to an earlier part ever waits for this in the dark, so say what is going on
  const note = onProgress ? null : gsap.delayedCall(3.6, () => { cap.textContent = "Loading"; gsap.to(cap, { opacity: 0.8, duration: 0.8 }); });
  if (canvas.dataset.used) canvas = fresh("gl"); canvas.dataset.used = "1"; canvas.style.visibility = "hidden";
  try { S = await buildStage(canvas, onProgress ?? (() => {})); S.pause(true); await S.warm(); if (TESTING) Object.assign(window, { __S: S }); } catch (e) { haveS = false; throw e; } finally { note?.kill(); if (note) gsap.to(cap, { opacity: 0, duration: 0.4, overwrite: true }); }      // nothing is left to build or unpack once the film starts
}
function needWorld() { if (haveW) return; haveW = true; if (worldCanvas.dataset.used) worldCanvas = fresh("world"); worldCanvas.dataset.used = "1"; worldCanvas.style.visibility = "hidden"; W = buildWorld(worldCanvas); if (TESTING) Object.assign(window, { __W: W }); }
function dropRoom() { if (!haveS) return; haveS = false; given.add(canvas); S.free(); S = undefined as never; }
function dropWorld() { if (!haveW) return; haveW = false; given.add(worldCanvas); W.free(); W = undefined as never; }
function dropPlaces() { if (haveW) W.forget(); CAVE?.dispose(); CAVE = null; dropReel(); }
/** The two scenes made of real film share a canvas: the mornings, and the hand. */
function needReel(): Reel { if (REEL) return REEL; if (reelCanvas.dataset.used) reelCanvas = fresh("reel"); reelCanvas.dataset.used = "1"; reelCanvas.style.visibility = "hidden"; REEL = buildReel(reelCanvas); if (TESTING) Object.assign(window, { __R: REEL }); return REEL; }
function dropReel() { if (!REEL) return; given.add(reelCanvas); REEL.free(); REEL = null; reelCanvas.style.visibility = "hidden"; }
let CAVE: Cave | null = null;
const music = (id: Parameters<Sound["music"]>[0], o: Parameters<Sound["music"]>[1] = {}) => sound.music(id, o);
/** Put a place on screen and stop drawing the others. Always called while the screen is black. */
function place(to: World) {
  SP.pause(to !== "space"); if (haveS) S.pause(to !== "room"); if (haveW) W.show(to === "cave" ? CAVE : null); if (to !== "reel") REEL?.show(null);
  spaceCanvas.style.visibility = to === "space" ? "visible" : "hidden"; canvas.style.visibility = to === "room" ? "visible" : "hidden"; worldCanvas.style.visibility = to === "cave" ? "visible" : "hidden"; reelCanvas.style.visibility = to === "reel" ? "visible" : "hidden";
}
const black = (d = 1.1) => gsap.to(veil, { opacity: 1, duration: D(d), ease: "power2.inOut", overwrite: true }).then();
const lift = (d = 1.8, delay = 0.2) => gsap.to(veil, { opacity: 0, duration: D(d), delay: D(delay), ease: "power2.inOut", overwrite: true });
/** Wait for a place to be built. If somebody has gone elsewhere in the meantime it is thrown away. */
const arrive = <T extends { dispose(): void }>(p: Promise<T>, f: (t: T) => void) => { const my = turn; return still(p.then((t) => { if (my === turn) f(t); else t.dispose(); })); };
/** Ask for files early, quietly, so they are already here when a chapter needs them. */
function fetchAhead(files: string[]) { files.forEach((f) => void fetch(import.meta.env.BASE_URL + f, { priority: "low" } as RequestInit).then((r) => r.blob()).catch(() => {})); }
const CAVE_FILES = packed ? ["models/cave.pack", "tex/phone/cave.pack"] : ["models/cave.pack", "tex/rock_face_03_diff.webp", "tex/rock_face_03_nor.webp", "tex/rock_wall_03_diff.webp", "tex/rock_wall_03_nor.webp", "tex/vista.jpg"];
const reelFilm = (n: string) => `film/${n}.${document.createElement("video").canPlayType('video/mp4; codecs="avc1.64002a"') !== "" ? "mp4" : "webm"}`;
const DAWN_FILES = [REEL_FILES.mornings, ...["morning_night", "morning_1", "morning_2"].map(reelFilm)], HAND_FILES = ["tex/hand_sky.jpg", "tex/hands.jpg"];

/** What each part has to have ready: its sounds, its music, and files worth fetching before they are needed. */
const KIT: { sounds: string[]; tracks: Track[]; files?: string[] }[] = [
  { sounds: ["title_1"], tracks: ["stars"] },
  { sounds: ["title_2"], tracks: ["stars"] },
  { sounds: ["title_3", "campfire", "cave", "wind", "creak_1", "creak_2", "creak_3", "climb"], tracks: ["cave"], files: CAVE_FILES },
  { sounds: ["title_4", "fire", "clock", "tick", "tock", "page_1", "page_2", "cloth", "door"], tracks: ["study", "dream"] },
  { sounds: ["title_5", "fire", "clock", "fall"], tracks: ["demon"] },
  { sounds: ["title_6", "wind", "run", "finale"], tracks: ["dawn", "return"], files: DAWN_FILES },
  { sounds: ["title_7", "fire", "clock", "engine", "bubbles", "rain", "latch"], tracks: ["study", "lab"] },
  { sounds: ["title_8"], tracks: ["out", "result"], files: HAND_FILES },
];
/** Unpack what part n uses, start fetching what the next one will, and let go of what neither of them needs. */
function ready(n: number) {
  const now = KIT[n], next = KIT[n + 1] ?? { sounds: [], tracks: [] };
  sound.keepOnly([...now.sounds, ...next.sounds], [...now.tracks, ...next.tracks]);
  sound.ahead(next.sounds, next.tracks); if (next.files) fetchAhead(next.files);
  return still(sound.need(now.sounds, now.tracks));
}

// ====================================================================== intro: out among the stars

async function intro(seen = false) {
  st = blank();
  chapter(-1);
  look(new THREE.Vector3(0, 0, 0), 14, seen ? 4 : 9, seen ? "power2.inOut" : "power2.out");
  await show(
    `<p class="label">${esc(C.intro.kicker)}</p>
     <h1 class="title${seen ? " seen" : ""}"><span>${esc(C.intro.title[0])}</span> <span>${esc(C.intro.title[1])}</span></h1>
     ${C.intro.body.map((b) => para(b)).join("")}
     <p class="meta">${esc(C.intro.time)}</p>
     ${cta(C.intro.start, "start")}
     <p class="byline">${esc(C.intro.by)}</p>`,
    { start: async () => {
        // bars in at once, so the click answers straight away while the instruments get ready
        document.body.classList.add("cinema");
        gsap.to([story, ".top"], { opacity: 0, duration: D(0.45), overwrite: true });
        // the opening: fall towards the Milky Way while the first title plays
        look(new THREE.Vector3(0, 0, 0), 9, 4.2, "power2.inOut");
        gsap.to(SP.rig, { yaw: SP.rig.yaw + 0.35, duration: D(4.2), ease: "power2.inOut" });
        void sure();
      } },
    "intro",
  );
}

// ====================================================================== I. pick: four stars, one for each thing you might be sure of

const PICK: Record<C.Belief, [number, number, number]> = { hands: [-3.8, 0.4, 0.2], awake: [-1.8, 2.1, -1.2], sun: [0.4, 1.2, -0.4], math: [1.0, -0.8, 0.9] };
const pickStars: Partial<Record<C.Belief, StarNode>> = {};
let hotOn = false;
function hotspots(on: boolean) {
  hotOn = on;
  hot.innerHTML = on ? (Object.keys(PICK) as C.Belief[]).map((b) => `<button class="spot" data-b="${b}" aria-label="${esc(C.beliefs[b])}"></button>`).join("") : "";
  hot.querySelectorAll<HTMLButtonElement>(".spot").forEach((el) => {
    el.addEventListener("click", () => { choose(el.dataset.b as C.Belief); });
    el.addEventListener("pointerenter", () => { const n = pickStars[el.dataset.b as C.Belief]; if (n) gsap.to(n.text, { fillOpacity: 1, duration: 0.2 }); });
  });
}
function placeHotspots() {
  if (!hotOn) return;
  hot.querySelectorAll<HTMLElement>(".spot").forEach((el) => {
    const n = pickStars[el.dataset.b as C.Belief]; if (!n) return;
    const p = SP.project(n.group.position);
    el.style.transform = `translate3d(${p.x}px, ${p.y}px, 0)`;
    el.style.visibility = p.visible ? "visible" : "hidden";
  });
}

async function sure() {
  void ready(0); later(() => void music("stars", { fade: 5 }), 2600);
  await titleCard(0);
  void pickBelief();
}

async function pickBelief() {
  chapter(0); keep(0);
  SP.clear();
  (Object.keys(PICK) as C.Belief[]).forEach((b, i) => {
    const at = new THREE.Vector3(...PICK[b]);
    if (innerWidth / innerHeight < 0.8) { at.x = at.x * 0.45 - 0.6; at.y *= 1.4; }   // stack them on a tall screen
    const n = SP.addNode(C.beliefs[b], at, { root: true, temp: [5600, 9800, 4300, 7400][i] });
    pickStars[b] = n;
    SP.ignite(n, 0.4 + i * 0.35);
  });
  look(new THREE.Vector3(0, 1.2, 0), 13, 2.6);
  hotspots(true);
  await show(
    `${label(C.pick.note)}<h2>${esc(C.pick.head)}</h2>
     ${choices((Object.keys(C.beliefs) as C.Belief[]).map((b) => ({ text: C.beliefs[b], act: "b:" + b })))}`,
    { b: (el) => choose(el.dataset.act!.split(":")[1] as C.Belief) },
  );
}

async function choose(b: C.Belief) {
  if (st.belief) return;
  st.belief = b; st.chain = [C.beliefs[b]];
  hotspots(false);
  disable("button");
  (Object.keys(pickStars) as C.Belief[]).forEach((k) => { if (k !== b) SP.remove(pickStars[k]!); });
  const root = pickStars[b]!;
  SP.flare(root);
  sound.chord(0, 0.4); sound.star(0.5);
  // the chosen star becomes the first of a new constellation
  chainNodes = [root];
  look(root.pos.clone().add(new THREE.Vector3(0.6, 1.2, 0)), 11, 2.6);
  await wait(1.2);
  ask(0);
}

// ====================================================================== II. how do you know? each answer flies up and becomes a star

let chainNodes: StarNode[] = [];
let heading = new THREE.Vector3(0.55, 0.8, -0.2).normalize();
function nextSpot() {
  const last = chainNodes[chainNodes.length - 1].pos;
  // wander upward and sideways, never doubling back onto the last star
  // zigzag: alternate left and right so the constellation spreads out instead of climbing in a line
  const side = chainNodes.length % 2 ? 1 : -1;
  heading.set(side * (0.7 + Math.random() * 0.5), 0.45 + Math.random() * 0.4, (Math.random() - 0.5) * 0.8).normalize();
  return last.clone().addScaledVector(heading, 2.0 + Math.random() * 0.8);
}
function frameChain() {
  if (!chainNodes.length) { look(new THREE.Vector3(0, 1, 0), 13, 2.4); return; }
  const box = new THREE.Box3(); chainNodes.forEach((n) => box.expandByPoint(n.pos));
  const c = box.getCenter(new THREE.Vector3()); const r = box.getSize(new THREE.Vector3()).length();
  look(c, Math.max(10, r * 1.9 + 5) * (innerWidth / innerHeight < 0.8 ? 1.15 : 1), 2.4);
}

/** On a phone the words take up more of the screen on some pages than on others. The constellation keeps to the part that is left. */
function keepClear(_t: number, dt: number) {
  const rig = SP.rig, tall = innerWidth / innerHeight < 0.8, on = tall && chainNodes.length > 0 && SP.con.visible && !document.body.classList.contains("cinema"), e = Math.min(1, dt * 2.6);
  rig.floor = tall && SP.con.visible && story.childElementCount && !document.body.classList.contains("cinema") ? story.getBoundingClientRect().top + 14 : 1e9;
  if (!on) { rig.raise += (0 - rig.raise) * e; rig.back += (1 - rig.back) * e; return; }
  const top = 74, bottom = Math.min(innerHeight * 0.56, story.childElementCount ? story.getBoundingClientRect().top - 4 : innerHeight), ys = chainNodes.map((n) => SP.project(n.pos).y), lo = Math.min(...ys), hi = Math.max(...ys), room = Math.max(80, bottom - top - 34);
  rig.back = Math.min(2.2, Math.max(1, rig.back * (1 + ((hi - lo) / room > 1 ? Math.min(1, (hi - lo) / room - 1) : Math.max(-0.25, (hi - lo) / room - 0.97)) * e)));
  rig.raise = Math.min(0.2, Math.max(-0.12, rig.raise + (((lo + hi) / 2 - (top + bottom - 20) / 2) / innerHeight) * e));
}

/** The clicked answer floats up off the page while its star flies up into the sky. */
function launch(el: HTMLElement, text: string) {
  const t = el.querySelector(".t") as HTMLElement | null;
  if (t) gsap.to(t, { y: -90, opacity: 0, scale: 0.9, duration: D(0.9), ease: "power2.in" });
  const n = SP.addNode(text, nextSpot());
  const prev = chainNodes[chainNodes.length - 1];
  chainNodes.push(n);
  frameChain();
  sound.whoosh("light", 0.4);
  { const n = chainNodes.length; gsap.delayedCall(D(2.15), () => { sound.pluck(n, 0.6); sound.star(0.55); }); }
  return SP.rise(n, prev, D(2.4));
}

async function ask(step: number) {
  chapter(1);
  if (step === 0) { keep(1); void ready(1); fetchAhead(CAVE_FILES); await titleCard(1); }
  const first = C.firstSteps[st.belief!];
  const isFirst = step < first.length;
  const q = isFirst ? first[step].q : C.laterSteps[step - first.length].q;
  const answers = isFirst ? first[step].a.map((t) => ({ text: t, go: "next" as const })) : C.laterSteps[step - first.length].a;
  await show(
    `${label(`Question ${step + 1}`)}${step === 0 ? para(C.chain.intro, "dim") : ""}<h2>${esc(q)}</h2>
     ${choices(answers.map((a, i) => ({ text: a.text, act: "a:" + i })))}
     ${answers.length > 1 ? `<button class="quiet" data-act="obvious">${esc(C.obvious)}</button>` : ""}`,
    {
      a: async (el) => {
        const a = answers[+el.dataset.act!.split(":")[1]];
        disable("button");
        st.chain.push(a.text);
        await launch(el, a.text).then();
        if (a.go === "next") ask(step + 1); else end(a.go);
      },
      obvious: async (el) => {
        disable("button");
        st.chain.push(C.obvious);
        await launch(el, C.obvious).then();
        end("stop");
      },
    },
  );
}

async function end(e: C.Ending) {
  st.ending = e;
  await actEnding(e);
  trilemmaPage();
}

// stars and lines added just to act out an ending; cleared before moving on
const extras: { nodes: StarNode[]; links: THREE.Object3D[] } = { nodes: [], links: [] };
function clearExtras() {
  extras.nodes.splice(0).forEach((n) => SP.remove(n));
  extras.links.splice(0).forEach((l) => SP.con.remove(l));
}

/** Play an ending out on the constellation. Also used to preview the endings you didn't reach. */
async function actEnding(e: C.Ending) {
  const last = chainNodes[chainNodes.length - 1], root = chainNodes[0];
  if (e === "regress") {
    // the questions never stop: a line of new stars runs off into deep space
    const prevPos = chainNodes.length > 1 ? chainNodes[chainNodes.length - 2].pos : last.pos.clone().add(new THREE.Vector3(-1, -1, 0));
    const dir = last.pos.clone().sub(prevPos).normalize();
    let prev = last;
    sound.whoosh("up", 0.6);
    for (let i = 1; i <= 14; i++) {
      const n = SP.addNode(i < 5 ? "and how do you know that?" : "", last.pos.clone().addScaledVector(dir, i * 2.4 + i * i * 0.18), { temp: 9000 - i * 300 });
      n.text.fontSize = 0.26;
      SP.ignite(n, i * 0.2);
      extras.nodes.push(n); extras.links.push(SP.link(prev.pos, n.pos, 0.6));
      prev = n;
      if (i < 9) sound.pluck(chainNodes.length + i, 0.3);
      await wait(0.15);
    }
    look(last.pos.clone().addScaledVector(dir, 12), 12, 4.5);
    await wait(4);
    frameChain();
  } else if (e === "circle") {
    // the last reason leans back on the first: the constellation closes into a loop
    extras.links.push(SP.link(last.pos, root.pos, 1.6));
    sound.chord(0, 0.5); sound.star(0.6);
    gsap.to(SP.rig, { yaw: SP.rig.yaw + Math.PI * 0.9, duration: D(9), ease: "power1.inOut" });
    await wait(3);
  } else {
    // you stop: the last star swells into a bedrock star everything else hangs from
    gsap.to((last.glow.material as THREE.ShaderMaterial).uniforms.uSize, { value: 3, duration: D(1.6), ease: "power3.out" });
    SP.flare(last); sound.play("sub", { vol: 0.8 }); sound.chord(0, 0.35);
    await wait(2.4);
  }
}

function trilemmaSvg(e: C.Ending) {
  const on = (k: C.Ending) => (k === e ? "mine" : "");
  return `<svg class="tri" viewBox="0 0 520 230" role="img" aria-label="Three ways a chain of reasons can end. Yours: ${esc(C.endings[e].name)}.">
    <circle cx="24" cy="115" r="5" class="dot"/>
    <path class="p ${on("stop")}" d="M30 115 C 120 115, 150 40, 250 40 L 330 40"/>
    <circle class="p ${on("stop")}" cx="344" cy="40" r="10"/>
    <path class="p ${on("circle")}" d="M30 115 L 260 115 A 34 34 0 1 1 260 114.9"/>
    <path class="p dash ${on("regress")}" d="M30 115 C 120 115, 150 190, 250 190 L 500 190"/>
    <text x="366" y="45" class="${on("stop")}">${esc(C.endings.stop.name)}</text>
    <text x="340" y="120" class="${on("circle")}">${esc(C.endings.circle.name)}</text>
    <text x="268" y="214" class="${on("regress")}">${esc(C.endings.regress.name)}</text>
  </svg>`;
}

async function trilemmaPage() {
  const E = C.endings[st.ending!];
  const others = (["stop", "circle", "regress"] as C.Ending[]).filter((k) => k !== st.ending);
  await show(
    `${label(E.camp)}<h2>${esc(C.trilemma.head)}</h2>${trilemmaSvg(st.ending!)}
     ${para(E.you)}${para(C.trilemma.body, "dim")}
     <h3>The problem</h3>${para(E.problem)}
     <h3>${esc(C.tryEndings.head)}</h3>${para(C.tryEndings.note, "dim")}
     ${choices(others.map((k) => ({ text: C.endings[k].name, act: "o:" + k })))}
     <div id="otherOut"></div>
     ${cta("Next: the cave", "next")}`,
    {
      o: async (el) => {
        const k = el.dataset.act!.split(":")[1] as C.Ending;
        (el as HTMLButtonElement).disabled = true;
        $("#otherOut").insertAdjacentHTML("beforeend", `<div class="other"><p class="label">${esc(C.endings[k].camp)}</p>${para(C.endings[k].problem)}</div>`);
        await actEnding(k);
      },
      next: () => caveIntro(),
    }, "wide",
  );
  story.querySelectorAll<SVGGeometryElement>("svg.tri .p").forEach((p, i) => {
    const len = p.getTotalLength?.() ?? 400;
    gsap.fromTo(p, { strokeDasharray: len, strokeDashoffset: len }, { strokeDashoffset: 0, duration: D(1.6), delay: 0.4 + i * 0.15, ease: "power2.inOut",
      onComplete: () => { if (p.classList.contains("dash")) (p as SVGElement).style.strokeDasharray = "4 7"; } });
  });
}

// ====================================================================== III. the cave: name the shadows, then turn around

const cap = $("#caption");
/** One line of the film, low in the frame, for a moment. */
const say = (s: string, hold = 2.6) => gsap.timeline().call(() => { cap.textContent = s; })
  .fromTo(cap, { opacity: 0, y: 10, filter: "blur(8px)" }, { opacity: 1, y: 0, filter: "blur(0px)", duration: D(1.0), ease: "power2.out" })
  .to(cap, { opacity: 0, filter: "blur(6px)", duration: D(0.9) }, `+=${hold}`);
/** Run a stretch of film on the music's own clock. `frame` gets the time in seconds; each cue fires once. */
function film(clock: () => number, end: number, frame: (t: number) => void, cues: [number, () => void][] = []) {
  const q = cues.slice().sort((a, b) => a[0] - b[0]);
  if (reduce.matches) { q.forEach((c) => c[1]()); frame(end); return still(Promise.resolve()); }
  return new Promise<void>((res) => {
    const tick = () => { const t = clock(); if (TESTING) Object.assign(window, { __film: t }); while (q.length && t >= q[0][0]) q.shift()![1](); frame(t); if (t >= end) { gsap.ticker.remove(tick); res(); } };
    gsap.ticker.add(tick);
  });
}
const cinemaIn = (d = 1.0) => { document.body.classList.add("cinema"); return gsap.to([story, ".top", "#scrim"], { opacity: 0, duration: D(d), overwrite: true }); };
const cinemaOut = (d = 1.2) => { document.body.classList.remove("cinema"); return gsap.to([story, ".top", "#scrim"], { opacity: 1, duration: D(d), overwrite: true }); };

async function caveIntro() {
  void cinemaIn(0.8); sound.whoosh("down", 0.5);
  await black(1.1);
  clearExtras(); chapter(2, "ember"); keep(2); needWorld();
  // built behind the black, so nothing on screen ever waits for it
  const built = arrive(W.cave(), (c) => { CAVE = c; W.warm(c); }), sounds = ready(2);
  void music("cave", { fade: 5 });
  await Promise.all([titleCard(2), built, sounds]);
  Object.assign(CAVE!.st, { mode: "seat", turn: 28, spin: 0, offset: 1, shade: 1, fire: 1 });
  place("cave"); sound.amb("campfire", 0.4, 4); sound.amb("cave", 0.55, 4);
  gsap.set("#scrim", { opacity: 1 }); void lift(3.2);
  const K = C.cave;
  // until you take hold of it, whatever is back there sways on its stick
  const sway = gsap.to(CAVE!.st, { turn: 47, duration: D(5.5), ease: "sine.inOut", yoyo: true, repeat: -1 });
  await show(`${label(K.label)}<h2>${esc(K.head)}</h2>${para(K.body)}${para(K.you, "dim")}${cta(K.start, "go")}`, { go: () => { sway.kill(); caveWatch(); } });
}

async function caveWatch() {
  const K = C.cave, cv = CAVE!, order: Shape[] = ["bird", "person", "tree"], found: Shape[] = [];
  await show(
    `${label(K.drag)}<h2>${esc(K.ask)}</h2>${para(K.hint, "dim")}
     <input type="range" id="turn" class="dial" min="0" max="360" step="any" value="${cv.st.turn}" aria-label="${esc(K.drag)}" />
     <ul class="finds" aria-live="polite">${order.map((k, i) => `<li data-s="${k}"><span class="n">${i + 1}</span><span class="t">&nbsp;</span></li>`).join("")}</ul>`,
  );
  const dial = $<HTMLInputElement>("#turn"), word = $("#wallword"); document.body.classList.add("grab");
  let held = false, push = 0, lastX = 0, creak = cv.st.turn, busy = false;
  const down = (e: PointerEvent) => { held = true; lastX = e.clientX; worldCanvas.setPointerCapture?.(e.pointerId); };
  const move = (e: PointerEvent) => { if (!held) return; const d = (e.clientX - lastX) * (innerWidth < 760 ? 0.55 : 0.32); lastX = e.clientX; cv.st.turn += d; push = d * 40; };
  const up = () => { held = false; };
  const key = (e: KeyboardEvent) => { if (e.key === "ArrowLeft" || e.key === "ArrowRight") { if (document.activeElement !== dial) { cv.st.turn += e.key === "ArrowLeft" ? -4 : 4; } } };
  worldCanvas.addEventListener("pointerdown", down); addEventListener("pointermove", move); addEventListener("pointerup", up); addEventListener("pointercancel", up); addEventListener("keydown", key);
  let sliding = false; dial.addEventListener("input", () => { sliding = true; cv.st.turn = +dial.value; }); dial.addEventListener("change", () => { sliding = false; });
  const tick = (_t: number, ms: number) => {
    const dt = Math.min(0.05, ms / 1000), st = cv.st;
    if (!held && !sliding) { st.turn += push * dt; push *= Math.exp(-dt * 3.2); }
    const r = cv.reads();
    if (Math.abs(r.off) < 7 && Math.abs(push) < 26 && !sliding) st.turn -= r.off * Math.min(1, dt * (held ? 2.2 : 5));       // it settles when it nearly reads
    if (Math.abs(st.turn - creak) > 38) { creak = st.turn; sound.play(`creak_${1 + Math.floor(Math.random() * 3)}`, { vol: 0.16, vary: 0.12 }); }
    if (!sliding) dial.value = String(((st.turn % 360) + 360) % 360);
    if (!busy && Math.abs(r.off) < 3.2 && !found.includes(r.id)) {
      busy = true; found.push(r.id); const i = found.length - 1, li = story.querySelectorAll<HTMLElement>(".finds li")[i];
      if (li) { li.classList.add("on"); li.querySelector(".t")!.textContent = K.found[r.id]; }
      sound.chord(i, 0.55); sound.play("sub", { vol: 0.35 });
      word.textContent = K.found[r.id]; gsap.fromTo(word, { opacity: 0, y: 14, filter: "blur(10px)" }, { opacity: 1, y: 0, filter: "blur(0px)", duration: D(0.9), ease: "power2.out" }); gsap.to(word, { opacity: 0, filter: "blur(8px)", duration: D(0.9), delay: D(2.2) });
      gsap.delayedCall(D(0.9), () => { busy = false; });
      if (found.length === 3) { stop(); gsap.delayedCall(D(1.9), () => append(`${para(K.all)}${cta(K.turn, "turn")}`, { turn: () => void caveFilm() })); }
    }
  };
  const stop = () => { undo.delete(stop); gsap.ticker.remove(tick); document.body.classList.remove("grab"); worldCanvas.removeEventListener("pointerdown", down); removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("pointercancel", up); removeEventListener("keydown", key); dial.disabled = true; };
  gsap.ticker.add(tick); undo.add(stop);
}

/**
 * Turning around, and the climb. The whole move is timed to the music: the camera swings round to the thing and the
 * fire, goes up the passage, and comes out into the light on the first crash. On the last one the music stops, and the
 * world outside turns out to be hanging on a bigger wall.
 */
async function caveFilm() {
  const K = C.cave, cv = CAVE!;
  void cinemaIn(1.0); await still(sound.need(["climb", "wind", "sub"])); await wait(0.6);
  const p = sound.piece("climb", { rise: 2.5, under: 5 }); cv.st.mode = "film"; cv.st.t = 0;
  sound.amb("cave", 0.2, 5);
  await film(p.time, 63.5, (t) => { cv.st.t = t; cv.st.mode = t >= cv.TURNED ? "picture" : "film"; }, [
    [1.4, () => sound.whoosh("up", 0.35)], [5.5, () => sound.amb("campfire", 0.8, 5)], [6.8, () => say(K.film[0], 3.0)], [14.0, () => sound.amb("campfire", 0, 5)],
    [17.2, () => say(K.film[1], 2.4)], [19, () => sound.amb("wind", 0.55, 6)], [23.2, () => sound.whoosh("up", 0.6)], [31.0, () => say(K.film[2], 3.6)], [44.6, () => say(K.film[3], 2.2)],
    [cv.TURNED - 0.03, () => { p.cut(1); sound.play("sub", { vol: 0.95 }); sound.amb("wind", 0, 2.5); sound.amb("campfire", 0.5, 4); sound.amb("cave", 0.6, 4); }],
    [cv.TURNED + 5, () => void music("cave", { fade: 7 })],
  ]);
  cv.st.offset = 1; document.body.dataset.scrim = "deep";
  await show(
    `${label(K.cite)}<h2>${esc(K.twist)}</h2>${quote(K.quote, K.cite)}${para(K.after)}${para(K.story)}
     <h3>${esc(K.ask2)}</h3>${choices([{ text: K.yes, act: "v:1" }, { text: K.no, act: "v:0" }])}`,
    { v: (el) => { st.believed = el.dataset.act === "v:1"; disable(".choices button"); append(`${para(st.believed ? K.afterYes : K.afterNo)}${cta(K.next, "next")}`, { next: () => dreamIntro() }); } },
  );
  void cinemaOut();
}

// ====================================================================== IV. the dream: reality checks, then two live rooms side by side

const divider = $("#divider");
let dragging = false;
function setSplit(x: number) {
  S.fx.split.split = x;
  divider.style.transform = `translateX(${x * innerWidth}px)`;
}
addEventListener("pointerdown", (e) => { if (haveS && e.target === canvas && S.fx.split.split >= 0 && document.body.classList.contains("splitting")) { dragging = true; setSplit(e.clientX / innerWidth); } });
divider.addEventListener("pointerdown", (e) => { dragging = true; divider.setPointerCapture(e.pointerId); });
window.addEventListener("pointermove", (e) => { if (dragging) setSplit(Math.min(0.97, Math.max(0.03, e.clientX / innerWidth))); });
window.addEventListener("pointerup", () => (dragging = false));
divider.addEventListener("keydown", (e) => {
  if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); setSplit(Math.min(0.97, Math.max(0.03, S.fx.split.split + (e.key === "ArrowLeft" ? -0.03 : 0.03)))); }
});

async function dreamIntro() {
  void cinemaIn(0.8); sound.whoosh("down", 0.45); sound.quiet(4.5);
  await black(1.1);
  chapter(3, "dream"); keep(3); void ready(3); void music("study", { fade: 5 }); void SP.leaving.film.ready;      // a big file, wanted two chapters from now
  dropPlaces(); dropWorld();
  await Promise.all([titleCard(3), still(needRoom())]);
  restoreRoom(); S.lab(false); place("room"); sound.play("door", { vol: 0.35 }); sound.amb("fire", 0.55, 3); sound.amb("clock", 0.10, 4);
  S.rig.pos.set(...SHOTS.moon.pos); S.rig.target.set(...SHOTS.moon.target); S.rig.fov = SHOTS.moon.fov!;
  gsap.set("#scrim", { opacity: 1 }); void lift(2.4); shot(SHOTS.dream, 7, "power2.inOut");
  await show(
    `${label("Meditation I")}<h2>${esc(C.dream.head)}</h2>${quote(C.dream.quote, C.dream.cite)}${para(C.dreamExtra.setup)}${cta(C.checks.head, "go")}`,
    { go: () => checks(false) },
  );
}

/** Press-and-hold: fills a ring on the button, then calls done. */
function holdButton(el: HTMLElement, ms: number, done: () => void, onP?: (p: number) => void) {
  let t: gsap.core.Tween | null = null;
  const o = { p: 0 };
  const start = (e: Event) => {
    e.preventDefault();
    if ((el as HTMLButtonElement).disabled) return;
    el.classList.add("holding");
    gsap.killTweensOf(o); o.p = 0;
    t = gsap.fromTo(el, { "--p": 0 }, { "--p": 1, duration: D(ms / 1000), ease: "none", onUpdate() { o.p = this.progress(); onP?.(o.p); }, onComplete: () => { el.classList.remove("holding"); done(); } });
  };
  const stop = () => {
    if (t && t.progress() < 1) { t.kill(); gsap.to(el, { "--p": 0, duration: 0.25 }); gsap.to(o, { p: 0, duration: 0.4, onUpdate: () => onP?.(o.p) }); }
    el.classList.remove("holding");
  };
  el.addEventListener("pointerdown", start);
  el.addEventListener("keydown", (e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) start(e); });
  ["pointerup", "pointerleave", "pointercancel"].forEach((n) => el.addEventListener(n, stop));
  el.addEventListener("keyup", stop);
}

async function checks(dreaming: boolean) {
  const done = new Set<string>();
  if (dreaming) {
    S.fx.split.dreamFull = true;
    gsap.to(S.fx.amounts.dream, { value: 0.75, duration: D(2.5), ease: "sine.inOut" });
    sound.dream(0.8); sound.play("cloth", { vol: 0.4 }); sound.whoosh("down", 0.4); void music("dream", { fade: 5.5 });
  }
  shot(SHOTS.dream, 2.4);
  const K = C.checks;
  await show(
    `${label(dreaming ? "Inside the dream" : "Reality checks")}<h2>${esc(dreaming ? K.nowDream : K.head)}</h2>${dreaming ? "" : para(K.intro)}
     <div class="checks">
       <button class="check" data-act="k:clock"><span class="n">1</span>${esc(K.clock.button)}</button>
       <button class="check" data-act="k:page"><span class="n">2</span>${esc(K.page.button)}</button>
       <button class="check hold" id="pinch"><span class="n">3</span>${esc(K.pinch.button)}</button>
     </div>
     <div class="readout" id="readout" aria-live="polite"></div>`,
    {
      k: async (el) => {
        const which = el.dataset.act!.split(":")[1] as "clock" | "page";
        el.classList.add("done"); (el as HTMLButtonElement).disabled = true;
        const out = $("#readout");
        if (which === "clock") {
          shot(SHOTS.clock, 1.8);
          if (!dreaming) [1, 2, 3, 4].forEach((k) => gsap.delayedCall(k, () => sound.play(k % 2 ? "tick" : "tock", { vol: 0.55, vary: 0 })));
          else [0.6, 0.9, 1.1, 1.24, 1.34, 1.42, 1.5].forEach((k, i) => gsap.delayedCall(k, () => sound.play(i % 2 ? "tick" : "tock", { vol: 0.4, rate: 0.7 + i * 0.05, vary: 0 })));
          await wait(1.9);
          out.innerHTML = para(dreaming ? K.clock.dream : K.clock.awake);
        } else {
          shot(SHOTS.paper, 1.8);
          await wait(1.4);
          const a = S.room.readPage(); sound.play("page_1", { vol: 0.5 });
          await wait(1.2);
          const b = S.room.readPage(); sound.play("page_2", { vol: 0.5 });
          out.innerHTML = `<div class="page"><p>${esc(a)}</p><p>${esc(b)}</p></div>` + para(dreaming ? K.page.dream : K.page.awake);
        }
        mark(which);
      },
    },
  );
  const pinch = $("#pinch");
  holdButton(pinch, 1100, () => {
    pinch.classList.add("done"); (pinch as HTMLButtonElement).disabled = true;
    const out = $("#readout");
    if (dreaming) {
      gsap.fromTo(S.fx.amounts.dream, { value: 1.3 }, { value: 0.75, duration: D(2), ease: "power2.out" });
      sound.whoosh("down", 0.35);
    } else {
      gsap.fromTo(pain, { opacity: 0.85 }, { opacity: 0, duration: D(1.2), ease: "power2.out" });
      sound.play("sub", { vol: 0.5 });
    }
    out.innerHTML = para(dreaming ? K.pinch.dream : K.pinch.awake);
    mark("pinch");
  });
  function mark(k: string) {
    done.add(k);
    if (done.size < 3) return;
    later(() => {
      if (!dreaming) append(`${para(K.awakeDone)}${cta(K.enterDream, "sleep")}`, { sleep: () => checks(true) });
      else append(`${para(K.dreamDone)}${cta(K.next, "split")}`, {
        split: () => {
          // wake for the harder test: two rooms side by side, and no checks allowed
          gsap.to(S.fx.amounts.dream, { value: 0, duration: D(1.6) }); sound.dream(0); void music("study", { fade: 5 });
          S.fx.split.dreamFull = false;
          dreamTest();
        },
      });
    }, 900);
  }
}

async function dreamTest() {
  shot(SHOTS.dream, 2.4);
  S.fx.split.dreamLeft = st.dreamLeft;
  document.body.classList.add("splitting");
  setSplit(0.6);
  gsap.fromTo(divider, { opacity: 0 }, { opacity: 1, duration: D(0.6) });
  const o = { x: 0.6 };
  gsap.to(o, { x: 0.78, duration: D(1.1), yoyo: true, repeat: 1, ease: "sine.inOut", delay: 0.6, onUpdate: () => setSplit(o.x) });
  await show(
    `${label("Drag the line")}<h2>${esc(C.dream.ask)}</h2>${para(C.dreamExtra.drag, "dim")}
     ${choices([{ text: C.dream.left, act: "g:left" }, { text: C.dream.right, act: "g:right" }])}`,
    {
      g: async (el) => {
        const saidLeft = el.dataset.act === "g:left";
        st.dreamRight = saidLeft === st.dreamLeft;
        disable("button");
        document.body.classList.remove("splitting");
        const p = { x: S.fx.split.split };
        gsap.to(p, { x: st.dreamLeft ? 1 : 0, duration: D(1.4), ease: "power3.inOut", onUpdate: () => setSplit(p.x), onComplete: () => {
          S.fx.split.split = -1; S.fx.split.dreamFull = true; gsap.to(divider, { opacity: 0, duration: 0.3 });
        } });
        gsap.to(S.fx.amounts.dream, { value: 1, duration: D(2.5), ease: "sine.inOut" });
        sound.dream(1); sound.play("cloth", { vol: 0.4 }); void music("dream", { fade: 5 });
        await wait(1.5);
        dreamReveal();
      },
    },
  );
}

async function dreamReveal() {
  await show(
    `${label(st.dreamRight ? "Caught it" : "Fooled")}<h2>${esc(st.dreamRight ? C.dreamExtra.right : C.dreamExtra.wrong)}</h2>
     ${para(C.dream.tells)}${para(st.dreamRight ? C.dream.point : C.dream.missed)}${quote(C.dream.quote2, C.dream.cite2)}
     <h3>${esc(C.dream.ask2)}</h3>${choices([{ text: C.dream.yes, act: "s:yes" }, { text: C.dream.no, act: "s:no" }])}`,
    {
      s: (el) => {
        st.sureAwake = el.dataset.act === "s:yes";
        disable(".choices button");
        gsap.to(S.fx.amounts.dream, { value: 0, duration: D(2.4), ease: "power2.inOut", onComplete: () => { S.fx.split.dreamFull = false; } });
        sound.dream(0); sound.whoosh("light", 0.4); void music("study", { fade: 5 });
        append(`${para(st.sureAwake ? C.dreamExtra.sureYes : C.dreamExtra.sureNo)}${cta("Next: the demon", "next")}`, { next: demonIntro });
      },
    },
  );
}

// ====================================================================== V. the demon: it changes your answer, then the room

const BURN_ORDER = ["chair", "table", "apple", "rug", "painting", "clock", "bust", "goblets", "cabinet", "fire"];

async function demonIntro() {
  chapter(4, "ember"); keep(4); void ready(4); void music(null, { fade: 5.5 }); sound.ahead(["think", "finale"], ["after"]); void thinkFilm().catch((e) => { FILM = null; console.warn("film", e); });
  await Promise.all([titleCard(4), still(needRoom())]);
  if (canvas.style.visibility !== "visible") { restoreRoom(); S.lab(false); S.rig.pos.set(...SHOTS.dream.pos); S.rig.target.set(...SHOTS.dream.target); S.rig.fov = SHOTS.dream.fov!; place("room"); sound.amb("fire", 0.55, 3); void lift(2.4); }     // somebody came straight here
  shot(SHOTS.demon, 6, "power2.inOut"); sound.amb("clock", 0, 4);
  void music("demon", { at: 0, fade: 4 });
  await show(
    `${label("Meditation I")}<h2>${esc(C.demon.head)}</h2>${para(C.demon.body)}${quote(C.demon.quote, C.demon.cite)}
     <h3>${esc(C.math.ask)}</h3>
     <form class="sum" id="sum"><span>2 + 3 =</span><input id="sumIn" inputmode="numeric" autocomplete="off" maxlength="3" aria-label="Your answer" /><button class="cta" type="submit"><span>${esc(C.math.submit)}</span></button></form>`,
  );
  const form = $<HTMLFormElement>("#sum"), input = $<HTMLInputElement>("#sumIn");
  input.focus({ preventScroll: true });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const typed = input.value.trim() || "5";
    if (st.mathTyped) return;
    st.mathTyped = typed;
    const n = parseInt(typed, 10);
    const shown = String(Number.isFinite(n) ? (n === 5 ? 6 : n + 1) : 6);
    input.readOnly = true; form.querySelector("button")!.disabled = true;
    // the demon gets to it
    let i = 0; sound.play("whoosh_down", { vol: 0.55, rate: 1.7 }); gsap.delayedCall(0.55, () => sound.play("sub", { vol: 0.8 }));
    const my = turn, flick = setInterval(() => { if (my !== turn) { clearInterval(flick); return; } input.value = String(Math.floor(Math.random() * 10)); if (++i > 7) { clearInterval(flick); input.value = shown; input.classList.add("wrong"); } }, 70);
    S.fx.amounts.glitch.value = 1; gsap.to(S.fx.amounts.glitch, { value: 0, duration: D(0.9), ease: "steps(5)" });
    later(() => {
      const steps = C.demon.steps.map((s, i) => `<li><button class="doubt" data-act="d:${i}" ${i ? "disabled" : ""}><span class="n">${i + 1}</span><span class="t">${esc(s.button)}</span></button><span class="gone">${esc(s.line)}</span></li>`).join("");
      append(`${para(C.math.after(typed, shown))}${para(C.math.note, "dim")}${para(C.demon.ask)}<ol class="doubts">${steps}</ol>`, {
        d: async (el) => {
          const k = +el.dataset.act!.split(":")[1];
          (el as HTMLButtonElement).disabled = true;
          el.parentElement!.classList.add("done"); requestAnimationFrame(toEnd);
          await doubt(k);
          const next = story.querySelector<HTMLButtonElement>(`[data-act="d:${k + 1}"]`);
          if (next) { next.disabled = false; next.focus({ preventScroll: true }); toEnd(); return; }
          cogito();
        },
      });
    }, 700);
  });
}

async function doubt(i: number) {
  const R = S.room;
  if (i === 0) {
    void music("demon", { at: 150.5, fade: 4.5 }); tweenFire(0, 3); sound.whoosh("down", 0.45);
    gsap.to((R.outside.beam.material as THREE.ShaderMaterial).uniforms.uAmount, { value: 1.6, duration: D(3) });
    await wait(1.8);
  } else if (i === 1) {
    BURN_ORDER.forEach((k, j) => { const u = R.dissolves[k]; if (u) gsap.to(u, { value: 1, duration: D(1.8), delay: D(j * 0.28), ease: "power1.in" }); });
    void music("demon", { at: 187.5, fade: 4 }); sound.whoosh("up", 0.45);
    await wait(3.4);
  } else if (i === 2) {
    // the music stops for a breath, and comes back in on the cut
    await still(music("demon", { at: 222.05, fade: 2.5, under: 3 })); await wait(1.0);
    document.body.dataset.theme = "ink"; sound.play("sub", { vol: 0.7 });
    gsap.to(lamps.uPlain, { value: 1, duration: D(1.2) });
    R.outside.dust.visible = R.outside.beam.visible = false;
    gsap.to(S.fx.amounts.ink, { value: 1, duration: D(0.5), ease: "power3.out" });
    await wait(1.8);
  } else {
    // the last doubt, on nineteen seconds of music that climbs and then stops dead: the room comes apart into dust,
    // the dust is drawn into one point of light, and the light is all that is left
    const cl = S.cloud; void cinemaIn(1.2); await still(sound.need(["fall"]));
    const p = sound.piece("fall", { rise: 1.6, under: 4 }); sound.quiet(5);
    cl.points.visible = true; cl.u.uShow.value = 1;
    gsap.to(S.fx.amounts.ink, { value: 0, duration: D(1.2) });
    R.arch.visible = R.outside.group.visible = false; R.state.moonOn = false; lamps.uPlain.value = 0;
    shot(SHOTS.void, 19, "sine.inOut");
    const ease = (a: number, b: number, t: number, k = 2) => { const x = Math.min(1, Math.max(0, (t - a) / (b - a))); return Math.pow(x, k); }, light = (S.cogito.material as THREE.ShaderMaterial).uniforms.uAmount;
    await film(p.time, 19.05, (t) => { cl.u.uScatter.value = 1 - Math.pow(1 - ease(0, 9, t, 1), 2.2); cl.u.uCollapse.value = ease(5.5, 18.4, t, 2.6); light.value = ease(10, 18.8, t, 2) * 1.25; }, [[15.6, () => sound.whoosh("up", 0.8)]]);
    veil.style.opacity = "1"; p.cut(1); light.value = 0; cl.points.visible = false;
    await wait(2.6);
  }
}

/**
 * "I think." One long shot, played on the music's own clock. It opens on the edge of the sun, on real footage of an
 * eruption. When the drums come in the camera lets go: the sun becomes a star, other suns go by, a nebula opens, and
 * the galaxy turns below. It all holds still for a moment. Then the camera goes back in, down into the black hole in
 * the middle, and on the last drum there is no picture and no sound. In the dark, embers draw together into a line.
 */
let FILM: Promise<Awaited<ReturnType<typeof makeThink>>> | null = null;
const thinkFilm = () => (FILM ??= makeThink(SP));
let hallway: gsap.core.Tween | null = null;
async function cogito() {
  const C2 = C.cinema, L = SP.leaving, rig = SP.rig;
  void cinemaIn(0.4); keep(4, "think"); veil.style.opacity = "1";
  sound.keepOnly(["think", "finale", ...KIT[5].sounds], ["demon", "after", ...KIT[5].tracks]); sound.ahead(KIT[5].sounds, KIT[5].tracks); fetchAhead(DAWN_FILES);
  const [F] = await still(Promise.all([thinkFilm(), sound.need(["think", "finale"], ["after"]), Promise.race([L.film.ready, wait(8)])]));
  const W2 = await still(makeWords(SP.scene, SP.dots(1.75), [
    { text: C2.think.toUpperCase(), font: '400 300px "Jost"', wide: 0.50, down: -0.018, spacing: 0.16, n: 21000 },
    { text: C2.am, font: '400 200px "Jost"', wide: 0.27, down: 0.098, spacing: 0.05, n: 10000 },
  ]));
  place("space"); SP.con.visible = false; SP.sky.visible = true; Object.assign(rig, { drift: 0, offset: 0 });
  // draw one picture of each place while the screen is still black, so nothing has to be made ready in the middle of the shot
  for (const t of [24.6, 27.8, 31, 41, 46, 64, 69]) { F.frame(t); SP.draw(); await wait(0.03); }
  F.frame(0); L.film.video.currentTime = 0.05;
  const p = sound.piece("think", { rise: 0.02 }); gsap.to(veil, { opacity: 0, duration: D(1.8), overwrite: true }); L.film.play(0);
  await film(p.time, BEAT.stop, (t) => { F.frame(t); const lag = t - L.film.at(); if (t < 20 && Math.abs(lag) > 0.35 && L.film.video.readyState > 2) L.film.video.currentTime = t + 0.05; }, [
    [2.0, () => say(C2.lines[0], 3.0)], [8.2, () => say(C2.lines[1], 3.4)], [17.6, () => say(C2.lines[2], 2.2)], [46.4, () => say(C2.lines[3], 3.0)], [54.4, () => say(C2.lines[4], 3.0)],
    [61.2, () => sound.whoosh("up", 0.55)], [72.6, () => sound.whoosh("up", 0.7)],
  ]);
  // the last drum: no picture. The hall rings, and stops
  gsap.killTweensOf(cap); gsap.set(cap, { opacity: 0 }); F.done(); L.amt.value = 0; L.film.stop(); SP.skyDim.value = 0; SP.starsDim.value = 0; SP.glare.amt.value = 0;
  const w = W2.u, seen = $("#think"); seen.innerHTML = `<span>${esc(C2.think)}</span><small>${esc(C2.am)}</small>`;
  const ss = (a: number, b: number, t: number) => { const x = Math.min(1, Math.max(0, (t - a) / (b - a))); return x * x * (3 - 2 * x); }, sp = SP.bloom.intensity;
  await film(p.time, BEAT.two + 5.2, (t) => {
    w.uAmt.value = ss(75.6, 77.4, t); w.uForm.value.set(ss(75.9, BEAT.one + 0.10, t), ss(BEAT.two - 1.9, BEAT.two + 0.15, t));
    // each half of the line catches fire on its note, and then settles to a steady glow
    const hot = (at: number) => (t < at ? 0 : 0.62 + 2.2 * Math.exp(-(t - at) * 1.7)); w.uHeat.value.set(hot(BEAT.one), hot(BEAT.two)); w.uPush.value = 1 + 0.045 * ss(BEAT.one, BEAT.two + 6, t);
    SP.bloom.intensity = sp * (1 + 0.7 * Math.exp(-Math.max(0, t - BEAT.one) * 1.4) * (t > BEAT.one ? 1 : 0)); W2.update(t, innerWidth / innerHeight);
  }, [[BEAT.one - 0.02, () => { sound.play("finale", { vol: 0.95, vary: 0 }); sound.play("sub", { vol: 0.7 }); }]]);
  // the embers let go of the letters, and the only light left is a long way off
  void music("after", { at: 0, fade: 9 }); gsap.to(w.uGone, { value: 1, duration: D(3.2), ease: "power1.in", onUpdate: () => W2.update(p.time(), innerWidth / innerHeight), onComplete: () => W2.dispose() }); gsap.delayedCall(D(7), () => p.fade(12));
  const far = { a: 0 }, t0 = performance.now(); hallway?.kill(); hallway = gsap.to(far, { a: 1, duration: D(6), delay: D(1.6), ease: "sine.inOut" }); SP.onFrame(() => { if (hallway) F.rest((performance.now() - t0) / 1000, far.a); });
  gsap.to(rig, { offset: 1, duration: D(5), delay: D(1.4), ease: "sine.inOut" });
  await wait(4.4);
  await show(`${label("Meditation II")}<h2>${esc(C.demon.left)}</h2>${quote(C.demon.quote2, C.demon.cite2)}${para(C.demonExtra.cogito)}${para(C.demon.next, "dim")}${cta(C.demonExtra.onward, "next")}`,
    { next: tomorrowIntro }, "between");
  void cinemaOut(2.0);
}

// ====================================================================== VI. tomorrow: sunrise after sunrise, until one doesn't come

/** The stars as they are between two parts: the film put away, and the constellation where it was. */
function plainSky() {
  hallway?.kill(); hallway = null; void FILM?.then((F) => F.dispose()).catch(() => {}); FILM = null;
  for (const f of [SP.leaving, SP.sunrise]) { f.amt.value = 0; f.film.free(); } SP.free.on = false; SP.con.visible = true;
  SP.glare.amt.value = 0; SP.skyDim.value = 1; SP.starsDim.value = 1; Object.assign(SP.rig, { pitch: 0.12, drift: 1, offset: 1 });
}

const LAPLACE = ALL, nf = new Intl.NumberFormat("en-US");
let mornings = 0;
const level = () => (tall() ? 0.31 : 0.45);
/** One film turns into another. From then on the new one is the picture, and the old one can stop. */
function filmTo(n: ShotName, o: { from?: number; rate?: number; out?: number; in?: number; delay?: number; level?: number } = {}) {
  const R = REEL!, E = R.st, old = E.a; gsap.killTweensOf(E, "ga,gb"); E.b = n; E.gb = 0; E.levelB = o.level ?? null; R.play(n, o.from ?? 0, o.rate ?? 1);
  gsap.to(E, { ga: 0, duration: D(o.out ?? 2.4), ease: "sine.inOut" });
  return gsap.to(E, { gb: 1, duration: D(o.in ?? 2.4), delay: D(o.delay ?? 0), ease: "sine.inOut", onComplete: () => { E.a = n; E.b = null; E.ga = 1; E.gb = 0; E.level = E.levelB ?? E.level; E.levelB = null; if (old && old !== n) R.stop(old); } }).then();
}
/** Keep a film level with the music it was cut to. A little out and it is nudged; a lot out and it is moved. */
let nudged = 0;
function hold(n: ShotName, t: number) {
  const v = REEL!.video(n), late = t - v.currentTime, now = performance.now(); if (v.readyState < 3 || v.ended || v.seeking || now - nudged < 400) return;
  if (Math.abs(late) > 0.5) { nudged = now + 1200; v.currentTime = t + 0.05; return; }
  const rate = Math.abs(late) < 0.06 ? 1 : late > 0 ? 1.12 : 0.88; if (v.playbackRate !== rate) { nudged = now; v.playbackRate = rate; }
}

async function tomorrowIntro() {
  void cinemaIn(0.8); sound.whoosh("down", 0.45);
  await black(1.2);
  chapter(5, "dawn"); keep(5); const T = C.tomorrow; mornings = 0;
  // the stars go back to how they were, for later, and the film of the sun gives back what it was made of
  plainSky(); void ready(5); const R = needReel();
  await Promise.all([titleCard(5), still(R.mornings(["night", "one"]))]); R.ahead(["two", "three"]);
  Object.assign(R.st, { a: "night", b: null, ga: 1, gb: 0, back: 0, wall: 0, macro: 0, next: 0, out: 0, frame: 0, spill: 1, aim: 0, near: 0, side: 0, level: tall() ? 0.24 : 0.34, levelB: null }); R.video("night").loop = true; R.play("night");
  place("reel"); R.show("sky"); gsap.set("#scrim", { opacity: 1 }); void lift(3.5);
  await show(`${label(T.label)}<h2>${esc(T.head)}</h2>${para(T.body)}${cta(T.wait, "go")}`, { go: firstMorning });
}

/** Back again after the count: the days have gone by, and there is one more to wait for. */
async function tomorrowLate() {
  chapter(5, "dawn"); const T = C.tomorrow; mornings = LAPLACE; const R = needReel();
  await Promise.all([still(R.mornings(["one", "night"])), ready(5)]);
  Object.assign(R.st, { a: "one", b: "one", ga: 1, gb: 0, back: 1, wall: 1, macro: 1, next: 0, out: 0, spill: 0, aim: 0, level: level() }); R.play("one", 13.2, 0.25); later(() => R.stop("one"), 6000);
  place("reel"); R.show("sky"); document.body.dataset.scrim = "low"; void music("dawn", { at: 20, fade: 6 }); void lift(3.5);
  await show(`${tally()}<p class="aside" id="mile" data-t="${esc(T.laplace)}" aria-live="polite">${esc(T.laplace)}</p><div id="under">${cta(T.one, "one")}</div>`, { one: () => void noMorning() }, "days");
  void cinemaOut();
}

/**
 * The count of mornings. There is no panel here: the number stands under the horizon like the title of a film, the odds
 * Laplace would give you run beneath it, and later the whole picture is the thing you hold.
 */
const digits = (n: number) => nf.format(n).replace(/\d/g, "<i>$&</i>");                  // each figure in a box of the same width, so the number doesn't shiver as it counts
const tally = () => `<p class="count"><b id="many">${digits(mornings)}</b> <span id="manyw">${C.tomorrow.mornings(mornings)}</span></p><p class="odds">${esc(C.tomorrow.odds)} <b id="odds">${digits(mornings + 1)} to 1</b></p>`;
function count(n: number) { mornings = n; const a = document.getElementById("many"), b = document.getElementById("odds"), w = document.getElementById("manyw"); if (a) a.innerHTML = digits(n); if (w) w.textContent = C.tomorrow.mornings(n); if (b) b.innerHTML = `${digits(n + 1)} to 1`; }
/** The small print under the odds, and what there is to do under that. Both change in place, so the number never moves. */
function aside(text: string) { const el = document.getElementById("mile"); if (!el || el.dataset.t === text) return; el.dataset.t = text; gsap.to(el, { opacity: 0, duration: D(0.5), overwrite: true, onComplete: () => { el.textContent = text || "\u00a0"; if (text) gsap.to(el, { opacity: 1, duration: D(0.9) }); } }); }
function under(html: string, h: Handlers = {}) { const el = $("#under"); Object.assign(handlers, h); const old = el.firstElementChild; const put = () => { el.innerHTML = html; gsap.fromTo(el.children, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: D(0.9), ease: "power3.out" }); }; if (old) gsap.to(old, { opacity: 0, duration: D(0.35), onComplete: put }); else put(); }
/** The number changes as the sun comes up, not before. */
function onceMore(n: number) { count(n); gsap.fromTo("#many", { opacity: 0.2, filter: "blur(14px)" }, { opacity: 1, filter: "blur(0px)", duration: D(1.3), ease: "power2.out", clearProps: "filter" }); }

async function firstMorning() {
  const T = C.tomorrow, R = REEL!, E = R.st; disable("button");
  void cinemaIn(1.4);
  await still(music("dawn", { at: 96.6, fade: 3, under: 5 }));      // ten seconds before the strings open up, and in the film the sun takes just as long
  void filmTo("one", { out: 1.6, in: 2.4, level: tall() ? 0.31 : 0.60 }).then(() => gsap.to(E, { level: level(), duration: D(6.6), ease: "sine.inOut" })); gsap.to(E, { near: 1, duration: D(22), ease: "sine.inOut" });
  await wait(12.8); document.body.dataset.scrim = "low"; count(1);
  await show(`${tally()}<p class="aside" id="mile" data-t="${esc(T.rule)}" aria-live="polite">${esc(T.rule)}</p><div id="under">${cta(T.again, "more")}</div>`, { more: nextMorning }, "days");
  void cinemaOut();
}

async function nextMorning(el: HTMLElement) {
  const R = REEL!, E = R.st, b = el as HTMLButtonElement, n: ShotName = mornings === 1 ? "two" : "three", dawn = n === "two" ? 3.85 : 2.35; b.disabled = true;
  // night falls, and then the next one
  gsap.killTweensOf(E); await gsap.to(E, { ga: 0, duration: D(1.3), ease: "sine.in" }).then(); if (E.a) R.stop(E.a);
  await still(R.mornings([n])); Object.assign(E, { a: n, b: null, near: 0 }); R.play(n); gsap.to(E, { ga: 1, duration: D(1.0), ease: "sine.out" }); gsap.to(E, { near: 1, duration: D(24), ease: "sine.out" });
  await wait(dawn); onceMore(mornings + 1); sound.chord(mornings - 1, 0.45); await wait(1.5);
  if (mornings < 3) { b.disabled = false; return; }
  R.ahead(["cut"]); under(`<button class="daylight" id="run"><span class="way"></span><span class="t">${esc(C.tomorrow.hold)}</span></button>`); await wait(0.45); aside("");
  await still(R.mornings(["cut"])); letThemRun();
}

/**
 * Hold the picture and the days go by: one real sunrise after another, each one breaking on the beat, with the sun always
 * in the same place. Hold on for a moment and they no longer need you. The camera lets go, and the morning you were
 * looking at is one frame on a wall of them. It keeps on going back until every morning there has ever been is in the
 * picture, and all of them together are one more sunrise.
 */
const RUN = { LET_GO: 2.4, BACK: 8.14, RING: 24.24, END: 30.5 };
function letThemRun() {
  const R = REEL!, E = R.st, run = $<HTMLButtonElement>("#run"); let p: ReturnType<typeof sound.piece> | null = null, held = false, sure = false;
  const base = mornings; run.style.setProperty("--p", "0"); R.video("cut").loop = false;
  const on = (e: Event) => { e.preventDefault(); if (sure || held) return; held = true; run.classList.add("holding"); p = sound.piece("run", { rise: 0.5, under: 2.2 }); E.b = "cut"; R.play("cut"); gsap.killTweensOf(E); gsap.to(E, { ga: 0, duration: 0.30, ease: "sine.out" }); gsap.to(E, { gb: 1, duration: 0.25 }); };
  const off = () => { if (!held || sure) return; held = false; run.classList.remove("holding"); p?.fade(1.4); p = null; gsap.to(run, { "--p": 0, duration: 0.5 }); gsap.killTweensOf(E); gsap.to(E, { gb: 0, duration: 0.5, onComplete: () => R.stop("cut") }); gsap.to(E, { ga: 1, duration: 0.8, delay: 0.2 }); count(base); };
  const grab = (e: PointerEvent) => { if (!(e.target as HTMLElement).closest?.(".top, #more, #parts")) on(e); };           // anywhere on the picture will do
  addEventListener("pointerdown", grab); run.addEventListener("keydown", (e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) on(e); }); run.addEventListener("keyup", off); run.addEventListener("blur", off); ["pointerup", "pointercancel"].forEach((k) => addEventListener(k, off));
  const tick = () => {
    const t = held && p ? p.time() : 0; if (!held) return; hold("cut", t);
    run.style.setProperty("--p", String(Math.max(0, Math.min(1, t / RUN.LET_GO)))); count(Math.floor(sofar(base, t)));
    if (t >= RUN.LET_GO) { sure = true; release(); void theWall(p!, base); }
  };
  const release = () => { undo.delete(release); gsap.ticker.remove(tick); removeEventListener("pointerdown", grab); ["pointerup", "pointercancel"].forEach((k) => removeEventListener(k, off)); };
  gsap.ticker.add(tick); undo.add(release);
}
/** How many mornings have gone by, so many seconds into the music. It doubles every second and a sixth. */
const sofar = (base: number, t: number) => { const a = 14.4, x = Math.min(1, Math.max(0, t) / RUN.RING); return Math.min(LAPLACE, base + ((LAPLACE - base) * (Math.exp(a * x) - 1)) / (Math.exp(a) - 1)); };

async function theWall(p: ReturnType<typeof sound.piece>, base: number) {
  const T = C.tomorrow, R = REEL!, E = R.st, S = (a: number, b: number, x: number) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * k * (k * (6 * k - 15) + 10); };
  gsap.killTweensOf(E); Object.assign(E, { a: "cut", b: null, ga: 1, gb: 0, near: 0, level: level() }); const lead = 10.2, from = RUN.RING - lead; let big = false;      // in the first film the sun takes `lead` seconds to come up
  gsap.to($("#run"), { opacity: 0, duration: D(0.9) }); void gsap.to(".top", { opacity: 0, duration: D(2) }); aside("");
  // the camera backs away so that what fits on the screen is what the number says. The first second and a half eases it into that
  const J = 10.1, d1 = R.depth(sofar(base, J)), v1 = (R.depth(sofar(base, J + 0.05)) - d1) / 0.05, len = J - RUN.BACK;
  const back = (t: number) => { if (t <= RUN.BACK) return 0; if (t >= RUN.RING) return 1; if (t >= J) return Math.min(1, R.depth(sofar(base, t))); const k = (t - RUN.BACK) / len, h = k * k * (3 - 2 * k), g = k * k * (k - 1); return d1 * h + v1 * len * g; };
  await film(p.time, RUN.END, (t) => {
    if (t < 11.5) hold("cut", t); else R.stop("cut"); if (t < RUN.RING + 0.4) count(Math.floor(sofar(base, t)));
    if (t >= from && !big) { big = true; E.b = "one"; R.play("one", t - from); } if (big && t < RUN.RING + 1.5) hold("one", t - from);
    E.back = back(t); E.wall = S(RUN.BACK - 0.05, RUN.BACK + 0.9, t); E.spill = 1 - S(RUN.BACK - 0.05, RUN.BACK + 0.8, t); E.macro = S(from + 1.2, RUN.RING - 2.6, t); E.aim = S(12.6, 20.4, t);
    // up over the wall, so that it runs away to a horizon, and then round to face it
    E.tip = 61 * S(RUN.BACK + 0.4, 13.0, t) * (1 - S(15.0, 22.2, t)); E.fog = 0.10 * S(9, 13, t); E.frame = 0.55 * S(RUN.BACK + 0.2, RUN.BACK + 1.0, t) * (1 - S(11.5, 13, t));
  }, [
    [RUN.BACK - 0.4, () => sound.whoosh("up", 0.35)],
    [RUN.RING * (Math.log(1 + ((29220 - base) / (LAPLACE - base)) * (Math.exp(14.4) - 1)) / 14.4), () => aside(`${T.life}.`)], [RUN.RING - 3.1, () => aside("")],
    [RUN.RING, () => { count(LAPLACE); sound.play("sub", { vol: 0.95 }); sound.play("finale", { vol: 0.35 }); gsap.fromTo("#many", { scale: 1.05, filter: "blur(5px)" }, { scale: 1, filter: "blur(0px)", duration: D(2.2), ease: "power3.out", clearProps: "filter,transform" }); }],
    [RUN.RING + 1.6, () => { keep(5, "late"); aside(T.laplace); gsap.to(R.video("one"), { playbackRate: 0.2, duration: D(2.5), onComplete: () => R.stop("one") }); }],
  ]);
  count(LAPLACE); Object.assign(E, { back: 1, wall: 1, macro: 1, tip: 0, fog: 0, frame: 0, spill: 0, aim: 0 }); void music("dawn", { at: 20, fade: 6 });
  gsap.to(".top", { opacity: 1, duration: D(1.6) }); under(cta(T.one, "one"), { one: () => void noMorning() });
}

/** One more. Right after the last of them there is an empty frame, and the camera goes into it. Inside it is the same wait as the first time, with the same music. The light never comes. */
async function noMorning() {
  const T = C.tomorrow, R = REEL!, E = R.st; disable("button"); void cinemaIn(1.0); gsap.killTweensOf(E); R.ahead(["late"]);
  await still(music("dawn", { at: 96.6, fade: 3, under: 5 })); document.body.dataset.scrim = "none";
  gsap.to(E, { next: 1, duration: D(5.0), ease: "power2.inOut" }); gsap.to(E, { macro: 0, duration: D(1.2), delay: D(1.9), ease: "sine.inOut" }); gsap.to(E, { frame: 1, duration: D(1.5), delay: D(1.6) }); sound.whoosh("down", 0.35);
  gsap.delayedCall(D(3.2), () => say(T.empty, 2.2));
  await wait(5.0); gsap.to(E, { frame: 0, duration: D(1.2) }); await wait(1.2);
  Object.assign(E, { a: "night", b: null, ga: 0, gb: 0, back: 0, next: 0, wall: 0, macro: 0, spill: 1, aim: 0, near: 0, level: tall() ? 0.24 : 0.34 }); R.video("night").loop = true; R.play("night", 14); gsap.to(E, { ga: 1, duration: D(2.6), ease: "sine.inOut" });
  await wait(3.7); sound.cut(1);                                     // where the strings should open, nothing: only the hall, ringing
  document.body.dataset.scrim = "low"; await wait(3.4);
  gsap.to(E, { out: 1, duration: D(13), ease: "none" }); sound.amb("wind", 0.22, 6);
  await wait(4.0); say(T.never, 3.8);
  await wait(7.0); document.body.dataset.scrim = "deep";
  await show(`${label(T.label)}${quote(T.quote, T.cite)}${para(T.chicken)}<h3>${esc(T.ask)}</h3>${choices(T.reasons.map((r) => ({ text: r.text, act: "w:" + r.id })))}`,
    { w: (el) => { const r = T.reasons.find((x) => x.id === el.dataset.act!.split(":")[1])!; st.sunWhy = r.id; disable(".choices button"); append(`${para(r.reply)}${r.id === "habit" ? quote(T.quote2, T.cite2) : ""}`); void still(R.mornings(["late"])).then(() => gsap.delayedCall(D(4.6), () => void lateMorning())); } });
  void cinemaOut();
}

/** And then, late, it does. */
async function lateMorning() {
  const T = C.tomorrow, R = REEL!, E = R.st; gsap.killTweensOf(E); sound.amb("wind", 0, 3);
  await still(music("return", { at: 0, fade: 0.5 }));
  if (E.a) R.stop(E.a); Object.assign(E, { a: "late", b: null, ga: 0, gb: 0, out: 0, near: 0, side: tall() ? 0 : 0.17, level: tall() ? 0.27 : 0.46 }); R.play("late", 3.5); gsap.to(E, { ga: 1, duration: D(1.1), delay: D(0.36), ease: "power2.out" }); gsap.to(E, { near: 1, duration: D(26), ease: "sine.out" });
  await wait(2.35); count(LAPLACE + 1);
  append(`<p class="body big">${esc(T.dawn)}</p>${cta(T.next, "next")}`, { next: vatIntro });
}

// ====================================================================== VII. the vat: the room was a simulation, fed to a brain in a jar

function restoreRoom() {
  const R = S.room, O = R.outside; Object.values(S.fx.amounts).forEach((u) => (u.value = 0)); S.fx.split.split = -1; S.fx.split.dreamFull = false; S.rig.offset = 1; S.vat.amount.value = 0; Object.assign(R.wx, { day: 0, rain: 0, dayT: 0, rainT: 0 });
  R.arch.visible = O.group.visible = O.beam.visible = O.dust.visible = true; R.state.moonOn = true; lamps.uPlain.value = 0;
  Object.values(R.dissolves).forEach((u) => (u.value = 0));
  (S.cogito.material as THREE.ShaderMaterial).uniforms.uAmount.value = 0; S.cloud.u.uScatter.value = 0; S.cloud.u.uCollapse.value = 0;
  (O.beam.material as THREE.ShaderMaterial).uniforms.uAmount.value = 1; S.cloud.points.visible = false; R.setFire(1);
}

async function vatIntro() {
  void cinemaIn(0.8); sound.whoosh("down", 0.45);
  await black(1.1);
  // the films of the sky are given back before the room wakes up
  place("nowhere"); dropPlaces(); dropWorld();
  chapter(6, "vat"); keep(6); void ready(6); void music("study", { fade: 4 });
  await Promise.all([titleCard(6), still(needRoom())]);
  // back in the study, as if nothing had happened
  restoreRoom(); S.lab(false);
  S.rig.pos.set(...SHOTS.home.pos); S.rig.target.set(...SHOTS.home.target); S.rig.fov = SHOTS.home.fov!;
  place("room"); sound.amb("fire", 0.55, 2); sound.amb("clock", 0.08, 3);
  gsap.set("#scrim", { opacity: 1 }); void lift(1.8);
  await show(`${label("Putnam, 1981")}<h2>${esc(C.lab.scan)}</h2>`, {}, "hud");
  await wait(2.4);
  // the scan: a line sweeps down the room and leaves a simulation behind it
  sound.whoosh("down", 0.6); sound.amb("engine", 0.18, 3); void music(null, { fade: 3.5 });
  gsap.to(S.fx.amounts.scan, { value: 1, duration: D(2.6), ease: "power1.inOut" });
  for (let i = 0; i < 6; i++) later(() => { S.fx.amounts.glitch.value = 0.6 + Math.random() * 0.4; gsap.to(S.fx.amounts.glitch, { value: 0, duration: 0.25 }); if (i % 3 === 0) sound.play("sub", { vol: 0.7, rate: 0.8 }); }, D(1.2 + i * 0.35) * 1000);
  await wait(3.2);
  S.fx.amounts.glitch.value = 1;
  await black(0.35);
  // cut to the lab
  S.fx.amounts.scan.value = 0; S.fx.amounts.glitch.value = 0;
  S.lab(true); S.vat.amount.value = 0;
  { const s = tall() ? SHOTS.vatBrainTall : SHOTS.vatBrain; S.rig.pos.set(...s.pos); S.rig.target.set(...s.target); S.rig.fov = s.fov; }
  // the reveal plays like a film: only the brain, then the whole lab as the camera backs away, and the words last
  document.body.classList.add("cinema"); gsap.set([story, ".top", "#scrim"], { opacity: 0 }); story.innerHTML = "";
  S.rig.offset = 0; gsap.to(S.rig, { offset: 1, duration: D(5), delay: D(1.6), ease: "power2.inOut" });
  void lift(2.4);
  sound.amb("fire", 0, 2.5); sound.amb("clock", 0, 2.5); sound.amb("engine", 0.09, 4); sound.amb("bubbles", 0.26, 4); void music("lab", { fade: 5 });
  gsap.to(S.vat.amount, { value: 1, duration: D(2.5), delay: D(3) });
  shot(tall() ? SHOTS.vatTall : SHOTS.vat, 7.5, "power2.inOut");
  await wait(4.6);

  const L = C.lab;
  const sig = { fire: true, day: false, rain: false };
  const tried = new Set<string>();
  const btn = (k: keyof typeof L.signals, on = false) => `<button class="sig" data-act="x:${k}"><span>${esc(L.signals[k][on ? 1 : 0])}</span></button>`;
  await show(
    `${label("Putnam, 1981")}<h2>${esc(L.head)}</h2>${para(L.body)}
     <h3>${esc(L.signalsHead)}</h3><div class="sigs">${btn("fire")}${btn("day")}${btn("rain")}${btn("pain")}</div>`,
    {
      x: (el) => {
        const k = el.dataset.act!.split(":")[1] as keyof typeof L.signals;
        tried.add(k);
        // on a tall screen, stand further back so the whole television fits
        if (tall()) { const h = SHOTS.vatHolo, k = 1.9; shot({ ...h, pos: h.pos.map((v, i) => h.target[i] + (v - h.target[i]) * k) as [number, number, number] }, 1.6); }
        else shot(SHOTS.vatHolo, 1.6);
        const tl = S.vat.signal();
        sound.play("latch", { vol: 0.4 }); el.classList.add("sent"); setTimeout(() => el.classList.remove("sent"), 900);
        tl.add(() => {
          if (k === "fire") { sig.fire = !sig.fire; tweenFire(sig.fire ? 1 : 0, 1.6); }
          if (k === "day") { sig.day = !sig.day; S.room.wx.dayT = sig.day ? 1 : 0; }
          if (k === "rain") { sig.rain = !sig.rain; S.room.wx.rainT = sig.rain ? 1 : 0; sound.amb("rain", sig.rain ? 0.35 : 0, 2.2); }
          if (k === "pain") { S.vat.pain(); sound.play("sub", { vol: 0.8, rate: 1.3 }); gsap.fromTo(pain, { opacity: 0.6 }, { opacity: 0, duration: 1.4 }); }
          if (k !== "pain") el.querySelector("span:last-child")!.textContent = L.signals[k][(k === "fire" ? !sig.fire : k === "day" ? sig.day : sig.rain) ? 1 : 0];
        });
        if (tried.size === 2) append(`${para(L.signalsNote)}${para(L.twist, "dim")}${cta(L.puzzle, "puzzle")}`, { puzzle: vatPuzzle });
      },
    },
    "hud",
  );
  void cinemaOut(1.4);
}

async function vatPuzzle() {
  shot(tall() ? SHOTS.vatCloseTall : SHOTS.vatClose, 3);
  // put the room back the way it was
  S.room.wx.dayT = 0; S.room.wx.rainT = 0; sound.amb("rain", 0); if (S.room.state.fire < 1) tweenFire(1, 1);
  const answers: (boolean | undefined)[] = [undefined, undefined, undefined];
  const claims = C.vat.claims.map((c, i) =>
    `<li><p><span class="n">${i + 1}</span>${esc(c)}</p><div class="tf" role="group" aria-label="Claim ${i + 1}">
      <button class="seg" data-act="t:${i}:1" aria-pressed="false">${C.vat.agree}</button><button class="seg" data-act="t:${i}:0" aria-pressed="false">${C.vat.disagree}</button></div></li>`).join("");
  await show(
    `${label("The puzzle")}<h2>${esc(C.lab.puzzle)}</h2><ol class="claims">${claims}</ol>
     <div class="row"><button class="cta" data-act="check" disabled><span>${esc(C.vatExtra.check)}</span></button></div>`,
    {
      t: (el) => {
        const [, i, v] = el.dataset.act!.split(":");
        answers[+i] = v === "1";
        el.parentElement!.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b === el)));
        story.querySelector<HTMLButtonElement>("[data-act=check]")!.disabled = answers.some((a) => a === undefined);
      },
      check: () => {
        disable(".seg, [data-act=check]");
        st.claims = answers as boolean[];
        const falses = answers.flatMap((a, i) => (a ? [] : [i]));
        S.fx.amounts.glitch.value = 1; gsap.to(S.fx.amounts.glitch, { value: 0, duration: D(1.2), ease: "steps(6)" });
        sound.play("sub", { vol: 0.6 }); S.vat.signal(new THREE.Color(2, 2, 2));
        const lead = falses.length === 0 ? C.vat.clash : falses.length === 1 ? C.vat.fine : C.vatExtra.many;
        append(`${para(lead)}${cta(C.lab.next, "next")}`, { next: repliesIntro });
      },
    },
    "hud",
  );
}

// ====================================================================== VIII. three ways out: try each reply

async function repliesIntro() {
  void cinemaIn(0.8); sound.whoosh("up", 0.45); sound.quiet(4.5);
  await black(1.1);
  chapter(7, "space"); keep(7); void ready(7); void music("out", { fade: 6 });
  const F = needReel(); await Promise.all([titleCard(7), still(F.hand())]);
  dropRoom(); frameChain(); Object.assign(F.hands, { up: [0, 0], in: 1 }); place("reel"); F.show("hand"); gsap.set("#scrim", { opacity: 1 }); document.body.dataset.scrim = "hand"; void lift(3.0);
  const R = C.replies, M = R.moore;
  await show(
    `${label("Three ways out")}<h2>${esc(R.head)}</h2>${para(R.intro)}
     <section class="reply"><p class="label">${esc(M.who)}</p><h3>${esc(M.head)}</h3>${para(M.body)}
       <div class="moore"><button class="check hold" id="raise">${esc(M.hold)}</button></div>
       <ol class="proof" id="proof"></ol></section>`,
  );
  let raised = 0;
  const raise = $("#raise"), proof = $("#proof");
  // each hold lifts one real hand into the light; let go early and it sinks back
  holdButton(raise, 1400, () => {
    sound.pluck(raised ? 4 : 2, 0.6); sound.play("sub", { vol: 0.3 });
    proof.insertAdjacentHTML("beforeend", `<li>${esc(M.lines[raised])}</li>`);
    raised++;
    if (raised < 2) return;
    (raise as HTMLButtonElement).disabled = true; raise.classList.add("done");
    later(() => {
      proof.insertAdjacentHTML("beforeend", `<li>${esc(M.lines[2])}</li><li class="concl">${esc(M.lines[3])}</li>`);
      append(`<h3>${esc(M.ask)}</h3>${choices([{ text: M.yes, act: "m:1" }, { text: M.no, act: "m:0" }])}`, {
        m: (el) => { st.mooreYes = el.dataset.act === "m:1"; disable("[data-act^='m:']"); append(para(st.mooreYes ? M.afterYes : M.afterNo)); later(closureReply, 1400); },
      });
    }, 700);
  }, (p) => { if (raised < 2) F.hands.up[raised] = p; });
}

function closureReply() {
  const Q = C.replies.closure;
  // the hands go down, the light goes out, and the constellation comes back where they were
  if (REEL?.mode === "hand") { const F = REEL, o = { v: 1 }; gsap.to(o, { v: 0, duration: D(1.5), ease: "power2.in", onUpdate: () => { F.hands.up = [o.v, o.v]; } }); gsap.to(F.hands, { in: 0, duration: D(1.5), delay: D(0.5), ease: "sine.inOut" }); SP.hush(true); gsap.delayedCall(D(2.1), () => { if (REEL !== F) return; SP.con.visible = true; place("space"); document.body.dataset.scrim = ""; dropReel(); gsap.delayedCall(D(0.3), () => SP.hush(false)); }); }
  let look = 0;
  let appleView: { zoom(k: number): void } | undefined;
  // the apple is drawn with the section below, so mount it once that is in the page
  later(() => { const host = document.getElementById("apple"); if (host) mountApple(host).then((v) => (appleView = v)); }, 0);
  append(
    `<section class="reply"><p class="label">${esc(Q.who)}</p><h3>${esc(Q.head)}</h3>${para(Q.body)}
      <div class="apple" id="apple"></div><p class="body dim" id="lookline">${esc(Q.looks[0])}</p>
      <div class="row"><button class="cta" data-act="zoom"><span>${esc(Q.zoom)}</span></button></div></section>`,
    {
      zoom: (el) => {
        look++;
        appleView?.zoom(1 + look * 0.9);
        $("#lookline").textContent = Q.looks[Math.min(look, Q.looks.length - 1)];
        if (look >= 2) {
          (el as HTMLButtonElement).disabled = true;
          append(`<h3>${esc(Q.ask)}</h3>${choices([{ text: Q.yes, act: "w:1" }, { text: Q.no, act: "w:0" }])}`, {
            w: (b) => { st.waxYes = b.dataset.act === "w:1"; disable("[data-act^='w:']"); append(para(st.waxYes ? Q.afterYes : Q.afterNo)); later(contextReply, 1400); },
          });
        }
      },
    },
  );
}

function contextReply() {
  const X = C.replies.context;
  append(
    `<section class="reply"><p class="label">${esc(X.who)}</p><h3>${esc(X.head)}</h3>${para(X.body)}
      <div class="stakes"><label for="stake" class="label">${esc(X.slider)}</label>
      <input type="range" id="stake" min="0" max="3" step="any" value="0" />
      <div class="ticks">${X.stakes.map((s) => `<span>${esc(s)}</span>`).join("")}</div>
      <p class="verdict" id="verdict" data-level="0">${esc(X.verdicts[0])}</p></div>
      <div class="row"><button class="quiet" data-act="seminar">${esc(X.seminar)}</button></div></section>`,
    {
      seminar: (el) => {
        (el as HTMLButtonElement).disabled = true;
        const v = $("#verdict"); v.dataset.level = "4"; v.textContent = X.seminarVerdict;
        gsap.fromTo(v, { y: 8, opacity: 0 }, { y: 0, opacity: 1, duration: D(0.6) });
        st.seminar = true;
        later(pickWay, 1200);
      },
    },
  );
  const range = $<HTMLInputElement>("#stake"), v = $("#verdict");
  let lastI = 0;
  // the handle follows your hand; the verdict changes when it passes halfway to the next stake; let go and it settles
  range.addEventListener("change", () => { const o = { v: +range.value }; gsap.to(o, { v: Math.round(o.v), duration: D(0.45), ease: "power3.out", onUpdate: () => { range.value = String(o.v); } }); });
  range.addEventListener("input", () => {
    const i = Math.round(+range.value);
    if (i === lastI) return;
    lastI = i; sound.bell(i, 0.32);
    v.dataset.level = String(i); v.textContent = X.verdicts[i];
    st.maxStake = Math.max(st.maxStake ?? 0, i);
    gsap.fromTo(v, { y: 6, opacity: 0.3 }, { y: 0, opacity: 1, duration: D(0.4) });
  });
}

function pickWay() {
  const R = C.replies;
  append(`<h2 class="pick">${esc(R.pick)}</h2>${choices(R.options.map((o) => ({ text: o.text, act: "p:" + o.stance })))}`, {
    p: (el) => { disable("[data-act^='p:']"); stance(el.dataset.act!.split(":")[1] as C.Stance); },
  });
}

function stance(s: C.Stance) {
  st.stance = s;
  const x = C.stances[s];
  sound.chord(0, 0.5);
  append(`<h3 class="big">${esc(x.name)}</h3>${label(x.who)}${para(x.says)}<h3>The problem</h3>${para(C.stanceProblem[s])}${cta("See your result", "res")}`, { res: resultPage });
}

// ====================================================================== the result: a breakdown you can keep

function tensions(): string[] {
  const t: string[] = [], T = C.tensions;
  if (st.sureAwake === false && st.stance === "moore") t.push(T.noDreamMoore);
  if (st.sureAwake === true && st.stance === "skeptic") t.push(T.dreamSkeptic);
  if (st.ending === "stop" && st.stance === "skeptic") t.push(T.stopSkeptic);
  if (st.ending === "regress" && st.stance === "moore") t.push(T.regressMoore);
  if (st.ending === "circle" && st.stance === "moore") t.push(T.circleMoore);
  if (st.dreamRight === false && st.sureAwake === true) t.push(T.wrongSure);
  if (st.mooreYes && st.stance === "skeptic") t.push(T.mooreSkeptic);
  if (st.waxYes === false && st.stance === "moore") t.push(T.waxMoore);
  if (st.claims && st.claims.every(Boolean)) t.push(T.allThree);
  if (st.believed && st.stance === "skeptic") t.push(T.caveSkeptic);
  if (st.belief === "sun" && st.sunWhy === "habit") t.push(T.sunHabit);
  if (st.belief === "sun" && st.sunWhy === "past") t.push(T.sunCircle);
  return t;
}

async function resultPage() {
  chapter(8, "space"); void music("result", { at: 0, fade: 6 });
  if (REEL) { place("space"); dropReel(); SP.con.visible = true; }
  frameChain();
  if (innerWidth / innerHeight < 0.8) SP.con.visible = false;   // on a phone the card already shows it, and the labels would sit behind the text
  gsap.to(SP.rig, { dist: SP.rig.dist + 4, duration: D(10), ease: "power1.out" });
  const x = C.stances[st.stance!], E = st.ending && C.endings[st.ending], or = (v: unknown, yes: string, no: string) => (v === undefined ? "Skipped" : v ? yes : no);
  const t = tensions();
  await show(`${label(C.result.head)}<h1 class="title stance"><span>${esc(x.name)}</span></h1>${label(x.who)}<p class="body dim">Making your breakdown\u2026</p>`, {}, "wide");
  await wait(1.2);
  const url = await still(makeCard({
    stance: x.name, who: x.who, says: x.says,
    belief: st.belief ? C.beliefs[st.belief] : "Skipped", chain: st.chain, reasons: E ? `${E.name} (${E.camp})` : "Skipped",
    nodes: chainNodes.map((n) => SP.project(n.pos)), view: { w: innerWidth, h: innerHeight },
    dream: st.dreamRight === undefined ? "Skipped" : `${or(st.dreamRight, "Spotted the dream", "Fooled by the dream")}. ${or(st.sureAwake, "Sure I'm awake", "Not sure I'm awake")}.`,
    demon: st.mathTyped ? `Typed ${st.mathTyped}. The screen disagreed.` : "Skipped", cave: or(st.believed, "Believed the one who got out", "Didn't believe the one who got out"),
    sun: st.sunWhy === undefined ? "Skipped" : st.sunWhy === "laws" ? "Trust the laws of physics" : st.sunWhy === "past" ? "It has always risen" : "No reason. Habit.",
    moore: or(st.mooreYes, "A good answer", "Not an answer"), wax: or(st.waxYes, "Could rule it out", "Couldn't rule it out"), tensions: t,
  }));
  await show(
    `${label(C.result.head)}<h1 class="title stance"><span>${esc(x.name)}</span></h1>${label(x.who)}
     <img class="card" src="${url}" alt="Your breakdown: ${esc(x.name)}${E ? `, ${esc(E.name)}` : ""}, ${esc(C.card.score(t.length))}." />
     <h3>${esc(C.tensions.head)}</h3>${t.length ? `<ul class="tensions">${t.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>` : para(C.tensions.none)}
     ${small ? para("Press and hold the picture to save it.", "dim") : ""}
     <div class="row">${`<button class="cta" data-act="last"><span>${esc(C.ladder.open)}</span></button>`}${small ? "" : `<a class="quiet" download="how-do-you-know.png" href="${url}">Save your breakdown</a>`}</div>
     <details class="sources"><summary>${esc(C.result.sources)}</summary><ul>${C.sources.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>
     <p class="dim">${C.credits.map((c) => esc(c)).join("<br>")}</p></details>`,
    { last: () => void ladderIntro() },
    "wide",
  );
  where = { part: 0 }; remember();                                      // finished: next time it starts from the beginning
}

// ====================================================================== the ladder: where all this came from

let LADDER: Ladder | null = null;
function dropLadder() { LADDER?.free(); LADDER = null; }
const CREAK = () => sound.play(`creak_${1 + Math.floor(Math.random() * 3)}`, { vol: 0.14, vary: 0.12, wet: 0.2 });
async function ladderIntro() {
  void cinemaIn(0.8); sound.whoosh("up", 0.4); sound.quiet(4);
  await black(1.2); chapter(8, "space");
  sound.keepOnly(["snap_1", "snap_2", "snap_3", "snap_4", "creak_1", "creak_2", "creak_3", "wind", "sub"], ["stars", "return"]); dropLadder(); void music("stars", { fade: 6 });
  await still(Promise.all([buildLadder(SP).then((l) => { LADDER = l; }), sound.need(["snap_1", "snap_2", "snap_3", "snap_4", "creak_1"], ["return"])]));
  SP.con.visible = false; place("space"); if (REEL) dropReel(); gsap.set("#scrim", { opacity: 1 }); document.body.dataset.scrim = ""; sound.amb("wind", 0.10, 5);
  LADDER!.show(true, () => { sound.play(`snap_${1 + Math.floor(Math.random() * 4)}`, { vol: 0.5, vary: 0.10, wet: 0.35 }); }); void lift(3.4);
  await rungPage(0); void cinemaOut();
}
/** One rung's worth of story. Climbing breaks the rungs you were on. */
async function rungPage(n: number) {
  const T = C.ladder, last = n === T.steps.length;
  if (last) return show(`${label(T.who)}<p class="body tale">${esc(T.top)}</p>${cta(T.throw, "throw")}`, { throw: () => void throwIt() });
  await show(`${label(T.who)}<p class="body tale">${esc(T.steps[n])}</p>${cta(T.climb, "up")}`, { up: async () => {
    disable("button"); gsap.to($(".story .in"), { opacity: 0, duration: D(0.45) }); gsap.to("#scrim", { opacity: 0.12, duration: D(0.6) }); CREAK(); later(CREAK, 900); if (n === T.steps.length - 1) { sound.amb("wind", 0.24, 2); later(() => sound.amb("wind", 0.10, 4), 5200); }
    await still(LADDER!.climb(n, D)); gsap.to("#scrim", { opacity: 1, duration: D(0.9) }); void rungPage(n + 1);
  } });
}
async function throwIt() {
  const T = C.ladder; disable("button"); void cinemaIn(0.6); CREAK(); sound.amb("wind", 0.24, 1.5); later(() => sound.whoosh("down", 0.4), 1700); later(() => sound.play("sub", { vol: 0.6 }), 2500);
  await still(LADDER!.away(D)); sound.amb("wind", 0.06, 4); void music("return", { at: 0, fade: 1 }); await wait(0.8);
  await show(`${T.end.map((x) => `<p class="body tale">${esc(x)}</p>`).join("")}<h2 class="last">${esc(T.title)}</h2><p class="by">${esc(T.by)}</p><div class="row"><a class="cta out" href="${T.link}" target="_blank" rel="noopener"><span>${esc(T.paper)}</span></a><button class="quiet" data-act="again">${esc(C.result.again)}</button></div>`, { again: () => { st = blank(); void jump(0); } });
  void cinemaOut(1.6);
}

// ====================================================================== going straight to a part

/** The constellation, built again from the reasons you gave. */
function chainBack() {
  if (chainNodes.length && SP.nodes.includes(chainNodes[0])) return;
  SP.clear(); chainNodes = [];
  st.chain.forEach((text, i) => {
    const last = chainNodes[i - 1], n = SP.addNode(text, last ? nextSpot() : new THREE.Vector3(-0.6, -0.4, 0), { root: !i }); chainNodes.push(n); SP.ignite(n); if (last) SP.link(last.pos, n.pos, 0.1);
  });
}
async function sureAgain() { st = blank(); SP.clear(); chainNodes = []; place("space"); look(new THREE.Vector3(0, 0, 0), 9, 0.1); later(() => { gsap.set("#scrim", { opacity: 1 }); void lift(2.4); }, 900); await sure(); }
/** From the first question again, about the thing you said you were sure of. */
async function reasons() {
  const b = (st.belief ??= "hands"); st.chain = [C.beliefs[b]]; delete st.ending; SP.clear(); chainNodes = []; chainBack(); void music("stars", { fade: 5 });
  place("space"); look(chainNodes[0].pos.clone().add(new THREE.Vector3(0.6, 1.2, 0)), 11, 0.1); later(() => { gsap.set("#scrim", { opacity: 1 }); void lift(2.4); }, 1400); await ask(0);
}
const PARTS = [sureAgain, reasons, caveIntro, dreamIntro, demonIntro, tomorrowIntro, vatIntro, repliesIntro];

/** Leave whatever is going on, put everything back where it is between two parts, and start the one that was asked for. */
async function jump(part: number, scene?: Scene) {
  keep(part, scene); turn++; undo.forEach((f) => f()); undo.clear(); gsap.globalTimeline.getChildren(true, true, true).forEach((t) => t.kill());
  void cinemaIn(0.5); sound.quiet(1.5); sound.endPiece(1.5); sound.dream(0); sound.duck(1, 0.4); void music(null, { fade: 1.5 }); sound.whoosh("down", 0.4);
  await black(0.7);
  story.innerHTML = ""; story.style.cssText = ""; handlers = {}; hotspots(false); document.body.classList.remove("grab", "splitting"); document.body.dataset.scrim = "";
  gsap.set([cap, "#wallword", "#card", divider, pain, "#opening .by", "#opening .big b"], { opacity: 0 }); $("#think").innerHTML = "";
  place("nowhere"); dropLadder(); plainSky(); extras.nodes.length = extras.links.length = 0; dropPlaces(); if (haveS) restoreRoom();
  if (part > 1) chainBack();
  if (scene === "think") { chapter(4, "ember"); return cogito(); }
  if (scene === "late") return tomorrowLate();
  if (scene === "ladder") return ladderIntro();
  return PARTS[part]();
}

/** The list of parts, over everything. `pick` hears the choice inside the tap itself, because a page may only start its sound there. */
function pickPart(now: Spot | null, pick: (n: number, scene?: Scene) => void) {
  const ol = sheet.querySelector("ol")!, back = document.activeElement as HTMLElement | null;
  const row = (i: number, name: string, scene?: Scene) => `<li${scene ? ' class="in-part"' : ""}><button data-i="${i}"${scene ? ` data-s="${scene}"` : ""}${now?.part === i && now.scene === scene ? ' aria-current="step"' : ""}><span>${scene ? "" : i + 1}</span>${esc(name)}</button></li>`;
  ol.innerHTML = CHAPTERS.map((c, i) => row(i, c) + (i === 4 ? row(i, "I think", "think") : i === 5 ? row(i, "After the days", "late") : i === 7 ? row(i, "The ladder", "ladder") : "")).join("");
  const close = () => { sheet.classList.remove("on"); setTimeout(() => { if (!sheet.classList.contains("on")) sheet.hidden = true; }, 320); removeEventListener("keydown", key); back?.focus({ preventScroll: true }); };
  const key = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
  sheet.onclick = (e) => { const t = e.target as HTMLElement, b = t.closest<HTMLElement>("[data-i]"); if (b) { close(); pick(+b.dataset.i!, b.dataset.s as Scene | undefined); } else if (t === sheet || t.closest("#shut")) close(); };
  sheet.hidden = false; sheet.scrollTop = 0; requestAnimationFrame(() => sheet.classList.add("on")); addEventListener("keydown", key); (sheet.querySelector<HTMLElement>("[aria-current]") ?? ol.querySelector("button")!).focus({ preventScroll: true });
}
menu.addEventListener("click", () => pickPart(where, (n, scene) => void jump(n, scene)));
rail.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-part]"); if (b) void jump(+b.dataset.part!); });

// ====================================================================== sound toggle, boot

const soundBtn = $<HTMLButtonElement>("#sound");
// sound is on by default; browsers only let a page play sound after the first touch, so that touch starts it
let muted = false;
const soundIsOn = () => !muted && (sound.on || !sound.begun);
function syncSoundBtn() { soundBtn.textContent = soundIsOn() ? "Sound on" : "Sound off"; soundBtn.setAttribute("aria-pressed", String(soundIsOn())); }
soundBtn.addEventListener("click", async () => {
  if (soundIsOn()) { muted = true; if (sound.begun) sound.setOn(false); }
  else { muted = false; await sound.start(); }
  syncSoundBtn();
});
syncSoundBtn();


/**
 * The black before the film. Light spreads round the rim of an eclipse as things load. When they have, it catches light, and
 * the page asks for one click (browsers only allow sound after a click). The click takes the camera into the dark in
 * the middle of the ring, and the music and the opening titles start on the other side.
 */
let ECL: ReturnType<typeof makeEclipse> | null = null;
async function gate() {
  const loader = $("#loader"), box = $("#enterbox"), enter = $<HTMLButtonElement>("#enter"), quiet = $<HTMLButtonElement>("#quiet"), skip = $<HTMLButtonElement>("#skip"), over = $<HTMLButtonElement>("#over"), e = ECL?.u, asked = LINK.indexOf(location.hash.slice(1)), was = asked > 0 ? { part: asked, st: remembered()?.st ?? blank() } : remembered();
  // somebody who has been here before can carry on from the part they had got to. A link can also ask for a part: #vat
  if (was) { if (asked < 1) { enter.firstElementChild!.textContent = "Continue"; enter.classList.add("long"); } $(".best span").textContent = `Part ${was.part + 1}: ${CHAPTERS[was.part]}`; $(".best svg").remove(); quiet.hidden = true; over.hidden = false; }
  await wait(0.5);
  gsap.to("#pct", { opacity: 0, duration: D(0.6) });
  if (e) { gsap.to(e.uLit, { value: 1, duration: D(3.4), ease: "power2.inOut" }); gsap.timeline().to(e.uBead, { value: 1, duration: D(0.9), ease: "power2.in" }, D(0.2)).to(e.uBead, { value: 0.16, duration: D(2.6), ease: "power2.out" }); }
  await wait(1.0);
  loader.classList.add("ready"); box.hidden = false; enter.focus({ preventScroll: true }); addEventListener("keydown", (e) => { if (e.key === "Tab") loader.classList.add("keys"); });
  gsap.fromTo([enter.firstElementChild, ...Array.from(box.querySelector(".under")!.children)], { opacity: 0, y: 8, filter: "blur(8px)" }, { opacity: 1, y: 0, filter: "blur(0px)", duration: D(1.6), ease: "power2.out", stagger: D(0.35) });
  if (e) { const near = (on: boolean) => gsap.to(e.uBead, { value: on ? 0.62 : 0.16, duration: 0.9, ease: "power2.out", overwrite: true }); enter.addEventListener("pointerenter", () => near(true)); enter.addEventListener("pointerleave", () => near(false)); }
  // the sound has to be started inside the click itself, before anything is awaited
  const started = await new Promise<{ p?: Promise<void>; to?: Spot & { st?: State } }>((res) => {
    const loud = (to?: Spot & { st?: State }) => { muted = false; res({ p: sound.start(), to }); };
    enter.addEventListener("click", () => loud(was ?? undefined));
    over.addEventListener("click", () => loud());
    skip.addEventListener("click", () => pickPart(was, (n, scene) => loud({ part: n, scene, st: was?.st })));
    quiet.addEventListener("click", () => { muted = true; res({}); });
  });
  enter.disabled = quiet.disabled = skip.disabled = over.disabled = true;
  await started.p; syncSoundBtn();
  document.body.classList.add("cinema"); sound.play("sub", { vol: 0.6 }); sound.whoosh("up", 0.5);
  gsap.to(box, { opacity: 0, duration: D(0.5) });
  if (e) {
    // one bead of sun flares at the rim, and then the dark comes to meet you
    gsap.timeline().to(e.uBead, { value: 1.5, duration: D(0.55), ease: "power2.out", overwrite: true }, 0).to(e.uBead, { value: 0, duration: D(1.5), ease: "power2.inOut" }, D(0.55)).to(e.uR, { value: 3.4, duration: D(2.3), ease: "power3.in" }, D(0.25)).to(e.uAt.value, { y: 0, duration: D(2.3), ease: "power2.in" }, D(0.25));
    await wait(2.5);
  }
  veil.style.opacity = "1"; ECL?.dispose(); ECL = null; gsap.set(spaceCanvas, { opacity: 1 }); loader.remove(); SP.con.visible = true;
  if (started.to) { if (started.to.st) st = started.to.st; void jump(started.to.part, started.to.scene); return; }
  where = { part: 0 }; remember();
  await opening();
  intro(true);
}

/**
 * The opening titles. The edge of the sun climbs into the frame, real plasma hanging over it; the title lands with the
 * first low strings; then the camera tilts up off the sun and into the stars.
 */
async function opening() {
  const op = $("#opening"), by = op.querySelector<HTMLElement>(".by")!, big = op.querySelector<HTMLElement>(".big")!, R = SP.sunrise, rig = SP.rig;
  document.body.classList.add("cinema");
  gsap.set([story, ".top", "#scrim"], { opacity: 0 });
  SP.con.visible = true; Object.assign(rig, { dist: 60, offset: 0, pitch: -0.10, drift: 0.4 }); rig.target.set(0, 0, 0); SP.starsDim.value = 0.10; SP.skyDim.value = 0.05; R.edge.value = 1.42; R.amt.value = 0; R.zoom.value = 1.05;
  by.textContent = C.intro.by;
  // each letter moves by itself, but the letters of a word stay together, so a narrow screen breaks the line between words
  big.innerHTML = C.intro.title.join(" ").split(" ").map((w) => `<span>${[...w].map((c) => `<b>${esc(c)}</b>`).join("")}</span>`).join("");
  const chars = big.querySelectorAll("b");
  await Promise.race([R.film.ready, wait(6)]); SP.rest();
  const air = { gas: 0 }; let heat: ReturnType<typeof makeHeat> | null = null; void noiseBlock().then((n) => { heat = makeHeat(SP.scene, n, R.about); }).catch(() => {}); SP.onFrame((t) => { if (heat) { heat.gas.value = air.gas; heat.update(SP.renderer, SP.camera, t); } });
  // the strings come in 13.7 seconds into the piece; starting it 2.4 seconds in puts the title at 11.3
  await music("opening", { at: 2.4, fade: 1.6 });
  R.film.play(0); void lift(3.0, 0);
  let skipped = false; const skip = () => { skipped = true; };
  const listen = gsap.delayedCall(1.2, () => { addEventListener("pointerdown", skip); addEventListener("keydown", skip); });
  const tl = gsap.timeline()
    .to(R.amt, { value: 1, duration: D(3.5), ease: "power1.out" }, 0)
    .to(R.edge, { value: 0.80, duration: D(11.6), ease: "sine.out" }, 0.2).to(R.edge, { value: 0.765, duration: D(7), ease: "sine.inOut" }, 11.8)
    .to(R.zoom, { value: 1.0, duration: D(18), ease: "none" }, 0)
    .to(air, { gas: 1, duration: D(7), ease: "sine.inOut" }, 2.0).to(air, { gas: 0, duration: D(2.6), ease: "sine.in" }, 18.4)
    .fromTo(by, { opacity: 0, letterSpacing: "0.9em" }, { opacity: 1, letterSpacing: "0.5em", duration: D(2.6), ease: "power2.out" }, 3.0)
    .to(by, { opacity: 0, duration: D(1.4), ease: "power2.in" }, 7.6)
    .call(() => sound.whoosh("up", 0.45), [], 9.4)
    .fromTo(chars, { opacity: 0, yPercent: 40, filter: "blur(18px)" }, { opacity: 1, yPercent: 0, filter: "blur(0px)", duration: D(1.7), ease: "power3.out", stagger: D(0.06) }, 11.15)
    .to(chars, { opacity: 0, yPercent: -20, filter: "blur(12px)", duration: D(1.2), ease: "power2.in", stagger: D(0.02) }, 17.6)
    // up, off the sun, into the sky
    .to(R.edge, { value: 1.75, duration: D(4.6), ease: "power2.inOut" }, 18.2).to(rig, { pitch: 0.12, duration: D(6), ease: "power2.inOut" }, 18.0)
    .to(SP.starsDim, { value: 1, duration: D(4), ease: "sine.inOut" }, 18.8).to(SP.skyDim, { value: 1, duration: D(4.5), ease: "sine.inOut" }, 18.8).to(rig, { dist: 18, duration: D(6), ease: "power2.inOut" }, 18.2).to(rig, { offset: 1, duration: D(3.5), ease: "power2.inOut" }, 20.5);
  await new Promise<void>((res) => { const iv = setInterval(() => { if (skipped || tl.time() >= 22.4) { clearInterval(iv); res(); } }, 60); });
  listen.kill(); removeEventListener("pointerdown", skip); removeEventListener("keydown", skip);
  if (tl.time() < 22) {
    tl.kill(); gsap.to([by, chars], { opacity: 0, duration: D(0.4) }); gsap.to(R.edge, { value: 1.75, duration: D(1.6), ease: "power2.inOut" }); gsap.to(air, { gas: 0, duration: D(1.0) });
    gsap.to([SP.starsDim, SP.skyDim], { value: 1, duration: D(1.6) }); gsap.to(rig, { pitch: 0.12, dist: 18, offset: 1, duration: D(2), ease: "power2.inOut" });
  }
  gsap.delayedCall(D(3), () => { R.amt.value = 0; heat?.dispose(); heat = null; R.film.free(); rig.drift = 1; });
  document.body.classList.remove("cinema");
  gsap.to([story, ".top", "#scrim"], { opacity: 1, duration: D(1.2), delay: D(0.4) });
}

async function boot() {
  [spaceCanvas, canvas, worldCanvas, reelCanvas].forEach(guard);
  // one honest bar for everything: the sky, the room (built and drawn once, unseen), and the orchestra
  const part = { sky: 0, room: 0, sound: 0 }, fill = $("#ldfill");
  let shown = 0; const show = () => { const k = part.sky * 0.25 + part.room * 0.45 + part.sound * 0.3; fill.style.transform = `scaleX(${k})`; if (k > shown) { shown = k; if (ECL) gsap.to(ECL.u.uDone, { value: k, duration: 0.8, ease: "power2.out", overwrite: true }); } };
  THREE.DefaultLoadingManager.onProgress = (_u, done, total) => { part.sky = Math.max(part.sky, Math.min(1, done / Math.max(1, total))); show(); };
  let skyIn!: () => void; const skyReady = new Promise<void>((r) => (skyIn = r));
  try {
    SP = buildSpace(spaceCanvas, () => skyIn());
  } catch (err) {
    console.error(err);
    $("#loader").innerHTML = `<p class="label">This needs WebGL, which this browser doesn't have turned on.</p>`;
    return;
  }
  SP.onFrame(placeHotspots); SP.onFrame(keepClear);
  // the first thing on screen: the ring that fills as things load
  void noiseBlock().then((n) => {
    if (!document.getElementById("loader")) return;
    const e = (ECL = makeEclipse(SP.scene, n)); if (innerWidth < innerHeight) e.u.uR.value = 0.60; SP.onFrame((t) => ECL?.update(t, SP.camera.aspect)); SP.con.visible = false; SP.skyDim.value = 0.10; SP.starsDim.value = 0.22; Object.assign(SP.rig, { dist: 60, offset: 0, pitch: -0.10, drift: 0.4 });
    gsap.set([".top", story, "#scrim"], { opacity: 0 }); $("#loader").classList.add("open"); gsap.to(e.u.uAmt, { value: 1, duration: D(1.2) }); gsap.to(veil, { opacity: 0, duration: D(1.2) }); show();
  }).catch(() => {});
  const orchestra = sound.prepare().catch((e) => console.warn("sound unavailable", e)).then(() => { part.sound = 1; show(); });
  await skyReady;
  canvas.style.visibility = "hidden"; worldCanvas.style.visibility = "hidden"; needWorld();
  if (remembered()?.part !== 7 || location.hash) await needRoom((p) => { part.room = p * 0.8; show(); });          // the last part never goes back into the room
  part.room = 1; show();
  await Promise.race([orchestra, new Promise((r) => setTimeout(r, 25000))]);
  gate();
  if (TESTING) Object.assign(window, { __ahead: thinkFilm, __SP: SP, __jump: jump, __where: () => where, __turn: () => turn, __SHOTS: SHOTS, __st: () => st, __sound: sound, __go: { cogito, caveIntro, dreamIntro, demonIntro, tomorrowIntro, vatIntro, repliesIntro, resultPage, noMorning, caveFilm, pickBelief, set: (o: Partial<State>) => Object.assign(st, o), chain: (t: string[]) => { chainNodes = t.map((x, i) => { const nd = SP.addNode(x, new THREE.Vector3(i * 1.3 - 2, Math.sin(i) * 1.2 + i * 0.5, 0), { root: !i }); SP.ignite(nd); return nd; }); } }, __cave: () => CAVE });
}
boot();
