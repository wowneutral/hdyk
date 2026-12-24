// Mornings, made from scratch. Nothing here is filmed: every pixel asks what it would see if it looked that way, at that
// height of the sun, and works it out.
//
//   the air      its colour comes from how air, haze and ozone scatter sunlight, worked out beforehand for every height of
//                the sun and kept in one small table (tex/sky.bin)
//   the clouds   two sheets of them, lit by whatever sunlight gets that far. High clouds see the sun first, so they go first
//   the sea      three sizes of waves. Each bit of water is a small mirror, and the path of light is all the ones that
//                happen to be tilted towards the sun
//   the land     a coast with a town on it, or ridge behind ridge of mountains with mist lying in between
//
// The same few lines draw one morning across the whole screen and every little one on the wall.

const BASE = import.meta.env.BASE_URL;
const NS = 56, NA = 40, NE = 64, S0 = -12, S1 = 15;

/** One morning. `place` 0: a coast with a town. 1: mountains in fog. 2: open sea. 3: dunes. 4: a city across the water. 5: a lake with pines round it. 6: above the clouds. */
export type Day = { place: number; seed: number; /** how much cloud, 0 to 1 */ cloud: number; /** size of the clouds */ big: number; high: number; haze: number; wind: number; warm: number; /** how long the lens is: 1 is wide, 8 makes the sun huge */ zoom: number };
export const day = (d: Partial<Day>): Day => ({ place: 0, seed: 1, cloud: 0.5, big: 1, high: 0.5, haze: 0.3, wind: 0.5, warm: 0, zoom: 1, ...d });

