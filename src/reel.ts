// Two scenes made of real film, and nothing else.
//
// The mornings (chapter six) are sunrises filmed from the International Space Station by the people on board. Each one is
// a time lapse from NASA's Crew Earth Observations. To begin with one of them fills the screen. Then the camera lets go,
// and it turns out to be one little frame on a wall of 1,826,213 of them, one for every morning since history began. The
// wall isn't stored anywhere: for every pixel the shader works out which morning it is looking at, picks one of eight
// sunrises for it and a moment in it, and reads that from one picture. Seen whole, the wall is a sunrise too.
//
// The hand (chapter eight) is a real hand held up to the real sun, filmed by SHVETS production (Pexels). Dividing each
// frame by the sky behind it leaves only how much light the hand lets through, so it can be lifted into the frame, and
// the same hand, turned over, can come up beside it.

import { clip, type Clip } from "./sunfilm";
import { pace } from "./pace";

const BASE = import.meta.env.BASE_URL, small = matchMedia("(pointer: coarse)").matches && Math.min(screen.width, screen.height) < 1100;

const VERT = `#version 300 es
in vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }`;

const SKY = `#version 300 es
precision highp float; precision highp sampler2D;
uniform sampler2D tA, tB, tWall; uniform vec2 uRes; uniform float uTime, uGA, uGB, uOut, uWall, uMacro, uFrame, uSpill, uMove, uFog, uGrain, uCell;
uniform vec4 uCam;    // where on the wall the camera looks (x, y), how much of it is in view, and how far the camera is tipped
uniform vec4 uGrid;   // how many frames across, how many rows, how many in the last (oldest) row, and the first column
uniform vec3 uShotA, uShotB, uShotM;  // how the whole wall is framed when it becomes one picture
out vec4 o;
float h1(vec2 p){ p = fract(p * vec2(0.1031, 0.1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 13.7); }
float h2(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float ease(float a, float b, float x){ return smoothstep(a, b, x); }
vec3 cell(float row, float k, vec2 f, float lod){ float e = min(0.5, 0.5 * exp2(lod) / uCell); f = clamp(f, e, 1.0 - e); return textureLod(tWall, vec2((k + f.x) / 16.0, 1.0 - (row + 1.0 - f.y) / 8.0), lod).rgb; }
vec3 morning(vec2 id, vec2 f, float lod){
  float a = h1(id + 7.0), b = h2(id + 3.0), c = h2(id * 1.7 + 11.0), row = floor(a * 8.0), ph = fract(b + uTime / (13.0 + 9.0 * c)), k = ph * 15.0, i = floor(k);
  vec3 v = mix(cell(row, i, f, lod), cell(row, min(i + 1.0, 15.0), f, lod), k - i); return v * (1.0 - smoothstep(0.88, 1.0, ph)) * smoothstep(0.0, 0.08, ph); }
// a film that fills the screen has no edges: it is lost in the dark well before the picture ends, above and below. To the
// sides, where there is nothing but sky, its light carries on a little way, out of focus
vec3 open(sampler2D t, vec2 uv, float fade){
  float d = max(max(-uv.x, uv.x - 1.0), 0.0); if (d > 0.22 || uv.y < 0.0 || uv.y > 1.0) return vec3(0.0);
  float k = mix(1.0, smoothstep(0.015, 0.34, uv.y) * smoothstep(1.0, 0.90, uv.y), fade); if (d <= 0.0) return texture(t, clamp(uv, 0.004, 0.996)).rgb * k;
  vec2 m = clamp(uv, 0.004, 0.996); vec3 c = vec3(0.0); for (float i = -4.0; i <= 4.0; i++) c += texture(t, clamp(m + vec2(0.0, min(0.05, d * 0.6) * i * 0.25), 0.004, 0.996)).rgb;
  return c / 9.0 * exp(-d * d / 0.0085) * k; }
float soft(vec2 p){ vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + 1.0), f.x), f.y); }
// the lights go out: the faint ones first, and some districts before others
vec3 lights(vec3 c, vec2 q){ if (uOut <= 0.0) return c; float n = soft(q * 7.0) * 0.6 + soft(q * 19.0 + 9.0) * 0.4, l = max(c.r, max(c.g, c.b)), less = uOut * (0.55 + 1.1 * n); return c * max(l - less, 0.0) / max(l, 1e-3) * (1.0 - uOut * uOut); }
void main(){
  vec2 s = (gl_FragCoord.xy - 0.5 * uRes) / uRes.x;                       // in screen widths, from the middle
  // a ray from the camera to the wall. The camera swings round the point it looks at
  float st = sin(uCam.w), ct = cos(uCam.w), F = 1.0, D = uCam.z * F, den = F * ct - s.y * st;
  float t = D * ct / max(den, 1e-4); vec2 P = vec2(uCam.x + t * s.x, uCam.y - D * st + t * (F * st + s.y * ct));
  vec3 c = vec3(0.0); float px = uCam.z / uRes.x, far = t / D;
  if (den > 0.004) {
    vec2 q = vec2(P.x, P.y * 1.5), id = floor(q), f = q - id; float pw = max(px * far, 1e-6), foot = pw * mix(1.0, far, 0.35);
    if (uGB > 0.0) { vec2 b = uShotB.xy + (P - uShotA.xy) * (uShotB.z / uShotA.z); c += open(tB, vec2(b.x, b.y * 1.5), 1.0) * uGB; }
    bool one = id == vec2(0.0); if (one || uSpill > 0.0) c += open(tA, q, uSpill) * uGA * (one ? 1.0 : uSpill);
    if (!one && uWall > 0.0) {
      float col = id.x - uGrid.w; bool is = col >= 0.0 && col < uGrid.x && id.y >= 0.0 && id.y <= uGrid.y && (id.y > 0.0 || id.x < 0.0) && (id.y < uGrid.y || col < uGrid.z);
      float lod = clamp(log2(foot * uCell), 0.0, log2(uCell)), tiny = ease(0.10, 0.45, pw);
      if (is) {
        vec3 m = morning(id, f, lod); float still = 1.0 - uMove * smoothstep(0.12, 0.60, pw);      // frames too small to see would only sparkle as they go by
        m = mix(vec3(0.050, 0.056, 0.072), m, 0.18 + 0.82 * still);
        // a thin dark line between one morning and the next, for as long as it can be seen
        vec2 e = min(f, 1.0 - f) * vec2(1.0, 0.667); float gap = smoothstep(0.012 - pw * 0.5, 0.012 + pw * 0.7, min(e.x, e.y)); m *= mix(gap, 0.93, ease(0.02, 0.12, pw));
        if (uMacro > 0.0) {
          vec2 w = (vec2(col + 0.5, id.y + 0.5) - vec2(uGrid.x, uGrid.y) * 0.5) / uGrid.x * vec2(1.0, 0.667); vec2 u = uShotM.xy + w * uShotM.z; vec3 M = open(tB, vec2(u.x, u.y * 1.5), 1.0);
          float l = dot(m, vec3(0.3, 0.59, 0.11)); vec3 big = M * (0.70 + min(l, 0.6) * 1.5) + m * 0.10; big = mix(big, M * (1.04 + 0.52 * still * (h2(id + 21.0) - 0.5)) + m * 0.04, tiny);
          m = mix(m, big, uMacro); }
        c += m * uWall * exp(-max(0.0, far - 1.0) * uFog);
      } else if (id == vec2(1.0, 0.0)) {                                    // the next one. There is nothing in it
        vec2 e = min(f, 1.0 - f) * vec2(1.0, 0.667); float d = min(e.x, e.y), wd = max(0.0018, pw * 1.5); c += vec3(0.92, 0.95, 1.0) * 0.8 * uFrame * (1.0 - smoothstep(wd * 0.5, wd, abs(d - 0.012)));
      }
    }
  }
  c = lights(c, s);
  vec2 v = s * vec2(1.0, uRes.x / uRes.y); c *= 1.0 - 0.30 * smoothstep(0.35, 0.85, length(v));
  float g = h2(gl_FragCoord.xy + fract(uTime * 7.31) * 517.0) - 0.5; c += g * uGrain * (0.35 + 0.65 * sqrt(max(c.g, 0.0)));
  o = vec4(max(c, 0.0), 1.0); }`;

