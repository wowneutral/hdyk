// Morning, seen from 650 km above Egypt, looking east. The ground is NASA's Blue Marble, the city lights are NASA's
// Black Marble, and the clouds are real weather: thirteen days of March 2022, photographed by the VIIRS camera on the
// Suomi NPP satellite and separated from the ground. The air is worked out, not painted: sunlight is followed through
// the atmosphere with the measured scattering of air and haze and the absorption of ozone, which is what turns a
// sunrise orange at the edge and leaves deep blue above it.

import * as THREE from "three";
import { makeGlare } from "./sunfilm";

const BASE = import.meta.env.BASE_URL, RAD = Math.PI / 180;
// everything is measured in Earth radii: 1 is the ground, TOP the last thin air 100 km up
const TOP = 1.0157, HR = 0.0012557, HM = 0.000188;
const BR = [36.96, 86.38, 210.9], BM = 25.46, BME = 28.3, BO = [4.14, 11.98, 0.54];
const LON = [24, 64], LAT = [12, 54];                          // the piece of the map we carry
const HERE = { lat: 26.6, lon: 25.4, up: 0.1034 };             // where we hang, and how high

/** How much sunlight survives the trip to any height, at any angle, worked out once and looked up ever after. */
function sunlightTable() {
  const W = 256, H = 64, data = new Float32Array(W * H * 4), HH = Math.sqrt(TOP * TOP - 1);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const rho = (HH * (j + 0.5)) / H, r = Math.sqrt(rho * rho + 1), dmin = TOP - r, dmax = rho + HH, d = dmin + ((dmax - dmin) * (i + 0.5)) / W;
    const mu = d === 0 ? 1 : Math.max(-1, Math.min(1, (HH * HH - rho * rho - d * d) / (2 * r * d))), N = 60, st = d / N; let oR = 0, oM = 0, oO = 0;
    for (let k = 0; k < N; k++) { const t = (k + 0.5) * st, alt = Math.sqrt(r * r + t * t + 2 * r * mu * t) - 1; oR += Math.exp(-alt / HR); oM += Math.exp(-alt / HM); oO += Math.max(0, 1 - Math.abs(alt - 0.00392) / 0.00235); }
    for (let c = 0; c < 3; c++) data[(j * W + i) * 4 + c] = Math.exp(-(oR * BR[c] + oM * BME + oO * BO[c]) * st);
    data[(j * W + i) * 4 + 3] = 1;
  }
  const t = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

const FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tDay, tNight, tCloud, tDays, tSky, tLut; uniform vec3 uCam, uF, uR, uU, uSun, uMask; uniform vec2 uTan, uShift;
uniform float uSunI, uLights, uOut, uHero, uKeep, uSeed, uStars, uTurn, uMoon, uCloudy, uExp, uBand, uDec, uWide; varying vec2 vUv;
const vec3 BR = vec3(${BR.join(", ")}), BO = vec3(${BO.join(", ")}); const float BM = ${BM}, BME = ${BME}, TOP = ${TOP}, HR = ${HR}, HM = ${HM}, PI = 3.14159265;
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
vec2 hit(vec3 o, vec3 d, float r){ float b = dot(o, d), h = b * b - dot(o, o) + r * r; if (h < 0.0) return vec2(1e9, -1e9); h = sqrt(h); return vec2(-b - h, -b + h); }
vec3 lut(float r, float mu){ float HH = sqrt(TOP * TOP - 1.0), rho = sqrt(max(r * r - 1.0, 0.0)), d = -r * mu + sqrt(max(0.0, r * r * (mu * mu - 1.0) + TOP * TOP)), a = TOP - r, b = rho + HH;
  return texture2D(tLut, vec2((d - a) / (b - a) * (255.0 / 256.0) + 0.5 / 256.0, rho / HH * (63.0 / 64.0) + 0.5 / 64.0)).rgb; }
