import "@fontsource/tilt-warp/400.css";
import "@fontsource/atkinson-hyperlegible/400.css";
import "@fontsource/atkinson-hyperlegible/400-italic.css";
import "@fontsource/atkinson-hyperlegible/700.css";
import "@fontsource/im-fell-english/400.css";
import "./style.css";
import * as THREE from "three";
import gsap from "gsap";
import * as C from "./copy";
import { buildStage, SHOTS, type Shot } from "./stage";
import { Sound } from "./audio";
import { makeCard } from "./card";
import { buildSpace, type StarNode } from "./space";
import { buildHands } from "./hands";
import { mountApple } from "./apple";
import { buildWorld } from "./world";
import type { Cave, Shape } from "./cave";
import type { Earth } from "./earth";
import { lamps } from "./light";

// ====================================================================== setup

const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!;
const canvas = $<HTMLCanvasElement>("#gl");
const spaceCanvas = $<HTMLCanvasElement>("#space");
const worldCanvas = $<HTMLCanvasElement>("#world");
const story = $("#story");
const rail = $("#rail");
const hot = $("#hot");
const veil = $("#veil");
const pain = $("#pain");
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
const sound = new Sound(); sound.clock = () => gsap.globalTimeline.time();
gsap.ticker.lagSmoothing(0);   // keep story timing honest even if a frame stalls
const D = (s: number) => (reduce.matches ? 0.001 : s);
/** Wait on the story's own clock, so it stops when the page is hidden and carries on when you come back. */
const wait = (s: number) => new Promise<void>((r) => { if (reduce.matches || s <= 0) r(); else gsap.delayedCall(s, () => r()); });
document.addEventListener("visibilitychange", () => gsap.globalTimeline.paused(document.hidden));
/** Handles for poking at things from the console while building. Left out of the finished page. */
const TESTING = import.meta.env.DEV || import.meta.env.MODE === "qa";
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

type Stage = Awaited<ReturnType<typeof buildStage>>;
let S!: Stage;
let SP!: ReturnType<typeof buildSpace>;
let W!: ReturnType<typeof buildWorld>;
let HANDS: Awaited<ReturnType<typeof buildHands>> | null = null;
let roomLoaded!: () => void;
const roomReady = new Promise<void>((r) => (roomLoaded = r));

type State = {
  belief?: C.Belief; chain: string[]; ending?: C.Ending; dreamLeft: boolean; dreamRight?: boolean; sureAwake?: boolean; stance?: C.Stance;
  mathTyped?: string; claims?: boolean[]; mooreYes?: boolean; waxYes?: boolean; seminar?: boolean; maxStake?: number;
  believed?: boolean; sunWhy?: C.SunReason;
};
let st: State = { chain: [], dreamLeft: false };

// ====================================================================== the text layer

const CHAPTERS = ["Sure", "Reasons", "The cave", "The dream", "The demon", "Tomorrow", "The vat", "Ways out"];
const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII"];
const SHORT = ["Sure", "Reasons", "Cave", "Dream", "Demon", "Tomorrow", "Vat", "Ways out"];   // in the bar at the top
function chapter(n: number, theme: "space" | "ember" | "dream" | "ink" | "vat" | "dawn" = "space") {
  rail.innerHTML = SHORT.map((c, i) => `<li class="${i < n ? "done" : ""}"${i === n ? ' aria-current="step"' : ""}><span>${ROMAN[i]}</span>${c}</li>`).join("");
  rail.hidden = n < 0;
  document.body.dataset.theme = theme; document.body.dataset.scrim = theme === "dawn" ? "deep" : "";
}

/**
 * A title card for the start of each part: black bars, a huge outlined numeral, the name set letter by
 * letter, and one low note. The story text steps aside while it plays.
 */
