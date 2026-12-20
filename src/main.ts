import "@fontsource/tilt-warp/400.css";
import "@fontsource/atkinson-hyperlegible/400.css";
import "@fontsource/atkinson-hyperlegible/400-italic.css";
import "@fontsource/atkinson-hyperlegible/700.css";
import "./style.css";
import * as THREE from "three";
import gsap from "gsap";
import * as C from "./copy";
import { buildStage, SHOTS, type Shot } from "./stage";
import { Sound } from "./audio";
import { buildSpace, type StarNode } from "./space";

// ====================================================================== setup

const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!;
const canvas = $<HTMLCanvasElement>("#gl");
const spaceCanvas = $<HTMLCanvasElement>("#space");
const story = $("#story");
const rail = $("#rail");
const hot = $("#hot");
const veil = $("#veil");
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
const sound = new Sound();
gsap.ticker.lagSmoothing(0);   // keep story timing honest even if a frame stalls
const D = (s: number) => (reduce.matches ? 0.001 : s);
const wait = (s: number) => new Promise((r) => setTimeout(r, reduce.matches ? 0 : s * 1000));
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

type Stage = Awaited<ReturnType<typeof buildStage>>;
let S!: Stage;
let SP!: ReturnType<typeof buildSpace>;
let roomLoaded!: () => void;
const roomReady = new Promise<void>((r) => (roomLoaded = r));

type State = { belief?: C.Belief; chain: string[]; ending?: C.Ending; dreamLeft: boolean; dreamRight?: boolean; sureAwake?: boolean; stance?: C.Stance };
let st: State = { chain: [], dreamLeft: false };

// ====================================================================== the text layer

const CHAPTERS = ["Sure", "Reasons", "Dream", "Demon", "Vat"];
const ROMAN = ["I", "II", "III", "IV", "V"];
function chapter(n: number, theme: "space" | "ember" | "dream" | "ink" | "vat" = "space") {
  if (n !== 1) document.documentElement.style.setProperty("--squeeze", "75");
  rail.innerHTML = CHAPTERS.map((c, i) => `<li class="${i < n ? "done" : ""}"${i === n ? ' aria-current="step"' : ""}><span>${ROMAN[i]}</span>${c}</li>`).join("");
  rail.hidden = n < 0;
  document.body.dataset.theme = theme;
}