// sunlight arriving at a point: dimmed and reddened by the air it crossed, and cut off softly by the edge of the Earth
vec3 sunAt(vec3 p){ float r = length(p), mu = dot(p, uSun) / r, e = -sqrt(max(0.0, 1.0 - 1.0 / (r * r))), v = smoothstep(e - 0.0055, e + 0.0055, mu); return v <= 0.0 ? vec3(0.0) : lut(max(r, 1.00001), mu) * v; }
// light picked up on the way through the air, and how much of what lies behind still gets through
vec3 air(vec3 o, vec3 d, float a, float b, bool limb, float j, out vec3 T){
  const int N = 26; T = vec3(1.0); vec3 L = vec3(0.0); float c = dot(d, uSun), pr = 0.0597 * (1.0 + c * c), g = 0.78, pm = 0.0796 * (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * c, 1.5), prev = a, mid = 0.5 * (a + b);
  for (int i = 0; i < N; i++){
    // take small steps where the air is thick: near the lowest point of a ray that skims past, near the ground otherwise
    float s = (float(i) + 1.0) / float(N), q; if (limb) { float u = s * 2.0 - 1.0; q = mid + 0.5 * (b - a) * sign(u) * pow(abs(u), 1.6); } else q = mix(a, b, 1.0 - pow(1.0 - s, 1.7));
    float dt = q - prev; vec3 p = o + d * (prev + dt * j); prev = q;
    float alt = max(length(p) - 1.0, 0.0), dR = exp(-alt / HR), dM = exp(-alt / HM), dO = max(0.0, 1.0 - abs(alt - 0.00392) / 0.00235);
    vec3 ext = BR * dR + BME * dM + BO * dO, st = exp(-ext * dt), S = sunAt(p) * uSunI;
    vec3 sc = (BR * dR * (pr + 0.012) + BM * dM * (pm + 0.012)) * S;
    // airglow: the thin line of light that air makes by itself, 95 km up, all night long
    sc += vec3(0.24, 0.66, 0.24) * 0.17 * exp(-pow((alt - 0.0149) / 0.0011, 2.0)) + vec3(0.5, 0.16, 0.10) * 0.006 * exp(-pow((alt - 0.0350) / 0.012, 2.0));
    L += T * (sc - sc * st) / max(ext, vec3(1e-5)); T *= st; }
  return L; }