async function titleCard(n: number) {
  const card = $("#card");
  card.innerHTML = `<span class="num">${ROMAN[n]}</span><div class="in"><span class="of">${ROMAN[n]} / ${ROMAN[ROMAN.length - 1]}</span>
    <span class="name">${[...CHAPTERS[n]].map((c) => `<b>${c === " " ? "&nbsp;" : c}</b>`).join("")}</span><span class="rule"></span></div>`;
  document.body.classList.add("cinema");
  gsap.to([story, ".top"], { opacity: 0, duration: D(0.45), overwrite: true });
  sound.whoosh("light", 0.35);
  await wait(0.5);
  story.innerHTML = ""; handlers = {};
  sound.title(n);
  const tl = gsap.timeline();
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
  if (!/^[1-4]$/.test(e.key) || e.metaKey || e.ctrlKey) return;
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
const more = $<HTMLButtonElement>("#more");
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
// the big red mark opens the quote, so the text drops its own opening mark
const quote = (q: string, cite: string) => `<blockquote><p>${esc(q.replace(/^\u201c/, ""))}</p><cite>${esc(cite)}</cite></blockquote>`;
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

type World = "space" | "room" | "cave" | "earth";
let CAVE: Cave | null = null, EARTH: Earth | null = null;
const music = (id: Parameters<Sound["music"]>[0], o: Parameters<Sound["music"]>[1] = {}) => sound.music(id, o);
/** Put a place on screen and stop drawing the others. Always called while the screen is black. */
function place(to: World) {
  SP.pause(to !== "space"); S.pause(to !== "room"); W.show(to === "cave" ? CAVE : to === "earth" ? EARTH : null);
  spaceCanvas.style.visibility = to === "space" ? "visible" : "hidden"; canvas.style.visibility = to === "room" ? "visible" : "hidden"; worldCanvas.style.visibility = to === "cave" || to === "earth" ? "visible" : "hidden";
}
const black = (d = 1.1) => gsap.to(veil, { opacity: 1, duration: D(d), ease: "power2.inOut", overwrite: true }).then();
const lift = (d = 1.8, delay = 0.2) => gsap.to(veil, { opacity: 0, duration: D(d), delay: D(delay), ease: "power2.inOut", overwrite: true });
/** Ask for files early, quietly, so they are already here when a chapter needs them. */
function fetchAhead(files: string[]) { files.forEach((f) => void fetch(import.meta.env.BASE_URL + f, { priority: "low" } as RequestInit).then((r) => r.blob()).catch(() => {})); }
const CAVE_FILES = ["models/cave.pack", "tex/rock_face_03_diff.webp", "tex/rock_face_03_nor.webp", "tex/rock_wall_03_diff.webp", "tex/rock_wall_03_nor.webp", "tex/vista.jpg"];
const EARTH_FILES = ["tex/earth_day.jpg", "tex/earth_cloud0.jpg", "tex/sky_4k.jpg", "tex/earth_clouds_1.jpg", "tex/earth_clouds_2.jpg", "tex/earth_clouds_3.jpg", "tex/earth_clouds_4.jpg"];

// ====================================================================== intro: out among the stars

async function intro(seen = false) {
  st = { chain: [], dreamLeft: Math.random() < 0.5 };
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
        void sound.need(["title_3", "campfire", "cave", "wind", "creak_1", "creak_2", "creak_3", "stone", "climb"], ["stars", "cave"]); fetchAhead(CAVE_FILES);
        setTimeout(() => void music("stars", { fade: 5 }), 2600);
        await titleCard(0);
        pickBelief();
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

async function pickBelief() {
  chapter(0);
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
  const box = new THREE.Box3(); chainNodes.forEach((n) => box.expandByPoint(n.pos));
  const c = box.getCenter(new THREE.Vector3()); const r = box.getSize(new THREE.Vector3()).length();
  look(c, Math.max(10, r * 1.9 + 5) * (innerWidth / innerHeight < 0.8 ? 1.15 : 1), 2.4);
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
  if (step === 0) await titleCard(1);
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
      n.text.fontSize = 0.2;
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
     <h3>The catch</h3>${para(E.problem)}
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
  if (reduce.matches) { q.forEach((c) => c[1]()); frame(end); return Promise.resolve(); }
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
  clearExtras(); chapter(2, "ember");
  // built behind the black, so nothing on screen ever waits for it
  const built = W.cave().then((c) => { CAVE = c; W.warm(c); });
  void music("cave", { fade: 5 });
  void sound.need(["title_4", "fire", "clock", "tick", "tock", "page_1", "page_2", "cloth", "door"], ["study", "dream"]);
  await Promise.all([titleCard(2), built, sound.need(["campfire", "cave"])]);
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
     <ul class="finds" aria-live="polite">${order.map((k) => `<li data-s="${k}"><span class="dot"></span><span class="t">&nbsp;</span></li>`).join("")}</ul>`,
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
  const stop = () => { gsap.ticker.remove(tick); document.body.classList.remove("grab"); worldCanvas.removeEventListener("pointerdown", down); removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("pointercancel", up); removeEventListener("keydown", key); dial.disabled = true; };
  gsap.ticker.add(tick);
}

/**
 * Turning around, and the climb. The whole move is timed to the music: the camera swings round to the thing and the
 * fire, goes up the passage, and comes out into the light on the first crash. On the last one the music stops, and the
 * world outside turns out to be hanging on a bigger wall.
 */
async function caveFilm() {
  const K = C.cave, cv = CAVE!;
  void cinemaIn(1.0); await sound.need(["climb", "wind", "sub"]); await wait(0.6);
  const p = sound.piece("climb"); cv.st.mode = "film"; cv.st.t = 0;
  sound.amb("cave", 0.2, 5);
  await film(p.time, 63.5, (t) => { cv.st.t = t; cv.st.mode = t >= cv.TURNED ? "picture" : "film"; }, [
    [1.4, () => sound.whoosh("up", 0.35)], [5.5, () => sound.amb("campfire", 0.8, 5)], [6.8, () => say(K.film[0], 3.0)], [14.0, () => sound.amb("campfire", 0, 5)],
    [17.2, () => say(K.film[1], 2.4)], [19, () => sound.amb("wind", 0.55, 6)], [23.2, () => sound.whoosh("up", 0.6)], [31.0, () => say(K.film[2], 3.6)], [44.6, () => say(K.film[3], 2.2)],
    [cv.TURNED - 0.03, () => { p.cut(); sound.play("sub", { vol: 0.95 }); sound.amb("wind", 0, 0.15); sound.amb("campfire", 0.5, 1.2); sound.amb("cave", 0.6, 3); }],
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
canvas.addEventListener("pointerdown", (e) => { if (S.fx.split.split >= 0 && document.body.classList.contains("splitting")) { dragging = true; setSplit(e.clientX / innerWidth); } });
divider.addEventListener("pointerdown", (e) => { dragging = true; divider.setPointerCapture(e.pointerId); });
window.addEventListener("pointermove", (e) => { if (dragging) setSplit(Math.min(0.97, Math.max(0.03, e.clientX / innerWidth))); });
window.addEventListener("pointerup", () => (dragging = false));
divider.addEventListener("keydown", (e) => {
  if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); setSplit(Math.min(0.97, Math.max(0.03, S.fx.split.split + (e.key === "ArrowLeft" ? -0.03 : 0.03)))); }
});

async function dreamIntro() {
  void cinemaIn(0.8); sound.whoosh("down", 0.45); sound.quiet(1.6);
  await black(1.1);
  chapter(3, "dream"); void music("study", { fade: 5 }); void SP.leaving.film.ready;      // a big file, wanted two chapters from now
  void sound.need(["title_5", "sub", "fall"], ["demon"]);
  await Promise.all([titleCard(3), roomReady]);
  place("room"); CAVE?.dispose(); CAVE = null; sound.play("door", { vol: 0.35 }); sound.amb("fire", 0.55, 3); sound.amb("clock", 0.10, 4);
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
    sound.dream(0.8); sound.play("cloth", { vol: 0.4 }); sound.whoosh("down", 0.4); void music("dream", { fade: 4 });
  }
  shot(SHOTS.dream, 2.4);
  const K = C.checks;
  await show(
    `${label(dreaming ? "Inside the dream" : "Reality checks")}<h2>${esc(dreaming ? K.nowDream : K.head)}</h2>${dreaming ? "" : para(K.intro)}
     <div class="checks">
       <button class="check" data-act="k:clock"><span class="dot"></span>${esc(K.clock.button)}</button>
       <button class="check" data-act="k:page"><span class="dot"></span>${esc(K.page.button)}</button>
       <button class="check hold" id="pinch"><span class="dot"></span>${esc(K.pinch.button)}</button>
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
    setTimeout(() => {
      if (!dreaming) append(`${para(K.awakeDone)}${cta(K.enterDream, "sleep")}`, { sleep: () => checks(true) });
      else append(`${para(K.dreamDone)}${cta(K.next, "split")}`, {
        split: () => {
          // wake for the harder test: two rooms side by side, and no checks allowed
          gsap.to(S.fx.amounts.dream, { value: 0, duration: D(1.6) }); sound.dream(0); void music("study", { fade: 3 });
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
        sound.dream(1); sound.play("cloth", { vol: 0.4 }); void music("dream", { fade: 3 });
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
        sound.dream(0); sound.whoosh("light", 0.4); void music("study", { fade: 3 });
        append(`${para(st.sureAwake ? C.dreamExtra.sureYes : C.dreamExtra.sureNo)}${cta("Next: the demon", "next")}`, { next: demonIntro });
      },
    },
  );
}

// ====================================================================== V. the demon: it changes your answer, then the room

const BURN_ORDER = ["chair", "table", "apple", "rug", "painting", "clock", "bust", "goblets", "cabinet", "fire"];

async function demonIntro() {
  chapter(4, "ember"); void music(null, { fade: 2 }); void sound.need(["think", "finale", "title_6"], ["after"]);
  await titleCard(4);
  shot(SHOTS.demon, 6, "power2.inOut"); sound.amb("clock", 0, 2);
  void music("demon", { at: 0, fade: 1 });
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
    const flick = setInterval(() => { input.value = String(Math.floor(Math.random() * 10)); if (++i > 7) { clearInterval(flick); input.value = shown; input.classList.add("wrong"); } }, 70);
    S.fx.amounts.glitch.value = 1; gsap.to(S.fx.amounts.glitch, { value: 0, duration: D(0.9), ease: "steps(5)" });
    setTimeout(() => {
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
    void music("demon", { at: 150.5 }); tweenFire(0, 3); sound.whoosh("down", 0.45);
    gsap.to((R.outside.beam.material as THREE.ShaderMaterial).uniforms.uAmount, { value: 1.6, duration: D(3) });
    await wait(1.8);
  } else if (i === 1) {
    BURN_ORDER.forEach((k, j) => { const u = R.dissolves[k]; if (u) gsap.to(u, { value: 1, duration: D(1.8), delay: D(j * 0.28), ease: "power1.in" }); });
    void music("demon", { at: 187.5 }); sound.whoosh("up", 0.45);
    await wait(3.4);
  } else if (i === 2) {
    // the music stops for a breath, and comes back in on the cut
    await music("demon", { at: 222.05 }); await wait(1.0);
    document.body.dataset.theme = "ink"; sound.play("sub", { vol: 0.7 });
    gsap.to(lamps.uPlain, { value: 1, duration: D(1.2) });
    R.outside.dust.visible = R.outside.beam.visible = false;
    gsap.to(S.fx.amounts.ink, { value: 1, duration: D(0.5), ease: "power3.out" });
    await wait(1.8);
  } else {
    // the last doubt, on nineteen seconds of music that climbs and then stops dead: the room comes apart into dust,
    // the dust is drawn into one point of light, and the light is all that is left
    const cl = S.cloud; void cinemaIn(1.2); await sound.need(["fall"]);
    const p = sound.piece("fall"); sound.quiet(4);
    cl.points.visible = true; cl.u.uShow.value = 1;
    gsap.to(S.fx.amounts.ink, { value: 0, duration: D(1.2) });
    R.arch.visible = R.outside.group.visible = false; R.state.moonOn = false; lamps.uPlain.value = 0;
    shot(SHOTS.void, 19, "sine.inOut");
    const ease = (a: number, b: number, t: number, k = 2) => { const x = Math.min(1, Math.max(0, (t - a) / (b - a))); return Math.pow(x, k); }, light = (S.cogito.material as THREE.ShaderMaterial).uniforms.uAmount;
    await film(p.time, 19.05, (t) => { cl.u.uScatter.value = 1 - Math.pow(1 - ease(0, 9, t, 1), 2.2); cl.u.uCollapse.value = ease(5.5, 18.4, t, 2.6); light.value = ease(10, 18.8, t, 2) * 1.25; }, [[15.6, () => sound.whoosh("up", 0.8)]]);
    veil.style.opacity = "1"; p.cut(); light.value = 0; cl.points.visible = false;
    await wait(1.7);
  }
}

/**
 * "I think." Played like a film, on the music's own clock. It opens on the edge of the sun, on real footage of an
 * eruption. When the orchestra comes in the camera lets go and falls backwards: the whole sun, then a star, then the
 * sky, then the galaxy on the second entrance. Then everything cuts to silence, and one line is left.
 */
async function cogito() {
  const C2 = C.cinema, L = SP.leaving, G = SP.glare, rig = SP.rig, TAN = Math.tan((25 * Math.PI) / 180);
  void cinemaIn(0.4); void sound.need(["title_6"], ["dawn", "days", "return"]); fetchAhead(EARTH_FILES);
  veil.style.opacity = "1"; await Promise.all([sound.need(["think", "finale"]), Promise.race([L.film.ready, wait(8)])]);
  place("space");
  SP.skyDim.value = 0; SP.starsDim.value = 0; SP.galaxy.amt.value = 0; SP.con.visible = false; SP.sky.visible = true; rig.drift = 0; rig.offset = 0; rig.pitch = 0.05;
  const yaw0 = rig.yaw, center = SP.galaxy.center, target = new THREE.Vector3(), f = new THREE.Vector3(), r = new THREE.Vector3(), u = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const frame = (t: number) => {
    // how wide the view is grows by the same factor every second, which is what makes a fall from the skin of a star
    // to a galaxy feel like one move. The film of the sun was made with the same formula, so the two stay locked
    const v = L.view(Math.max(0, t), innerWidth / innerHeight, 10.4), d = v / (TAN * (innerWidth / innerHeight < 0.8 ? 1.3676 : 1)), size = L.radius / v, w = L.frame(Math.max(0, t));
    const g = ss(100, 2400, d);
    rig.yaw = yaw0 + 0.10 * ss(0, 15, t) + 0.85 * ss(16, 46, t); rig.pitch = 0.05 + 0.90 * ss(60, 1500, d) - 0.05 * ss(34, 46, t);
    f.set(Math.sin(rig.yaw) * Math.cos(rig.pitch), Math.sin(rig.pitch), Math.cos(rig.yaw) * Math.cos(rig.pitch)); r.crossVectors(Y, f).normalize(); u.crossVectors(f, r);
    target.copy(center).multiplyScalar(0.86 * g).addScaledVector(r, w.x * L.radius).addScaledVector(u, w.y * L.radius); rig.target.copy(target); rig.dist = d;
    L.amt.value = ss(0, 2.6, t) * ss(0.0012, 0.006, size); L.far.value = 1 - ss(0.014, 0.10, size);
    // from a disc to a blinding point, and from there to one light among billions
    G.amt.value = ss(0.13, 0.02, size) * (0.25 + 0.75 * ss(0.00002, 0.004, size)) * 0.95; G.size.value = 0.14 + 0.62 * ss(0.0004, 0.03, size);
    SP.starsDim.value = ss(4, 24, d) * (1 - ss(80, 210, d)); SP.skyDim.value = ss(4, 34, d) * (1 - ss(160, 950, d)); SP.galaxy.amt.value = ss(26.4, 30.4, t) * 1.0 + 0.14 * Math.exp(-Math.max(0, t - 30) * 0.9) * ss(29.9, 30.0, t);
  };
  frame(0); L.film.video.currentTime = 0.05;
  const p = sound.piece("think"); gsap.to(veil, { opacity: 0, duration: D(1.8), overwrite: true }); L.film.play(0);
  await film(p.time, 44.78, (t) => { frame(t); const lag = t - L.film.at(); if (t < 20 && Math.abs(lag) > 0.35 && L.film.video.readyState > 2) L.film.video.currentTime = t + 0.05; }, [
    [2.0, () => say(C2.lines[0], 3.0)], [8.2, () => say(C2.lines[1], 3.4)], [17.6, () => say(C2.lines[2], 2.2)], [23.0, () => say(C2.lines[3], 2.8)], [38.4, () => say(C2.lines[4], 3.0)],
  ]);
  // the cut: silence and black, then the one thing left
  p.cut(); veil.style.opacity = "1"; gsap.killTweensOf(cap); gsap.set(cap, { opacity: 0 }); L.amt.value = 0; L.film.stop();
  await wait(1.5);
  sound.play("finale", { vol: 0.95, vary: 0 });
  const think = $("#think");
  think.innerHTML = `<span>${esc(C2.think)}</span><small>${esc(C2.am)}</small>`;
  gsap.fromTo(think, { opacity: 0, scale: 1.08, filter: "blur(0px)" }, { opacity: 1, scale: 1, duration: D(2.2), ease: "power3.out" });
  gsap.fromTo(think.querySelector("small"), { opacity: 0 }, { opacity: 1, duration: D(2), delay: D(2.4) });
  await wait(5.6);
  void lift(4.5, 0); gsap.delayedCall(D(2.2), () => void music("after", { at: 0, fade: 6 }));
  gsap.to(rig, { yaw: rig.yaw + 0.6, duration: D(60), ease: "none" });
  await wait(2.0);
  gsap.to(think, { opacity: 0, filter: "blur(14px)", duration: D(1.6) });
  await wait(1.7);                                                  // the line is gone before the page comes back
  gsap.to(rig, { offset: 1, duration: D(2.5), ease: "power2.inOut" });
  await show(`${label("Meditation II")}<h2>${esc(C.demon.left)}</h2>${quote(C.demon.quote2, C.demon.cite2)}${para(C.demonExtra.cogito)}${para(C.demon.next, "dim")}${cta(C.demonExtra.onward, "next")}`,
    { next: tomorrowIntro });
  void cinemaOut();
}

// ====================================================================== VI. tomorrow: sunrise after sunrise, until one doesn't come

const LAPLACE = 1826213, nf = new Intl.NumberFormat("en-US");
let mornings = 0;

async function tomorrowIntro() {
  void cinemaIn(0.8); sound.whoosh("down", 0.45);
  await black(1.2);
  chapter(5, "dawn"); const T = C.tomorrow; mornings = 0;
  const built = W.earth().then((e) => { EARTH = e; W.warm(e); });
  // the stars go back to how they were, for later
  SP.galaxy.amt.value = 0; SP.glare.amt.value = 0; SP.skyDim.value = 1; SP.starsDim.value = 1; SP.con.visible = true; Object.assign(SP.rig, { pitch: 0.12, drift: 1, offset: 1 });
  void sound.need(["title_7", "engine", "bubbles", "rain", "latch"], ["lab"]);
  await Promise.all([titleCard(5), built]);
  Object.assign(EARTH!.st, { t: 0.035, speed: 0.0007, sun: 1, lights: 1, out: 0, hero: true, year: 80 }); EARTH!.jump();
  place("earth"); gsap.set("#scrim", { opacity: 1 }); void lift(3.5);
  await show(`${label(T.label)}<h2>${esc(T.head)}</h2>${para(T.body)}${cta(T.wait, "go")}`, { go: firstMorning });
}

/** The count in the corner of the panel, and the odds Laplace would give you. */
const tally = () => `<div class="tally"><p class="count"><b id="many">${nf.format(mornings)}</b> <span id="manyw">${C.tomorrow.mornings(mornings)}</span></p><p class="label">${esc(C.tomorrow.odds)}</p><p class="odds" id="odds">${nf.format(mornings + 1)} to 1</p></div>`;
function count(n: number) { mornings = n; const a = document.getElementById("many"), b = document.getElementById("odds"), w = document.getElementById("manyw"); if (a) a.textContent = nf.format(n); if (w) w.textContent = C.tomorrow.mornings(n); if (b) b.textContent = `${nf.format(n + 1)} to 1`; }

async function firstMorning() {
  const T = C.tomorrow, E = EARTH!.st; disable("button");
  void cinemaIn(1.4); E.speed = 0;
  await music("dawn", { at: 96.6, fade: 2.5 });                      // ten seconds before the strings open up
  await gsap.timeline().to(E, { t: 0.1652, duration: D(9.6), ease: "sine.inOut" }).to(E, { t: 0.1745, duration: D(5.2), ease: "none" }).to(E, { t: 0.235, duration: D(6.5), ease: "sine.inOut" }).then();
  count(1);
  await show(`${label(T.label)}${tally()}${para(T.rule)}${cta(T.again, "more")}`, { more: nextMorning });
  void cinemaOut();
  gsap.to(E, { t: 0.30, duration: D(40), ease: "none", id: "drift" });
}

async function nextMorning(el: HTMLElement) {
  const T = C.tomorrow, E = EARTH!.st, b = el as HTMLButtonElement; b.disabled = true; gsap.killTweensOf(E);
  const day = Math.floor(E.t), quick = mornings >= 2;
  // the rest of the day, the night, and the next one
  await gsap.timeline().to(E, { t: day + 1.10, duration: D(quick ? 3.4 : 4.6), ease: "power1.inOut" }).to(E, { t: day + 1.1665, duration: D(quick ? 1.7 : 2.6), ease: "sine.out" }).call(() => { count(mornings + 1); sound.chord(mornings, 0.45); }).to(E, { t: day + 1.20, duration: D(2.4), ease: "sine.inOut" }).then();
  if (mornings < 3) { b.disabled = false; gsap.to(E, { t: day + 1.30, duration: D(40), ease: "none" }); return; }
  b.remove(); append(`<button class="check hold big" id="run"><span class="dot"></span>${esc(T.hold)}</button><p class="body dim" id="mile" aria-live="polite">&nbsp;</p>`);
  letThemRun();
}

/** Hold the button and the days go by, each second faster than the last, until there have been as many as Laplace counted. */
function letThemRun() {
  const T = C.tomorrow, E = EARTH!.st, run = $<HTMLButtonElement>("#run"), mile = $("#mile"); let held = false, h = 0, rate = 0, going = false, done = false; gsap.killTweensOf(E);
  const from = mornings; let exact = from;
  const on = (e: Event) => { e.preventDefault(); if (done) return; held = true; run.classList.add("holding"); if (!going) { going = true; void music("days", { at: 0, fade: 1.2 }); } else sound.duck(1, 0.5); };
  const off = () => { held = false; run.classList.remove("holding"); if (!done) sound.duck(0.45, 1.2); };
  run.addEventListener("pointerdown", on); run.addEventListener("keydown", (e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) on(e); }); run.addEventListener("keyup", off); ["pointerup", "pointerleave", "pointercancel"].forEach((k) => run.addEventListener(k, off));
  const tick = (_t: number, ms: number) => {
    const dt = Math.min(0.25, ms / 1000); if (held) h += dt * (reduce.matches ? 4 : 1);
    rate += ((held ? 0.75 * Math.exp(h * 0.93) : 0.10) - rate) * Math.min(1, dt * (held ? 5 : 2.5));
    exact = Math.min(LAPLACE, exact + (held ? rate * dt : 0)); E.speed = rate; run.style.setProperty("--p", String(Math.min(1, Math.log(1 + exact - from) / Math.log(LAPLACE)))); if (held) count(Math.floor(exact));
    if (exact > 29000 && exact < 90000) mile.textContent = `${T.life}.`; else if (exact >= 90000) mile.textContent = "\u00a0";
    if (exact >= LAPLACE) { done = true; gsap.ticker.remove(tick); void arrived(); }
  };
  gsap.ticker.add(tick);
  async function arrived() {
    count(LAPLACE); sound.duck(1, 0.3); run.disabled = true; run.classList.remove("holding"); run.classList.add("done"); sound.play("sub", { vol: 0.8 });
    // the years slow to days, and the days to one long night
    await gsap.to(E, { speed: 0.9, duration: D(2.6), ease: "power3.out" }).then();
    // so many days went by that it could now be any season; ease back to the equinox, so the last sunrise comes up where and when the first one did
    const day = Math.floor(E.t), late = (E.year + day + 2 - 80) % 365.25; E.speed = 0; await gsap.to(E, { t: day + 2.045, year: E.year - (late > 182.6 ? late - 365.25 : late), duration: D(3.2), ease: "power2.out" }).then();
    void music("dawn", { at: 20, fade: 5 });
    append(`${para(T.laplace)}${cta(T.one, "one")}`, { one: () => void noMorning() });
  }
}

/** The same wait as the first time, with the same music. The light never comes. */
async function noMorning() {
  const T = C.tomorrow, E = EARTH!.st, day = Math.floor(E.t); disable("button"); void cinemaIn(1.4); gsap.killTweensOf(E);
  E.t = day + 0.045; E.sun = 0;
  await music("dawn", { at: 96.6, fade: 2.5 });
  await gsap.to(E, { t: day + 0.1652, duration: D(9.85), ease: "sine.inOut" }).then();
  sound.cut();                                                       // where the strings should open, nothing
  gsap.to(E, { t: day + 0.24, duration: D(26), ease: "none" });
  await wait(4.2);
  gsap.to(E, { out: 1, duration: D(15), ease: "none" }); sound.amb("wind", 0.22, 6);
  await wait(4.4); say(T.never, 3.8);
  await wait(7.4);
  await show(`${label(T.label)}${quote(T.quote, T.cite)}${para(T.chicken)}<h3>${esc(T.ask)}</h3>${choices(T.reasons.map((r) => ({ text: r.text, act: "w:" + r.id })))}`,
    { w: (el) => { const r = T.reasons.find((x) => x.id === el.dataset.act!.split(":")[1])!; st.sunWhy = r.id; disable(".choices button"); append(`${para(r.reply)}${r.id === "habit" ? quote(T.quote2, T.cite2) : ""}`); gsap.delayedCall(D(4.6), () => void lateMorning()); } });
  void cinemaOut();
}

/** And then, late, it does. */
async function lateMorning() {
  const T = C.tomorrow, E = EARTH!.st, day = Math.floor(E.t); gsap.killTweensOf(E); sound.amb("wind", 0, 3);
  E.t = day + 0.1668; await music("return", { at: 0, fade: 0.05 });
  gsap.to(E, { sun: 1, duration: D(1.6), delay: D(0.42), ease: "power2.out" }); gsap.to(E, { out: 0, duration: D(7), delay: D(1) });
  gsap.timeline().to(E, { t: day + 0.178, duration: D(8), ease: "sine.out" }, 0.4).to(E, { t: day + 0.36, duration: D(60), ease: "sine.inOut" });
  await wait(2.2); count(LAPLACE + 1);
  append(`<p class="body big">${esc(T.dawn)}</p>${cta(T.next, "next")}`, { next: vatIntro });
}

// ====================================================================== VII. the vat: the room was a simulation, fed to a brain in a jar

function restoreRoom() {
  const R = S.room, O = R.outside;
  R.arch.visible = O.group.visible = O.beam.visible = O.dust.visible = true; R.state.moonOn = true; lamps.uPlain.value = 0;
  Object.values(R.dissolves).forEach((u) => (u.value = 0));
  (S.cogito.material as THREE.ShaderMaterial).uniforms.uAmount.value = 0; S.cloud.u.uScatter.value = 0; S.cloud.u.uCollapse.value = 0;
  (O.beam.material as THREE.ShaderMaterial).uniforms.uAmount.value = 1; R.setFire(1);
}

async function vatIntro() {
  void cinemaIn(0.8); sound.whoosh("down", 0.45);
  await black(1.1);
  chapter(6, "vat"); void music("study", { fade: 4 }); void sound.need(["title_8"], ["out", "result"]);
  await titleCard(6);
  // back in the study, as if nothing had happened
  restoreRoom();
  EARTH?.dispose(); EARTH = null; W.free();                          // the story doesn't go back outside
  S.rig.pos.set(...SHOTS.home.pos); S.rig.target.set(...SHOTS.home.target); S.rig.fov = SHOTS.home.fov!;
  place("room"); sound.amb("fire", 0.55, 2); sound.amb("clock", 0.08, 3);
  gsap.set("#scrim", { opacity: 1 }); void lift(1.8);
  await show(`${label("Putnam, 1981")}<h2>${esc(C.lab.scan)}</h2>`, {}, "hud");
  await wait(2.4);
  // the scan: a line sweeps down the room and leaves a simulation behind it
  sound.whoosh("down", 0.6); sound.amb("engine", 0.18, 2); void music(null, { fade: 1.6 });
  gsap.to(S.fx.amounts.scan, { value: 1, duration: D(2.6), ease: "power1.inOut" });
  for (let i = 0; i < 6; i++) setTimeout(() => { S.fx.amounts.glitch.value = 0.6 + Math.random() * 0.4; gsap.to(S.fx.amounts.glitch, { value: 0, duration: 0.25 }); if (i % 3 === 0) sound.play("sub", { vol: 0.7, rate: 0.8 }); }, D(1.2 + i * 0.35) * 1000);
  await wait(3.2);
  S.fx.amounts.glitch.value = 1;
  await black(0.35);
  // cut to the lab
  S.fx.amounts.scan.value = 0; S.fx.amounts.glitch.value = 0;
  S.lab(true); S.vat.amount.value = 0;
  S.rig.pos.set(...SHOTS.vatBrain.pos); S.rig.target.set(...SHOTS.vatBrain.target); S.rig.fov = SHOTS.vatBrain.fov!;
  void lift(2.4);
  sound.amb("fire", 0, 0.4); sound.amb("clock", 0, 0.4); sound.amb("engine", 0.09, 3); sound.amb("bubbles", 0.26, 3); void music("lab", { fade: 4 });
  gsap.to(S.vat.amount, { value: 1, duration: D(2.5), delay: D(3) });
  shot(tall() ? SHOTS.vatTall : SHOTS.vat, 7, "power2.inOut");

  const L = C.lab;
  const sig = { fire: true, day: false, rain: false };
  const tried = new Set<string>();
  const btn = (k: keyof typeof L.signals, on = false) => `<button class="sig" data-act="x:${k}"><span class="led"></span><span>${esc(L.signals[k][on ? 1 : 0])}</span></button>`;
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
          if (k === "rain") { sig.rain = !sig.rain; S.room.wx.rainT = sig.rain ? 1 : 0; sound.amb("rain", sig.rain ? 0.35 : 0); }
          if (k === "pain") { S.vat.pain(); sound.play("sub", { vol: 0.8, rate: 1.3 }); gsap.fromTo(pain, { opacity: 0.6 }, { opacity: 0, duration: 1.4 }); }
          if (k !== "pain") el.querySelector("span:last-child")!.textContent = L.signals[k][(k === "fire" ? !sig.fire : k === "day" ? sig.day : sig.rain) ? 1 : 0];
        });
        if (tried.size === 2) append(`${para(L.signalsNote)}${para(L.twist, "dim")}${cta(L.puzzle, "puzzle")}`, { puzzle: vatPuzzle });
      },
    },
    "hud",
  );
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
        const lead = falses.length === 0 ? C.vat.clash : falses.length === 1 ? C.vat.fine.replace("Here's who else gave up the same one.", "Below, see who else took the same way out.") : C.vatExtra.many;
        append(`${para(lead)}${cta(C.lab.next, "next")}`, { next: repliesIntro });
      },
    },
    "hud",
  );
}

