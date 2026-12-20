import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import "@fontsource/ibm-plex-sans/600.css";
import "@fontsource/eb-garamond/400-italic.css";
import "./style.css";
import gsap from "gsap";
import { Picture, type U } from "./scene";
import realUrl from "./assets/real.jpg";
import * as C from "./copy";

// ---------- the picture (falls back to a still image if WebGL is missing) ----------

type Pic = { to(v: Partial<U>, d?: number, e?: string): unknown; set(v: Partial<U>): void; onSplit: (x: number) => void };
const canvas = document.querySelector<HTMLCanvasElement>("#pic")!;
let pic: Pic;
try {
  const p = new Picture(canvas);
  pic = p;
  p.load().then(() => document.body.classList.add("ready"));
} catch {
  const img = new Image();
  img.src = realUrl;
  img.alt = "";
  img.className = "still";
  canvas.replaceWith(img);
  document.body.classList.add("ready");
  pic = { to: () => undefined, set: () => undefined, onSplit: () => undefined };
}
const ROOM: Partial<U> = { uDream: 0, uDark: 0, uEmpty: 0, uLines: 0, uVoid: 0, uCogito: 0, uWarp: 0, uSplit: -1, uZoom: 1, uVig: 0, uVat: 0, uParallax: 1 };

// ---------- state ----------

type State = {
  belief?: C.Belief;
  chain: string[];
  ending?: C.Ending;
  dreamSwap: boolean;      // true: the dream is on the left
  dreamRight?: boolean;
  sureAwake?: boolean;
  stance?: C.Stance;
};
let S: State = { chain: [], dreamSwap: false };

// ---------- panel helpers ----------

const panel = document.querySelector<HTMLElement>("#panel")!;
const body = document.querySelector<HTMLElement>("#body")!;
const rail = document.querySelector<HTMLElement>("#rail")!;
const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const p = (s: string, cls = "") => `<p${cls ? ` class="${cls}"` : ""}>${esc(s)}</p>`;
const quote = (q: string, cite: string) => `<blockquote><p>${esc(q)}</p><cite>${esc(cite)}</cite></blockquote>`;
const btn = (label: string, act: string, cls = "choice") => `<button class="${cls}" data-act="${esc(act)}">${esc(label)}</button>`;

const CHAPTERS = ["Sure", "Reasons", "Dream", "Demon", "Vat"];
function setChapter(n: number) {
  rail.innerHTML = CHAPTERS.map((c, i) => `<li${i === n ? ' aria-current="step"' : ""}${i < n ? ' class="done"' : ""}>${c}</li>`).join("");
  rail.hidden = n < 0;
}

type Handlers = Record<string, (el: HTMLElement) => void>;
let handlers: Handlers = {};
body.addEventListener("click", (e) => {
  const el = (e.target as HTMLElement).closest<HTMLElement>("[data-act]");
  if (!el || (el as HTMLButtonElement).disabled) return;
  const act = el.dataset.act!;
  const key = Object.keys(handlers).find((k) => act === k || act.startsWith(k + ":"));
  if (key) handlers[key](el);
});

/** Swap the panel's content: fade out, replace, fade in, move focus to the new heading. */
function show(html: string, h: Handlers, after?: () => void) {
  handlers = {};
  const d = reduce.matches ? 0 : 0.22;
  gsap.to(body, {
    opacity: 0, y: reduce.matches ? 0 : -6, duration: d, ease: "power1.in",
    onComplete: () => {
      body.innerHTML = html;
      handlers = h;
      panel.scrollTop = 0;
      gsap.fromTo(body, { opacity: 0, y: reduce.matches ? 0 : 8 }, { opacity: 1, y: 0, duration: d * 1.6, ease: "power2.out" });
      const f = body.querySelector<HTMLElement>("h1, h2");
      if (f) { f.tabIndex = -1; f.focus({ preventScroll: true }); }
      after?.();
    },
  });
}

/** Add to the current panel instead of replacing it. */
function append(html: string, h: Handlers = {}) {
  const wrap = document.createElement("div");
  wrap.className = "added";
  wrap.innerHTML = html;
  body.appendChild(wrap);
  Object.assign(handlers, h);
  if (!reduce.matches) gsap.from(wrap, { opacity: 0, y: 8, duration: 0.4, ease: "power2.out" });
  requestAnimationFrame(() => wrap.scrollIntoView({ behavior: reduce.matches ? "auto" : "smooth", block: "nearest" }));
  const f = wrap.querySelector<HTMLElement>("h2, h3, p");
  if (f) { f.tabIndex = -1; f.focus({ preventScroll: true }); }
  return wrap;
}