vec2 place(vec3 n){ return vec2((atan(n.x, n.z) / PI * 180.0 - ${LON[0].toFixed(1)}) / ${(LON[1] - LON[0]).toFixed(1)}, (asin(clamp(n.y, -1.0, 1.0)) / PI * 180.0 - ${LAT[0].toFixed(1)}) / ${(LAT[1] - LAT[0]).toFixed(1)}); }
float cloud(vec2 uv){ float a = mix(dot(texture2D(tDays, uv + uShift).rgb, uMask), texture2D(tCloud, uv).r, uHero); return clamp(a * uCloudy, 0.0, 1.0); }
void main(){
  vec2 q = vUv * 2.0 - 1.0; vec3 d = normalize(uF + uR * q.x * uTan.x + uU * q.y * uTan.y), o = uCam; float j = hash(gl_FragCoord.xy + uSeed * 61.7);
  vec2 top = hit(o, d, TOP + 0.03), g = hit(o, d, 1.0), k = hit(o, d, 1.0011); bool ground = g.x > 0.0 && g.x < 1e8; vec3 c = vec3(0.0);
  if (!ground) {                                                  // past the edge: stars, slowly turning
    float s = sin(uTurn), w = cos(uTurn); vec3 e = vec3(d.x * w - d.z * s, d.y, d.x * s + d.z * w);
    c = pow(texture2D(tSky, vec2(atan(e.x, e.z) / (2.0 * PI) + 0.5, asin(clamp(e.y, -1.0, 1.0)) / PI + 0.5)).rgb, vec3(1.7)) * 0.9 * uStars;
    float sd = length(cross(d, uSun)); if (dot(d, uSun) > 0.0) c += vec3(1.0, 0.96, 0.9) * uSunI * 60.0 * smoothstep(0.0072, 0.0058, sd) * (1.0 - uBand);
    // many days in one exposure: the sun draws its whole path across the sky, higher in summer, lower in winter, and
    // over the years the paths fill in the sheet between the two solstices
    if (uBand > 0.001) { float dc = asin(clamp(d.y, -1.0, 1.0)), one = exp(-pow((dc - uDec) / 0.0062, 2.0)) * 5.0 + exp(-abs(dc - uDec) / 0.03) * 0.5, all = smoothstep(0.4091, 0.4050, abs(dc)) * 0.085 / sqrt(max(0.004, 0.1583 - d.y * d.y));
      c += (vec3(1.0, 0.66, 0.30) * mix(one, all, uWide) + vec3(1.0, 0.95, 0.85) * exp(-pow((dc - uDec) / 0.003, 2.0)) * 5.0 * (1.0 - uWide)) * uSunI * uBand * mix(0.30, 0.22, uWide); }
  } else {
    vec3 p = o + d * g.x, n = normalize(p); vec2 uv = place(n); float mu = dot(n, uSun); vec3 S = sunAt(n * 1.00002) * uSunI;
    vec3 day = texture2D(tDay, uv).rgb; float sea = smoothstep(0.05, 0.16, day.b - day.r); day = pow(day, vec3(2.2)); day = mix(day * 1.15, vec3(0.006, 0.018, 0.036), sea * 0.88);
    vec3 st = uSun - n * mu, tE = normalize(vec3(n.z, 0.0, -n.x)), tN = cross(n, tE); vec2 sv = vec2(dot(st, tE) / max(cos(asin(n.y)), 0.2) / ${((LON[1] - LON[0]) * RAD).toFixed(5)}, dot(st, tN) / ${((LAT[1] - LAT[0]) * RAD).toFixed(5)});   // towards the sun, on the map
    float shade = 1.0 - 0.75 * cloud(uv + sv * min(0.0011 / max(mu, 0.03), 0.02));
    vec3 blue = vec3(0.10, 0.19, 0.42) * uSunI * 0.055 * smoothstep(-0.12, 0.25, mu);                              // light from the sky itself
    c = day * (S * max(mu, 0.0) * 0.32 * shade + blue);
    vec3 h = normalize(uSun - d); float gl = pow(max(dot(n, h), 0.0), 130.0) * (0.55 + 0.9 * n2(uv * vec2(700.0, 720.0))); c += S * gl * sea * 0.42 * shade;        // the sun's path on the water
    // the lights of the cities, warm, going out one place at a time when uOut climbs
    float nl = texture2D(tNight, uv).r, z = n2(uv * vec2(60.0, 64.0)) * 0.5 + n2(uv * vec2(260.0, 280.0)) * 0.25 + n2(uv * vec2(1400.0, 1500.0)) * 0.25, on = smoothstep(uOut * 1.15 - 0.13, uOut * 1.15 - 0.02, z);
    vec3 lamp = mix(vec3(1.0, 0.46, 0.13), vec3(1.0, 0.80, 0.52), smoothstep(0.45, 1.0, nl)) * (pow(nl, 2.7) * 0.95 + pow(nl, 9.0) * 1.5);
    c += lamp * uLights * on * (1.0 - smoothstep(-0.13, 0.03, mu)) ;
    c += (day * 0.5 + 0.004) * uMoon;
    // the clouds, on their own shell a few kilometres up, so they slide over the ground and catch the sun first
    vec3 cn = normalize(o + d * k.x); vec2 cu = place(cn); float a = cloud(cu); if (a > 0.003) {
      float m = dot(cn, uSun), low = smoothstep(0.35, 0.0, m), sh = 0.0; vec3 CS = sunAt(cn * 1.0013) * uSunI; vec2 stp = sv * mix(0.0016, 0.0042, low);
      for (int i = 1; i <= 4; i++) sh += cloud(cu + stp * float(i)) * (1.1 - 0.2 * float(i)); sh = clamp((sh - a * 1.4) * 0.55, -0.35, 1.0);                       // taller cloud between here and the sun
      vec3 lit = CS * (0.30 * max(m, 0.0) + 0.085 * smoothstep(-0.06, 0.12, m)) * (1.0 - 0.72 * sh) + blue * 1.5 + vec3(0.55, 0.65, 0.9) * uMoon * 0.55 * (1.0 - 0.6 * sh);
      vec3 under = c * (1.0 - a * 0.9) + lamp * uLights * on * a * 0.10 * (1.0 - smoothstep(-0.13, 0.03, mu)); c = under + lit * a; }
  }
  vec3 T; vec3 L = air(o, d, max(top.x, 0.0), ground ? g.x : top.y, !ground, j, T); if (top.y > 0.0) c = c * T + L;
  gl_FragColor = vec4(min(c * uExp, vec3(40.0)), uKeep); }`;

export type Earth = Awaited<ReturnType<typeof buildEarth>>;

export async function buildEarth(renderer: THREE.WebGLRenderer) {
  const small = Math.min(innerWidth, innerHeight) < 700, tl = new THREE.TextureLoader();
  const tex = async (n: string, one = false) => { const t = await tl.loadAsync(`${BASE}tex/${n}.jpg`); t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); if (one) t.format = THREE.RedFormat; return t; };
  const [day, night, cloud0, sky, ...days] = await Promise.all([tex("earth_day"), tex(small ? "earth_night_m" : "earth_night", true), tex("earth_cloud0", true), tex("sky_4k"), tex("earth_clouds_1"), tex("earth_clouds_2"), tex("earth_clouds_3"), tex("earth_clouds_4")]);
  sky.wrapS = THREE.RepeatWrapping; days.forEach((t) => (t.wrapS = THREE.MirroredRepeatWrapping));
  // the directions at the point we hang over
  const sla = Math.sin(HERE.lat * RAD), cla = Math.cos(HERE.lat * RAD), slo = Math.sin(HERE.lon * RAD), clo = Math.cos(HERE.lon * RAD);
  const up = new THREE.Vector3(cla * slo, sla, cla * clo), east = new THREE.Vector3(clo, 0, -slo), north = new THREE.Vector3(-sla * slo, cla, -sla * clo);
  const u = {
    tDay: { value: day }, tNight: { value: night }, tCloud: { value: cloud0 }, tDays: { value: days[0] }, tSky: { value: sky }, tLut: { value: sunlightTable() },
    uCam: { value: up.clone().multiplyScalar(1 + HERE.up) }, uF: { value: new THREE.Vector3() }, uR: { value: new THREE.Vector3() }, uU: { value: new THREE.Vector3() }, uSun: { value: new THREE.Vector3(0, 0, 1) }, uMask: { value: new THREE.Vector3(1, 0, 0) }, uTan: { value: new THREE.Vector2(1, 1) }, uShift: { value: new THREE.Vector2() },
    uSunI: { value: 22 }, uLights: { value: 1 }, uOut: { value: 0 }, uHero: { value: 1 }, uKeep: { value: 1 }, uSeed: { value: 0 }, uStars: { value: 1 }, uTurn: { value: 0 }, uMoon: { value: 0.012 }, uCloudy: { value: 1 }, uExp: { value: 1 }, uBand: { value: 0 }, uDec: { value: 0 }, uWide: { value: 0 },
  };
  const quad = new THREE.PlaneGeometry(2, 2), flat = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
  const mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: flat, fragmentShader: FRAG, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  const inner = new THREE.Scene(), m = new THREE.Mesh(quad, mat); m.frustumCulled = false; inner.add(m);
  // The picture builds up in a buffer of its own. Normally each frame replaces the last; when the days run fast, each
  // new frame is only blended in, like film left exposed, so whole weeks melt into one long photograph.
  const film = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, depthBuffer: false }); film.texture.minFilter = film.texture.magFilter = THREE.LinearFilter;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(42, 1, 0.01, 10), glare = makeGlare(0.62);
  const show = new THREE.Mesh(quad, new THREE.ShaderMaterial({ uniforms: { t: { value: film.texture } }, vertexShader: flat, fragmentShader: `uniform sampler2D t; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(t, vUv).rgb, 1.0); }`, depthTest: false, depthWrite: false }));
  show.frustumCulled = false; show.renderOrder = -1; scene.add(show, glare.mesh);

  /**
   * The state the story drives. `t` counts days: 0 is midnight here, 0.17 is when the sun comes over the edge.
   * `speed` is days per second. `sun` can be turned off.
   */
  const st = { t: 0.1, speed: 0, sun: 1, lights: 1, out: 0, az: 66, dip: 33.5, fov: 42, offset: 1, clouds: 1, hero: true, year: 80 };
  const pointer = new THREE.Vector2(), ps = new THREE.Vector2(); addEventListener("pointermove", (e) => pointer.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1));
  const reduce = matchMedia("(prefers-reduced-motion: reduce)"), sun = new THREE.Vector3(), v = new THREE.Vector3();
  let w = 1, h = 1, q = 1, seed = 0, lastDay = -1, blend = 1, iris = 1, fresh = true; const ahead = up.clone().multiplyScalar(Math.cos(11 * RAD)).addScaledVector(east, Math.sin(11 * RAD));   // the ground in the middle of the view
  /** Where the sun stands at a time of day, given how far through the year it is. */
  const sunDir = (t: number, out: THREE.Vector3) => { const lon = (HERE.lon + 180 - 360 * (t % 1)) * RAD, dec = Math.asin(Math.sin(23.44 * RAD) * Math.sin(((st.year + t - 80) / 365.25) * 2 * Math.PI)); return out.set(Math.cos(dec) * Math.sin(lon), Math.sin(dec), Math.cos(dec) * Math.cos(lon)); };

  function size(W: number, H: number, quality: number) { w = W; h = H; q = quality; film.setSize(Math.max(2, Math.round(W * q)), Math.max(2, Math.round(H * q))); fresh = true; camera.aspect = W / H; }

  function update(dt: number) {
    st.t += st.speed * dt; seed = (seed + 0.618034) % 1;
    const fast = st.speed;                                                                 // days a second
    // past about one day a second, stop showing each day and night (it would strobe) and expose several at once
    const step = fast * Math.max(dt, 0.004), over = Math.min(1, Math.max(0, (fast - 0.55) / 0.9)), frames = Math.max(1.7 / Math.max(step, 0.001), 30 * Math.min(1, step / 0.3)), keep = 1 / (1 + over * frames);
    blend += ((fast > 0.55 ? keep : fast > 0.03 ? 1 : 0.34) - blend) * 0.2; u.uKeep.value = fresh ? 1 : blend;
    u.uBand.value += (Math.min(1, Math.max(0, (fast - 1.2) / 3)) * st.sun - u.uBand.value) * Math.min(1, dt * 4); u.uWide.value = Math.min(1, Math.max(0, (Math.log10(Math.max(fast, 1)) - 1.7) / 1.3));
    const t = fast * dt > 0.22 ? Math.floor(st.t) + seed : st.t;                              // when a frame covers most of a day, catch it at any hour
    sunDir(t, sun); u.uSun.value.copy(sun);
    // the camera closes its iris as the ground below lights up, the way an eye does
    const want = 0.14 + 0.86 * Math.pow(1 - THREE.MathUtils.smoothstep(Math.asin(THREE.MathUtils.clamp(sun.dot(ahead), -1, 1)) / RAD * st.sun, -9, 24), 2.2); const aim = want + (0.2 - want) * over * st.sun; iris += (aim - iris) * Math.min(1, dt * (st.speed > 0.05 ? 7 : 3) + (fresh ? 1 : 0)); u.uDec.value = Math.asin(sun.y); fresh = false; u.uExp.value = iris; u.uStars.value = THREE.MathUtils.smoothstep(iris, 0.35, 0.95); u.uSunI.value = 22 * st.sun; u.uLights.value = 0.95 * st.lights; u.uOut.value = st.out; u.uSeed.value = seed; u.uTurn.value = -(t % 1) * 2 * Math.PI; u.uCloudy.value = st.clouds;
    // a new day, a new sky: the first is the best photograph, the rest come from the other twelve days
    const d = Math.floor(st.t + 0.5); if (d !== lastDay) { lastDay = d; const n = ((d % 12) + 12) % 12; u.tDays.value = days[Math.floor(n / 3)]; u.uMask.value.set(n % 3 === 0 ? 1 : 0, n % 3 === 1 ? 1 : 0, n % 3 === 2 ? 1 : 0); u.uHero.value = d === 0 && st.hero ? 1 : 0; const k = Math.floor(d / 12); u.uShift.value.set(k ? ((k * 0.381966) % 1) * 0.5 : 0, k ? (((k * 0.27) % 1) - 0.5) * 0.12 : 0); }
    ps.lerp(reduce.matches ? v.set(0, 0, 0) as unknown as THREE.Vector2 : pointer, 0.03);
    const tall = w / h < 0.8, fov = st.fov * (tall ? 1.25 : 1), ty = Math.tan((fov * RAD) / 2), tx = (ty * w) / h;
    // look a little to the left of the sunrise on a wide screen, so it comes up clear of the words
    const az = (st.az + ps.x * 0.9 + (tall ? 8 : 0)) * RAD, dip = (st.dip - ps.y * 0.6 + (tall ? 6 : 0)) * RAD;
    const f = u.uF.value.copy(east).multiplyScalar(Math.sin(az) * Math.cos(dip)).addScaledVector(north, Math.cos(az) * Math.cos(dip)).addScaledVector(up, -Math.sin(dip));
    const r = u.uR.value.crossVectors(f, up).normalize(); u.uU.value.crossVectors(r, f); u.uTan.value.set(tx, ty);
    // the glare: only as strong as the part of the sun that has cleared the edge of the Earth and its air
    const el = Math.asin(THREE.MathUtils.clamp(sun.dot(up), -1, 1)), edge = -Math.acos(1 / (1 + HERE.up)), above = (el - edge) / RAD, z = sun.dot(f);
    const seen = THREE.MathUtils.smoothstep(above, -0.12, 1.5) * (z > 0 ? 1 : 0), red = THREE.MathUtils.smoothstep(above, 0, 6);
    camera.fov = fov; camera.updateProjectionMatrix(); glare.mesh.position.set((sun.dot(r) / z), (sun.dot(u.uU.value) / z), -1); glare.amt.value = z > 0.05 && fast < 1.2 ? seen * st.sun * (0.5 + 0.7 * red) * (1 - Math.min(1, fast)) : 0; glare.size.value = 0.34 + 0.46 * seen; glare.tint.setRGB(1, 0.62 + 0.32 * red, 0.32 + 0.52 * red); glare.update();
    const ac = renderer.autoClear; renderer.autoClear = false; renderer.setRenderTarget(film); renderer.render(inner, camera); renderer.setRenderTarget(null); renderer.autoClear = ac;
  }
  return { scene, camera, st, size, update, glare, /** Forget the last picture: call it after a jump in time. */ jump() { fresh = true; }, dispose() { film.dispose(); [day, night, cloud0, sky, ...days, u.tLut.value].forEach((t) => t.dispose()); mat.dispose(); } };
}