const HAND = `#version 300 es
precision highp float; precision highp sampler2D;
uniform sampler2D tHand, tSky; uniform vec2 uRes, uTurn, uFade; uniform float uTime, uGrain, uIn, uSun, uSky;
uniform vec4 uOne, uTwo;   // for each hand: the middle of it, the bottom of it, how big (all in screen heights), and how much it leans
out vec4 o;
float h2(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
// sixteen pictures of the hand, each turned a hair further than the last. White is where the light gets past it
vec3 one(vec2 q, float i, float lod){ return textureLod(tHand, vec2((mod(i, 8.0) + q.x) / 8.0, 1.0 - (floor(i / 8.0) + 1.0 - q.y) / 2.0), lod).rgb; }
vec3 turned(vec2 q, float t, float lod){ float i = floor(t); return mix(one(q, i, lod), one(q, min(15.0, i + 1.0), lod), t - i); }
void put(inout vec3 c, vec3 sky, vec2 p, vec4 h, float t, float flip){
  vec2 d = p - h.xy; float a = h.w; d = mat2(cos(a), -sin(a), sin(a), cos(a)) * d; vec2 q = vec2(0.5 + flip * d.x / (h.z * 0.8), d.y / h.z); if (q.x < 0.03 || q.x > 0.97 || q.y > 0.97) return;
  q.y = max(q.y, 0.035); float lod = max(0.0, log2(640.0 / (h.z * uRes.y))); vec3 m = min(turned(q, t, lod) * 1.02, 1.0), soft = turned(q, t, 4.6);
  c = c * m + sky * max(soft - m, 0.0) * 0.30 * uSun; }                                                        // and a little light spills round the edges
void main(){
  vec2 s = gl_FragCoord.xy / uRes; float r = uRes.x / uRes.y; vec2 p = vec2(s.x * r, s.y);
  vec2 q = r > 1.7778 ? vec2(s.x, 0.5 + (s.y - 0.5) * 1.7778 / r) : vec2(uSky + (s.x - 0.5) * r / 1.7778, s.y); vec3 sky = texture(tSky, clamp(q, 0.004, 0.996)).rgb, c = sky;
  put(c, sky, p, uTwo, uTurn.y, -1.0); put(c, sky, p, uOne, uTurn.x, 1.0);
  float lum = dot(c, vec3(0.3, 0.59, 0.11)); c = mix(c * 0.62, c, uSun) * (0.16 + 0.84 * uSun); c = mix(c, c * c * (3.0 - 2.0 * c), 0.35);
  c *= smoothstep(uFade.x, uFade.y, s.y); vec2 v = s - 0.5; c *= 1.0 - 0.32 * smoothstep(0.35, 0.80, length(v));
  c += (h2(gl_FragCoord.xy + fract(uTime * 7.31) * 517.0) - 0.5) * uGrain * (0.4 + 0.6 * sqrt(max(lum, 0.0)));
  o = vec4(max(c, 0.0) * uIn, 1.0); }`;