const disable = (sel: string) => body.querySelectorAll<HTMLButtonElement>(sel).forEach((b) => (b.disabled = true));
const wait = (s: number) => new Promise((r) => setTimeout(r, reduce.matches ? 0 : s * 1000));

// ---------- intro ----------

function intro() {
  S = { chain: [], dreamSwap: Math.random() < 0.5 };
  setChapter(-1);
  pic.to(ROOM, 1.2);
  show(
    `<p class="kicker">${esc(C.intro.kicker)}</p><h1 class="title">${esc(C.intro.title)}</h1>${C.intro.body.map((t) => p(t)).join("")}${p(C.intro.time, "muted")}
     <div class="row">${btn(C.intro.start, "start", "primary")}</div><p class="byline">${esc(C.intro.by)}</p>`,
    { start: pickBelief },
  );
}

// ---------- chapter 1: pick something ----------

function pickBelief() {
  setChapter(0);
  show(
    `<h2>${esc(C.pick.head)}</h2><div class="choices">${(Object.keys(C.beliefs) as C.Belief[]).map((b) => btn(C.beliefs[b], "b:" + b)).join("")}</div>${p(C.pick.note, "muted")}`,
    { b: (el) => { S.belief = el.dataset.act!.split(":")[1] as C.Belief; S.chain = [C.beliefs[S.belief]]; ask(0); } },
  );
}

// ---------- chapter 2: how do you know? ----------

const chainHtml = () => `<ol class="chain">${S.chain.map((c, i) => `<li${i === 0 ? ' class="root"' : ""}>${esc(c)}</li>`).join("")}</ol>`;

function ask(step: number) {
  setChapter(1);
  const first = C.firstSteps[S.belief!];
  const isFirst = step < first.length;
  const q = isFirst ? first[step].q : C.laterSteps[step - first.length].q;
  const answers = isFirst ? first[step].a.map((t) => ({ text: t, go: "next" as const })) : C.laterSteps[step - first.length].a;
  // the room closes in a little with every question
  pic.to({ uZoom: 1 + (step + 1) * 0.07, uVig: Math.min(1, (step + 1) * 0.18) }, 1.4);
  show(
    `${step === 0 ? p(C.chain.intro, "muted") : ""}${chainHtml()}<h2 class="q">${esc(q)}</h2>
     <div class="choices">${answers.map((a, i) => btn(a.text, "a:" + i)).join("")}</div>
     ${answers.length > 1 ? `<div class="row">${btn(C.obvious, "obvious", "quiet")}</div>` : ""}`,
    {
      a: (el) => {
        const a = answers[+el.dataset.act!.split(":")[1]];
        S.chain.push(a.text);
        if (a.go === "next") ask(step + 1);
        else if (a.go === "regress") regress();
        else end(a.go);
      },
      obvious: () => { S.chain.push(C.obvious); end("stop"); },
    },
  );
}

async function regress() {
  disable("button");
  const list = body.querySelector("ol.chain")!;
  for (const [i, line] of C.chain.regress.entries()) {
    const li = document.createElement("li");
    li.textContent = line;
    li.style.opacity = String(1 - i * 0.2);
    list.appendChild(li);
    pic.to({ uZoom: 1.4 + i * 0.08, uVig: 1 }, 0.5);
    await wait(0.45);
  }
  end("regress");
}

function end(e: C.Ending) {
  S.ending = e;
  pic.to({ uZoom: 1, uVig: 0 }, 2.2, "power3.inOut");
  const E = C.endings[e];
  const rows = (["stop", "circle", "regress"] as C.Ending[])
    .map((k) => `<li${k === e ? ' class="mine"' : ""}><span class="ending-name">${esc(C.endings[k].name)}</span><span class="camp">${esc(C.endings[k].camp)}${k === e ? " \u00b7 you" : ""}</span></li>`)
    .join("");
  show(
    `<h2>${esc(C.trilemma.head)}</h2>${chainHtml()}${p(E.you)}
     <ul class="three" aria-label="The three ways a chain of reasons can end">${rows}</ul>
     ${p(C.trilemma.body)}<h3>The catch</h3>${p(E.problem)}
     <div class="row">${btn("Next: the dream", "next", "primary")}</div>`,
    { next: dreamIntro },
  );
}

// ---------- chapter 3: the dream ----------

function dreamIntro() {
  setChapter(2);
  pic.to({ uDream: 0 }, 0.6);
  show(
    `<h2>${esc(C.dream.head)}</h2>${quote(C.dream.quote, C.dream.cite)}${p(C.dreamExtra.setup)}
     <div class="row">${btn(C.dreamExtra.show, "go", "primary")}</div>`,
    { go: dreamTest },
  );
}

