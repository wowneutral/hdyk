// The study: Descartes wrote the Meditations in the Netherlands, so this is a Dutch room of about 1641. The panelling,
// fireplace, floorboards and leaded window were built point by point in code; the furniture is scanned (Poly Haven,
// CC0). The map on the wall is a real world map printed in 1641 (Library of Congress), and the rug is a real one from
// about 1600 (The Met, open access). The light on all of it was ray traced once and stored: see light.ts.

import * as THREE from "three";
import inkFont from "@fontsource/im-fell-english/files/im-fell-english-latin-400-italic.woff?url";
import { makeFlame } from "./flame";
import { lamps, type Dissolve } from "./light";
import { makeOutside } from "./outside";
import type { Album } from "./pictures";
import { loadSet } from "./surfaces";

const FX = -0.95;                                                  // the middle of the fireplace

export type Room = Awaited<ReturnType<typeof buildRoom>>;

export async function buildRoom(scene: THREE.Scene, manager: THREE.LoadingManager, book: Album) {
  const arch = new THREE.Group(), props = new THREE.Group(); scene.add(arch, props);
  const dissolves: Record<string, Dissolve> = {}, solid: Dissolve = { value: 0 }, sheet = makePage();
  const { pivots, panes } = await loadSet("room", manager, book, lamps, {
    burn: (k) => (k === "arch" ? solid : (dissolves[k] ??= { value: 0 })), home: (k) => (k === "arch" ? arch : props), bare: (_n, k) => k === "arch", drawn: { page: sheet.texture },
  });

  // ---------------------------------------------------------------- outside, fire, candles
  const out = makeOutside(book); scene.add(out.group);
  const flames = [makeFlame(0.80, 1.28), makeFlame(0.66, 1.0, true)];
  flames[0].mesh.position.set(FX, 0.10, -1.72); flames[1].mesh.position.set(FX + 0.05, 0.12, -1.85); flames.forEach((f) => scene.add(f.mesh));
  const sparks = makeSparks(); scene.add(sparks);
  const wicks = makeWicks(); scene.add(wicks);

  // ---------------------------------------------------------------- the page on the table; in a dream it rewrites itself each time you look
  const PAGE = "I am in this place, seated by the fire, clothed in a winter dressing gown, holding in my hands this piece of paper.";
  const scramble = (s: string) => s.split(" ").map((w) => (Math.random() < 0.5 ? w.split("").sort(() => Math.random() - 0.5).join("") : w)).sort(() => Math.random() - 0.3).join(" ");
  void new FontFace("Study Ink", `url(${inkFont})`).load().then((f) => { document.fonts.add(f); sheet.write(PAGE); }).catch(() => sheet.write(PAGE));
  function readPage() { const s = state.dream ? scramble(PAGE) : PAGE; sheet.write(s); return s; }

  // ---------------------------------------------------------------- state
  const state = { fire: 1, dream: 0, moonOn: true }, wx = { day: 0, rain: 0, dayT: 0, rainT: 0 };
  const NIGHT = new THREE.Color(0.55, 0.7, 1.0), SUN = new THREE.Color(1.0, 0.86, 0.66), GREY = new THREE.Color(0.7, 0.78, 0.9), SKY_N = new THREE.Color(0.35, 0.5, 1.0), SKY_D = new THREE.Color(0.52, 0.72, 1.0), a = new THREE.Color(), b = new THREE.Color();
  const FIRE = new THREE.Color(1.0, 0.475, 0.165), CANDLE = new THREE.Color(1.0, 0.56, 0.235);
  /** How bright each light is. The fire and candles are set by eye, a little brighter than they would be, the way a film set is lit. */
  const LEVEL = { fire: 3.2, candle: 1.5, moon: 13, moonSky: 0.30, sun: 55, sunSky: 8.5 };

  function setFire(v: number) { state.fire = v; }
  /** Light the room for the weather outside. In a dream it is always a bright day, whatever the hour. */
  function applyWeather(dream: boolean) {
    const day = dream ? 1 : wx.day, rain = dream ? 0 : wx.rain, moon = state.moonOn ? 1 : 0;
    out.U.uDay.value = day; out.U.uRain.value = rain; out.U.uMoon.value = moon * (1 - rain);
    a.copy(NIGHT).multiplyScalar(LEVEL.moon * moon).lerp(b.copy(SUN).multiplyScalar(LEVEL.sun), day); a.lerp(b.copy(GREY).multiplyScalar((a.r + a.g + a.b) / 3), rain * 0.8).multiplyScalar(1 - 0.94 * rain);
    lamps.uBeamC.value.copy(a); lamps.uMoonC.value.copy(a).multiplyScalar(0.1);
    // when the fire goes out your eyes open up, and the moonlight that was always there fills the room
    const eyes = 1 + 9 * (1 - state.fire) * (1 - day); lamps.uMoonC.value.multiplyScalar(eyes); lamps.uBeamC.value.multiplyScalar(1 + 0.06 * (eyes - 1));
    lamps.uSkyC.value.copy(SKY_N).multiplyScalar(LEVEL.moonSky * eyes).lerp(b.copy(SKY_D).multiplyScalar(LEVEL.sunSky), day); lamps.uSkyC.value.lerp(b.copy(GREY).multiplyScalar(day * LEVEL.sunSky * 0.55 + 0.10), rain);
  }
  function setDream(on: boolean) {
    applyWeather(on); state.dream = on ? 1 : 0;
    (wicks.material as THREE.ShaderMaterial).uniforms.uFlip.value = on ? -1 : 1;                       // the candles burn downward
    const apple = pivots.apple; if (apple) { apple.position.y = apple.userData.y + (on ? 0.13 : 0); if (on) apple.rotation.y = Math.sin(lamps.uTime.value * 0.35) * 0.6; else apple.rotation.y = 0; }   // and the apple rests on nothing
  }

  // both clocks keep real time, until they don't
  const AX = new THREE.Vector3(0, 0, 1), q = new THREE.Quaternion(); let spin = 0;
  const turn = (k: string, x: number) => { const h = pivots[k]; if (h) h.quaternion.copy(h.userData.rest as THREE.Quaternion).multiply(q.setFromAxisAngle(AX, -x)); };
  function hands(dt: number) {
    const W = "vintage_pocket_watch_", G = "vintage_grandfather_clock_01_";
    if (state.dream) { const t = lamps.uTime.value; spin += dt * (1.5 + Math.sin(t * 1.3) * 5); turn(`${W}second_hand`, spin * 3.1); turn(`${W}minute_hand`, spin * 0.9 + Math.sin(t * 2)); turn(`${W}hour_hand`, -spin * 0.4); turn(`${G}MinuteHand`, spin * 0.7); turn(`${G}HourHand`, -spin * 0.3); return; }
    const now = new Date(), s = now.getSeconds(), m = now.getMinutes() + s / 60, h = (now.getHours() % 12) + m / 60, T = Math.PI * 2;
    turn(`${W}second_hand`, (s / 60) * T); turn(`${W}minute_hand`, (m / 60) * T); turn(`${W}hour_hand`, (h / 12) * T); turn(`${G}MinuteHand`, (m / 60) * T); turn(`${G}HourHand`, (h / 12) * T);
  }

  const keys = () => Object.values(dissolves), at = new THREE.Vector3(-0.96, 0.4, -1.735); let fl = 1, cl = 1;
  const wave = (t: number) => Math.sin(t * 7.3) * 0.5 + Math.sin(t * 11.7 + 1.3) * 0.3 + Math.sin(t * 19.1 + 4.1) * 0.2 + Math.sin(t * 2.3 + 2.2) * 0.6;
  function update(t: number, dt: number, camera: THREE.Camera) {
    lamps.uTime.value = t; wx.day += (wx.dayT - wx.day) * Math.min(1, dt * 1.6); wx.rain += (wx.rainT - wx.rain) * Math.min(1, dt * 1.2);
    // firelight breathes on several overlapping rhythms, so it never visibly repeats
    fl += (1 + wave(t) * 0.10 - fl) * Math.min(1, dt * 14); cl += (1 + wave(t * 0.61 + 40) * 0.035 - cl) * Math.min(1, dt * 9);
    lamps.uFireC.value.copy(FIRE).multiplyScalar(LEVEL.fire * fl * state.fire); lamps.uCandC.value.copy(CANDLE).multiplyScalar(LEVEL.candle * cl * state.fire);
    lamps.uFireP.value.copy(at).add(q3.set(wave(t * 0.83 + 9) * 0.03, wave(t * 0.71 + 3) * 0.025, wave(t * 0.9 + 21) * 0.02));
    lamps.uGlow.value = 0.04 + 0.96 * state.fire * (0.9 + 0.1 * fl); out.U.uLit.value = state.fire;
    const D = keys(); let gone = 0; D.forEach((d) => (gone += d.value)); lamps.uBare.value = D.length ? gone / D.length : 0;
    panes.forEach((p) => { p.mesh.visible = p.burn.value < 0.3; });
    applyWeather(!!state.dream); hands(dt);
    flames.forEach((f, i) => f.update(camera, state.fire * (i ? 0.55 : 1) * (0.92 + 0.08 * fl)));
    (sparks.material as THREE.ShaderMaterial).uniforms.uAmt.value = state.fire; (wicks.material as THREE.ShaderMaterial).uniforms.uAmount.value = state.fire;
  }
  const q3 = new THREE.Vector3();

  return { arch, props, dissolves, pivots, outside: out, flames, sparks, wicks, state, wx, LEVEL, setFire, setDream, update, readPage, sheet };
}