export const DAWN = `
uniform highp sampler3D tSky; uniform sampler2D tSun, tFog, tSea;
struct Day { vec4 a, b, c, d; };   // a: height of the sun (degrees), where it is across, place, seed.  b: cloud, size, high cloud, haze.  c: how far the clouds have gone, seconds, wind, how bright.  d: lights out, height of the horizon in the frame, warmth, how long the lens is
const float PI = 3.14159265;
float n1(float x, float s){ float i = floor(x), f = x - i; f = f * f * f * (f * (6.0 * f - 15.0) + 10.0); return mix(h2(vec2(i, s)), h2(vec2(i + 1.0, s)), f); }
float hills(float x, float s, float rough){ float a = 0.5, v = 0.0; for (int i = 0; i < 6; i++) { v += a * n1(x, s + float(i) * 7.3); x = x * 2.07 + 3.1; a *= rough; } return v; }
vec3 air(float el, float az, float sun){ float e = pow(clamp(el, 0.0, 1.0) / (PI * 0.5), 1.0 / 2.2), a = pow(clamp(abs(az), 0.0, PI) / PI, 1.0 / 1.6), s = clamp((sun + 12.0) / 27.0, 0.0, 1.0); return texture(tSky, vec3((e * 63.0 + 0.5) / 64.0, (a * 39.0 + 0.5) / 40.0, (s * 55.0 + 0.5) / 56.0)).rgb * 0.05; }
vec3 light(float km, float sun){ float h = km < 1.5 ? km / 1.5 : km < 3.0 ? 1.0 + (km - 1.5) / 1.5 : km < 6.0 ? 2.0 + (km - 3.0) / 3.0 : 3.0 + min(1.0, (km - 6.0) / 3.0); return texture(tSun, vec2((clamp((sun + 6.0) / 21.0, 0.0, 1.0) * 127.0 + 0.5) / 128.0, (h + 0.5) / 5.0)).rgb; }
// how thick the cloud is at one place on its sheet. The big shapes decide where there are any; the small ones eat into the edges
float thick(vec2 p, vec2 dx, vec2 dy, Day D, float fine){
  float big = textureGrad(tFog, p * 0.021 + D.a.w * 0.37, dx * 0.021, dy * 0.021).r, mid = textureGrad(tFog, p * 0.087 + D.a.w * 0.71, dx * 0.087, dy * 0.087).r; float v = big * 0.62 + mid * 0.38;
  if (fine > 0.0) v += ((textureGrad(tFog, p * 0.31 + 0.3, dx * 0.31, dy * 0.31).g - 0.5) * 0.20 + (textureGrad(tFog, p * 1.13 + 0.6, dx * 1.13, dy * 1.13).g - 0.5) * 0.085) * fine;
  float lo = mix(0.66, 0.34, D.b.x); return clamp((v - lo) / 0.24, 0.0, 1.0); }
// everything above the horizon. what is not full is for reflections: fewer steps, and no disc
vec3 above(vec3 d, vec2 px, Day D, vec2 toSun, float sunAz, bool full){
  float el = asin(clamp(d.y, -1.0, 1.0)), az = atan(d.x, d.z) - sunAz, S = D.a.x; vec3 c = air(max(el, 0.0), az, S); float sEl = radians(S), up = max(d.y, 0.0);
  c = mix(c, c * vec3(1.10, 0.97, 0.90), D.d.z);
  float gam = acos(clamp(dot(d, vec3(toSun.x * cos(sEl), sin(sEl), toSun.y * cos(sEl))), -1.0, 1.0));
  vec3 beam = light(0.0, S); float R = 6360.0, clear = 1.0;
  if (S > -1.5 && full) c += beam * (0.030 * exp(-gam * 26.0) + 0.010 * exp(-gam * 7.0)) * (0.5 + D.b.w);
  // the high sheet: ice, thin, combed out by the wind
  if (D.b.z > 0.0) {
    float H = 9.0, t = sqrt(R * R * up * up + 2.0 * R * H) - R * up; vec2 p = d.xz / max(length(d.xz), 1e-4) * t * sqrt(1.0 - up * up) + vec2(0.35, -0.2) * D.c.x * 1.4, g = vec2(t * px.x / 1.0, t * px.y / max(up + 0.05, 0.05));
    vec2 w = vec2(p.x * 0.9 + p.y * 0.44, p.y * 0.9 - p.x * 0.44) * vec2(0.012, 0.0042) + D.a.w * 0.19; vec2 gx = vec2(g.x, 0.0) * 0.010, gy = vec2(0.0, g.y) * 0.006;
    float v = textureGrad(tFog, w, gx, gy).b * 0.6 + textureGrad(tFog, w * vec2(3.7, 2.9) + 0.4, gx * 3.7, gy * 2.9).b * 0.4; v = smoothstep(mix(0.72, 0.36, D.b.z), 1.0, v);
    float here = S + dot(p, toSun) / 111.0; vec3 L = light(9.0, here); float a = v * 0.62 * exp(-t / 330.0); c = mix(c, c * 0.55 + L * (0.020 + 0.055 * exp(-gam * 3.0)), a); clear *= 1.0 - a * 0.5; }
  // the main sheet
  if (D.b.x > 0.0) {
    float H = 2.6, t = sqrt(R * R * up * up + 2.0 * R * H) - R * up; vec2 p = (d.xz / max(length(d.xz), 1e-4) * t * sqrt(1.0 - up * up)) / D.b.y + vec2(0.25, -0.5) * D.c.x; float g = t * px.x / D.b.y, gg = t * px.y / max(up + 0.028, 0.028) / D.b.y;
    vec2 out_ = d.xz / max(length(d.xz), 1e-4), dy = out_ * gg, dx = vec2(out_.y, -out_.x) * g; float k = thick(p, dx, dy, D, full ? 1.0 : 0.0);
    if (k > 0.002) {
      // how much cloud the light has come through: a few looks towards the sun
      float deep = 0.0; for (int i = 1; i <= (full ? 5 : 2); i++) { float s = 0.30 * float(i * i) * 0.55; deep += thick(p + toSun * s, dx * 1.5, dy * 1.5, D, i < 3 && full ? 0.7 : 0.0) * (0.35 + 0.22 * float(i)); }
      float far = dot(p * D.b.y - vec2(0.25, -0.5) * D.c.x * D.b.y, toSun), here = S + far / 111.0, a = 1.0 - exp(-k * k * 5.5 - k * 0.9); vec3 L = light(2.6, here) * smoothstep(-1.4, 0.4, here + 0.5);
      float edge = exp(-k * 3.2), shade = exp(-deep * 1.15); vec3 amb = air(1.2, 1.6, S) * 0.75 + air(0.10, az, S) * 0.28;
      vec3 q = amb * (0.55 + 0.45 * edge) + L * (shade * (0.085 + 0.045 * edge) + exp(-deep * 0.40) * 0.022) * (0.75 + 1.7 * exp(-gam * 2.6)) + L * edge * shade * 0.30 * exp(-gam * 8.0);
      float veil = exp(-t / 78.0); q = mix(c, q, veil); a *= mix(0.55, 1.0, veil); c = mix(c, q, a); clear *= 1.0 - a * 0.985; }
  }
  if (full) {
    // stars, until it gets too light for them, or until they go out
    float dark = smoothstep(-5.0, -10.0, S) * clear; if (dark > 0.0 && d.y > 0.0) { vec2 sp = vec2(az, el) * 46.0, id = floor(sp), f = fract(sp) - 0.5; float r = h2(id + 41.0); if (r > 0.45) { vec2 o_ = (vec2(h2(id + 3.0), h2(id + 9.0)) - 0.5) * 0.8; float m = pow(h2(id + 17.0), 9.0), w = max(px.x * 46.0 * 0.62, 0.012), dd = length(f - o_), tw = 0.8 + 0.2 * sin(D.c.y * (2.0 + 5.0 * r) + r * 90.0), gone = smoothstep(h2(id + 77.0), h2(id + 77.0) + 0.08, D.d.x * 1.1);
      c += mix(vec3(1.0, 0.86, 0.72), vec3(0.75, 0.86, 1.0), h2(id + 5.0)) * (0.00006 + 0.0014 * m) * exp(-dd * dd / (w * w)) * dark * tw * (1.0 - gone) * smoothstep(0.0, 0.16, d.y); } }
    // the sun itself
    float disc = smoothstep(0.0062 + px.x, 0.0062 - px.x, gam); c += beam * disc * 2.6 * clear * smoothstep(-0.0015, 0.0005, d.y); c += beam * (1.6 * exp(-gam * 120.0) + 0.20 * exp(-gam * 34.0) + 0.030 * exp(-gam * 9.0)) * (0.25 + 0.75 * clear) * smoothstep(-0.9, 0.2, S);
  }
  return c; }
float coast(float a, Day D){ a = -a; float l = smoothstep(-0.02, -0.55, a), r = smoothstep(0.30, 0.62, a); return l * (0.012 + 0.052 * hills(a * 5.0 + 3.0, D.a.w, 0.50)) * smoothstep(-0.02, -0.20, a) + r * 0.030 * hills(a * 7.0, D.a.w + 4.0, 0.5); }
// the town: a few hundred windows along the foot of the hill
vec3 town(float a, float y, float wide, float stretch, Day D){
  vec3 s = vec3(0.0); a = -a; if (a > 0.0 || a < -0.75) return s; for (int k = 0; k < 2; k++) { float n = k == 0 ? 210.0 : 95.0, x = a * n, i = floor(x); for (float j = -1.0; j <= 1.0; j++) { vec2 id = vec2(i + j, float(k) * 31.0 + D.a.w); float r = h2(id), at = (i + j + 0.5 + (h2(id + 5.0) - 0.5) * 0.7) / n, up = 0.0009 + pow(h2(id + 9.0), 2.6) * 0.62 * coast(-at, D) * step(0.5, float(k) + r), on = step(r, 0.62) * (1.0 - smoothstep(h2(id + 21.0) * 0.86, h2(id + 21.0) * 0.86 + 0.03, D.d.x)) * smoothstep(-0.03, -0.12, at);
    float dx = (a - at) / wide, dy = stretch > 0.0 ? 0.0 : (y - up) / wide; float m = exp(-dx * dx - dy * dy) + (stretch > 0.0 ? 0.0 : 0.05 * exp(-(dx * dx + dy * dy) * 0.06)); s += mix(vec3(1.5, 0.52, 0.10), vec3(1.4, 0.86, 0.42), h2(id + 13.0)) * on * (0.15 + pow(h2(id + 15.0), 4.0)) * m; } }
  return s * 0.00055 * smoothstep(1.0, -7.0, D.a.x); }

// one row of buildings: how tall it is here, and which building this is
vec3 blocks(float a, float n, float sd, float tall){ float x = a * n, i = floor(x), f = x - i, c = (i + 0.5) / n, r = h2(vec2(i, sd)), w = 0.40 + 0.10 * h2(vec2(i, sd + 3.0)), mid = exp(-pow((c - 0.10) * 4.6, 2.0)) + 0.42 * exp(-pow((c + 0.24) * 7.0, 2.0)) + 0.10; float up = tall * (0.20 + 0.80 * pow(r, 2.0)) * mid, d = abs(f - 0.5), v = up * step(d, w);
  if (r > 0.62) v = max(v, up * 1.07 * step(d, w * 0.66)); if (r > 0.93) v = max(v, up * 1.24 * step(d, 0.022)); return vec3(v, i, f); }
float pines(float a, float n, float sd){ float h = 0.0; for (int k = 0; k < 2; k++) { float x = a * n * (k == 0 ? 1.0 : 1.63) + float(k) * 0.37, i = floor(x); for (float j = -1.0; j <= 1.0; j++) { float r = h2(vec2(i + j, sd + float(k))), at = i + j + 0.5 + (h2(vec2(i + j, sd + 5.0)) - 0.5) * 0.6, d = abs(x - at); h = max(h, (0.35 + 0.65 * r) * (1.0 - d * 1.9 - 0.10 * sin(d * 34.0 + r * 9.0) * smoothstep(0.0, 0.1, d))); } } return max(h, 0.0); }
vec4 across(float az, float e, float px, Day D, float sunAz, bool full){
  float S = D.a.x; vec3 h = air(0.012, az - sunAz, S), up = air(0.9, 1.6, S); vec4 c = vec4(0.0);
  if (D.a.z < 4.5) { float glow = exp(-abs(az - sunAz) * 5.0); vec3 lit = light(0.2, S);
    for (int i = 0; i < 5; i++) { float k = float(i) / 4.0; vec3 b = blocks(az + k * 0.031, mix(210.0, 74.0, k), D.a.w + float(i) * 9.0, mix(0.058, 0.050, k)); float a = smoothstep(-px, px, b.x - e); if (a <= 0.0) continue;
      // far ones are nearly the colour of the air, and all of them stand in the haze
      float hz = mix(0.90, 0.40, k) + 0.34 * exp(-e * 46.0) * D.b.w; vec3 q = mix(up * 0.045 + h * 0.03, h * (0.66 + 0.30 * glow), clamp(hz, 0.0, 0.97)); q += lit * 0.010 * glow * smoothstep(0.30, 0.49, abs(b.z - 0.5)) * (1.0 - k * 0.5);
      if (full) { vec2 g = vec2(b.z * mix(6.0, 11.0, k), e * mix(1500.0, 900.0, k)), id = floor(g), f = abs(fract(g) - 0.5); float see = clamp(1.6 - px * 900.0, 0.0, 1.0), pane = step(f.x, 0.30) * step(f.y, 0.30); q *= 1.0 - 0.16 * pane * see * k; float on = step(0.80, h2(id + vec2(b.y * 13.0, 40.0 * k))) * mix(0.18, pane, see); q += vec3(1.3, 0.74, 0.34) * on * 0.0011 * smoothstep(2.0, -4.0, S) * mix(0.25, 1.0, k); }
      c = mix(c, vec4(q, 1.0), a); } return c; }
  float far = 0.016 + 0.105 * hills(az * 3.1 + 2.0, D.a.w, 0.52) * smoothstep(-0.10, 0.32, abs(az - sunAz - 0.02)), a = smoothstep(-px, px, far - e); c = mix(c, vec4(up * 0.07 + h * 0.62, 1.0), a);
  float shore = 0.006 + 0.012 * n1(az * 5.0, 2.0) + smoothstep(0.16, 0.62, abs(az + 0.06)) * 0.050, near = shore + pines(az, 105.0, D.a.w) * (0.014 + shore * 0.62); a = smoothstep(-px, px, near - e); float mist = smoothstep(0.020, 0.0, e) * (0.35 + 0.65 * texture(tFog, vec2(az * 1.3 + D.c.x * 0.01, e * 2.0)).r) * D.b.w * 1.5;
  c = mix(c, vec4(mix(up * 0.030 + h * 0.055, h * 0.72, clamp(mist, 0.0, 0.9)), 1.0), a); return c; }

/** What one morning looks like at one place in its frame, before it is developed. pw is the size of a pixel, in frames. */
vec3 raw(vec2 q, float pw, Day D){
  float kay = 0.80 / D.d.w;   vec3 v = vec3((q.x - 0.5) * 1.5 * kay, (q.y - D.d.y) * kay, 1.0), d = normalize(v); float px = pw * 1.5 * kay * d.z, sunAz = atan((D.a.y - 0.5) * 1.5 * kay), S = D.a.x; vec2 toSun = vec2(sin(sunAz), cos(sunAz)); float az = atan(d.x, d.z);
  if (D.a.z > 2.5 && D.a.z < 3.5) {                                          // dunes
    vec3 c = above(vec3(d.x, max(d.y, 0.0005), d.z), vec2(px), D, toSun, sunAz, true), low = air(0.02, az - sunAz, S), lit = light(0.3, S), amb = air(1.0, 1.5, S); float y = v.y / length(v.xz), glow = exp(-abs(az - sunAz) * 2.0);
    for (int i = 0; i < 6; i++) { float k = float(i) / 5.0, sc = mix(5.2, 1.15, sqrt(k)), sd = D.a.w + float(i) * 5.0, x = az * sc + float(i) * 3.7, E = 0.012; 
      #define CREST(X) (1.0 - abs(2.0 * n1(X, sd) - 1.0)) * 0.72 + 0.28 * n1((X) * 2.3 + 4.0, sd + 1.0)
      float h = CREST(x), dh = (CREST(x + E) - CREST(x - E)) / (2.0 * E), top = mix(0.004, -0.40, pow(k, 1.55)) + (h - 0.55) * mix(0.016, 0.30, k), under = top - y, a = smoothstep(-px, px, under); if (a <= 0.0) continue;
      // each one has a side in the light and a side in the dark, and the line between them wanders down from the top
      float wander = (texture(tFog, vec2(az * 0.5 + k, y * 1.3)).r - 0.5) * 2.4 + under * mix(16.0, 3.4, k) * sin(x * 1.7 + sd), side = smoothstep(-0.55, 0.75, dh * clamp((sunAz - az + (h2(vec2(sd, 4.0)) - 0.5) * 0.7 + under * 1.1) * 3.0, -1.0, 1.0) * 0.55 + wander * 0.75 + 0.1), rim = exp(-under / (px * 2.0 + 0.0016)) * (0.3 + glow);
      float rip = texture(tSea, vec2(az * mix(9.0, 2.6, k) + y * 2.0, y * mix(30.0, 9.0, k))).b - 0.5, far = 60.0 * pow(0.02, k), hz = 1.0 - exp(-far / mix(60.0, 22.0, D.b.w)); vec3 sand = vec3(0.78, 0.50, 0.30);
      vec3 q = sand * (amb * 0.24 * (1.0 + rip * 0.5 * k) + low * 0.10 + lit * (0.078 * side * (0.35 + 1.1 * glow) * (1.0 + rip * 0.9 * k) + 0.075 * rim) * smoothstep(-0.6, 1.4, S)); c = mix(c, mix(q, low * (0.62 + 0.4 * glow), hz), a); }
    return c; }
  if ((D.a.z > 0.5 && D.a.z < 1.5) || D.a.z > 5.5) {                                          // mountains
    vec3 c = above(vec3(d.x, max(d.y, 0.0005), d.z), vec2(px), D, toSun, sunAz, true); float y = v.y / length(v.xz); vec3 low = air(0.02, az - sunAz, S), lit = light(1.0, S), amb = air(1.0, 1.5, S);
    float glow = exp(-abs(az - sunAz) * 2.2), ga = exp(-abs(az - sunAz) * 5.0);
    // a sheet of fog lies in the valleys, and the camera is above it. The bumps in it catch the light on the side of the sun
    vec3 deck = c; if (d.y < -0.004) { float t = 0.42 / -d.y, foot = t * px, lng = foot / -d.y; vec2 p0 = d.xz * t, dir = normalize(d.xz), gx = vec2(dir.y, -dir.x) * foot, gy = dir * lng, p = p0 + vec2(0.12, 0.03) * D.c.x * 0.5; float k1 = 0.085, k2 = 0.31, k3 = 1.05;
      vec2 e = toSun * 0.42; float a0 = textureGrad(tFog, p * k1, gx * k1, gy * k1).r, a1 = textureGrad(tFog, (p + e) * k1, gx * k1, gy * k1).r, b0 = textureGrad(tFog, p * k2 + 0.4, gx * k2, gy * k2).r, b1 = textureGrad(tFog, (p + e * 0.4) * k2 + 0.4, gx * k2, gy * k2).r, c0 = textureGrad(tFog, p * k3, gx * k3, gy * k3).g, c1 = textureGrad(tFog, (p + e * 0.12) * k3, gx * k3, gy * k3).g;
      float rel = (a0 - a1) * 2.6 + (b0 - b1) * 1.9 + (c0 - c1) * 0.55, h = a0 * 0.6 + b0 * 0.3 + c0 * 0.1, sunny = clamp(0.30 + rel * 1.7, 0.0, 1.0); vec3 up_ = air(1.1, 1.5, S) * 0.95;
      deck = up_ * (0.42 + 0.75 * h) + low * 0.12 * (0.3 + glow) + lit * (0.004 + 0.075 * sunny * sunny * (0.35 + 1.1 * glow)) * smoothstep(-0.8, 1.2, S); deck = mix(low * (0.72 + 0.45 * glow), deck, exp(-t / 26.0)); c = mix(c, deck, smoothstep(-0.004, -0.012, d.y)); }
    if (D.a.z > 5.5) return c;                                               // above the clouds there is nothing but clouds
    for (int i = 0; i < 5; i++) {
      float k = float(i) / 4.0, dist = 60.0 * pow(0.065, k), sc = mix(3.4, 1.7, k), h = hills(az * sc * 2.2 + float(i) * 17.0 + D.a.w * 3.1, D.a.w + float(i), mix(0.48, 0.50, k)), base = -0.42 / dist, top = base + (h - mix(0.40, 0.50, k)) * mix(0.085, 0.27, k) * smoothstep(0.0, 0.25, h);
      float a = smoothstep(-px, px, top - y) * smoothstep(base - 0.004, base + mix(0.004, 0.035, k), y + (texture(tFog, vec2(az * 1.9 + k * 3.0 + D.c.x * 0.01, y * 3.0)).r - 0.5) * mix(0.012, 0.10, k)); if (a <= 0.0) continue;
      // the side towards the sun is a little warmer, and the rock shows in it up close
      float rock = texture(tFog, vec2(az * 2.6 + k, y * 5.0 - az * 0.8)).g - 0.5, hz = 1.0 - exp(-dist / mix(40.0, 13.0, D.b.w)); vec3 ground = air(1.0, 1.5, S) * vec3(0.075, 0.085, 0.10) * (1.0 + rock * 1.5 * k) + lit * 0.0015 * glow;
      c = mix(c, mix(ground, low * (0.60 + 0.50 * glow) + lit * 0.010 * ga, hz), a); }
    return c; }
  float land = D.a.z < 0.5 ? coast(az, D) : 0.0, e = d.y; vec3 c;
  if (e > 0.0) { c = above(d, vec2(px), D, toSun, sunAz, true); if (land > 0.0) { float a = smoothstep(-px, px, land - e); vec3 h = air(0.012, az - sunAz, S); c = mix(c, air(0.9, 1.6, S) * 0.05 + h * (0.30 + 0.35 * D.b.w) * (0.8 + 0.4 * smoothstep(0.02, 0.0, e)), a); c += town(az, e, max(0.0011, px * 0.85), 0.0, D); } if (D.a.z > 3.5) { vec4 l = across(az, e, px, D, sunAz, true); c = mix(c, l.rgb, l.a); } return c; }
  // the sea
  float hgt = 3.2, t = hgt / max(-e, 1e-5), foot = t * px, lng = foot / max(-e, 1e-4); vec2 p = d.xz * t, dir = d.xz / length(d.xz), gx = vec2(dir.y, -dir.x) * foot, gy = dir * lng, w = vec2(0.6, 0.8) * D.c.y; float W = D.c.z;
  vec3 A = textureGrad(tSea, p / 61.0 + w * 0.030, gx / 61.0, gy / 61.0).rgb, B = textureGrad(tSea, p.yx / 17.0 - w * 0.062 + 0.3, gx.yx / 17.0, gy.yx / 17.0).rgb, C = textureGrad(tSea, p / 4.7 + w.yx * 0.16 + 0.7, gx / 4.7, gy / 4.7).rgb;
  float sA = 0.16 * W, sB = 0.20 * W, sC = 0.22 * W; vec2 s = (A.rg - 0.5) * 2.0 * sA + (B.gr - 0.5) * 2.0 * sB + (C.rg - 0.5) * 2.0 * sC;
  // waves too small or too far off to see still tilt the water: what the picture has lost goes into the blur
  float lost = 0.10 * (sA * sA * smoothstep(3.0, 30.0, lng) + sB * sB * smoothstep(0.8, 9.0, lng) + sC * sC * smoothstep(0.22, 2.6, lng)) + 0.0011 * (0.4 + W);
  float sg = sqrt(lost), graze = max(-e, 0.0); vec3 n = normalize(vec3(-s.x, 1.0, -s.y)); float cv = max(dot(-d, n), 0.0) + sg * 0.55 * exp(-graze * graze / (2.0 * lost + 1e-5)) + 0.004; vec3 r = d + 2.0 * n * max(dot(-d, n), 0.004); r.y = abs(r.y) + sg * 1.15 * exp(-graze / (sg * 2.0 + 1e-4)); r = normalize(r);
  float F = 0.02 + 0.98 * pow(1.0 - clamp(cv, 0.0, 1.0), 5.0); F *= mix(1.0, 0.74, smoothstep(0.10, 0.0, graze) * W); float ra = atan(r.x, r.z);
  vec3 R = above(r, vec2(px * 3.0, sg * 1.1 + px), D, toSun, sunAz, false); if (D.a.z < 0.5) { float l = coast(ra, D); R = mix(R, air(0.012, ra - sunAz, S) * 0.26, smoothstep(-sg * 0.7, sg * 0.7 + 0.002, l - r.y * 0.8) * smoothstep(0.15, 0.03, graze)); }
  if (D.a.z > 3.5) { vec4 l = across(ra, max(r.y * 0.86, 0.0), max(sg * 0.55, px), D, sunAz, false); R = mix(R, l.rgb, l.a * 0.96); }
  c = R * F + (air(1.2, 1.5, S) * vec3(0.020, 0.052, 0.066) + air(0.3, 0.4, S) * vec3(0.006, 0.012, 0.012));
  // the path of light
  vec3 beam = light(0.0, S); if (S > -1.2) { float se = radians(max(S, 0.10)); vec3 L = vec3(toSun.x * cos(se), sin(se), toSun.y * cos(se)), h = normalize(L - d); vec2 want = -h.xz / max(h.y, 0.03) - s; float v2 = lost + 0.0016, G = exp(-dot(want, want) / (2.0 * v2)) / (2.0 * PI * v2), Fh = 0.02 + 0.98 * pow(1.0 - max(dot(h, L), 0.0), 5.0);
    float spark = textureGrad(tSea, p / 1.9 + w.yx * 0.33, gx / 1.9, gy / 1.9).b; spark = mix(1.0, smoothstep(0.45, 0.85, spark) * 3.2, smoothstep(3.0, 0.15, lng)); float hide = 1.0 / (4.0 * max(graze, 0.0) + 1.6 * sg + 0.02); c += beam * G * Fh * hide * 0.0055 * spark * smoothstep(0.0, 0.004, graze + 0.001); }
  if (D.a.z < 0.5) { float wob = az + s.x * 0.05 * smoothstep(0.0, 0.05, graze); c += town(wob, 0.0, 0.0018 + graze * 0.035, 1.0, D) * 0.20 * exp(-graze * 34.0) * (0.55 + 0.9 * smoothstep(0.42, 0.62, B.b)) * smoothstep(0.0, 0.004, graze); }
  float far = exp(-t / 9000.0); c = mix(air(0.004, az - sunAz, S) * 0.75, c, clamp(far + 0.25, 0.0, 1.0)); return c; }
// developed like film: bright things go towards white instead of a flat colour
vec3 film(vec3 x){ x = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * x; x = (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.4329510) + 0.238081); x = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * x; return pow(clamp(x, 0.0, 1.0), vec3(1.0 / 2.2)); }
vec3 dawn(vec2 q, float pw, Day D){ vec3 c = raw(q, pw, D) * D.c.w * mix(vec3(0.62, 0.92, 1.62), vec3(0.98, 0.98, 1.10), smoothstep(-8.0, 0.8, D.a.x)); float l = dot(c, vec3(0.25, 0.60, 0.15)); return film(max(mix(vec3(l), c, 1.10), 0.0)); }
`;