function dreamTest() {
  pic.set({ uSwap: S.dreamSwap ? 1 : 0 });
  pic.to({ uSplit: 0.68 }, 0.001);
  canvas.classList.add("drag");
  show(
    `<h2>${esc(C.dream.ask)}</h2>${p(C.dreamExtra.drag, "muted")}
     <div class="choices two">${btn(C.dream.left, "g:left")}${btn(C.dream.right, "g:right")}</div>`,
    {
      g: async (el) => {
        const saidLeft = el.dataset.act === "g:left";
        S.dreamRight = saidLeft === S.dreamSwap;
        disable("button");
        canvas.classList.remove("drag");
        // reveal: the dream half spreads over the whole picture and starts to swim
        pic.to({ uSplit: S.dreamSwap ? 1.0 : 0.0 }, 1.2, "power2.inOut");
        pic.to({ uWarp: 1 }, 1.6);
        await wait(1.3);
        pic.set({ uSplit: -1, uDream: 1 });
        dreamReveal();
      },
    },
  );
}

function dreamReveal() {
  show(
    `<h2>${esc(S.dreamRight ? C.dreamExtra.right : C.dreamExtra.wrong)}</h2>${p(C.dream.tells)}${p(C.dream.point)}
     ${quote(C.dream.quote2, C.dream.cite2)}<h3>${esc(C.dream.ask2)}</h3>
     <div class="choices two">${btn(C.dream.yes, "s:yes")}${btn(C.dream.no, "s:no")}</div>`,
    {
      s: (el) => {
        S.sureAwake = el.dataset.act === "s:yes";
        disable("button");
        pic.to({ uDream: 0, uWarp: 0 }, 2.4, "power2.inOut");
        append(`${p(S.sureAwake ? C.dreamExtra.sureYes : C.dreamExtra.sureNo)}<div class="row">${btn("Next: the demon", "next", "primary")}</div>`, { next: demonIntro });
      },
    },
  );
}

// ---------- chapter 4: the demon ----------

const DOUBT: Partial<U>[] = [{ uDark: 1 }, { uEmpty: 1 }, { uLines: 1 }, { uVoid: 1, uParallax: 0 }];

function demonIntro() {
  setChapter(3);
  const steps = C.demon.steps.map((s, i) => `<li>${btn(s.button, "d:" + i, "doubt")}<span class="gone" hidden>${esc(s.line)}</span></li>`).join("");
  show(
    `<h2>${esc(C.demon.head)}</h2>${p(C.demon.body)}${quote(C.demon.quote, C.demon.cite)}${p(C.demon.ask)}<ol class="doubts">${steps}</ol>`,
    {
      d: async (el) => {
        const i = +el.dataset.act!.split(":")[1];
        const li = el.parentElement!;
        (el as HTMLButtonElement).disabled = true;
        li.classList.add("done");
        li.querySelector<HTMLElement>(".gone")!.hidden = false;
        pic.to(DOUBT[i], i === 3 ? 2.6 : 2.2, "power1.inOut");
        const nextBtn = body.querySelector<HTMLButtonElement>(`[data-act="d:${i + 1}"]`);
        if (nextBtn) { nextBtn.disabled = false; nextBtn.focus(); return; }
        await wait(2.6);
        pic.to({ uCogito: 1 }, 2.4, "power2.out");
        append(
          `<h3>${esc(C.demon.left)}</h3>${quote(C.demon.quote2, C.demon.cite2)}${p(C.demonExtra.cogito)}${p(C.demon.next)}
           <div class="row">${btn(C.demonExtra.onward, "next", "primary")}</div>`,
          { next: vatIntro },
        );
      },
    },
    // only the first doubt is available at the start; each one unlocks the next
    () => body.querySelectorAll<HTMLButtonElement>(".doubt").forEach((b, i) => (b.disabled = i > 0)),
  );
}

// ---------- chapter 5: the vat ----------