// ---------------------------------------------------------------- a sheet of paper you can write on

function makePage() {
  const cv = document.createElement("canvas"); cv.width = 1024; cv.height = 1316; const x = cv.getContext("2d")!, W = cv.width, H = cv.height;
  // rag paper: cream, a little darker at the edges, with fibres and the odd brown spot
  const base = document.createElement("canvas"); base.width = W; base.height = H; const y = base.getContext("2d")!; y.fillStyle = "#d8cbb0"; y.fillRect(0, 0, W, H);
  let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 2600; i++) { y.strokeStyle = r() < 0.5 ? `rgba(120,96,62,${0.03 + r() * 0.05})` : `rgba(255,246,224,${0.04 + r() * 0.06})`; y.lineWidth = 0.6 + r() * 1.2; const a = r() * W, b = r() * H, c = r() * 6.283, l = 8 + r() * 34; y.beginPath(); y.moveTo(a, b); y.quadraticCurveTo(a + Math.cos(c) * l * 0.5 + r() * 6, b + Math.sin(c) * l * 0.5, a + Math.cos(c) * l, b + Math.sin(c) * l); y.stroke(); }
  for (let i = 0; i < 26; i++) { const a = r() * W, b = r() * H, R = 4 + r() * 26, g = y.createRadialGradient(a, b, 0, a, b, R); g.addColorStop(0, `rgba(134,92,46,${0.05 + r() * 0.1})`); g.addColorStop(1, "rgba(134,92,46,0)"); y.fillStyle = g; y.fillRect(a - R, b - R, R * 2, R * 2); }
  for (const [x0, y0, x1, y1] of [[0, 0, 90, 0], [W, 0, W - 90, 0], [0, 0, 0, 90], [0, H, 0, H - 90]] as const) { const g = y.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, "rgba(120,86,44,0.32)"); g.addColorStop(1, "rgba(120,86,44,0)"); y.fillStyle = g; y.fillRect(0, 0, W, H); }
  const texture = new THREE.CanvasTexture(cv); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8; x.drawImage(base, 0, 0);
  function write(text: string) {
    x.drawImage(base, 0, 0); x.fillStyle = x.strokeStyle = "rgba(30,18,10,0.95)"; x.lineWidth = 1.1; x.font = `57px "Study Ink", "IM Fell English", serif`; x.textAlign = "center"; x.textBaseline = "middle";
    const lines: string[] = []; let line = ""; for (const w of text.split(" ")) { const n = line ? `${line} ${w}` : w; if (x.measureText(n).width > 820 && line) { lines.push(line); line = w; } else line = n; } lines.push(line);
    lines.forEach((l, i) => { const y = H * 0.42 + (i - (lines.length - 1) / 2) * 80; x.fillText(l, W / 2, y); x.strokeText(l, W / 2, y); }); texture.needsUpdate = true;
  }
  return { texture, write };
}

