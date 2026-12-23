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
uniform sampler2D tA, tB, tWall; uniform vec2 uRes; uniform float uTime, uGA, uGB, uOut, uWall, uMacro, uFrame, uSpill, uFog, uGrain, uCell;
uniform vec4 uCam;    // where on the wall the camera looks (x, y), how much of it is in view, and how far the camera is tipped
uniform vec4 uGrid;   // how many frames across, how many rows, how many in the last (oldest) row, and the first column
uniform vec3 uShotA, uShotB, uShotM;  // how the whole wall is framed when it becomes one picture
out vec4 o;
float h1(vec2 p){ p = fract(p * vec2(0.1031, 0.1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 13.7); }
float h2(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float ease(float a, float b, float x){ return smoothstep(a, b, x); }
vec3 cell(float row, float k, vec2 f, float lod){ float e = min(0.5, 0.5 * exp2(lod) / uCell); f = clamp(f, e, 1.0 - e); return textureLod(tWall, vec2((k + f.x) / 16.0, 1.0 - (row + 1.0 - f.y) / 8.0), lod).rgb; }
vec3 morning(vec2 id, vec2 f, float lod){
  float a = h1(id + 7.0), b = h2(id + 3.0), c = h2(id * 1.7 + 11.0), row = floor(a * 8.0), ph = fract(b + uTime / (5.0 + 4.0 * c)), k = ph * 15.0, i = floor(k);
  vec3 v = mix(cell(row, i, f, lod), cell(row, min(i + 1.0, 15.0), f, lod), k - i); return v * ease(1.0, 0.93, ph) * ease(0.0, 0.03, ph); }
// a film that fills the screen has no edges: past the end of the picture its light carries on, out of focus, and is lost in the dark
vec3 open(sampler2D t, vec2 uv){
  vec2 d = max(max(-uv, uv - 1.0), 0.0) * vec2(1.0, 0.667); float k = dot(d, d); if (k <= 0.0) return texture(t, clamp(uv, 0.004, 0.996)).rgb; if (k > 0.07) return vec3(0.0);
  vec2 m = clamp(uv, 0.004, 0.996), s = (d.y > d.x ? vec2(1.0, 0.0) : vec2(0.0, 1.0)) * min(0.075, sqrt(k) * 0.9); vec3 c = vec3(0.0); for (float i = -4.0; i <= 4.0; i++) c += texture(t, clamp(m + s * i * 0.25, 0.004, 0.996)).rgb;
  return c / 9.0 * exp(-k / 0.0115); }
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
    if (uGB > 0.0) { vec2 b = uShotB.xy + (P - uShotA.xy) * (uShotB.z / uShotA.z); c += open(tB, vec2(b.x, b.y * 1.5)) * uGB; }
    bool one = id == vec2(0.0); if (one || uSpill > 0.0) c += open(tA, q) * uGA * (one ? 1.0 : uSpill);
    if (!one && uWall > 0.0) {
      float col = id.x - uGrid.w; bool is = col >= 0.0 && col < uGrid.x && id.y >= 0.0 && id.y <= uGrid.y && (id.y > 0.0 || id.x < 0.0) && (id.y < uGrid.y || col < uGrid.z);
      float lod = clamp(log2(foot * uCell), 0.0, log2(uCell)), tiny = ease(0.10, 0.45, pw);
      if (is) {
        vec3 m = morning(id, f, lod);
        // a thin dark line between one morning and the next, for as long as it can be seen
        vec2 e = min(f, 1.0 - f) * vec2(1.0, 0.667); float gap = smoothstep(0.012 - pw * 0.5, 0.012 + pw * 0.7, min(e.x, e.y)); m *= mix(gap, 0.93, ease(0.02, 0.12, pw));
        if (uMacro > 0.0) {
          vec2 w = (vec2(col + 0.5, id.y + 0.5) - vec2(uGrid.x, uGrid.y) * 0.5) / uGrid.x * vec2(1.0, 0.667); vec2 u = uShotM.xy + w * uShotM.z; vec3 M = open(tB, vec2(u.x, u.y * 1.5));
          float l = dot(m, vec3(0.3, 0.59, 0.11)); vec3 big = M * (0.70 + min(l, 0.6) * 1.5) + m * 0.10; big = mix(big, M * (1.04 + 0.52 * (h2(id + 21.0) - 0.5)) + m * 0.04, tiny);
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
uniform sampler2D tFilm, tOther, tSky; uniform vec2 uRes; uniform float uTime, uGrain, uIn, uSun, uSettled; uniform vec2 uUp;   // how far each hand is raised
uniform vec4 uOne, uTwo;   // for each hand: where it stands (x of the hand, y of the bottom), how big, and how much it leans
uniform vec2 uFade;
out vec4 o;
float h2(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
// a screen is wider than the film. To the left of the hand the sky is stretched, a little more the further it goes, to reach the edge
float reach(float x, float low){ float d = 0.40 - x, m = 0.40 - low; return d <= 0.0 || m < 0.39 ? x : 0.40 - d / (1.0 + d * (m / 0.385 - 1.0) / m); }
vec2 at(vec2 p, vec4 h, float mid, float drop){ float r = uRes.x / uRes.y, H = h.z * 1.2667; vec2 d = vec2((p.x - h.x) * r, p.y - h.y); float a = h.w; d = mat2(cos(a), -sin(a), sin(a), cos(a)) * d; return vec2(mid + d.x / (h.z * 1.7778), d.y / H + drop); }
void main(){
  vec2 p = gl_FragCoord.xy / uRes; vec2 a = at(p, uOne, 0.675, 0.0), b = a; vec2 q = vec2(clamp(reach(a.x, at(vec2(0.0, p.y), uOne, 0.675, 0.0).x), 0.004, 0.996), clamp(a.y, 0.012, 0.996));
  vec3 sky = texture(tSky, q).rgb, c = sky;
  // the first hand: the film itself, but until it is all the way up, only what it does to the light, lower down
  float d1 = 1.0 - uUp.x; vec2 l = vec2(q.x, a.y + d1 * 0.86);
  if (uUp.x > 0.0) {
    vec3 m = l.y > 1.0 ? vec3(1.0) : clamp(texture(tFilm, vec2(q.x, clamp(l.y, 0.012, 0.996))).rgb / max(texture(tSky, vec2(q.x, clamp(l.y, 0.012, 0.996))).rgb * 0.88, 0.02), 0.0, 1.0);
    m = mix(vec3(1.0), m, smoothstep(0.30, 0.40, q.x) * smoothstep(-0.02, 0.0, a.x)); c = mix(sky * m, texture(tFilm, q).rgb, uSettled); }
  // the second: the same hand turned over. It only ever takes light away, so the sun behind it is the same sun
  if (uUp.y > 0.0) { vec4 h = uTwo; vec2 u = at(vec2(2.0 * h.x - p.x, p.y), h, 0.655, (1.0 - uUp.y) * 0.86); if (u.x > 0.0 && u.x < 1.0 && u.y < 1.0) c *= texture(tOther, vec2(u.x, max(u.y, 0.012))).rgb; }
  float lum = dot(c, vec3(0.3, 0.59, 0.11)); c = mix(c * 0.62, c, uSun) * (0.16 + 0.84 * uSun);
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.35);                                                                // a little more contrast
  float down = smoothstep(uFade.x, uFade.y, p.y); c *= down;
  vec2 v = p - 0.5; c *= 1.0 - 0.32 * smoothstep(0.35, 0.80, length(v));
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
  type Film = { clip: Clip; tex: WebGLTexture; drawn: number; ready: Promise<boolean> };
  const films = new Map<string, Film>();
  function film(name: string): Film { let f = films.get(name); if (!f) { const c = clip(name); films.set(name, (f = { clip: c, tex: texture(), drawn: -1, ready: c.ready })); } return f; }
  function hand2card(f: Film | null, unit: number) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, f ? f.tex : blank); if (!f) return; const v = f.clip.video, t = f.clip.at() + v.currentTime * 1e-4; if (v.readyState >= 2 && t !== f.drawn) { f.drawn = t; gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, v); } }
  const blank = texture(); let wall: WebGLTexture | null = null, plate: WebGLTexture | null = null, cell = 256;
  async function picture(url: string, mips: boolean) {
    const img = new Image(); img.src = BASE + url; await img.decode(); const t = texture(mips); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); if (mips) gl.generateMipmap(gl.TEXTURE_2D); return { t, w: img.width };
  }

  // ---------------------------------------------------------------- what is on screen
  /** The mornings. `a` and `b` are the two films that can be on the first frame at once; `b` is also what the whole wall turns into. */
  const st = { a: null as ShotName | null, b: null as ShotName | null, ga: 0, gb: 0, /** where the edge of the Earth sits, from the top */ level: 0.44, /** the same for the film that is coming in, if it is different */ levelB: null as number | null, /** how close */ near: 0, out: 0, wall: 0, macro: 0, frame: 0, spill: 1, fog: 0, /** 0: it backs straight away from the last morning. 1: it keeps the light in the middle of the picture */ aim: 0,
    /** the camera: 0 is one morning, 1 is all of them. `tip` is how far it leans, in degrees. */ back: 0, tip: 0, /** how far the picture is moved to the right, to leave room for the words */ side: 0, /** 1: on its way to tomorrow */ next: 0, foot: 0 };
  const hs = { up: [0, 0] as [number, number], seen: [0, 0] as [number, number], sun: 0.5, in: 0, settled: 0, tall: false };
  let mode: "sky" | "hand" | null = null, w = 2, h = 2, full = 1, ratio = 1, raf = 0, was = 0, time = 0, dead = false;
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
    for (const [n, v] of [["uTime", time], ["uGA", st.ga], ["uGB", st.back > 0 && st.macro > 0 ? 0 : st.gb], ["uOut", st.out], ["uWall", wall ? st.wall : 0], ["uMacro", st.macro], ["uFrame", st.frame], ["uSpill", st.spill], ["uFog", st.fog], ["uGrain", 0.030], ["uCell", cell]] as [string, number][]) gl.uniform1f(u(n), v);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  const LOOP: [number, number] = [7.40, 17.80];
  function drawHand(dt: number) {
    hand ??= program(HAND); const { p, u } = hand; gl.useProgram(p); const F = film("hand"), M = film("hand2");
    for (const i of [0, 1] as const) { hs.seen[i] += (hs.up[i] - hs.seen[i]) * Math.min(1, dt * 10); if (Math.abs(hs.up[i] - hs.seen[i]) < 0.0006) hs.seen[i] = hs.up[i]; }
    // the film starts when the hand does, and once it has been all the way through it goes back and forth
    const v = F.clip.video; if (hs.up[0] > 0 && v.paused) { void v.play().catch(() => {}); void M.clip.video.play().catch(() => {}); } if (v.currentTime > LOOP[1]) v.currentTime = LOOP[0]; if (hs.seen[0] === 0 && !v.paused) { v.pause(); v.currentTime = 0; }
    M.clip.video.loop = true;
    hand2card(F, 0); hand2card(M, 1); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, plate ?? blank); gl.uniform1i(u("tFilm"), 0); gl.uniform1i(u("tOther"), 1); gl.uniform1i(u("tSky"), 2);
    const up = hs.seen.map((x) => 1 - Math.pow(1 - x, 2.2)), tall = full < 0.8; hs.settled += ((hs.seen[0] > 0.985 ? 1 : 0) - hs.settled) * Math.min(1, dt * 5); hs.sun += (Math.min(1, 0.50 + 0.36 * hs.seen[0] + 0.14 * hs.seen[1]) - hs.sun) * Math.min(1, dt * 3);
    // on a wide screen they stand to the right of the words; on a tall one, side by side above them
    const words = Math.min(0.46, 600 / innerWidth), big = tall ? 0.72 * full : Math.min(0.82, ((0.985 - words) * full) / (1.7778 * 0.41 * 1.80)), y = tall ? 0.50 : 0, sway = Math.sin(time * 0.5) * 0.004;
    const gap = (big * 0.655) / full, one = tall ? 0.742 : 0.985 - (big * 1.7778 * 0.205) / full; gl.uniform4f(u("uOne"), one, y, big, 0); gl.uniform4f(u("uTwo"), one - gap, y - 0.012, big * 0.97, 0.05 + sway);
    gl.uniform2f(u("uRes"), w, h); gl.uniform2f(u("uUp"), up[0], up[1]); gl.uniform2f(u("uFade"), tall ? 0.42 : -0.2, tall ? 0.60 : -0.1);
    for (const [n, x] of [["uTime", time], ["uIn", hs.in], ["uSun", S(hs.sun)], ["uSettled", hs.settled], ["uGrain", 0.028]] as [string, number][]) gl.uniform1f(u(n), x);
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
    async hand() { const [t] = await Promise.all([plate ? null : picture("tex/hand_sky.jpg", false), film("hand").ready, film("hand2").ready]); if (t && !dead) plate = t.t; hand ??= program(HAND); },
    video: (n: ShotName) => film(FILMS[n]).clip.video,
    play(n: ShotName, from = 0, rate = 1) { const v = film(FILMS[n]).clip; v.video.playbackRate = rate; v.play(from); },
    stop(n: ShotName) { film(FILMS[n]).clip.stop(); },
    show(m: "sky" | "hand" | null) { mode = m; cancelAnimationFrame(raf); if (m) { was = 0; size(); speed = pace(DPR, (r) => { ratio = r / DPR; size(); }); raf = requestAnimationFrame(loop); } else for (const f of films.values()) f.clip.stop(); },
    /** Neither scene is wanted any more. */
    free() { dead = true; this.show(null); watch.disconnect(); for (const f of films.values()) f.clip.free(); films.clear(); gl.getExtension("WEBGL_lose_context")?.loseContext(); },
    get mode() { return mode; },
  };
}