type Handlers = Record<string, (el: HTMLElement) => void>;
let handlers: Handlers = {};
story.addEventListener("click", (e) => {
  const el = (e.target as HTMLElement).closest<HTMLElement>("[data-act]");
  if (!el || (el as HTMLButtonElement).disabled) return;
  const act = el.dataset.act!;
  const key = Object.keys(handlers).find((k) => act === k || act.startsWith(k + ":"));
  if (key) { sound.tick(520 + Math.random() * 260); handlers[key](el); }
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
async function toRoom() {
  if (world === "room") return;
  await roomReady;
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
  await gsap.to(veil, { opacity: 1, duration: D(1.1) }).then();
  world = "space";
  S.pause(true); SP.pause(false);
  spaceCanvas.style.visibility = "visible"; canvas.style.visibility = "hidden";
  sound.setFire(0);
  gsap.to(veil, { opacity: 0, duration: D(1.6), delay: 0.2 });
}

// ====================================================================== intro: out among the stars

async function intro() {
  st = { chain: [], dreamLeft: Math.random() < 0.5 };
  chapter(-1);
  SP.rig.dist = 30; SP.rig.target.set(0, 0, 0);
  look(new THREE.Vector3(0, 0, 0), 14, 9, "power2.out");
  await show(
    `<p class="label">${esc(C.intro.kicker)}</p>
     <h1 class="title"><span>${esc(C.intro.title[0])}</span> <span>${esc(C.intro.title[1])}</span></h1>
     ${C.intro.body.map((b) => para(b)).join("")}
     <p class="meta">${esc(C.intro.time)}</p>
     ${cta(C.intro.start, "start")}
     <p class="byline">${esc(C.intro.by)}</p>`,
    { start: () => { sound.start(); sound.setFire(0); syncSoundBtn(); pickBelief(); } },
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
    el.addEventListener("click", () => { sound.tick(700); choose(el.dataset.b as C.Belief); });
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
  sound.tick(880 + chainNodes.length * 40);
  return SP.rise(n, prev, D(2.4));
}

async function ask(step: number) {
  chapter(1);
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
  const last = chainNodes[chainNodes.length - 1], root = chainNodes[0];
  if (e === "regress") {
    // the questions never stop: a line of new stars runs off into deep space
    const dir = last.pos.clone().sub(chainNodes[chainNodes.length - 2].pos).normalize();
    let prev = last;
    sound.swell(98, 6);
    for (let i = 1; i <= 16; i++) {
      const n = SP.addNode(i < 6 ? "and how do you know that?" : "", last.pos.clone().addScaledVector(dir, i * 2.4 + i * i * 0.18), { temp: 9000 - i * 300 });
      n.text.fontSize = 0.2;
      SP.ignite(n, i * 0.22);
      SP.link(prev.pos, n.pos, 0.6);
      prev = n;
      await wait(0.16);
    }
    look(last.pos.clone().addScaledVector(dir, 14), 12, 4.5);
    await wait(4);
    frameChain();
  } else if (e === "circle") {
    // the last reason leans back on the first: the constellation closes into a loop
    SP.link(last.pos, root.pos, 1.6);
    sound.swell(131, 4);
    const c = new THREE.Box3(); chainNodes.forEach((n) => c.expandByPoint(n.pos));
    gsap.to(SP.rig, { yaw: SP.rig.yaw + Math.PI * 0.9, duration: D(9), ease: "power1.inOut" });
    await wait(3);
  } else {
    // you stop: the last star swells into a bedrock star everything else hangs from
    gsap.to((last.glow.material as THREE.ShaderMaterial).uniforms.uSize, { value: 3, duration: D(1.6), ease: "power3.out" });
    SP.flare(last); sound.swell(82, 4);
    await wait(2.4);
  }
  trilemmaPage();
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
  await show(
    `${label(E.camp)}<h2>${esc(C.trilemma.head)}</h2>${trilemmaSvg(st.ending!)}
     ${para(E.you)}${para(C.trilemma.body, "dim")}
     <h3>The catch</h3>${para(E.problem)}
     ${cta("Next: the dream", "next")}`,
    { next: async () => { await toRoom(); dreamIntro(); } }, "wide",
  );
  story.querySelectorAll<SVGGeometryElement>("svg.tri .p").forEach((p, i) => {
    const len = p.getTotalLength?.() ?? 400;
    gsap.fromTo(p, { strokeDasharray: len, strokeDashoffset: len }, { strokeDashoffset: 0, duration: D(1.6), delay: 0.4 + i * 0.15, ease: "power2.inOut",
      onComplete: () => { if (p.classList.contains("dash")) (p as SVGElement).style.strokeDasharray = "4 7"; } });
  });
}

// ====================================================================== III. the dream: two live rooms side by side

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
  shot(SHOTS.dream, 3);
  await show(
    `${label("III \u00b7 Meditation I")}<h2>${esc(C.dream.head)}</h2>${quote(C.dream.quote, C.dream.cite)}${para(C.dreamExtra.setup)}${cta(C.dreamExtra.show, "go")}`,
    { go: dreamTest },
  );
}

async function dreamTest() {
  S.fx.split.dreamLeft = st.dreamLeft;
  document.body.classList.add("splitting");
  setSplit(0.6);
  gsap.fromTo(divider, { opacity: 0 }, { opacity: 1, duration: D(0.6) });
  const o = { x: 0.62 };
  const o2 = o; o2.x = 0.6;
  gsap.to(o, { x: 0.78, duration: D(1.1), yoyo: true, repeat: 1, ease: "sine.inOut", delay: 0.6, onUpdate: () => setSplit(o.x) });
  await show(
    `${label("III \u00b7 Drag the line")}<h2>${esc(C.dream.ask)}</h2>${para(C.dreamExtra.drag, "dim")}
     ${choices([{ text: C.dream.left, act: "g:left" }, { text: C.dream.right, act: "g:right" }])}`,
    {
      g: async (el) => {
        const saidLeft = el.dataset.act === "g:left";
        st.dreamRight = saidLeft === st.dreamLeft;
        disable("button");
        document.body.classList.remove("splitting");
        // the dream side spreads over the whole picture, and starts to swim
        const p = { x: S.fx.split.split };
        gsap.to(p, { x: st.dreamLeft ? 1 : 0, duration: D(1.4), ease: "power3.inOut", onUpdate: () => setSplit(p.x), onComplete: () => {
          S.fx.split.split = -1; S.fx.split.dreamFull = true; gsap.to(divider, { opacity: 0, duration: 0.3 });
        } });
        gsap.to(S.fx.amounts.dream, { value: 1, duration: D(2.5), ease: "sine.inOut" });
        sound.swell(147, 4);
        await wait(1.5);
        dreamReveal();
      },
    },
  );
}

async function dreamReveal() {
  await show(
    `${label("III \u00b7 " + (st.dreamRight ? "Caught it" : "Fooled"))}<h2>${esc(st.dreamRight ? C.dreamExtra.right : C.dreamExtra.wrong)}</h2>
     ${para(C.dream.tells)}${para(C.dream.point)}${quote(C.dream.quote2, C.dream.cite2)}
     <h3>${esc(C.dream.ask2)}</h3>${choices([{ text: C.dream.yes, act: "s:yes" }, { text: C.dream.no, act: "s:no" }])}`,
    {
      s: (el) => {
        st.sureAwake = el.dataset.act === "s:yes";
        disable(".choices button");
        // wake up
        gsap.to(S.fx.amounts.dream, { value: 0, duration: D(2.4), ease: "power2.inOut", onComplete: () => { S.fx.split.dreamFull = false; } });
        gsap.delayedCall(D(1.2), () => { S.fx.split.dreamFull = false; });
        append(`${para(st.sureAwake ? C.dreamExtra.sureYes : C.dreamExtra.sureNo)}${cta("Next: the demon", "next")}`, { next: demonIntro });
      },
    },
  );
}

// ====================================================================== IV. the demon: doubt the room away

const BURN_ORDER = ["chair", "table", "apple", "rug", "painting", "clock", "bust", "goblets", "cabinet", "fire"];

async function demonIntro() {
  chapter(3, "ember");
  shot(SHOTS.demon, 3);
  const steps = C.demon.steps.map((s, i) => `<li><button class="doubt" data-act="d:${i}" ${i ? "disabled" : ""}><span class="n">${i + 1}</span><span class="t">${esc(s.button)}</span></button><span class="gone">${esc(s.line)}</span></li>`).join("");
  await show(
    `${label("IV \u00b7 Meditation I")}<h2>${esc(C.demon.head)}</h2>${para(C.demon.body)}${quote(C.demon.quote, C.demon.cite)}
     ${para(C.demon.ask, "dim")}<ol class="doubts">${steps}</ol>`,
    {
      d: async (el) => {
        const i = +el.dataset.act!.split(":")[1];
        const li = el.parentElement!;
        (el as HTMLButtonElement).disabled = true;
        li.classList.add("done");
        await doubt(i);
        const next = story.querySelector<HTMLButtonElement>(`[data-act="d:${i + 1}"]`);
        if (next) { next.disabled = false; next.focus(); return; }
        cogito();
      },
    },
  );
}

async function doubt(i: number) {
  const R = S.room;
  if (i === 0) {
    tweenFire(0, 3);
    gsap.to((R.beam.material as THREE.ShaderMaterial).uniforms.uAmount, { value: 1.6, duration: D(3) });
    await wait(1.8);
  } else if (i === 1) {
    document.body.dataset.theme = "ember";
    BURN_ORDER.forEach((k, j) => { const u = R.dissolves[k]; if (u) gsap.to(u, { value: 1, duration: D(1.8), delay: D(j * 0.28), ease: "power1.in" }); });
    sound.swell(73, 5);
    await wait(2.4);
  } else if (i === 2) {
    document.body.dataset.theme = "ink";
    // light the empty room evenly so the drawing finds every edge, then draw it
    R.lights.hemi.color.set(0xffffff); R.lights.hemi.groundColor.set(0x6a6a6a);
    gsap.to(R.lights.hemi, { intensity: 2.6, duration: D(1.2) });
    R.dust.points.visible = false; R.beam.visible = false;
    gsap.to(S.fx.amounts.ink, { value: 1, duration: D(1.8), ease: "power2.inOut" });
    await wait(1.6);
  } else {
    // even arithmetic: the whole room comes apart into points and falls into one light
    const cl = S.cloud;
    cl.points.visible = true;
    cl.u.uShow.value = 1;
    gsap.to(S.fx.amounts.ink, { value: 0, duration: D(0.8) });
    R.arch.visible = false; R.sky.visible = false; R.state.moonOn = false; R.beam.visible = false; R.dust.points.visible = false; R.lights.hemi.intensity = 0.35; R.lights.hemi.color.set(0x29324a); R.lights.hemi.groundColor.set(0x120c08);
    sound.setDrone(2.2); sound.swell(55, 7);
    shot(SHOTS.void, 6, "power2.inOut");
    gsap.to(cl.u.uScatter, { value: 1, duration: D(2.6), ease: "sine.inOut" });
    gsap.to(cl.u.uCollapse, { value: 1, duration: D(5.5), delay: D(1.6), ease: "power2.in" });
    gsap.to((S.cogito.material as THREE.ShaderMaterial).uniforms.uAmount, { value: 1, duration: D(3), delay: D(4.6), ease: "power2.out" });
    await wait(6.4);
    cl.points.visible = false;
  }
}

async function cogito() {
  document.body.dataset.theme = "void";
  const think = $("#think");
  think.textContent = C.demonExtra.think;
  gsap.fromTo(think, { opacity: 0, letterSpacing: "0.3em" }, { opacity: 1, letterSpacing: "0em", duration: D(3), ease: "power2.out" });
  append(`<h3>${esc(C.demon.left)}</h3>${quote(C.demon.quote2, C.demon.cite2)}${para(C.demonExtra.cogito)}${para(C.demon.next, "dim")}${cta(C.demonExtra.onward, "next")}`,
    { next: vatIntro });
}

// ====================================================================== V. the vat: the room was in a tank all along

async function vatIntro() {
  chapter(4, "vat");
  const R = S.room;
  gsap.to($("#think"), { opacity: 0, duration: D(0.8) });
  await gsap.to(veil, { opacity: 1, duration: D(0.9) }).then();
  // put the room back, then pull the camera out of it
  R.arch.visible = true; R.sky.visible = true; R.beam.visible = true; R.dust.points.visible = true; R.state.moonOn = true; R.lights.hemi.intensity = 0.35;
  Object.values(R.dissolves).forEach((u) => (u.value = 0));
  (S.cogito.material as THREE.ShaderMaterial).uniforms.uAmount.value = 0;
  S.cloud.u.uScatter.value = 0; S.cloud.u.uCollapse.value = 0;
  (R.beam.material as THREE.ShaderMaterial).uniforms.uAmount.value = 1;
  R.setFire(1); sound.setFire(1); sound.setDrone(1); sound.setVat(1);
  R.cutaway.forEach((o) => (o.visible = false));
  R.sky.position.z = -2.3; R.sky.scale.setScalar(0.4);
  S.vat.group.visible = true;
  S.rig.pos.set(...SHOTS.home.pos); S.rig.target.set(...SHOTS.home.target); S.rig.fov = SHOTS.home.fov!;
  gsap.to(veil, { opacity: 0, duration: D(1.2), delay: 0.2 });
  shot(SHOTS.vat, 6, "power2.inOut");
  gsap.to(S.vat.amount, { value: 1, duration: D(3), delay: D(1.8) });
  gsap.to(S.fx.amounts.vat, { value: 0.85, duration: D(3), delay: D(2) });
  scene().background = new THREE.Color(0x010405);

  const answers: (boolean | undefined)[] = [undefined, undefined, undefined];
  const claims = C.vat.claims.map((c, i) =>
    `<li><p><span class="n">${i + 1}</span>${esc(c)}</p><div class="tf" role="group" aria-label="Claim ${i + 1}">
      <button class="seg" data-act="t:${i}:1" aria-pressed="false">${C.vat.agree}</button><button class="seg" data-act="t:${i}:0" aria-pressed="false">${C.vat.disagree}</button></div></li>`).join("");
  await show(
    `${label("V \u00b7 Putnam, 1981")}<h2>${esc(C.vat.head)}</h2>${para(C.vat.body)}
     <ol class="claims">${claims}</ol>
     <div class="row"><button class="cta" data-act="check" disabled><span>${esc(C.vatExtra.check)}</span></button>
     <button class="quiet" data-act="ctx">${esc(C.vatExtra.orElse)} ${esc(C.vat.context)}</button></div>`,
    {
      t: (el) => {
        const [, i, v] = el.dataset.act!.split(":");
        answers[+i] = v === "1";
        el.parentElement!.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b === el)));
        story.querySelector<HTMLButtonElement>("[data-act=check]")!.disabled = answers.some((a) => a === undefined);
      },
      check: () => {
        disable(".seg, [data-act=check], [data-act=ctx]");
        const falses = answers.flatMap((a, i) => (a ? [] : [i]));
        if (falses.length === 1) return stanceFrom(falses[0], C.vat.fine);
        const lead = falses.length === 0 ? `${para(C.vat.clash)}<h3>${esc(C.vatExtra.pickOne)}</h3>` : para(C.vatExtra.many);
        const opts = falses.length === 0 ? [0, 1, 2] : falses;
        // the clash: the tank flickers
        gsap.fromTo(S.fx.amounts.vat, { value: 1.6 }, { value: 0.85, duration: D(1.2), ease: "steps(6)" });
        append(`${lead}${choices(opts.map((i) => ({ text: `${C.vatExtra.giveUp} ${i + 1}: ${C.vat.claims[i]}`, act: "u:" + i })))}`,
          { u: (b) => { disable("[data-act^='u:']"); stanceFrom(+b.dataset.act!.split(":")[1]); } });
      },
      ctx: () => { disable(".seg, [data-act=check], [data-act=ctx]"); stance("context"); },
    },
    "hud",
  );
}
const scene = () => S.scene;