// ---------------------------------------------------------------- sparks, climbing out of the logs and up the chimney

function makeSparks() {
  const N = 110, s = new Float32Array(N * 4); for (let i = 0; i < N * 4; i++) s[i] = Math.random();
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(N * 3), 3)); g.setAttribute("aS", new THREE.BufferAttribute(s, 4));
  const p = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: { uTime: lamps.uTime, uAmt: { value: 1 }, uPx: { value: Math.min(devicePixelRatio, 2) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    vertexShader: `attribute vec4 aS; uniform float uTime, uAmt, uPx; varying float vA; void main(){ float k = fract(uTime * (0.22 + aS.w * 0.3) + aS.x); vec3 p = vec3(${FX.toFixed(2)} + (aS.y - 0.5) * 0.44, 0.24, -1.73 + (aS.z - 0.5) * 0.16);
      p.y += k * (0.5 + aS.w * 0.9); p.x += sin(uTime * 1.9 + aS.x * 40.0 + k * 9.0) * 0.07 * k; p.z += cos(uTime * 1.5 + aS.y * 40.0 + k * 8.0) * 0.06 * k + max(0.0, p.y - 0.85) * -0.5; vA = smoothstep(0.0, 0.05, k) * pow(1.0 - k, 1.4) * step(0.55, aS.z) * uAmt;
      vec4 mv = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = max(1.0, (1.1 + 1.7 * aS.w) * uPx * 2.6 / -mv.z); }`,
    fragmentShader: `varying float vA; void main(){ gl_FragColor = vec4(vec3(1.0, 0.36, 0.07) * 8.0 * vA * smoothstep(0.5, 0.1, length(gl_PointCoord - 0.5)), 1.0); }` }));
  p.frustumCulled = false; p.renderOrder = 4; return p;
}