function vatIntro() {
  setChapter(4);
  // under cover of the dark, put the room back, then pull it away into a small lit pane
  pic.set({ uDark: 0, uEmpty: 0, uLines: 0, uParallax: 0.5 });
  pic.to({ uCogito: 0 }, 0.8);
  pic.to({ uVat: 1 }, 0.001);
  pic.to({ uVoid: 0 }, 2.4, "power2.inOut");
  const answers: (boolean | undefined)[] = [undefined, undefined, undefined];
  const claims = C.vat.claims
    .map((c, i) => `<li><p><span class="num">${i + 1}</span>${esc(c)}</p><div class="tf" role="group" aria-label="Claim ${i + 1}">${btn(C.vat.agree, `t:${i}:1`, "seg")}${btn(C.vat.disagree, `t:${i}:0`, "seg")}</div></li>`)
    .join("");
  show(
    `<h2>${esc(C.vat.head)}</h2>${p(C.vat.body)}${p(C.vatExtra.source, "muted")}<ol class="claims">${claims}</ol>
     <div class="row">${btn(C.vatExtra.check, "check", "primary")}</div>
     <p class="muted or">${esc(C.vatExtra.orElse)}</p><div class="row">${btn(C.vat.context, "ctx", "quiet")}</div>`,
    {
      t: (el) => {
        const [, i, v] = el.dataset.act!.split(":");
        answers[+i] = v === "1";
        el.parentElement!.querySelectorAll<HTMLButtonElement>("button").forEach((b) => b.setAttribute("aria-pressed", String(b === el)));
        body.querySelector<HTMLButtonElement>("[data-act=check]")!.disabled = answers.some((a) => a === undefined);
      },
      check: () => {
        disable(".seg, [data-act=check], [data-act=ctx]");
        const falses = answers.flatMap((a, i) => (a ? [] : [i]));
        if (falses.length === 1) return stanceFrom(falses[0], C.vat.fine);
        const lead = falses.length === 0 ? `${p(C.vat.clash)}<h3>${esc(C.vatExtra.pickOne)}</h3>` : `${p(C.vatExtra.many)}`;
        const opts = falses.length === 0 ? [0, 1, 2] : falses;
        append(`${lead}<div class="choices">${opts.map((i) => btn(`${C.vatExtra.giveUp} ${i + 1}: ${C.vat.claims[i]}`, "u:" + i)).join("")}</div>`, {
          u: (b) => { disable("[data-act^='u:']"); stanceFrom(+b.dataset.act!.split(":")[1]); },
        });
      },
      ctx: () => { disable(".seg, [data-act=check], [data-act=ctx]"); stance("context"); },
    },
    () => disable("[data-act=check]"),
  );
}

function stanceFrom(claim: number, lead?: string) {
  const s: C.Stance = claim === 0 ? "skeptic" : claim === 1 ? "moore" : "closure";
  stance(s, lead);
}

function stance(s: C.Stance, lead?: string) {
  S.stance = s;
  const st = C.stances[s];
  append(
    `${lead ? p(lead) : ""}<h3>${esc(st.name)}</h3>${p(st.who, "muted")}${p(st.says)}<h3>The catch</h3>${p(C.stanceProblem[s])}
     <div class="row">${btn("See your result", "res", "primary")}</div>`,
    { res: resultPage },
  );
}

// ---------- the result ----------

function findTensions(): string[] {
  const t: string[] = [];
  const T = C.tensions;
  if (S.sureAwake === false && S.stance === "moore") t.push(T.noDreamMoore);
  if (S.sureAwake === true && S.stance === "skeptic") t.push(T.dreamSkeptic);
  if (S.ending === "stop" && S.stance === "skeptic") t.push(T.stopSkeptic);
  if (S.ending === "regress" && S.stance === "moore") t.push(T.regressMoore);
  if (S.ending === "circle" && S.stance === "moore") t.push(T.circleMoore);
  if (S.dreamRight === false && S.sureAwake === true) t.push(T.wrongSure);
  return t;
}

function resultPage() {
  setChapter(5);
  pic.to(ROOM, 2.6, "power2.inOut");
  const st = C.stances[S.stance!];
  const E = C.endings[S.ending!];
  const gave = S.stance === "context" ? "You said it depends on who's asking." : `You gave up claim ${S.stance === "skeptic" ? 1 : S.stance === "moore" ? 2 : 3}.`;
  const rows: [string, string][] = [
    [C.result.started, C.beliefs[S.belief!]],
    [C.result.chainEnd, `${E.name} (${E.camp})`],
    [C.result.dreamGuess, S.dreamRight ? "You spotted the dream." : "The dream fooled you."],
    [C.result.dreamSure, S.sureAwake ? "Yes" : "No"],
    [C.result.vatGave, gave],
  ];
  const t = findTensions();
  show(
    `<p class="kicker">${esc(C.result.head)}</p><h1 class="title">${esc(st.name)}</h1>${p(st.who, "muted")}
     <h3>${esc(C.result.path)}</h3><dl class="path">${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl>
     <h3>${esc(C.tensions.head)}</h3>${t.length ? `<ul class="tensions">${t.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : p(C.tensions.none)}
     <div class="row">${btn(C.result.again, "again", "primary")}</div>
     <details class="sources"><summary>${esc(C.result.sources)}</summary><ul>${C.sources.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>
     <p class="muted">Room built in Blender with CC0 models and textures from Poly Haven.</p></details>`,
    { again: intro },
  );
}

intro();