// ====================================================================== VIII. three ways out: try each reply

async function repliesIntro() {
  void cinemaIn(0.8); sound.whoosh("up", 0.45); sound.quiet(1.5);
  await black(1.1);
  chapter(7, "space"); void music("out", { fade: 5 });
  await titleCard(7);
  place("space"); S.free(); gsap.set("#scrim", { opacity: 1 }); void lift(2.6);
  frameChain();
  // the constellation steps back while the hands are up, so the two never sit on top of each other
  SP.con.visible = false;
  const R = C.replies, M = R.moore;
  await show(
    `${label("Three ways out")}<h2>${esc(R.head)}</h2>${para(R.intro)}
     <section class="reply"><p class="label">${esc(M.who)}</p><h3>${esc(M.head)}</h3>${para(M.body)}
       <div class="moore"><button class="check hold" id="raise"><span class="dot"></span>${esc(M.hold)}</button></div>
       <ol class="proof" id="proof"></ol></section>`,
  );
  let raised = 0;
  const raise = $("#raise"), proof = $("#proof");
  // each hold lifts one glass hand into view; let go early and it sinks back
  holdButton(raise, 1400, () => {
    sound.pluck(raised ? 4 : 2, 0.6); sound.play("sub", { vol: 0.3 });
    proof.insertAdjacentHTML("beforeend", `<li>${esc(M.lines[raised])}</li>`);
    raised++;
    if (raised < 2) return;
    (raise as HTMLButtonElement).disabled = true; raise.classList.add("done");
    setTimeout(() => {
      proof.insertAdjacentHTML("beforeend", `<li>${esc(M.lines[2])}</li><li class="concl">${esc(M.lines[3])}</li>`);
      append(`<h3>${esc(M.ask)}</h3>${choices([{ text: M.yes, act: "m:1" }, { text: M.no, act: "m:0" }])}`, {
        m: (el) => { st.mooreYes = el.dataset.act === "m:1"; disable("[data-act^='m:']"); append(para(st.mooreYes ? M.afterYes : M.afterNo)); setTimeout(closureReply, 1400); },
      });
    }, 700);
  }, (p) => HANDS?.setRaise(raised, p));
}