const FOG = `#version 300 es
precision highp float; uniform vec2 uRes; uniform float uKind; out vec4 o;
uvec3 pc(uvec3 v){ v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return v; }
vec3 r3(vec2 i, float n, float s){ i = mod(i, n); return vec3(pc(uvec3(uint(i.x), uint(i.y), uint(s) + 77u)) >> 8u) / 16777215.0; }
float grad(vec2 p, float n, float s){ vec2 i = floor(p), f = p - i, u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0); vec4 v; for (int k = 0; k < 4; k++) { vec2 c = vec2(k & 1, k >> 1); float a = r3(i + c, n, s).x * 6.28318; v[k] = dot(vec2(cos(a), sin(a)), f - c); } return mix(mix(v.x, v.y, u.x), mix(v.z, v.w, u.x), u.y); }
float puff(vec2 p, float n, float s){ vec2 i = floor(p), f = p - i; float m = 9.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 c = vec2(x, y); vec2 d = c + r3(i + c, n, s).xy - f; m = min(m, dot(d, d)); } return 1.0 - sqrt(m); }
float wave(vec2 p){ float v = 0.0; for (int i = 0; i < 54; i++) { vec3 r = r3(vec2(float(i), 3.0), 999.0, 5.0), q = r3(vec2(float(i), 8.0), 999.0, 6.0); float k = 1.5 + 15.0 * pow(r.x, 1.4); float a = (r.y - 0.5) * 2.7 + 0.9; vec2 w = floor(vec2(cos(a), sin(a)) * k + 0.5); float l = max(length(w), 1.0), ph = 6.28318 * (dot(w, p) + r.z); v += (exp(sin(ph) - 1.0) - 0.47) * pow(l, -1.25) * (0.6 + q.x); } return v; }
void main(){ vec2 p = gl_FragCoord.xy / uRes;
  if (uKind < 0.5) { float a = 0.0, w = 0.5, n = 4.0; for (int i = 0; i < 6; i++) { a += w * grad(p * n, n, float(i)); w *= 0.52; n *= 2.0; } float b = 0.0; w = 0.55; n = 6.0; for (int i = 0; i < 4; i++) { b += w * puff(p * n, n, 20.0 + float(i)); w *= 0.5; n *= 2.0; }
    float g = 0.0; w = 0.55; n = 8.0; for (int i = 0; i < 5; i++) { g += w * puff(p * n, n, 40.0 + float(i)); w *= 0.52; n *= 2.0; } vec2 u = p; u += 0.035 * vec2(grad(p * 5.0, 5.0, 61.0), grad(p * 5.0, 5.0, 62.0)); float c = 0.0; w = 0.5; n = 6.0; for (int i = 0; i < 6; i++) { c += w * (1.0 - 2.2 * abs(grad(u * n, n, 70.0 + float(i)))); w *= 0.58; n *= 2.0; }
    float base = 0.5 + a * 0.95; o = vec4(clamp(base * 0.62 + (b - 0.18) * 0.46, 0.0, 1.0), clamp(g * 0.98, 0.0, 1.0), clamp(c * 0.66, 0.0, 1.0), 1.0); }
  else { float e = 1.0 / uRes.x, h = wave(p), x = wave(p + vec2(e, 0.0)), y = wave(p + vec2(0.0, e)); o = vec4(0.5 + (vec2(x, y) - h) * 9.0, clamp(0.5 + h * 0.20, 0.0, 1.0), 1.0); } }`;