// ---------------------------------------------------------------- candle flames

/** One small card for each flame, which always faces you. The candle tips were measured from the models. */
function makeWicks() {
  const T: [number, number, number, number][] = [[1.4135, 1.1462, -0.6788, 1], [1.3962, 1.1045, -0.5848, 1], [1.4871, 1.1032, -0.6169, 1], [1.3405, 1.1038, -0.7386, 1], [1.4303, 1.103, -0.7725, 1], [1.5028, 1.0989, -0.7101, 1], [1.3254, 1.099, -0.6455, 1], [-2.17, 0.845, -0.8, 0.75], [-1.75, 1.508, -1.55, 0.95], [-0.7, 1.508, -1.475, 0.95]];
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute("aAt", new THREE.InstancedBufferAttribute(new Float32Array(T.flat()), 4)); g.instanceCount = T.length;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uTime: lamps.uTime, uAmount: { value: 1 }, uFlip: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    vertexShader: `attribute vec4 aAt; uniform float uFlip; varying vec2 vP; varying float vPh; void main(){ vP = position.xy; vPh = aAt.x * 91.0 + aAt.z * 73.0; vec4 mv = viewMatrix * vec4(aAt.xyz, 1.0); mv.xy += vec2(position.x * 0.040, (position.y * 0.040 + 0.0165) * uFlip) * aAt.w; mv.z += 0.008; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */ `uniform float uTime, uAmount; varying vec2 vP; varying float vPh;
      void main(){ vec2 p = vP * 0.040 + vec2(0.0, 0.0165); float t = uTime, h = clamp(p.y / 0.034, 0.0, 1.0);
        p.x += (sin(t * 6.3 + vPh + h * 3.0) * 0.6 + sin(t * 10.7 + vPh * 1.7 + h * 4.0) * 0.4) * 0.0013 * h * h + sin(t * 1.3 + vPh) * 0.0008 * h; float tall = 0.0325 * (1.0 + 0.06 * sin(t * 3.1 + vPh) + 0.04 * sin(t * 8.9 + vPh * 2.0)), y = p.y / tall;
        float w = 0.0046 * pow(clamp(y * 3.4 + 0.10, 0.0, 1.0), 0.6) * pow(clamp(1.0 - y, 0.0, 1.0), 0.72), d = abs(p.x) / max(w, 1e-5); float body = (1.0 - smoothstep(0.55, 1.05, d)) * step(-0.03, y) * step(y, 1.0);
        float hot = smoothstep(0.06, 0.42, y) * (1.0 - 0.45 * smoothstep(0.7, 1.0, y)), wick = smoothstep(0.0011, 0.0004, abs(p.x)) * smoothstep(0.24, 0.10, y);
        vec3 c = mix(vec3(1.0, 0.42, 0.08), vec3(1.0, 0.80, 0.42), hot * (1.0 - 0.5 * d * d)) * body * (0.35 + 9.0 * hot) * (1.0 - 0.75 * wick);
        c += vec3(0.05, 0.16, 1.0) * body * (1.0 - smoothstep(0.02, 0.26, y)) * 1.6; float r = length(vec2(p.x, (p.y - 0.014) * 0.72)); c += vec3(1.0, 0.50, 0.17) * (0.11 * exp(-r * 190.0) + 0.035 * exp(-r * 75.0)) * 6.0 * smoothstep(1.0, 0.7, max(abs(vP.x), abs(vP.y)));
        gl_FragColor = vec4(c * uAmount, 1.0); }` }));
  m.frustumCulled = false; m.renderOrder = 6; return m;
}