function closureReply() {
  const Q = C.replies.closure;
  SP.con.visible = true;
  if (HANDS) { const H = HANDS, o = { v: 1 }; gsap.to(o, { v: 0, duration: D(1.6), ease: "power2.in", onUpdate: () => { H.setRaise(0, o.v); H.setRaise(1, o.v); }, onComplete: () => H.hide() }); }
  let look = 0;
  let appleView: { zoom(k: number): void } | undefined;
  // the apple is drawn with the section below, so mount it once that is in the page
  setTimeout(() => { const host = document.getElementById("apple"); if (host) mountApple(host).then((v) => (appleView = v)); }, 0);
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
            w: (b) => { st.waxYes = b.dataset.act === "w:1"; disable("[data-act^='w:']"); append(para(st.waxYes ? Q.afterYes : Q.afterNo)); setTimeout(contextReply, 1400); },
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
        setTimeout(pickWay, 1200);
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
  append(`<h3 class="big">${esc(x.name)}</h3>${label(x.who)}${para(x.says)}<h3>The catch</h3>${para(C.stanceProblem[s])}${cta("See your result", "res")}`, { res: resultPage });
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
  chapter(8, "space"); void music("result", { at: 0, fade: 5 });
  frameChain();
  if (innerWidth / innerHeight < 0.8) SP.con.visible = false;   // on a phone the card already shows it, and the labels would sit behind the text
  gsap.to(SP.rig, { dist: SP.rig.dist + 4, duration: D(10), ease: "power1.out" });
  const x = C.stances[st.stance!], E = C.endings[st.ending!];
  const t = tensions();
  await show(`${label(C.result.head)}<h1 class="title stance"><span>${esc(x.name)}</span></h1>${label(x.who)}<p class="body dim">Making your breakdown\u2026</p>`, {}, "wide");
  await wait(1.2);
  const url = await makeCard({
    stance: x.name, who: x.who, says: x.says,
    belief: C.beliefs[st.belief!], chain: st.chain, ending: E.name, camp: E.camp,
    nodes: chainNodes.map((n) => SP.project(n.pos)), view: { w: innerWidth, h: innerHeight },
    dream: st.dreamRight ? "Spotted the dream" : "Fooled by the dream", sure: st.sureAwake ? "Sure I'm awake" : "Not sure I'm awake",
    math: st.mathTyped ?? "5", cave: st.believed ? "Believed the one who got out" : "Didn't believe the one who got out", sun: st.sunWhy === "laws" ? "Trust the laws of physics" : st.sunWhy === "past" ? "It has always risen" : "No reason. Habit.", mooreYes: !!st.mooreYes, waxYes: !!st.waxYes, tensions: t,
    sky: SP.snapshot(),
  });
  await show(
    `${label(C.result.head)}<h1 class="title stance"><span>${esc(x.name)}</span></h1>${label(x.who)}
     <img class="card" src="${url}" alt="Your breakdown: ${esc(x.name)}, ${esc(E.name)}, ${esc(C.card.score(t.length))}." />
     <h3>${esc(C.tensions.head)}</h3>${t.length ? `<ul class="tensions">${t.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>` : para(C.tensions.none)}
     <div class="row"><a class="cta" download="how-do-you-know.png" href="${url}"><span>Save your breakdown</span></a><button class="quiet" data-act="again">${esc(C.result.again)}</button></div>
     <details class="sources"><summary>${esc(C.result.sources)}</summary><ul>${C.sources.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>
     <p class="dim">${C.credits.map((c) => esc(c)).join("<br>")}</p></details>`,
    { again: () => location.reload() },
    "wide",
  );
}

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
 * The black before the film. When the sky has loaded, the loader asks for one click (browsers only allow sound
 * after a click), and that click starts the music and the opening titles.
 */
async function gate() {
  const loader = $("#loader"), box = $("#enterbox"), enter = $<HTMLButtonElement>("#enter"), quiet = $<HTMLButtonElement>("#quiet");
  await wait(0.5);
  loader.classList.add("ready"); box.hidden = false; enter.focus({ preventScroll: true });
  gsap.fromTo(box.children, { opacity: 0, y: 10, filter: "blur(6px)" }, { opacity: 1, y: 0, filter: "blur(0px)", duration: D(1.4), ease: "power2.out", stagger: D(0.25) });
  // the sound has to be started inside the click itself, before anything is awaited
  const started = await new Promise<{ p?: Promise<void> }>((res) => {
    enter.addEventListener("click", () => { muted = false; res({ p: sound.start() }); }, { once: true });
    quiet.addEventListener("click", () => { muted = true; res({}); }, { once: true });
  });
  enter.disabled = quiet.disabled = true;
  await started.p; syncSoundBtn();
  gsap.to(box, { opacity: 0, duration: D(0.6) });
  veil.style.opacity = "1"; gsap.to(loader, { opacity: 0, duration: D(1.2), ease: "power2.inOut", onComplete: () => loader.remove() });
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
  Object.assign(rig, { dist: 60, offset: 0, pitch: -0.10, drift: 0.4 }); rig.target.set(0, 0, 0); SP.starsDim.value = 0.10; SP.skyDim.value = 0.05; R.edge.value = 1.42; R.amt.value = 0; R.zoom.value = 1.05;
  by.textContent = C.intro.by;
  // each letter moves by itself, but the letters of a word stay together, so a narrow screen breaks the line between words
  big.innerHTML = C.intro.title.join(" ").split(" ").map((w) => `<span>${[...w].map((c) => `<b>${esc(c)}</b>`).join("")}</span>`).join("");
  const chars = big.querySelectorAll("b");
  await Promise.race([R.film.ready, wait(6)]); SP.rest();
  // the strings come in 13.7 seconds into the piece; starting it 2.4 seconds in puts the title at 11.3
  await music("opening", { at: 2.4, fade: 1.2 });
  R.film.play(0); void lift(3.0, 0);
  let skipped = false; const skip = () => { skipped = true; };
  const listen = gsap.delayedCall(1.2, () => { addEventListener("pointerdown", skip); addEventListener("keydown", skip); });
  const tl = gsap.timeline()
    .to(R.amt, { value: 1, duration: D(3.5), ease: "power1.out" }, 0)
    .to(R.edge, { value: 0.80, duration: D(11.6), ease: "sine.out" }, 0.2).to(R.edge, { value: 0.765, duration: D(7), ease: "sine.inOut" }, 11.8)
    .to(R.zoom, { value: 1.0, duration: D(18), ease: "none" }, 0)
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
    tl.kill(); gsap.to([by, chars], { opacity: 0, duration: D(0.4) }); gsap.to(R.edge, { value: 1.75, duration: D(1.6), ease: "power2.inOut" });
    gsap.to([SP.starsDim, SP.skyDim], { value: 1, duration: D(1.6) }); gsap.to(rig, { pitch: 0.12, dist: 18, offset: 1, duration: D(2), ease: "power2.inOut" });
  }
  gsap.delayedCall(D(3), () => { R.amt.value = 0; R.film.free(); rig.drift = 1; });
  document.body.classList.remove("cinema");
  gsap.to([story, ".top", "#scrim"], { opacity: 1, duration: D(1.2), delay: D(0.4) });
}

