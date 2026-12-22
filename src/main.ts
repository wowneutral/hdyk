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
import type { Cue } from "./score";
import { makeCard } from "./card";
import { buildSpace, type StarNode } from "./space";
import { buildHands } from "./hands";
import { mountApple } from "./apple";

// ====================================================================== setup

const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!;
const canvas = $<HTMLCanvasElement>("#gl");
const spaceCanvas = $<HTMLCanvasElement>("#space");
const story = $("#story");
const rail = $("#rail");
const hot = $("#hot");
const veil = $("#veil");
const pain = $("#pain");
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
const sound = new Sound();
gsap.ticker.lagSmoothing(0);   // keep story timing honest even if a frame stalls
const D = (s: number) => (reduce.matches ? 0.001 : s);
const wait = (s: number) => new Promise((r) => setTimeout(r, reduce.matches ? 0 : s * 1000));
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

type Stage = Awaited<ReturnType<typeof buildStage>>;
let S!: Stage;
let SP!: ReturnType<typeof buildSpace>;
let HANDS: Awaited<ReturnType<typeof buildHands>> | null = null;
let roomLoaded!: () => void;
const roomReady = new Promise<void>((r) => (roomLoaded = r));

type State = {
  belief?: C.Belief; chain: string[]; ending?: C.Ending; dreamLeft: boolean; dreamRight?: boolean; sureAwake?: boolean; stance?: C.Stance;
  mathTyped?: string; claims?: boolean[]; mooreYes?: boolean; waxYes?: boolean; seminar?: boolean; maxStake?: number;
};
let st: State = { chain: [], dreamLeft: false };

// ====================================================================== the text layer

