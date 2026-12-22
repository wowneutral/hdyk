// Everything that makes the study feel like a real, lived-in room: the sky outside (real photographs of
// day and overcast skies, NASA's star map at night), rain on the window glass, curtains, panelling, beams,
// a grandfather clock and a pocket watch with working hands, and the extra furniture.

import * as THREE from "three";

import { onTable } from "./room";

const BASE = import.meta.env.BASE_URL;
const WIN = { x0: 1.55, x1: 2.45, y0: 0.95, y1: 2.35 };

const SKY_GLSL = /* glsl */ `
uniform sampler2D tNight, tDay, tRain;
uniform float uDay, uRain, uTime;
vec2 equi(vec3 d, float yaw) { float a = atan(d.z, d.x) + yaw; return vec2(fract(a / 6.2831853 + 0.5), asin(clamp(d.y, -1.0, 1.0)) / 3.14159265 + 0.5); }
// the sky in a given direction: stars at night, a photographed sky by day, heavy cloud in the rain
vec3 skyColor(vec3 dir, vec2 pch) {
  vec3 night = texture2D(tNight, vec2(0.6 + pch.x * 0.16, 0.42 + pch.y * 0.2)).rgb * 1.7;
  vec3 d = normalize(vec3(dir.x, dir.y * 0.8 + 0.28, dir.z));
  vec3 day = texture2D(tDay, equi(d, 2.2 + uTime * 0.002)).rgb * 1.35;
  vec3 wet = texture2D(tRain, equi(d, 0.6 + uTime * 0.004)).rgb;
  vec3 c = mix(night, day, uDay);
  return mix(c, wet * mix(0.07, 0.75, uDay), uRain);
}`;