/** How far up the sun is, `t` seconds into a morning in which it comes over the edge at `at`. It is quick at first, like a time lapse, and then takes its time. */
export const rising = (t: number, at: number, from: number, to: number, slow: number) => (t < at ? from + (-0.45 - from) * (Math.max(0, t) / at) : -0.45 + (to + 0.45) * (1 - Math.exp(-(t - at) / slow)));

/** The tables, on the card. */
export async function makeDawn(gl: WebGL2RenderingContext, small: boolean) {
  const buf = await (await fetch(`${BASE}tex/sky.bin`)).arrayBuffer(), all = new Uint32Array(buf), flip = gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  const set = (target: number, wrap: number, min: number) => { gl.texParameteri(target, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(target, gl.TEXTURE_WRAP_T, wrap); gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, min); };
  const sky = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_3D, sky); gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGB9_E5, NE, NA, NS, 0, gl.RGB, gl.UNSIGNED_INT_5_9_9_9_REV, all.subarray(0, NE * NA * NS)); set(gl.TEXTURE_3D, gl.CLAMP_TO_EDGE, gl.LINEAR); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE);
  const sun = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, sun); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB9_E5, 128, 5, 0, gl.RGB, gl.UNSIGNED_INT_5_9_9_9_REV, all.subarray(NE * NA * NS)); set(gl.TEXTURE_2D, gl.CLAMP_TO_EDGE, gl.LINEAR);
  // the clouds and the waves are drawn once, into two pictures that repeat without a seam
  const p = gl.createProgram()!; for (const [t, s] of [[gl.VERTEX_SHADER, "#version 300 es\nin vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }"], [gl.FRAGMENT_SHADER, FOG]] as const) { const sh = gl.createShader(t)!; gl.shaderSource(sh, s); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) console.error("dawn", gl.getShaderInfoLog(sh)); gl.attachShader(p, sh); }
  gl.bindAttribLocation(p, 0, "p"); gl.linkProgram(p); const any = gl.getExtension("EXT_texture_filter_anisotropic"), fb = gl.createFramebuffer();
  const made = [0, 1].map((k) => { const n = k ? 512 : small ? 1024 : 2048, t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, Math.log2(n) + 1, gl.RGBA8, n, n); set(gl.TEXTURE_2D, gl.REPEAT, gl.LINEAR_MIPMAP_LINEAR); if (any) gl.texParameterf(gl.TEXTURE_2D, any.TEXTURE_MAX_ANISOTROPY_EXT, small ? 4 : 8);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.viewport(0, 0, n, n); gl.useProgram(p); gl.uniform2f(gl.getUniformLocation(p, "uRes"), n, n); gl.uniform1f(gl.getUniformLocation(p, "uKind"), k); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindTexture(gl.TEXTURE_2D, t); gl.generateMipmap(gl.TEXTURE_2D); return t; });
  gl.deleteFramebuffer(fb); gl.deleteProgram(p); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, flip);
  // how bright each height of the sun is, so the picture can open up in the dark the way an eye does, though never all the way
  const lum = Array.from({ length: NS }, (_, s) => { let v = 0; for (const [a, e] of [[6, 14], [14, 22], [10, 32]]) { const c = all[s * NE * NA + a * NE + e], q = Math.pow(2, (c >>> 27) - 24) / 20; v += ((c & 511) * 0.3 + ((c >> 9) & 511) * 0.59 + ((c >> 18) & 511) * 0.11) * q; } return Math.log(v / 3); });
  const bright = (sun: number) => { const x = Math.max(0, Math.min(NS - 1.001, ((sun - S0) / (S1 - S0)) * (NS - 1))), i = Math.floor(x), l = lum[i] + (lum[i + 1] - lum[i]) * (x - i); return 0.98 * Math.exp(-l * 0.80) * Math.pow(0.05, 0.2); };
  return {
    bright,
    use(u: (n: string) => WebGLUniformLocation | null) { [[gl.TEXTURE_3D, sky, "tSky"], [gl.TEXTURE_2D, sun, "tSun"], [gl.TEXTURE_2D, made[0], "tFog"], [gl.TEXTURE_2D, made[1], "tSea"]].forEach(([t, x, n], i) => { gl.activeTexture(gl.TEXTURE4 + i); gl.bindTexture(t as number, x as WebGLTexture); gl.uniform1i(u(n as string), 4 + i); }); },
    /** Hand one morning to the shader. */
    put(u: (n: string) => WebGLUniformLocation | null, name: string, d: Day, s: { sun: number; x: number; edge: number; gone: number; time: number; out?: number; expo?: number }) {
      gl.uniform4f(u(`${name}.a`), s.sun, s.x, d.place, d.seed); gl.uniform4f(u(`${name}.b`), d.cloud, d.big, d.high, d.haze); gl.uniform4f(u(`${name}.c`), s.gone, s.time, d.wind, bright(s.sun) * (s.expo ?? 1)); gl.uniform4f(u(`${name}.d`), s.out ?? 0, s.edge, d.warm, d.zoom);
    },
  };
}
export type Dawn = Awaited<ReturnType<typeof makeDawn>>;