const CHAPTERS = ["Sure", "Reasons", "Dream", "Demon", "Vat", "Ways out"];
const ROMAN = ["I", "II", "III", "IV", "V", "VI"];
function chapter(n: number, theme: "space" | "ember" | "dream" | "ink" | "vat" = "space") {
  if (n !== 1) document.documentElement.style.setProperty("--squeeze", "75");
  rail.innerHTML = CHAPTERS.map((c, i) => `<li class="${i < n ? "done" : ""}"${i === n ? ' aria-current="step"' : ""}><span>${ROMAN[i]}</span>${c}</li>`).join("");
  rail.hidden = n < 0;
  document.body.dataset.theme = theme;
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
  sound.whoosh(1.5, { up: true, gain: 0.3 });
  await wait(0.5);
  story.innerHTML = ""; handlers = {};
  sound.score?.stab(n);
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
  if (key && act !== "start") sound.bell(el.classList.contains("cta") ? 0 : 1, 0.22);
  if (key) handlers[key](el);
});
// number keys pick choices
window.addEventListener("keydown", (e) => {
  if (!/^[1-4]$/.test(e.key) || e.metaKey || e.ctrlKey) return;
  const b = story.querySelectorAll<HTMLButtonElement>(".choices button:not(:disabled)")[+e.key - 1];
  b?.click();
});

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
      const f = story.querySelector<HTMLElement>("h1, h2");
      if (f) { f.tabIndex = -1; f.focus({ preventScroll: true }); }
      res();
    };
    if (!old.length) return swap();
    gsap.to(old, { opacity: 0, y: -10, duration: D(0.3), stagger: 0.02, ease: "power2.in", onComplete: swap });
  });
}
function append(html: string, h: Handlers = {}) {
  const box = story.querySelector(".in")!;
  const tmp = document.createElement("div"); tmp.innerHTML = html;
  const kids = Array.from(tmp.children) as HTMLElement[];
  kids.forEach((k) => box.appendChild(k));
  Object.assign(handlers, h);
  gsap.fromTo(kids, { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: D(0.8), stagger: D(0.07), ease: "power3.out" });
  requestAnimationFrame(() => story.scrollTo({ top: story.scrollHeight, behavior: reduce.matches ? "auto" : "smooth" }));
  const f = kids.find((k) => /H2|H3|P/.test(k.tagName)); if (f) { f.tabIndex = -1; f.focus({ preventScroll: true }); }
}
// when the text runs past the bottom of the panel, a small button says so, and scrolls down when pressed
const more = $<HTMLButtonElement>("#more");
function checkMore() {
  const left = story.scrollHeight - story.clientHeight - story.scrollTop;
  more.classList.toggle("on", left > 24 && getComputedStyle(story).opacity !== "0" && story.style.display !== "none");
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
function tweenFire(to: number, dur = 2.5) {
  const o = { v: S.room.state.fire };
  sound.setFire(to);
  return gsap.to(o, { v: to, duration: D(dur), ease: "power2.inOut", onUpdate: () => S.room.setFire(o.v) });
}
/** Move the space camera: where it looks, how far back it sits. */
function look(target: THREE.Vector3, dist: number, dur = 2.6, ease = "power2.inOut") {
  // on a tall phone screen, step back and lean right so the labels beside each star fit
  if (innerWidth / innerHeight < 0.8) { dist *= 1.5; target = target.clone().add(new THREE.Vector3(0.9, 0, 0)); }
  gsap.to(SP.rig.target, { x: target.x, y: target.y, z: target.z, duration: D(dur), ease, overwrite: true });
  return gsap.to(SP.rig, { dist, duration: D(dur), ease, overwrite: "auto" });
}

// ====================================================================== the two worlds: space, and Descartes' room

let world: "space" | "room" = "space";
/** Change the music under the scene. */
const music = (c: Cue) => sound.score?.cue(c);
async function toRoom() {
  if (world === "room") return;
  await roomReady;
  sound.whoosh(2.2, { up: false, gain: 0.4 }); music("room");
  setTimeout(() => sound.sfx("k_door_open_1", { volume: 0.35, rate: 0.8 }), 1100);
  await gsap.to(veil, { opacity: 1, duration: D(1.1) }).then();
  world = "room";
  SP.pause(true); S.pause(false);
  canvas.style.visibility = "visible"; spaceCanvas.style.visibility = "hidden";
  sound.setFire(1);
  S.rig.pos.set(...SHOTS.moon.pos); S.rig.target.set(...SHOTS.moon.target); S.rig.fov = SHOTS.moon.fov!;
  gsap.to(veil, { opacity: 0, duration: D(1.6), delay: 0.2 });
}
async function toSpace() {
  if (world === "space") return;
  sound.whoosh(2.2, { up: true, gain: 0.4 });
  await gsap.to(veil, { opacity: 1, duration: D(1.1) }).then();
  world = "space";
  S.pause(true); SP.pause(false);
  spaceCanvas.style.visibility = "visible"; canvas.style.visibility = "hidden";
  sound.setFire(0);
  gsap.to(veil, { opacity: 0, duration: D(1.6), delay: 0.2 });
}

// ====================================================================== intro: out among the stars

async function intro(seen = false) {
  st = { chain: [], dreamLeft: Math.random() < 0.5 };
  chapter(-1);
  if (!seen) { SP.rig.dist = 30; SP.rig.target.set(0, 0, 0); }
  look(new THREE.Vector3(0, 0, 0), 14, seen ? 4 : 9, seen ? "power2.inOut" : "power2.out");
  await show(
    `<p class="label">${esc(C.intro.kicker)}</p>
     <h1 class="title${seen ? " seen" : ""}"><span>${esc(C.intro.title[0])}</span> <span>${esc(C.intro.title[1])}</span></h1>
     ${C.intro.body.map((b) => para(b)).join("")}
     <p class="meta">${esc(C.intro.time)}</p>
     ${cta(C.intro.start, "start")}
     <p class="byline">${esc(C.intro.by)}</p>`,
    { start: async () => {
        sound.setFire(0);
        // bars in at once, so the click answers straight away while the instruments get ready
        document.body.classList.add("cinema");
        gsap.to([story, ".top"], { opacity: 0, duration: D(0.45), overwrite: true });
        
        // the opening: fall towards the Milky Way while the first title plays
        look(new THREE.Vector3(0, 0, 0), 9, 4.2, "power2.inOut");
        gsap.to(SP.rig, { yaw: SP.rig.yaw + 0.35, duration: D(4.2), ease: "power2.inOut" });
        await titleCard(0);
        music("stars");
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
  sound.swell(196, 3);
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
  look(c, Math.max(10, r * 1.9 + 5), 2.4);
}

/** The clicked answer floats up off the page while its star flies up into the sky. */
function launch(el: HTMLElement, text: string) {
  const t = el.querySelector(".t") as HTMLElement | null;
  if (t) gsap.to(t, { y: -90, opacity: 0, scale: 0.9, duration: D(0.9), ease: "power2.in" });
  const n = SP.addNode(text, nextSpot());
  const prev = chainNodes[chainNodes.length - 1];
  chainNodes.push(n);
  frameChain();
  sound.whoosh(2.3, { up: true, gain: 0.35 });
  { const n = chainNodes.length; setTimeout(() => { sound.score?.pluck(n); sound.star(0.55); }, D(2.15) * 1000); }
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
    sound.swell(98, 6); sound.whoosh(4, { up: true, gain: 0.35 });
    for (let i = 1; i <= 14; i++) {
      const n = SP.addNode(i < 5 ? "and how do you know that?" : "", last.pos.clone().addScaledVector(dir, i * 2.4 + i * i * 0.18), { temp: 9000 - i * 300 });
      n.text.fontSize = 0.2;
      SP.ignite(n, i * 0.2);
      extras.nodes.push(n); extras.links.push(SP.link(prev.pos, n.pos, 0.6));
      prev = n;
      await wait(0.15);
    }
    look(last.pos.clone().addScaledVector(dir, 12), 12, 4.5);
    await wait(4);
    frameChain();
  } else if (e === "circle") {
    // the last reason leans back on the first: the constellation closes into a loop
    extras.links.push(SP.link(last.pos, root.pos, 1.6));
    sound.swell(131, 4); sound.score?.pluck(0); sound.star(0.6);
    gsap.to(SP.rig, { yaw: SP.rig.yaw + Math.PI * 0.9, duration: D(9), ease: "power1.inOut" });
    await wait(3);
  } else {
    // you stop: the last star swells into a bedrock star everything else hangs from
    gsap.to((last.glow.material as THREE.ShaderMaterial).uniforms.uSize, { value: 3, duration: D(1.6), ease: "power3.out" });
    SP.flare(last); sound.swell(82, 4); sound.sfx("k_low_frequency_explosion_001", { volume: 0.3 });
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
     ${cta("Next: the dream", "next")}`,
    {
      o: async (el) => {
        const k = el.dataset.act!.split(":")[1] as C.Ending;
        (el as HTMLButtonElement).disabled = true;
        $("#otherOut").insertAdjacentHTML("beforeend", `<div class="other"><p class="label">${esc(C.endings[k].camp)}</p>${para(C.endings[k].problem)}</div>`);
        await actEnding(k);
      },
      next: async () => { await toRoom(); clearExtras(); dreamIntro(); },
    }, "wide",
  );
  story.querySelectorAll<SVGGeometryElement>("svg.tri .p").forEach((p, i) => {
    const len = p.getTotalLength?.() ?? 400;
    gsap.fromTo(p, { strokeDasharray: len, strokeDashoffset: len }, { strokeDashoffset: 0, duration: D(1.6), delay: 0.4 + i * 0.15, ease: "power2.inOut",
      onComplete: () => { if (p.classList.contains("dash")) (p as SVGElement).style.strokeDasharray = "4 7"; } });
  });
}

// ====================================================================== III. the dream: reality checks, then two live rooms side by side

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
  chapter(2, "dream");
  await titleCard(2);
  shot(SHOTS.dream, 3);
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
    sound.setDream(0.8); sound.sfx("k_cloth_1", { volume: 0.4, rate: 0.6 }); music("dream");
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
          sound.sfx("k_metal_click", { volume: 0.5, rate: 1.4 }); setTimeout(() => sound.sfx("k_metal_click", { volume: 0.5, rate: 1.25 }), 1000);
          await wait(1.9);
          out.innerHTML = para(dreaming ? K.clock.dream : K.clock.awake);
        } else {
          shot(SHOTS.paper, 1.8);
          await wait(1.4);
          const a = S.room.readPage(); sound.sfx("k_book_flip_1", { volume: 0.5 });
          await wait(1.2);
          const b = S.room.readPage(); sound.sfx("k_book_flip_2", { volume: 0.5 });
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
      sound.whoosh(1.4, { up: false, gain: 0.35 });
    } else {
      gsap.fromTo(pain, { opacity: 0.85 }, { opacity: 0, duration: D(1.2), ease: "power2.out" });
      sound.whoosh(0.5, { up: false, gain: 0.25 });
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
          gsap.to(S.fx.amounts.dream, { value: 0, duration: D(1.6) }); sound.setDream(0); music("room");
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
        sound.setDream(1); sound.sfx("k_cloth_1", { volume: 0.4, rate: 0.6 }); music("dream");
        await wait(1.5);
        dreamReveal();
      },
    },
  );
}

async function dreamReveal() {
  await show(
    `${label(st.dreamRight ? "Caught it" : "Fooled")}<h2>${esc(st.dreamRight ? C.dreamExtra.right : C.dreamExtra.wrong)}</h2>
     ${para(C.dream.tells)}${para(C.dream.point)}${quote(C.dream.quote2, C.dream.cite2)}
     <h3>${esc(C.dream.ask2)}</h3>${choices([{ text: C.dream.yes, act: "s:yes" }, { text: C.dream.no, act: "s:no" }])}`,
    {
      s: (el) => {
        st.sureAwake = el.dataset.act === "s:yes";
        disable(".choices button");
        gsap.to(S.fx.amounts.dream, { value: 0, duration: D(2.4), ease: "power2.inOut", onComplete: () => { S.fx.split.dreamFull = false; } });
        sound.setDream(0); sound.whoosh(1.8, { up: true, gain: 0.3 }); music("room");
        append(`${para(st.sureAwake ? C.dreamExtra.sureYes : C.dreamExtra.sureNo)}${cta("Next: the demon", "next")}`, { next: demonIntro });
      },
    },
  );
}

// ====================================================================== IV. the demon: it changes your answer, then the room

const BURN_ORDER = ["chair", "table", "apple", "rug", "painting", "clock", "bust", "goblets", "cabinet", "fire"];

async function demonIntro() {
  chapter(3, "ember");
  await titleCard(3);
  shot(SHOTS.demon, 3);
  if (sound.score) sound.score.tension = 0;
  music("demon");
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
    let i = 0;
    const flick = setInterval(() => { input.value = String(Math.floor(Math.random() * 10)); sound.sfx("k_metal_click", { volume: 0.3, rate: 1.6 + Math.random() * 0.6 }); if (++i > 7) { clearInterval(flick); input.value = shown; input.classList.add("wrong"); } }, 70);
    S.fx.amounts.glitch.value = 1; gsap.to(S.fx.amounts.glitch, { value: 0, duration: D(0.9), ease: "steps(5)" });
    setTimeout(() => {
      const steps = C.demon.steps.map((s, i) => `<li><button class="doubt" data-act="d:${i}" ${i ? "disabled" : ""}><span class="n">${i + 1}</span><span class="t">${esc(s.button)}</span></button><span class="gone">${esc(s.line)}</span></li>`).join("");
      append(`${para(C.math.after(typed, shown))}${para(C.math.note, "dim")}${para(C.demon.ask)}<ol class="doubts">${steps}</ol>`, {
        d: async (el) => {
          const k = +el.dataset.act!.split(":")[1];
          (el as HTMLButtonElement).disabled = true;
          el.parentElement!.classList.add("done");
          await doubt(k);
          const next = story.querySelector<HTMLButtonElement>(`[data-act="d:${k + 1}"]`);
          if (next) { next.disabled = false; next.focus(); return; }
          cogito();
        },
      });
    }, 700);
  });
}

async function doubt(i: number) {
  const R = S.room;
  if (sound.score) sound.score.tension = (i + 1) / 4;
  if (i === 0) {
    tweenFire(0, 3); sound.whoosh(2.4, { up: false, gain: 0.25 });
    gsap.to((R.beam.material as THREE.ShaderMaterial).uniforms.uAmount, { value: 1.6, duration: D(3) });
    await wait(1.8);
  } else if (i === 1) {
    BURN_ORDER.forEach((k, j) => { const u = R.dissolves[k]; if (u) gsap.to(u, { value: 1, duration: D(1.8), delay: D(j * 0.28), ease: "power1.in" }); });
    sound.swell(73, 5); sound.whoosh(3, { up: true, gain: 0.3 });
    await wait(2.4);
  } else if (i === 2) {
    document.body.dataset.theme = "ink";
    R.lights.hemi.color.set(0xffffff); R.lights.hemi.groundColor.set(0x6a6a6a);
    gsap.to(R.hemiBase, { v: 2.8, duration: D(1.2) });
    R.dust.points.visible = false; R.beam.visible = false;
    gsap.to(S.fx.amounts.ink, { value: 1, duration: D(1.8), ease: "power2.inOut" });
    sound.sfx("k_book_flip_1", { volume: 0.5, rate: 0.6 });
    await wait(1.6);
  } else {
    const cl = S.cloud;
    cl.points.visible = true; cl.u.uShow.value = 1;
    gsap.to(S.fx.amounts.ink, { value: 0, duration: D(0.8) });
    R.arch.visible = false; R.sky.visible = false; R.state.moonOn = false; R.beam.visible = false; R.dust.points.visible = false;
    R.hemiBase.v = 0.45; R.lights.hemi.color.set(0x29324a); R.lights.hemi.groundColor.set(0x120c08);
    sound.setDrone(2.2); sound.swell(55, 8); sound.whoosh(5, { up: false, gain: 0.3 });
    shot(SHOTS.void, 6, "power2.inOut");
    gsap.to(cl.u.uScatter, { value: 1, duration: D(2.6), ease: "sine.inOut" });
    gsap.to(cl.u.uCollapse, { value: 1, duration: D(5.5), delay: D(1.6), ease: "power2.in" });
    gsap.to((S.cogito.material as THREE.ShaderMaterial).uniforms.uAmount, { value: 1, duration: D(3), delay: D(4.6), ease: "power2.out" });
    setTimeout(() => sound.sfx("k_low_frequency_explosion_001", { volume: 0.4, rate: 0.8 }), D(5) * 1000);
    await wait(6.4);
    cl.points.visible = false;
  }
}

/**
 * "I think." Played like a film: the story steps aside, black bars come in, the last light becomes a star,
 * and the camera pulls back past your constellation, past the whole sky, until the galaxy is a speck of light
 * and the music builds. Then everything cuts to silence, and one line is left.
 */
async function cogito() {
  const C2 = C.cinema;
  document.body.classList.add("cinema");
  gsap.to([story, ".top", "#scrim"], { opacity: 0, duration: D(1.2) });
  await wait(1.2);
  const cut = sound.cinematic(20);
  // into space, at the light, so close it fills nothing but the middle of the screen
  await gsap.to(veil, { opacity: 1, duration: D(0.6) }).then();
  world = "space"; S.pause(true); SP.pause(false);
  spaceCanvas.style.visibility = "visible"; canvas.style.visibility = "hidden";
  SP.skyDim.value = 0; SP.starsDim.value = 0; SP.galaxy.amt.value = 0; SP.con.visible = false; SP.sky.visible = true;
  (SP.you.material as THREE.ShaderMaterial).uniforms.uAmt.value = 1;
  SP.rig.drift = 0;
  gsap.to(veil, { opacity: 0, duration: D(0.8) });
  const cap = $("#caption");
  const line = (s: string, at: number, hold = 2.6) => gsap.timeline({ delay: D(at) })
    .call(() => { cap.textContent = s; })
    .fromTo(cap, { opacity: 0, y: 10, filter: "blur(8px)" }, { opacity: 1, y: 0, filter: "blur(0px)", duration: D(1.0), ease: "power2.out" })
    .to(cap, { opacity: 0, filter: "blur(6px)", duration: D(0.8) }, `+=${hold}`);
  const center = SP.galaxy.center;
  // one unbroken pull back. Distance grows by the same factor every second, which is what makes a zoom from a
  // star to a galaxy feel like a single move; a gentle ease at each end takes the jolt out.
  const youU = (SP.you.material as THREE.ShaderMaterial).uniforms;
  const NEAR = 1, FAR = 2550, pull = { p: 0 };
  const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const place = () => {
    const d = NEAR * Math.pow(FAR / NEAR, pull.p);
    SP.rig.dist = d;
    youU.uDisc.value = Math.max(0.004, 0.36 / d);                     // the star shrinks as it really would
    youU.uScale.value = 1 - 0.62 * ss(300, FAR, d);
    SP.starsDim.value = ss(1.6, 6, d) * (1 - ss(60, 170, d));
    SP.skyDim.value = ss(1.8, 12, d) * (1 - ss(120, 900, d));         // our own sky melts into the galaxy it is part of
    SP.galaxy.amt.value = ss(260, 1500, d);
    const g = ss(90, FAR, d);
    SP.rig.target.set(center.x * 0.86 * g, center.y * 0.86 * g, center.z * 0.86 * g);
    SP.rig.pitch = 0.06 + 0.92 * ss(20, 1100, d);
  };
  place();
  const yaw0 = SP.rig.yaw;
  gsap.to(pull, { p: 1, duration: D(20.5), ease: "sine.inOut", onUpdate: place });
  gsap.to(SP.rig, { yaw: yaw0 + 0.9, duration: D(20.5), ease: "sine.inOut" });
  line(C2.lines[0], 1.0); line(C2.lines[1], 5.2); line(C2.lines[2], 9.0); line(C2.lines[3], 13.2, 2.2); line(C2.lines[4], 16.6, 1.6);
  await wait(20);
  // the cut: silence and black, then the one thing left
  cut();
  veil.style.opacity = "1";
  await wait(1.1);
  sound.boom();
  const think = $("#think");
  think.innerHTML = `<span>${esc(C2.think)}</span><small>${esc(C2.am)}</small>`;
  gsap.fromTo(think, { opacity: 0, scale: 1.08, filter: "blur(0px)" }, { opacity: 1, scale: 1, duration: D(2.2), ease: "power3.out" });
  gsap.fromTo(think.querySelector("small"), { opacity: 0 }, { opacity: 1, duration: D(2), delay: D(2.4) });
  await wait(4.5);
  gsap.to(veil, { opacity: 0, duration: D(4) });
  setTimeout(() => music("stars"), 3000);
  gsap.to(SP.rig, { yaw: SP.rig.yaw + 0.6, duration: D(60), ease: "none" });
  await wait(2.5);
  gsap.to(think, { opacity: 0, filter: "blur(14px)", duration: D(1.6) });
  await wait(1.7);                                                  // the line is gone before the page comes back
  document.body.classList.remove("cinema");
  await show(`${label("Meditation II")}<h2>${esc(C.demon.left)}</h2>${quote(C.demon.quote2, C.demon.cite2)}${para(C.demonExtra.cogito)}${para(C.demon.next, "dim")}${cta(C.demonExtra.onward, "next")}`,
    { next: vatIntro });
  gsap.to([story, ".top", "#scrim"], { opacity: 1, duration: D(1.2) });
}

// ====================================================================== V. the vat: the room was a simulation, fed to a brain in a jar

function restoreRoom() {
  const R = S.room;
  R.arch.visible = true; R.sky.visible = true; R.beam.visible = true; R.dust.points.visible = true; R.state.moonOn = true; R.hemiBase.v = 0.45;
  Object.values(R.dissolves).forEach((u) => (u.value = 0));
  (S.cogito.material as THREE.ShaderMaterial).uniforms.uAmount.value = 0;
  S.cloud.u.uScatter.value = 0; S.cloud.u.uCollapse.value = 0;
  (R.beam.material as THREE.ShaderMaterial).uniforms.uAmount.value = 1;
  R.setFire(1); sound.setFire(1); sound.setDrone(1);
  S.renderer.shadowMap.needsUpdate = true;
}

async function vatIntro() {
  chapter(4, "vat");
  await titleCard(4);
  music("room");
  await gsap.to(veil, { opacity: 1, duration: D(0.9) }).then();
  // back from the galaxy into the room
  SP.con.visible = true; SP.galaxy.amt.value = 0; SP.sky.visible = true; SP.stars.points.visible = true; SP.skyDim.value = 1; SP.starsDim.value = 1; SP.rig.pitch = 0.12; SP.rig.drift = 1;
  (SP.you.material as THREE.ShaderMaterial).uniforms.uAmt.value = 0;
  world = "room"; SP.pause(true); S.pause(false);
  canvas.style.visibility = "visible"; spaceCanvas.style.visibility = "hidden";
  restoreRoom();
  S.rig.pos.set(...SHOTS.home.pos); S.rig.target.set(...SHOTS.home.target); S.rig.fov = SHOTS.home.fov!;
  gsap.to(veil, { opacity: 0, duration: D(1.2), delay: 0.2 });
  await show(`${label("Putnam, 1981")}<h2>${esc(C.lab.scan)}</h2>`, {}, "hud");
  await wait(1.6);
  // the scan: a line sweeps down the room and leaves a simulation behind it
  sound.whoosh(2.6, { up: false, gain: 0.3 }); sound.setVat(0.6);
  gsap.to(S.fx.amounts.scan, { value: 1, duration: D(2.6), ease: "power1.inOut" });
  for (let i = 0; i < 6; i++) setTimeout(() => { S.fx.amounts.glitch.value = 0.6 + Math.random() * 0.4; gsap.to(S.fx.amounts.glitch, { value: 0, duration: 0.25 }); if (i % 3 === 0) sound.sfx("k_low_frequency_explosion_001", { volume: 0.35, rate: 0.6 }); }, D(1.2 + i * 0.35) * 1000);
  await wait(3.2);
  S.fx.amounts.glitch.value = 1;
  await gsap.to(veil, { opacity: 1, duration: D(0.35) }).then();
  // cut to the lab
  S.fx.amounts.scan.value = 0; S.fx.amounts.glitch.value = 0;
  S.vat.lab.visible = true; S.vat.amount.value = 0; S.scene.environment = S.envLab; S.scene.environmentIntensity = 0.17; S.renderer.shadowMap.needsUpdate = true;
  scene().background = new THREE.Color(0x010304);
  S.rig.pos.set(...SHOTS.vatBrain.pos); S.rig.target.set(...SHOTS.vatBrain.target); S.rig.fov = SHOTS.vatBrain.fov!;
  gsap.to(veil, { opacity: 0, duration: D(1.6), delay: 0.2 });
  sound.setFire(0.25); sound.setVat(1); music("lab"); sound.sfx("k_force_field_000", { volume: 0.3, rate: 0.7 });
  gsap.to(S.vat.amount, { value: 1, duration: D(2.5), delay: D(3) });
  shot(SHOTS.vat, 7, "power2.inOut");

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
        if (innerWidth / innerHeight < 0.8) { const h = SHOTS.vatHolo, k = 1.9; shot({ ...h, pos: h.pos.map((v, i) => h.target[i] + (v - h.target[i]) * k) as [number, number, number] }, 1.6); }
        else shot(SHOTS.vatHolo, 1.6);
        const tl = S.vat.signal();
        el.classList.add("sent"); setTimeout(() => el.classList.remove("sent"), 900);
        tl.add(() => {
          if (k === "fire") { sig.fire = !sig.fire; tweenFire(sig.fire ? 1 : 0, 1.6); }
          if (k === "day") { sig.day = !sig.day; S.room.dress.wx.dayT = sig.day ? 1 : 0; }
          if (k === "rain") { sig.rain = !sig.rain; S.room.dress.wx.rainT = sig.rain ? 1 : 0; sound.setRain(sig.rain ? 1 : 0); }
          if (k === "pain") { S.vat.pain(); sound.swell(62, 2.5, [1, 1.06]); gsap.fromTo(pain, { opacity: 0.6 }, { opacity: 0, duration: 1.4 }); }
          if (k !== "pain") el.querySelector("span:last-child")!.textContent = L.signals[k][(k === "fire" ? !sig.fire : k === "day" ? sig.day : sig.rain) ? 1 : 0];
        });
        if (tried.size === 2) append(`${para(L.signalsNote)}${para(L.twist, "dim")}${cta(L.puzzle, "puzzle")}`, { puzzle: vatPuzzle });
      },
    },
    "hud",
  );
}

async function vatPuzzle() {
  shot(SHOTS.vatClose, 3);
  // put the room back the way it was
  S.room.dress.wx.dayT = 0; S.room.dress.wx.rainT = 0; sound.setRain(0); if (S.room.state.fire < 1) tweenFire(1, 1);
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
        sound.sfx("k_force_field_000", { volume: 0.25, rate: 0.5 }); S.vat.signal(new THREE.Color(2, 2, 2));
        const lead = falses.length === 0 ? C.vat.clash : falses.length === 1 ? C.vat.fine.replace("Here's who else gave up the same one.", "Below, see who else took the same way out.") : C.vatExtra.many;
        append(`${para(lead)}${cta(C.lab.next, "next")}`, { next: repliesIntro });
      },
    },
    "hud",
  );
}
const scene = () => S.scene;

// ====================================================================== VI. three ways out: try each reply

async function repliesIntro() {
  chapter(5, "space");
  music("out");
  await toSpace();
  await titleCard(5);
  S.vat.lab.visible = false; S.vat.amount.value = 0; sound.setVat(0); S.scene.environment = S.envRoom; S.scene.environmentIntensity = 0.28;
  scene().background = new THREE.Color(0x020203);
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
    sound.score?.pluck(raised ? 4 : 2);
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
    lastI = i; sound.bell(i + 1, 0.35);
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
  sound.swell(131, 5, [1, 1.25, 1.5]);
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
  return t;
}

async function resultPage() {
  chapter(6, "space");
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
    math: st.mathTyped ?? "5", mooreYes: !!st.mooreYes, waxYes: !!st.waxYes, tensions: t,
    sky: SP.snapshot(),
  });
  await show(
    `${label(C.result.head)}<h1 class="title stance"><span>${esc(x.name)}</span></h1>${label(x.who)}
     <img class="card" src="${url}" alt="Your breakdown: ${esc(x.name)}, ${esc(E.name)}, ${esc(C.card.score(t.length))}." />
     <h3>${esc(C.tensions.head)}</h3>${t.length ? `<ul class="tensions">${t.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>` : para(C.tensions.none)}
     <div class="row"><a class="cta" download="how-do-you-know.png" href="${url}"><span>Save your breakdown</span></a><button class="quiet" data-act="again">${esc(C.result.again)}</button></div>
     <details class="sources"><summary>${esc(C.result.sources)}</summary><ul>${C.sources.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>
     <p class="dim">The sky is NASA's Deep Star Map (NASA Goddard Scientific Visualization Studio, Gaia DR2: ESA/Gaia/DPAC). The room is built from CC0 models and textures from Poly Haven. Interface sounds by Kenney (CC0).</p></details>`,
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
  gsap.to(loader, { opacity: 0, duration: D(1.8), ease: "power2.inOut", onComplete: () => loader.remove() });
  gsap.to(veil, { opacity: 0, duration: D(2.5), delay: 0.3 });
  await opening();
  intro(true);
}

/** Opening titles over a slow fall towards the stars: the byline, then the title, on the first chord. */
async function opening() {
  const op = $("#opening"), by = op.querySelector<HTMLElement>(".by")!, big = op.querySelector<HTMLElement>(".big")!;
  document.body.classList.add("cinema");
  gsap.set([story, ".top"], { opacity: 0 });
  SP.rig.dist = 90; SP.rig.target.set(0, 0, 0);
  look(new THREE.Vector3(0, 0, 0), 16, 13, "power2.out");
  gsap.to(SP.rig, { yaw: SP.rig.yaw + 0.5, duration: D(13), ease: "power1.inOut" });
  music("stars");
  by.textContent = C.intro.by;
  big.innerHTML = [...`${C.intro.title[0]} ${C.intro.title[1]}`].map((c) => `<b>${c === " " ? "&nbsp;" : esc(c)}</b>`).join("");
  const chars = big.querySelectorAll("b");
  const youU = (SP.you.material as THREE.ShaderMaterial).uniforms;
  let skipped = false;
  const skip = () => { skipped = true; };
  addEventListener("pointerdown", skip); addEventListener("keydown", skip);
  const tl = gsap.timeline()
    .fromTo(by, { opacity: 0, letterSpacing: "0.9em" }, { opacity: 1, letterSpacing: "0.5em", duration: D(2.4), ease: "power2.out" }, 1.0)
    .to(by, { opacity: 0, duration: D(1.2), ease: "power2.in" }, 4.4)
    .call(() => sound.score?.stab(0), [], 5.5)
    // a far sun flares up behind the title on the chord, and fades as the title goes
    .fromTo(youU.uAmt, { value: 0 }, { value: 0.9, duration: D(2.5), ease: "power2.out" }, 5.9)
    .set(youU.uScale, { value: 1 }, 5.8)
    .fromTo(youU.uDisc, { value: 0.02 }, { value: 0.075, duration: D(7), ease: "power1.out" }, 5.9)
    .to(youU.uAmt, { value: 0, duration: D(2.2), ease: "power2.in" }, 10.6)
    .fromTo(chars, { opacity: 0, yPercent: 40, filter: "blur(18px)" }, { opacity: 1, yPercent: 0, filter: "blur(0px)", duration: D(1.6), ease: "power3.out", stagger: D(0.055) }, 6.1)
    .to(chars, { opacity: 0, yPercent: -20, filter: "blur(12px)", duration: D(1.1), ease: "power2.in", stagger: D(0.02) }, 10.8);
  await new Promise<void>((res) => { const iv = setInterval(() => { if (skipped || tl.progress() >= 1) { clearInterval(iv); res(); } }, 80); });
  removeEventListener("pointerdown", skip); removeEventListener("keydown", skip);
  if (tl.progress() < 1) { tl.kill(); gsap.to([by, chars], { opacity: 0, duration: D(0.4) }); gsap.to(youU.uAmt, { value: 0, duration: D(0.6) }); }
  document.body.classList.remove("cinema");
  gsap.to([story, ".top"], { opacity: 1, duration: D(1.2), delay: D(0.6) });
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
  buildHands(SP.scene, SP.camera, SP.renderer).then((h) => { HANDS = h; SP.onFrame((t) => h.update(t)); if (import.meta.env.DEV) Object.assign(window, { __H: h }); });
  const orchestra = sound.prepare().catch((e) => console.warn("sound unavailable", e)).then(() => { part.sound = 1; show(); });
  await skyReady;
  void pct;
  canvas.style.visibility = "hidden";
  S = await buildStage(canvas, (p) => { part.room = p * 0.8; show(); });
  S.pause(true);
  await S.warm();                                                     // nothing is left to build or decode once the film starts
  part.room = 1; show();
  roomLoaded();
  await Promise.race([orchestra, new Promise((r) => setTimeout(r, 25000))]);
  gate();
  if (import.meta.env.DEV) Object.assign(window, { __S: S, __SP: SP, __SHOTS: SHOTS, __st: () => st, __cogito: cogito });
}
boot();
