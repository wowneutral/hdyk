// What is on the other side of the window, and what it does to the room: the sky (at night the heart of the Milky Way,
// from NASA's star map; by day, real photographs of a clear and an overcast sky), the moon, old leaded glass, rain
// running down it, and the shaft of light that comes through, with dust turning in it.

import * as THREE from "three";
import { lamps, NOISE, TO_MOON, WIN, WINDOW_GLSL } from "./light";

const BASE = import.meta.env.BASE_URL;

export function makeOutside(manager: THREE.LoadingManager) {
  const tl = new THREE.TextureLoader(manager), group = new THREE.Group();
  const load = (n: string, wrap = true) => { const t = tl.load(`${BASE}tex/${n}`); t.colorSpace = THREE.SRGBColorSpace; if (wrap) t.wrapS = THREE.RepeatWrapping; return t; };
  const raw = (n: string) => { const t = load(n); t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; return t; };
  const U = {
    tNight: { value: raw("window_sky.webp") }, tDay: { value: load("sky_day.jpg") }, tRain: { value: load("sky_rain.jpg") }, tMoon: { value: load("moon.jpg") },
    uDay: { value: 0 }, uRain: { value: 0 }, uTime: lamps.uTime, uMoon: { value: 1 }, uFireC: lamps.uFireC, uCandC: lamps.uCandC, uLit: { value: 1 }, uShow: { value: 1 },
  };

  // ---------------------------------------------------------------- the glass, pane by pane
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(WIN.x1 - WIN.x0, WIN.y1 - WIN.y0), new THREE.ShaderMaterial({
    uniforms: U, toneMapped: false,
    vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D tNight, tDay, tRain, tMoon; uniform float uDay, uRain, uTime, uMoon, uLit, uShow; uniform vec3 uFireC, uCandC; varying vec2 vUv; varying vec3 vW;
      float h1(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      vec2 h2(vec2 p){ return vec2(h1(p), h1(p + 17.3)); }
      float n1(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
      vec2 equi(vec3 d, float yaw){ return vec2(fract((atan(d.z, d.x) + yaw) / 6.2831853 + 0.5), asin(clamp(d.y, -1.0, 1.0)) / 3.14159265 + 0.5); }
      // the sky in a given direction: stars and the moon at night, a photographed sky by day, heavy cloud in the rain
      vec3 sky(vec3 dir){
        vec3 P = vW + dir * ((-4.8 - vW.z) / min(dir.z, -0.05)); vec2 q = vec2((P.x - 2.0) / 14.0, (P.y - 1.8) / 9.0);
        vec2 at = vec2(atan(dir.x, -dir.z) - 0.105, asin(clamp(dir.y, -1.0, 1.0)) - 0.087) / 0.7854 + 0.5; vec3 e = textureLod(tNight, at, 0.0).rgb; e *= e; vec3 night = 0.05 * e / (1.0 - min(e, vec3(0.99))); night = pow(night, vec3(1.18)) * 5.5 + vec3(0.0025, 0.0045, 0.010);
        vec2 m = (P.xy - vec2(1.97, 2.75)) / 0.105; float r2 = dot(m, m);
        float halo = 0.030 / (r2 + 0.55) + 0.0035 / (r2 * 0.02 + 0.10); night += vec3(0.72, 0.84, 1.0) * halo * uMoon;
        if (r2 < 1.0) { float z = sqrt(1.0 - r2); vec2 u = vec2(0.5 + atan(m.x, z) / 6.2831853, 0.5 + asin(clamp(m.y * 0.985 + z * 0.10, -1.0, 1.0)) / 3.14159265); vec3 face = textureLod(tMoon, u, 1.0).rgb; night = mix(night, pow(face, vec3(1.35)) * vec3(8.6, 8.8, 9.2) * (0.72 + 0.28 * z), uMoon * smoothstep(1.0, 0.93, r2)); }
        vec3 d = normalize(vec3(dir.x, dir.y * 0.8 + 0.28, dir.z));
        vec3 day = texture2D(tDay, equi(d, 2.2 + uTime * 0.002)).rgb * 2.3, wet = texture2D(tRain, equi(d, 0.6 + uTime * 0.004)).rgb;
        return mix(mix(night, day, uDay), wet * mix(0.05, 1.1, uDay), uRain); }
      // small beads that sit on the glass and slowly dry out
      vec3 beads(vec2 uv, float n, float t){ vec2 g = uv * n, id = floor(g), f = fract(g), r = h2(id); float life = fract(r.x * 7.0 + t * (0.02 + r.y * 0.03)); float rad = (0.1 + 0.22 * r.y) * smoothstep(1.0, 0.75, life) * step(0.45, r.x);
        vec2 d = f - (0.25 + 0.5 * r); return vec3(d / max(rad, 0.001), rad > 0.001 ? smoothstep(rad, rad * 0.55, length(d)) : 0.0); }
      // drops that gather, stick, then run down the pane and leave a wet track
      vec3 runners(vec2 uv, float cols, float t){ float col = floor(uv.x * cols), r = h1(vec2(col, 3.0)), r2 = h1(vec2(col, 9.0)), tt = t * (0.05 + r * 0.09) + r2 * 10.0, cyc = fract(tt), y = 1.08 - (cyc * cyc * (3.0 - 2.0 * cyc)) * 1.25 - 0.03 * sin(tt * 40.0) * (1.0 - cyc);
        float x = (col + 0.5 + (r2 - 0.5) * 0.5 + 0.12 * sin(uv.y * 14.0 + r * 30.0)) / cols; vec2 d = vec2((uv.x - x) * cols * 0.42, (uv.y - y) * 9.0) * vec2(2.4, 1.0); float m = smoothstep(1.0, 0.55, length(d));
        float trail = smoothstep(0.09, 0.0, abs(uv.x - x) * cols * 0.42) * step(y, uv.y) * smoothstep(y + 0.4, y, uv.y) * 0.55; return vec3(d, max(m, trail * step(m, 0.01))); }
      void main(){
        // which pane is this? each was cut and set by hand, so each leans its own way, and each has its own waves
        vec2 id = vec2(vW.x < 2.0 ? floor((vW.x - 1.605) / 0.123) : 7.0 + floor((vW.x - 2.026) / 0.123), vW.y < 1.86 ? floor((vW.y - 1.005) / 0.1658) : 9.0 + floor((vW.y - 1.886) / 0.1363)), lean = (h2(id * 1.7 + 3.1) - 0.5) * 0.075;
        vec2 p = vW.xy * vec2(6.5, 4.5) + h2(id) * 40.0; vec2 wave = vec2(n1(p + vec2(0.3, 0.0)) - n1(p - vec2(0.3, 0.0)), n1(p + vec2(0.0, 0.3)) - n1(p - vec2(0.0, 0.3))) * 0.022;
        vec3 n = normalize(vec3(lean + wave, 1.0)), dir = normalize(vW - cameraPosition), out1 = normalize(dir - vec3(n.xy * 0.42, 0.0));
        vec3 col = sky(out1) * vec3(0.93, 0.985, 0.95);
        // the room, faintly, in the glass: each pane catches the candles from its own angle
        vec3 r = reflect(dir, n); float fr = 0.045 + 0.95 * pow(1.0 - abs(dot(dir, n)), 5.0); vec3 g = vec3(0.0);
        for (int i = 0; i < 7; i++) { vec3 t = vec3(1.41, 1.135, -0.68) + (i == 0 ? vec3(0.0, 0.045, 0.0) : vec3(cos(float(i) * 1.047 + 0.35) * 0.09, 0.0, sin(float(i) * 1.047 + 0.35) * 0.09)) - vW; float k = dot(t, r); vec3 o = t - r * k; float d2 = dot(o * vec3(1.0, 0.45, 1.0), o * vec3(1.0, 0.45, 1.0)); g += (exp(-d2 / 0.000045) * 22.0 + exp(-d2 / 0.0012) * 0.22) * step(0.0, k); }
        col += g * fr * vec3(1.0, 0.62, 0.28) * uLit;
        if (uRain > 0.01) { vec2 u = vUv * vec2(0.64, 1.0); vec3 a = beads(u, 26.0, uTime), b = beads(u + 3.7, 11.0, uTime * 0.6), r1 = runners(vUv, 9.0, uTime), r2 = runners(vUv + vec2(0.37, 0.0), 14.0, uTime * 1.3 + 4.0), dr = a; if (b.z > dr.z) dr = b; if (r1.z > dr.z) dr = r1; if (r2.z > dr.z) dr = r2;
          // each drop is a tiny lens: it shows the sky upside down
          vec3 c = sky(normalize(dir + vec3(-dr.x, -dr.y, 0.0) * 0.9)) * 1.15; c *= 1.0 - smoothstep(0.55, 1.0, length(dr.xy)) * 0.55; c += smoothstep(0.35, 0.1, length(dr.xy - vec2(-0.35, 0.4))) * 0.5 * (0.15 + uDay); col = mix(col * (1.0 - 0.10 * uRain), c, dr.z * uRain); }
        gl_FragColor = vec4(col * uShow, 1.0); }`,
  }));
  glass.position.set((WIN.x0 + WIN.x1) / 2, (WIN.y0 + WIN.y1) / 2, WIN.glass - 0.012); group.add(glass);

  // ---------------------------------------------------------------- the shaft of light: march through the air and ask, at each step, whether the window can be seen
  const L = TO_MOON, far = 3.55, corner = (x: number, y: number, t: number) => new THREE.Vector3(x - L.x * t, y - L.y * t, WIN.glass - L.z * t), P: number[] = [], box = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]].map(([a, b, c]) => corner(a ? WIN.x1 : WIN.x0, b ? WIN.y1 : WIN.y0, c * far));
  for (const f of [[0, 1, 2, 3], [5, 4, 7, 6], [4, 0, 3, 7], [1, 5, 6, 2], [3, 2, 6, 7], [4, 5, 1, 0]]) for (const i of [0, 1, 2, 0, 2, 3]) P.push(...box[f[i]].toArray());
  const bg = new THREE.BufferGeometry(); bg.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  const beam = new THREE.Mesh(bg, new THREE.ShaderMaterial({
    uniforms: { uToMoon: lamps.uToMoon, uTime: lamps.uTime, uBeamC: lamps.uBeamC, uAmount: { value: 1 } }, transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending, toneMapped: false,
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `uniform float uTime, uAmount; uniform vec3 uBeamC; varying vec3 vW; ${NOISE}${WINDOW_GLSL}
      void main(){ vec3 o = cameraPosition, d = vW - o; float len = length(d); d /= len;
        // the shaft is a slanted box: straighten it, and find where the line of sight goes in and comes out
        float k = 1.0 / uToMoon.z; vec3 so = vec3(o.xy + uToMoon.xy * (${WIN.glass.toFixed(3)} - o.z) * k, (${WIN.glass.toFixed(3)} - o.z) * k), sd = vec3(d.xy - uToMoon.xy * d.z * k, -d.z * k);
        vec3 a = (vec3(${WIN.x0}, ${WIN.y0}, 0.0) - so) / sd, b = (vec3(${WIN.x1}, ${WIN.y1}, ${far.toFixed(2)}) - so) / sd, lo = min(a, b), hi = max(a, b); float t0 = max(0.0, max(lo.x, max(lo.y, lo.z))), t1 = min(len, min(hi.x, min(hi.y, hi.z))); if (d.y < 0.0) t1 = min(t1, -o.y / d.y);
        if (t1 <= t0) discard; float s = 0.0, st = (t1 - t0) / 14.0, j = fract(52.9829189 * fract(dot(gl_FragCoord.xy + 5.588238 * floor(mod(uTime * 60.0, 64.0)), vec2(0.06711056, 0.00583715))));
        for (int i = 0; i < 14; i++) { vec3 p = o + d * (t0 + (float(i) + j) * st); float w = windowLight(p, 1.0); if (w > 0.0) s += w * (0.45 + 0.9 * fbm3(p * 2.3 + vec3(0.0, uTime * 0.05, uTime * 0.03))) * smoothstep(${far.toFixed(2)}, 1.2, (${WIN.glass.toFixed(3)} - p.z) * k); }
        // dusty air throws most of the light forwards, so the shaft is brightest when you look up along it
        float g = dot(d, uToMoon), ph = 0.55 + 1.9 * pow(max(0.0, 0.5 + 0.5 * g), 5.0); gl_FragColor = vec4(uBeamC * s * st * ph * 0.021 * uAmount, 1.0); }`,
  }));
  beam.renderOrder = 4; beam.frustumCulled = false; group.add(beam);

  // ---------------------------------------------------------------- dust: only the motes inside the light can be seen
  const N = 700, pos = new Float32Array(N * 3), seed = new Float32Array(N);
  for (let i = 0; i < N; i++) { const p = corner(WIN.x0 + Math.random() * 0.9, WIN.y0 + Math.random() * 1.4, 0.25 + Math.random() * 3.1); pos.set([p.x + (Math.random() - 0.5) * 0.3, Math.max(0.05, p.y), p.z], i * 3); seed[i] = Math.random(); }
  const dg = new THREE.BufferGeometry(); dg.setAttribute("position", new THREE.BufferAttribute(pos, 3)); dg.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
  const dust = new THREE.Points(dg, new THREE.ShaderMaterial({
    uniforms: { uToMoon: lamps.uToMoon, uTime: lamps.uTime, uBeamC: lamps.uBeamC, uPx: { value: Math.min(devicePixelRatio, 2) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    vertexShader: `attribute float aSeed; uniform float uTime, uPx; varying float vA; ${WINDOW_GLSL}
      void main(){ vec3 p = position + vec3(sin(uTime * 0.13 + aSeed * 40.0), sin(uTime * 0.07 + aSeed * 17.0) * 0.6 - mod(uTime * 0.01 + aSeed, 1.0) * 0.15, cos(uTime * 0.11 + aSeed * 23.0)) * 0.13; vec4 mv = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
        vA = windowLight(p, 1.0) * (0.35 + 0.65 * aSeed) * (0.55 + 0.45 * sin(uTime * (0.6 + aSeed) + aSeed * 30.0)) * smoothstep(0.25, 0.7, -mv.z); gl_PointSize = clamp((0.5 + aSeed * 0.9) * uPx * 2.4 / -mv.z, 1.0, 2.6 * uPx); }`,
    fragmentShader: `uniform vec3 uBeamC; varying float vA; void main(){ float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5)) * vA; gl_FragColor = vec4(uBeamC * a * 0.16, 1.0); }`,
  }));
  dust.frustumCulled = false; group.add(dust);

  // ---------------------------------------------------------------- rain falling outside
  const NR = 700, rp = new Float32Array(NR * 6), rs = new Float32Array(NR * 2), re = new Float32Array(NR * 2);
  for (let i = 0; i < NR; i++) { const x = 0.2 + Math.random() * 3.6, y = Math.random() * 5, z = -2.4 - Math.random() * 2.2, s = Math.random(); rp.set([x, y, z, x, y, z], i * 6); rs.set([s, s], i * 2); re.set([0, 1], i * 2); }
  const rg = new THREE.BufferGeometry(); rg.setAttribute("position", new THREE.BufferAttribute(rp, 3)); rg.setAttribute("aSeed", new THREE.BufferAttribute(rs, 1)); rg.setAttribute("aEnd", new THREE.BufferAttribute(re, 1));
  const streaks = new THREE.LineSegments(rg, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    // drawn a hair in front of the glass, so it isn't hidden by it
    vertexShader: `attribute float aSeed, aEnd; uniform float uTime; varying float vA; void main(){ vec3 p = position; float sp = 7.0 + aSeed * 4.0; p.y = mod(p.y - uTime * sp, 5.0) - 0.3 + aEnd * (0.22 + aSeed * 0.2); p.x += aEnd * 0.03 - 0.12 * (p.y / 5.0);
      vec3 d = p - cameraPosition; float t = (${(WIN.glass + 0.004).toFixed(3)} - cameraPosition.z) / d.z; p = cameraPosition + d * t; vA = aEnd * step(${(WIN.x0 + 0.055).toFixed(3)}, p.x) * step(p.x, ${(WIN.x1 - 0.055).toFixed(3)}) * step(${(WIN.y0 + 0.055).toFixed(3)}, p.y) * step(p.y, ${(WIN.y1 - 0.055).toFixed(3)}); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `uniform float uRain, uDay; varying float vA; void main(){ float a = (0.1 + 0.25 * uDay) * uRain * vA; gl_FragColor = vec4(vec3(0.75, 0.82, 0.95) * a, 1.0); }` }));
  streaks.frustumCulled = false; group.add(streaks);

  return { group, U, glass, beam, dust, streaks };
}