/** How each sunrise sits in its own frame: how high the edge of the Earth is, and where along it the sun comes up. */
export const SHOTS6 = { night: { edge: 0.735, sun: 0.44 }, one: { edge: 0.300, sun: 0.36 }, two: { edge: 0.470, sun: 0.755 }, three: { edge: 0.420, sun: 0.80 }, cut: { edge: 0.500, sun: 0.60 }, late: { edge: 0.500, sun: 0.44 } };
export type ShotName = keyof typeof SHOTS6;
const FILMS: Record<ShotName, string> = { night: "morning_night", one: "morning_1", two: "morning_2", three: "morning_3", cut: "morning_cut", late: "morning_late" };
export const REEL_FILES = { mornings: small ? "tex/mornings_m.jpg" : "tex/mornings.jpg" };

/** Every morning since history began: how they are laid out, so that all of them together have the shape of the screen. */
export const ALL = 1826213;
function layout(aspect: number) {
  // the newest row stops in the middle, because the next one hasn't happened yet. What doesn't fit in whole rows goes at the top
  const W = Math.max(8, Math.round(Math.sqrt((ALL * aspect) / 1.5) / 2) * 2), half = W / 2, left = ALL - (half + 1), rows = Math.floor(left / W); return { W, rows: rows + 1, last: left - rows * W, first: -half };
}