async function boot() {
  const pct = $("#pct");
  // one honest bar for everything: the sky, the room (built and drawn once, unseen), and the orchestra
  const part = { sky: 0, room: 0, sound: 0 }, fill = $("#ldfill");
  const show = () => { fill.style.transform = `scaleX(${part.sky * 0.25 + part.room * 0.45 + part.sound * 0.3})`; };
  THREE.DefaultLoadingManager.onProgress = (_u, done, total) => { part.sky = Math.max(part.sky, Math.min(1, done / Math.max(1, total))); show(); };
  let skyIn!: () => void; const skyReady = new Promise<void>((r) => (skyIn = r));
  try {
    SP = buildSpace(spaceCanvas, () => skyIn());
  } catch (err) {
    console.error(err);
    $("#loader").innerHTML = `<p class="label">This needs WebGL, which this browser doesn't have turned on.</p>`;
    return;
  }
  SP.onFrame(placeHotspots);
  buildHands(SP.scene, SP.camera, SP.renderer).then((h) => { HANDS = h; SP.onFrame((t) => h.update(t)); if (TESTING) Object.assign(window, { __H: h }); });
  const orchestra = sound.prepare().catch((e) => console.warn("sound unavailable", e)).then(() => { part.sound = 1; show(); });
  await skyReady;
  void pct;
  canvas.style.visibility = "hidden"; worldCanvas.style.visibility = "hidden"; W = buildWorld(worldCanvas);
  S = await buildStage(canvas, (p) => { part.room = p * 0.8; show(); });
  S.pause(true);
  await S.warm();                                                     // nothing is left to build or decode once the film starts
  part.room = 1; show();
  roomLoaded();
  await Promise.race([orchestra, new Promise((r) => setTimeout(r, 25000))]);
  gate();
  if (TESTING) Object.assign(window, { __S: S, __SP: SP, __W: W, __SHOTS: SHOTS, __st: () => st, __sound: sound, __go: { cogito, caveIntro, dreamIntro, demonIntro, tomorrowIntro, vatIntro, repliesIntro, resultPage, noMorning, caveFilm, pickBelief, set: (o: Partial<State>) => Object.assign(st, o), chain: (t: string[]) => { chainNodes = t.map((x, i) => { const nd = SP.addNode(x, new THREE.Vector3(i * 1.3 - 2, Math.sin(i) * 1.2 + i * 0.5, 0), { root: !i }); SP.ignite(nd); return nd; }); } }, __cave: () => CAVE, __earth: () => EARTH });
}
boot();