export function makeSky(manager: THREE.LoadingManager) {
  const tl = new THREE.TextureLoader(manager);
  const load = (n: string) => { const t = tl.load(`${BASE}tex/${n}.jpg`); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; return t; };
  const U = { tNight: { value: load("sky_8k") }, tDay: { value: load("sky_day") }, tRain: { value: load("sky_rain") }, uDay: { value: 0 }, uRain: { value: 0 }, uTime: { value: 0 } };
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(14, 9), new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec2 vUv; varying vec3 vW; ${SKY_GLSL}
      void main(){ gl_FragColor = vec4(skyColor(normalize(vW - cameraPosition), vUv), 1.0); }`,
    depthWrite: false, toneMapped: false,
  }));
  return { sky, U };
}

type Ctx = {
  scene: THREE.Scene; arch: THREE.Group; props: THREE.Group; manager: THREE.LoadingManager;
  prop: (id: string, pos: [number, number, number], rotY?: number, scale?: number, key?: string) => Promise<THREE.Object3D>;
  box: (c: [number, number, number], s: [number, number, number], mat: THREE.Material, tile?: number) => THREE.Mesh;
  wood: THREE.Material; skyU: ReturnType<typeof makeSky>["U"];
  dissolve: (m: THREE.Material, key: string) => void;
};

export async function dressRoom(c: Ctx) {
  const { scene, arch, props, prop, box, wood, skyU } = c;
  const deg = THREE.MathUtils.degToRad;

  // ---------------------------------------------------------------- panelling, chair rail, ceiling beams
  arch.add(box([-0.925, 0.45, -1.788], [4.15, 0.9, 0.025], wood, 0.9));
  arch.add(box([-0.925, 0.92, -1.775], [4.15, 0.05, 0.05], wood, 0.9));
  arch.add(box([-2.588, 0.45, 0.7], [0.025, 0.9, 5], wood, 0.9));
  arch.add(box([-2.575, 0.92, 0.7], [0.05, 0.05, 5], wood, 0.9));
  for (const x of [-2.0, -0.7, 0.6, 1.9]) arch.add(box([x, 3.02, 0.7], [0.16, 0.16, 5], wood, 0.9));

  // ---------------------------------------------------------------- curtains: velvet, hung in folds either side of the window
  const tl = new THREE.TextureLoader(c.manager);
  const vt = (k: string, col = false) => { const t = tl.load(`${BASE}tex/velour_velvet_${k}.jpg`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (col) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const velvet = new THREE.MeshPhysicalMaterial({
    map: vt("diff", true), normalMap: vt("nor_gl"), normalScale: new THREE.Vector2(1.6, 1.6), roughnessMap: vt("rough"),
    color: 0xa8343a, roughness: 1, sheen: 1, sheenRoughness: 0.42, sheenColor: new THREE.Color(0x8a2a2c), side: THREE.DoubleSide,
  });
  c.dissolve(velvet, "rug");
  // each curtain is a wide sheet gathered into pleats. The cloth keeps its real length as it folds, so the weave
  // runs round every pleat instead of being stretched flat across them.
  for (const [x, flip] of [[1.27, 1], [2.66, -1]] as const) {
    const W = 0.66, Hc = 2.52, NU = 260, NV = 90, PLEATS = 9;
    const g = new THREE.PlaneGeometry(W, Hc, NU, NV), p = g.attributes.position, uv = g.attributes.uv;
    for (let j = 0; j <= NV; j++) {
      const v = 1 - j / NV;                                               // 1 at the rail, 0 at the floor
      const pinch = Math.exp(-(((v - 0.4) / 0.13) ** 2));                 // the tie-back
      const below = v < 0.4 ? 1 - v / 0.4 : 0;
      const width = 1 - 0.56 * pinch - 0.1 * below;
      const amp = 0.03 + 0.016 * (1 - v) - 0.008 * pinch;
      let run = 0, px = 0, pz = 0;
      for (let i = 0; i <= NU; i++) {
        const u = i / NU, k = j * (NU + 1) + i;
        const ph = u * Math.PI * 2 * PLEATS + 0.5 * Math.sin(u * 11 + 1.7) + 0.35 * Math.sin(v * 5 + u * 4);
        const s1 = Math.sin(ph), fold = Math.sign(s1) * Math.pow(Math.abs(s1), 0.72);      // full, rounded pleats
        const lx = (u - 0.5) * W * width - flip * (0.21 * pinch + 0.09 * below) + 0.012 * Math.cos(ph);
        const lz = fold * amp * (0.86 + 0.14 * Math.sin(u * 23)) + 0.02 * pinch;
        if (i) run += Math.hypot(lx - px, lz - pz);
        px = lx; pz = lz;
        p.setXYZ(k, lx, (v - 0.5) * Hc, lz);
        uv.setXY(k, run / 0.9, v * Hc / 0.9);
      }
    }
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, velvet); m.position.set(x, 1.375, -1.7); m.castShadow = m.receiveShadow = true; props.add(m);
    // the tie: a band of gold cord round the gathered cloth
    const cord = new THREE.Mesh(new THREE.TorusGeometry(1, 0.075, 10, 40), new THREE.MeshStandardMaterial({ color: 0xb58a3c, metalness: 0.35, roughness: 0.5 }));
    c.dissolve(cord.material, "rug");
    cord.scale.set(0.158, 0.056, 0.13); cord.rotation.x = Math.PI / 2; cord.position.set(x - flip * 0.21, 0.115 + 0.4 * Hc, -1.68); cord.castShadow = true; props.add(cord);
  }
  const brass = new THREE.MeshStandardMaterial({ color: 0xb08d4a, metalness: 1, roughness: 0.3 });
  c.dissolve(brass, "rug");
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 2.2, 12), brass); rod.rotation.z = Math.PI / 2; rod.position.set(2.0, 2.64, -1.72); props.add(rod);
  for (const x of [0.9, 3.1]) { const k = new THREE.Mesh(new THREE.SphereGeometry(0.03, 16, 12), brass); k.position.set(x, 2.64, -1.72); props.add(k); }

  // ---------------------------------------------------------------- the window glass, and rain running down it
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(WIN.x1 - WIN.x0, WIN.y1 - WIN.y0), new THREE.ShaderMaterial({
    uniforms: skyU,
    vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec2 vUv; varying vec3 vW; ${SKY_GLSL}
      float h1(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      vec2 h2(vec2 p){ return vec2(h1(p), h1(p + 17.3)); }
      // small beads that sit on the glass and slowly dry out
      vec3 beads(vec2 uv, float n, float t){
        vec2 g = uv * n, id = floor(g), f = fract(g);
        vec2 r = h2(id); float life = fract(r.x * 7.0 + t * (0.02 + r.y * 0.03));
        vec2 c = 0.25 + 0.5 * r; float rad = (0.1 + 0.22 * r.y) * smoothstep(1.0, 0.75, life) * step(0.45, r.x);
        vec2 d = f - c; float m = rad > 0.001 ? smoothstep(rad, rad * 0.55, length(d)) : 0.0;
        return vec3(d / max(rad, 0.001), m);
      }
      // drops that gather, stick, then run down the pane and leave a wet track
      vec3 runners(vec2 uv, float cols, float t){
        float col = floor(uv.x * cols); float r = h1(vec2(col, 3.0)), r2 = h1(vec2(col, 9.0));
        float tt = t * (0.05 + r * 0.09) + r2 * 10.0;
        float cyc = fract(tt); float y = 1.08 - (cyc * cyc * (3.0 - 2.0 * cyc)) * 1.25 - 0.03 * sin(tt * 40.0) * (1.0 - cyc);
        float x = (col + 0.5 + (r2 - 0.5) * 0.5 + 0.12 * sin(uv.y * 14.0 + r * 30.0)) / cols;
        vec2 d = vec2((uv.x - x) * cols * 0.42, (uv.y - y) * 9.0);
        float m = smoothstep(1.0, 0.55, length(d * vec2(2.4, 1.0)));
        float trail = smoothstep(0.09, 0.0, abs(uv.x - x) * cols * 0.42) * step(y, uv.y) * smoothstep(y + 0.4, y, uv.y) * 0.55;
        return vec3(d * vec2(2.4, 1.0), max(m, trail * step(m, 0.01)));
      }
      void main(){
        if (uRain < 0.01) discard;
        vec3 a = beads(vUv * vec2(0.64, 1.0), 26.0, uTime), b = beads(vUv * vec2(0.64, 1.0) + 3.7, 11.0, uTime * 0.6);
        vec3 r1 = runners(vUv, 9.0, uTime), r2 = runners(vUv + vec2(0.37, 0.0), 14.0, uTime * 1.3 + 4.0);
        vec3 dr = a; if (b.z > dr.z) dr = b; if (r1.z > dr.z) dr = r1; if (r2.z > dr.z) dr = r2;
        float m = dr.z * uRain;
        vec3 dir = normalize(vW - cameraPosition);
        // each drop is a tiny lens: it shows the sky upside down
        vec3 col = skyColor(normalize(dir + vec3(-dr.x, -dr.y, 0.0) * 0.9), vUv - dr.xy * 0.2) * 1.15;
        float rim = smoothstep(0.55, 1.0, length(dr.xy));
        col *= 1.0 - rim * 0.55;
        col += vec3(1.0) * smoothstep(0.35, 0.1, length(dr.xy - vec2(-0.35, 0.4))) * 0.5 * (0.15 + uDay);
        float mist = 0.07 * uRain;
        gl_FragColor = vec4(mix(skyColor(dir, vUv) * 0.9, col, step(0.02, m)), max(m, mist));
      }`,
    transparent: true, depthWrite: false, toneMapped: false,
  }));
  glass.position.set((WIN.x0 + WIN.x1) / 2, (WIN.y0 + WIN.y1) / 2, -1.9);
  glass.renderOrder = 2;
  scene.add(glass);

  // rain falling outside
  const NR = 700;
  const rp = new Float32Array(NR * 6), rs = new Float32Array(NR * 2), re = new Float32Array(NR * 2);
  for (let i = 0; i < NR; i++) {
    const x = 0.2 + Math.random() * 3.6, y = Math.random() * 5, z = -2.2 - Math.random() * 2.2, s = Math.random();
    rp.set([x, y, z, x, y, z], i * 6); rs.set([s, s], i * 2); re.set([0, 1], i * 2);
  }
  const rg = new THREE.BufferGeometry();
  rg.setAttribute("position", new THREE.BufferAttribute(rp, 3)); rg.setAttribute("aSeed", new THREE.BufferAttribute(rs, 1)); rg.setAttribute("aEnd", new THREE.BufferAttribute(re, 1));
  const rainMat = new THREE.ShaderMaterial({
    uniforms: skyU,
    vertexShader: `attribute float aSeed, aEnd; uniform float uTime; varying float vA;
      void main(){ vec3 p = position; float sp = 7.0 + aSeed * 4.0; p.y = mod(p.y - uTime * sp, 5.0) - 0.3 + aEnd * (0.22 + aSeed * 0.2); p.x += aEnd * 0.03 - 0.12 * (p.y / 5.0);
        vA = aEnd; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `uniform float uRain, uDay; varying float vA; void main(){ float a = (0.1 + 0.25 * uDay) * uRain * (0.3 + 0.7 * vA); gl_FragColor = vec4(vec3(0.75, 0.82, 0.95) * a, a); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const streaks = new THREE.LineSegments(rg, rainMat); streaks.frustumCulled = false; scene.add(streaks);

  // ---------------------------------------------------------------- furniture
  const [, , watch, gclock, lampRoot] = await Promise.all([
    prop("Rockingchair_01", [-1.42, 0, -0.45], 118, 1, "chair"),
    prop("side_table_01", [-2.2, 0, -0.8], 20, 1, "table"),
    prop("vintage_pocket_watch", onTable(0.215, -0.13, 0.012), 0, 1.7, "table"),
    prop("vintage_grandfather_clock_01", [LEFTX + 0.26, 0.12, -1.45], 90, 0.92, "clock"),
    prop("vintage_oil_lamp", [-2.2, 0.55, -0.8], 0, 0.62, "table"),
    prop("potted_plant_01", [2.42, 0, -1.3], 40, 0.95, "cabinet"),
    prop("wicker_basket_01", [0.25, 0, -1.25], 25, 1.1, "rug"),
    prop("wooden_candlestick", [FXX - 0.86, 1.29, -1.52], 0, 1, "goblets"),
    prop("wooden_candlestick", [FXX + 0.3, 1.29, -1.62], 40, 1, "goblets"),
    prop("round_spectacles", onTable(-0.165, 0.165, 0.0235), 20 - 8, 1, "table"),
    prop("fancy_picture_frame_02", [FXX, 2.05, -1.515], 0, 1.0, "painting"),
    prop("ornate_mirror_01", [LEFTX + 0.02, 1.75, 2.1], 90, 1.2, "painting"),
  ]);
  watch.rotation.x = -Math.PI / 2; watch.rotation.z = deg(25);
  const lampLight = new THREE.PointLight(0xffb468, 1.6, 4.5, 1.8); lampLight.position.set(-2.2, 0.98, -0.95); scene.add(lampLight);
  void lampRoot;

  // ---------------------------------------------------------------- working hands on both clocks
  const find = (root: THREE.Object3D, re: RegExp) => { let hit: THREE.Object3D | null = null; root.traverse((o) => { if (!hit && re.test(o.name)) hit = o; }); return hit as THREE.Object3D | null; };
  const hands = {
    gH: find(gclock, /HourHand/i), gM: find(gclock, /MinuteHand/i),
    wH: find(watch, /hour_hand/i), wM: find(watch, /minute_hand/i), wS: find(watch, /second_hand/i),
  };
  const base = new Map<THREE.Object3D, THREE.Quaternion>();
  Object.values(hands).forEach((h) => h && base.set(h, h.quaternion.clone()));
  const AX = new THREE.Vector3(0, 0, 1), q = new THREE.Quaternion();
  const turn = (h: THREE.Object3D | null, a: number) => { if (h) h.quaternion.copy(base.get(h)!).multiply(q.setFromAxisAngle(AX, -a)); };
  let spin = 0;

  const wx = { day: 0, rain: 0, dayT: 0, rainT: 0 };
  return {
    wx, glass, streaks, lampLight, watch, gclock,
    update(t: number, dt: number, dreaming: boolean, lit: number) {
      wx.day += (wx.dayT - wx.day) * Math.min(1, dt * 1.6); wx.rain += (wx.rainT - wx.rain) * Math.min(1, dt * 1.2);
      skyU.uTime.value = t;
      lampLight.intensity = 1.6 * lit * (0.94 + 0.06 * Math.sin(t * 9.0 + Math.sin(t * 2.3)));
      if (dreaming) {
        spin += dt * (1.5 + Math.sin(t * 1.3) * 5);
        turn(hands.wS, spin * 3.1); turn(hands.wM, spin * 0.9 + Math.sin(t * 2)); turn(hands.wH, -spin * 0.4); turn(hands.gM, spin * 0.7); turn(hands.gH, -spin * 0.3);
      } else {
        const now = new Date(), s = now.getSeconds(), m = now.getMinutes() + s / 60, h = (now.getHours() % 12) + m / 60, T = Math.PI * 2;
        turn(hands.wS, (s / 60) * T); turn(hands.wM, (m / 60) * T); turn(hands.wH, (h / 12) * T); turn(hands.gM, (m / 60) * T); turn(hands.gH, (h / 12) * T);
      }
    },
  };
}
const LEFTX = -2.6, FXX = -0.95;