export type Reel = ReturnType<typeof buildReel>;
export function buildReel(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: "high-performance" })!;
  if (!gl) throw new Error("no webgl2");
  const shader = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return s; };
  function program(frag: string) {
    const p = gl.createProgram()!; gl.attachShader(p, shader(gl.VERTEX_SHADER, VERT)); const f = shader(gl.FRAGMENT_SHADER, frag); gl.attachShader(p, f); gl.bindAttribLocation(p, 0, "p"); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) console.error("reel", gl.getShaderInfoLog(f), gl.getProgramInfoLog(p));
    const at = new Map<string, WebGLUniformLocation | null>(); return { p, u: (n: string) => { if (!at.has(n)) at.set(n, gl.getUniformLocation(p, n)); return at.get(n)!; } };
  }
  const tri = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, tri); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  let sky: ReturnType<typeof program> | null = null, hand: ReturnType<typeof program> | null = null;

  function texture(mips = false) { const t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; }
  /** A film and the picture of it on the card. It is only handed over again when there is a new frame. */
  type Film = { clip: Clip; tex: WebGLTexture; drawn: number; ready: Promise<boolean>; /** 0 until the first frame from the new place is here */ in: number; wait: boolean };
  const films = new Map<string, Film>();
  function film(name: string): Film { let f = films.get(name); if (!f) { const c = clip(name); films.set(name, (f = { clip: c, tex: texture(), drawn: -1, ready: c.ready, in: 1, wait: false })); } return f; }
  function hand2card(f: Film | null, unit: number) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, f ? f.tex : blank); if (!f) return; const v = f.clip.video, t = f.clip.at(); f.in = f.wait ? 0 : Math.min(1, f.in + 0.12); if (v.readyState >= 2 && !v.seeking && t !== f.drawn) { f.drawn = t; f.wait = false; gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, v); } }
  const blank = texture(); let wall: WebGLTexture | null = null, plate: WebGLTexture | null = null, palms: WebGLTexture | null = null, cell = 256;
  async function picture(url: string, mips: boolean) {
    const img = new Image(); img.src = BASE + url; await img.decode(); const t = texture(mips); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); if (mips) gl.generateMipmap(gl.TEXTURE_2D); return { t, w: img.width };
  }

  // ---------------------------------------------------------------- what is on screen
  /** The mornings. `a` and `b` are the two films that can be on the first frame at once; `b` is also what the whole wall turns into. */
  const st = { a: null as ShotName | null, b: null as ShotName | null, ga: 0, gb: 0, /** where the edge of the Earth sits, from the top */ level: 0.44, /** the same for the film that is coming in, if it is different */ levelB: null as number | null, /** how close */ near: 0, out: 0, wall: 0, macro: 0, frame: 0, spill: 1, fog: 0, /** 0: it backs straight away from the last morning. 1: it keeps the light in the middle of the picture */ aim: 0,
    /** the camera: 0 is one morning, 1 is all of them. `tip` is how far it leans, in degrees. */ back: 0, tip: 0, /** how far the picture is moved to the right, to leave room for the words */ side: 0, /** 1: on its way to tomorrow */ next: 0, foot: 0 };
  const hs = { up: [0, 0] as [number, number], seen: [0, 0] as [number, number], sun: 0.5, in: 0, tall: false };
  let mode: "sky" | "hand" | null = null, w = 2, h = 2, full = 1, ratio = 1, raf = 0, was = 0, time = 0, move = 0, dead = false;
  const DPR = Math.min(devicePixelRatio, small ? 2 : 1.75);
  const size = () => { const W = canvas.clientWidth || innerWidth, H = canvas.clientHeight || innerHeight; w = Math.max(2, Math.round(W * DPR * ratio)); h = Math.max(2, Math.round(H * DPR * ratio)); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } full = W / H; };
  const watch = new ResizeObserver(() => { if (mode) { size(); draw(0); } }); watch.observe(canvas); let speed = pace(DPR, (r) => { ratio = r / DPR; size(); });

  /** How a film is framed so the edge of the Earth is at `level` down the screen, and the sun is near the middle of a tall one. */
  function framing(name: ShotName, level: number, near: number) {
    const s = SHOTS6[name], tall = full < 0.8, wide = (tall ? 0.60 : Math.min(1, Math.max(0.80, full / 1.9))) * (1 - near * 0.10), x = Math.min(1 - wide / 2 + (tall ? 0.10 : 0), Math.max(wide / 2 - (tall ? 0.10 : 0), tall ? s.sun : 0.5 + (s.sun - 0.5) * 0.5)); return { x: x - st.side, y: s.edge / 1.5 - (0.5 - level) * (wide / full), wide };
  }
  const S = (x: number) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };

  function drawSky() {
    sky ??= program(SKY); const { p, u } = sky; gl.useProgram(p); const L = layout(full), A = st.a ? film(FILMS[st.a]) : null, B = st.b ? film(FILMS[st.b]) : null;
    hand2card(A, 0); hand2card(B, 1); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, wall ?? blank); gl.uniform1i(u("tA"), 0); gl.uniform1i(u("tB"), 1); gl.uniform1i(u("tWall"), 2);
    const f = framing(st.a ?? st.b ?? "one", st.level, st.near), tip = (st.tip * Math.PI) / 180, st0 = Math.sin(tip), ct = Math.cos(tip);
    move += (((st.back > 0 && st.back < 1) || (st.next > 0 && st.next < 1) ? 1 : 0) - move) * 0.03; f.x += Math.sin(time * 0.11) * 0.006 * f.wide * (1 - st.back); f.y += Math.sin(time * 0.083) * 0.004 * f.wide * (1 - st.back);      // it is never quite still
    // the camera: as it backs away the newest row stays along the bottom of the screen, wherever the camera is leaning
    const k = Math.log(f.wide) * (1 - st.back) + Math.log(L.W) * st.back, wide = Math.exp(k), sb = -0.5 / full, tb = (wide * ct) / (ct - sb * st0), foot = f.y + f.wide * sb;      // foot: what is at the bottom of the screen at the start
    const pin = foot * Math.pow(1 - st.back, 2) - st.foot * wide, y = pin + wide * st0 - tb * (st0 + sb * ct); const m = framing(st.b ?? "one", st.level, 0), sunAt = SHOTS6[st.b ?? "one"], mx = 0, my = (0.5 * L.W) / full, sx = mx + ((sunAt.sun - m.x) / m.wide) * L.W, sy = my + ((sunAt.edge / 1.5 - m.y) / m.wide) * L.W, j = wide / L.W;
    // where it has to look for the light on the wall to stay where it is on the screen, however far back it goes
    const x = f.x + (0 - f.x) * S(st.back * 1.2) + (sx + (mx - sx) * j - 0) * st.aim, Y = y + (sy + (my - sy) * j - y) * st.aim;
    // on the way to tomorrow: in on the empty frame, until it is all there is
    if (st.next > 0) { const end = Math.min(0.86, 0.56 * full), z = Math.exp(Math.log(L.W) * (1 - st.next) + Math.log(end) * st.next), m = (z - end) / (L.W - end); gl.uniform4f(u("uCam"), 1.5 + (0 - 1.5) * m, 1 / 3 + ((0.5 * L.W) / full - 1 / 3) * m, z, 0); }
    else gl.uniform4f(u("uCam"), x, Y, wide, tip);
    const fb = framing(st.b ?? st.a ?? "one", st.levelB ?? st.level, st.near); gl.uniform3f(u("uShotA"), f.x, f.y, f.wide); gl.uniform3f(u("uShotB"), fb.x, fb.y, fb.wide);
    gl.uniform2f(u("uRes"), w, h); gl.uniform4f(u("uGrid"), L.W, L.rows, L.last, L.first); gl.uniform3f(u("uShotM"), m.x, m.y, m.wide);
    for (const [n, v] of [["uTime", time], ["uGA", st.ga * (A?.in ?? 0)], ["uGB", st.back > 0 && st.macro > 0 ? 0 : st.gb * (B?.in ?? 0)], ["uOut", st.out], ["uWall", wall ? st.wall : 0], ["uMacro", st.macro], ["uFrame", st.frame], ["uSpill", st.spill], ["uMove", move], ["uFog", st.fog], ["uGrain", 0.030], ["uCell", cell]] as [string, number][]) gl.uniform1f(u(n), v);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function drawHand(dt: number) {
    hand ??= program(HAND); const { p, u } = hand; gl.useProgram(p);
    for (const i of [0, 1] as const) { hs.seen[i] += (hs.up[i] - hs.seen[i]) * Math.min(1, dt * 7); if (Math.abs(hs.up[i] - hs.seen[i]) < 0.0006) hs.seen[i] = hs.up[i]; }
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, palms ?? blank); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, plate ?? blank); gl.uniform1i(u("tHand"), 0); gl.uniform1i(u("tSky"), 2);
    hs.sun += (Math.min(1, 0.50 + 0.36 * hs.seen[0] + 0.14 * hs.seen[1]) - hs.sun) * Math.min(1, dt * 3);
    // on a wide screen they stand to the right of the words; on a tall one, side by side above them
    const tall = full < 0.8, up = hs.seen.map((x) => 1 - Math.pow(1 - x, 2)), left = tall ? 0 : Math.min(0.46, 600 / innerWidth) * full, room = full - left, big = Math.min(tall ? 0.46 : 0.86, room / 1.22), floor = tall ? 0.50 : -0.02, mid = left + room / 2, off = big * 0.305;
    // each one turns as it comes up, and is never quite still after
    const put = (n: string, i: 0 | 1, x: number, s: number) => { const b = Math.sin(time * 0.62 + i * 2.1), rise = 1 - up[i]; gl.uniform4f(u(n), x, floor - rise * (floor + big * 1.05) + b * 0.003, big * s, (i ? -1 : 1) * (0.03 + rise * 0.22 + Math.sin(time * 0.43 + i) * 0.006)); return Math.max(0, Math.min(15, 1.5 + up[i] * 9 + b * 2.2 + Math.sin(time * 0.29 + i * 4) * 1.6)); };
    gl.uniform2f(u("uTurn"), put("uOne", 0, mid + off, 1), put("uTwo", 1, mid - off, 0.97)); gl.uniform1f(u("uSky"), 0.64);
    gl.uniform2f(u("uRes"), w, h); gl.uniform2f(u("uFade"), tall ? 0.42 : -0.2, tall ? 0.60 : -0.1);
    for (const [n, x] of [["uTime", time], ["uIn", hs.in], ["uSun", S(hs.sun)], ["uGrain", 0.028]] as [string, number][]) gl.uniform1f(u(n), x);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function draw(dt: number) { if (dead || gl.isContextLost()) return; gl.viewport(0, 0, w, h); if (mode === "sky") drawSky(); else if (mode === "hand") drawHand(dt); }
  const loop = (now: number) => { raf = requestAnimationFrame(loop); const real = was ? (now - was) / 1000 : 0.016, dt = Math.min(0.05, real); was = now; time += dt; speed.frame(real); draw(dt); };

  return {
    st, hands: hs,
    /** How far back the camera has to be for `n` mornings to fill the screen: 0 is one of them, 1 is all. */
    depth(n: number) { const a = Math.log(framing("cut", st.level, 0).wide); return (0.5 * Math.log((n * full) / 1.5) - a) / (Math.log(layout(full).W) - a); },
    /** Get the films for one scene ready. The rest can come later. */
    async mornings(names: ShotName[]) { const [t] = await Promise.all([wall ? null : picture(REEL_FILES.mornings, true), ...names.map((n) => film(FILMS[n]).ready)]); if (t && !dead) { wall = t.t; cell = t.w / 16; } sky ??= program(SKY); },
    ahead(names: ShotName[]) { names.forEach((n) => void film(FILMS[n])); },
    async hand() { const [t, m] = await Promise.all([plate ? null : picture("tex/hand_sky.jpg", false), palms ? null : picture("tex/hands.jpg", true)]); if (t && !dead) plate = t.t; if (m && !dead) palms = m.t; hand ??= program(HAND); },
    video: (n: ShotName) => film(FILMS[n]).clip.video,
    play(n: ShotName, from = 0, rate = 1) { const f = film(FILMS[n]), v = f.clip.video; if (v.playbackRate !== rate) v.playbackRate = rate; if (Math.abs(v.currentTime - from) > 0.04) { f.wait = true; f.clip.play(from); } else void v.play().catch(() => {}); },
    stop(n: ShotName) { film(FILMS[n]).clip.stop(); },
    show(m: "sky" | "hand" | null) { mode = m; cancelAnimationFrame(raf); if (m) { was = 0; size(); speed = pace(DPR, (r) => { ratio = r / DPR; size(); }); raf = requestAnimationFrame(loop); } else for (const f of films.values()) f.clip.stop(); },
    /** Neither scene is wanted any more. */
    free() { dead = true; this.show(null); watch.disconnect(); for (const f of films.values()) f.clip.free(); films.clear(); gl.getExtension("WEBGL_lose_context")?.loseContext(); },
    get mode() { return mode; },
  };
}