// ---------------------------------------------------------------- the mornings in the story

/** One shot: where it is, where the sun comes up in the frame, how high the horizon is in it, and what happens as it plays. */
export type Shot = { edge: number; sun: number; at: (t: number) => { d: Day; sun: number; gone: number; expo?: number } };
const HOME = day({ place: 0, seed: 1, cloud: 0.54, big: 1.5, high: 0.55, haze: 0.3, wind: 0.5 });
/** The clouds go by quickly while the sun comes up, and then hardly at all. */
const blown = (t: number) => 0.09 * t + 4.2 * (1 - Math.exp(-Math.pow(Math.max(0, t) / 8, 2)));
const LAKE = day({ place: 5, seed: 4, cloud: 0.40, big: 1.3, high: 0.7, haze: 0.6, wind: 0.10 });
const LOW = -10.5;
// from, to, the beat the sun comes up on, how high it gets, and where we are. No two are the same place
const CUTS: [number, number, number, number, Day][] = [
  [0, 1.52, 0.83, 1.55, day({ place: 2, seed: 3, cloud: 0.30, big: 3.0, high: 0.2, wind: 0.5, haze: 0.9, zoom: 8 })],
  [1.52, 3.0, 2.29, 6.5, day({ place: 3, seed: 6, cloud: 0.10, big: 1.6, high: 0.75, haze: 0.35, warm: 0.6 })],
  [3.0, 4.12, 3.76, 5.2, day({ place: 4, seed: 12, cloud: 0.40, big: 1.7, high: 0.6, haze: 0.7, wind: 0.20, zoom: 1.7 })],
  [4.12, 4.92, 4.49, 6.0, day({ place: 6, seed: 9, cloud: 0, big: 1.4, high: 0.9, haze: 0.4 })],
  [4.92, 5.62, 5.22, 5.2, day({ place: 2, seed: 19, cloud: 0.86, big: 3.4, high: 0.1, wind: 1.25, haze: 0.5 })],
  [5.62, 6.34, 5.95, 5.6, day({ place: 1, seed: 14, cloud: 0.42, big: 1.8, high: 0.6, haze: 0.5 })],
  [6.34, 6.98, 6.68, 2.9, day({ place: 1, seed: 23, cloud: 0.16, big: 2.0, high: 0.5, haze: 0.75, zoom: 4 })],
  [6.98, 99, 8.14, 5.5, day({ place: 2, seed: 27, cloud: 0.50, big: 1.7, high: 0.6, wind: 0.5 })],
];
const cutAt = (i: number, t: number) => { const [a, b, on, to, d] = CUTS[i], last = b > 50; return { d, sun: rising(t - a + 0.5, on - a + 0.5, -2.4 / Math.sqrt(d.zoom), to, last ? 3.2 : 0.62), gone: blown(t - a + 4) + a }; };
/** While one day turns into the next there are two of them: the one before, and how much of it is left. */
export function dayBefore(t: number) { const i = CUTS.findIndex((c) => t < c[1]), k = (t - CUTS[i][0]) / 0.42; return i > 0 && k < 1 ? { ...cutAt(i - 1, t), left: 1 - k * k * (3 - 2 * k) } : null; }
export const SHOTS = {
  night: { edge: 0.44, sun: 0.40, at: (t) => ({ d: HOME, sun: LOW, gone: 0.09 * t }) },
  one: { edge: 0.44, sun: 0.40, at: (t) => ({ d: HOME, sun: rising(t, 10.2, LOW, 6.6, 6.5), gone: blown(t) }) },
  two: { edge: 0.50, sun: 0.58, at: (t) => ({ d: day({ place: 1, seed: 5, cloud: 0.36, big: 1.2, high: 0.7, haze: 0.4 }), sun: rising(t, 3.85, -5.5, 6.2, 5), gone: blown(t + 3) }) },
  three: { edge: 0.44, sun: 0.56, at: (t) => ({ d: LAKE, sun: rising(t, 2.35, -4.2, 7.5, 5), gone: blown(t + 4) }) },
  cut: { edge: 0.44, sun: 0.56, at: (t) => cutAt(CUTS.findIndex((c) => t < c[1]), t) },
  late: { edge: 0.44, sun: 0.40, at: (t) => ({ d: HOME, sun: rising(t, 5.3, -6, 6.8, 5), gone: 7 + blown(t) }) },
} satisfies Record<string, Shot>;
export type ShotName = keyof typeof SHOTS;
/** The eight that the wall is made of. */
export const WALL: Day[] = [HOME, CUTS[0][4], CUTS[1][4], CUTS[2][4], CUTS[3][4], CUTS[4][4], CUTS[5][4], day({ place: 0, seed: 41, cloud: 0.45, big: 1.9, high: 0.4, wind: 0.6, haze: 0.6 })];