function stanceFrom(claim: number, lead?: string) { stance(claim === 0 ? "skeptic" : claim === 1 ? "moore" : "closure", lead); }
function stance(s: C.Stance, lead?: string) {
  st.stance = s;
  const x = C.stances[s];
  shot(SHOTS.vatClose, 3);
  append(`${lead ? para(lead) : ""}<h3 class="big">${esc(x.name)}</h3>${label(x.who)}${para(x.says)}<h3>The catch</h3>${para(C.stanceProblem[s])}${cta("See your result", "res")}`, { res: resultPage });
}

// ====================================================================== the result: a card you can keep

function tensions(): string[] {
  const t: string[] = [], T = C.tensions;
  if (st.sureAwake === false && st.stance === "moore") t.push(T.noDreamMoore);
  if (st.sureAwake === true && st.stance === "skeptic") t.push(T.dreamSkeptic);
  if (st.ending === "stop" && st.stance === "skeptic") t.push(T.stopSkeptic);
  if (st.ending === "regress" && st.stance === "moore") t.push(T.regressMoore);
  if (st.ending === "circle" && st.stance === "moore") t.push(T.circleMoore);
  if (st.dreamRight === false && st.sureAwake === true) t.push(T.wrongSure);
  return t;
}

async function resultPage() {
  chapter(5, "space");
  await toSpace();
  const R = S.room;
  S.vat.group.visible = false; S.vat.amount.value = 0; S.fx.amounts.vat.value = 0; sound.setVat(0);
  R.cutaway.forEach((o) => (o.visible = true));
  R.sky.position.z = -4.8; R.sky.scale.setScalar(1);
  scene().background = new THREE.Color(0x020203);
  // your constellation, seen from further out
  frameChain();
  gsap.to(SP.rig, { dist: SP.rig.dist + 6, duration: D(10), ease: "power1.out" });

  const x = C.stances[st.stance!], E = C.endings[st.ending!];
  const gave = st.stance === "context" ? "You said it depends on who's asking." : `You gave up claim ${st.stance === "skeptic" ? 1 : st.stance === "moore" ? 2 : 3}.`;
  const rows: [string, string][] = [
    [C.result.started, C.beliefs[st.belief!]], [C.result.chainEnd, `${E.name} (${E.camp})`],
    [C.result.dreamGuess, st.dreamRight ? "You spotted the dream." : "The dream fooled you."],
    [C.result.dreamSure, st.sureAwake ? "Yes" : "No"], [C.result.vatGave, gave],
  ];
  const t = tensions();
  await show(
    `${label(C.result.head)}<h1 class="title stance"><span>${esc(x.name)}</span></h1>${label(x.who)}
     <dl class="path">${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl>
     <h3>${esc(C.tensions.head)}</h3>${t.length ? `<ul class="tensions">${t.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>` : para(C.tensions.none)}
     <div class="row"><button class="cta" data-act="card"><span>Save your card</span></button><button class="quiet" data-act="again">${esc(C.result.again)}</button></div>
     <details class="sources"><summary>${esc(C.result.sources)}</summary><ul>${C.sources.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>
     <p class="dim">The sky is NASA's Deep Star Map (NASA Goddard Scientific Visualization Studio, Gaia DR2: ESA/Gaia/DPAC). The room is built from CC0 models and textures from Poly Haven. The sound is made in code.</p></details>`,
    { again: () => location.reload(), card: () => saveCard(x.name, x.who, rows, t) },
    "wide",
  );
}

async function saveCard(name: string, who: string, rows: [string, string][], t: string[]) {
  const shotUrl = SP.snapshot();
  const img = new Image(); img.src = shotUrl; await img.decode();
  await document.fonts.ready;
  const W = 1080, H = 1350, c = document.createElement("canvas"); c.width = W; c.height = H;
  const x = c.getContext("2d")!;
  const s = Math.max(W / img.width, H / img.height);
  x.drawImage(img, (W - img.width * s) / 2, (H - img.height * s) / 2, img.width * s, img.height * s);
  const g = x.createLinearGradient(0, H * 0.25, 0, H); g.addColorStop(0, "rgba(6,4,3,0)"); g.addColorStop(0.55, "rgba(6,4,3,0.88)"); g.addColorStop(1, "rgba(6,4,3,0.97)");
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.fillStyle = "rgba(244,247,255,0.7)"; x.font = "700 26px 'Atkinson Hyperlegible'"; x.fillText("How do you know?  My result", 72, 640);
  x.fillStyle = "#f4f7ff"; x.font = "400 120px 'Tilt Warp'"; x.fillText(name, 66, 770);
  x.fillStyle = "rgba(244,247,255,0.65)"; x.font = "400 30px 'Atkinson Hyperlegible'"; x.fillText(who, 72, 825);
  let y = 900;
  x.font = "400 28px 'Atkinson Hyperlegible'";
  for (const [k, v] of rows) { x.fillStyle = "rgba(244,247,255,0.5)"; x.fillText(k, 72, y); x.fillStyle = "#f4f7ff"; x.fillText(v, 420, y); y += 50; }
  if (t.length) { x.fillStyle = "#ffd89a"; x.font = "400 32px 'Tilt Warp'"; x.fillText(`${t.length} place${t.length > 1 ? "s" : ""} where my answers pull apart.`, 72, y + 40); }
  const a = document.createElement("a"); a.download = "how-do-you-know.png"; a.href = c.toDataURL("image/png"); a.click();
}

// ====================================================================== sound toggle, boot

const soundBtn = $<HTMLButtonElement>("#sound");
function syncSoundBtn() { soundBtn.textContent = sound.on ? "Sound on" : "Sound off"; soundBtn.setAttribute("aria-pressed", String(sound.on)); }
soundBtn.addEventListener("click", () => { if (!sound.on) sound.start(); else sound.setOn(false); syncSoundBtn(); });

async function boot() {
  const pct = $("#pct");
  let skyIn!: () => void; const skyReady = new Promise<void>((r) => (skyIn = r));
  try {
    SP = buildSpace(spaceCanvas, () => skyIn());
  } catch (err) {
    console.error(err);
    $("#loader").innerHTML = `<p class="label">This needs WebGL, which this browser doesn't have turned on.</p>`;
    return;
  }
  SP.onFrame(placeHotspots);
  await skyReady;
  pct.textContent = "";
  gsap.to("#loader", { opacity: 0, duration: D(1.2), onComplete: () => $("#loader").remove() });
  gsap.to(veil, { opacity: 0, duration: D(2.5), delay: 0.3 });
  intro();
  // Descartes' room loads quietly in the background while you're out among the stars
  canvas.style.visibility = "hidden";
  S = await buildStage(canvas, () => {});
  S.pause(true);
  roomLoaded();
  if (import.meta.env.DEV) Object.assign(window, { __S: S, __SP: SP, __SHOTS: SHOTS });
}
boot();
