// Descartes' study, live. The layout matches blender/study.py (Blender Z-up converted to three.js Y-up:
// three (x, y, z) = blender (x, z, -y)). Props are CC0 Poly Haven models loaded straight from glTF.

import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { FireMesh } from "@wolffo/three-fire/vanilla";
import { Text } from "troika-three-text";
import inkFont from "@fontsource/im-fell-english/files/im-fell-english-latin-400-italic.woff?url";

const BASE = import.meta.env.BASE_URL;
export const FX = -0.95;            // fireplace centre x
export const BACK = -1.8;           // back wall face z
export const LEFT = -2.6;           // left wall face x

// ---------------------------------------------------------------- small shared GLSL

export const NOISE = /* glsl */ `
float h13(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vnoise(vec3 p){
  vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(h13(i), h13(i+vec3(1,0,0)), f.x), mix(h13(i+vec3(0,1,0)), h13(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(h13(i+vec3(0,0,1)), h13(i+vec3(1,0,1)), f.x), mix(h13(i+vec3(0,1,1)), h13(i+vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm3(vec3 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++){ s += a * vnoise(p); p *= 2.07; a *= 0.5; } return s; }
`;

// ---------------------------------------------------------------- dissolve: any standard material can burn away

export type Dissolve = { value: number };
/** Patch a material so it burns away as `u.value` goes 0 → 1, with a glowing ember edge. */
export function addDissolve(m: THREE.Material, u: Dissolve) {
  const mat = m as THREE.MeshStandardMaterial;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uDissolve = u;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vDisPos;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvDisPos = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vDisPos;\nuniform float uDissolve;\n${NOISE}`)
      .replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>
        float disN = fbm3(vDisPos * 5.0) * 0.8 + fract(sin(dot(vDisPos.xz, vec2(12.9, 78.2))) * 43758.5) * 0.04 + vDisPos.y * 0.06;
        float disT = uDissolve * 1.15 - 0.08;
        if (disN < disT) discard;
        float disEdge = 1.0 - smoothstep(0.0, 0.05, disN - disT);
        disEdge *= step(0.0001, uDissolve);`)
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += disEdge * vec3(6.0, 1.7, 0.35);");
  };
  mat.customProgramCacheKey = () => "dissolve";
  mat.needsUpdate = true;
}

// ---------------------------------------------------------------- textures and materials

const tl = new THREE.TextureLoader();
function tex(name: string, color = false) {
  const t = tl.load(`${BASE}tex/${name}.jpg`);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function pbr(name: string, tint: number, rough = 1, normal = 1) {
  return new THREE.MeshStandardMaterial({
    map: tex(`${name}_diff`, true), normalMap: tex(`${name}_nor_gl`), roughnessMap: tex(`${name}_rough`),
    color: tint, roughness: rough, normalScale: new THREE.Vector2(normal, normal),
  });
}

/** Box with UVs projected from world space, so textures keep a real size across walls of any shape. */
function box(c: [number, number, number], s: [number, number, number], mat: THREE.Material, tile = 1.6) {
  const g = new THREE.BoxGeometry(...s);
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) + c[0], y = p.getY(i) + c[1], z = p.getZ(i) + c[2];
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i));
    if (ax > 0.5) uv.setXY(i, z / tile, y / tile);
    else if (ay > 0.5) uv.setXY(i, x / tile, z / tile);
    else uv.setXY(i, x / tile, y / tile);
  }
  const m = new THREE.Mesh(g, mat);
  m.position.set(...c);
  m.castShadow = m.receiveShadow = true;
  return m;
}

// ---------------------------------------------------------------- the fire texture, drawn in code

function fireTexture() {
  const c = document.createElement("canvas"); c.width = 64; c.height = 128;
  const x = c.getContext("2d")!;
  const img = x.createImageData(64, 128);
  const ramp = (h: number): [number, number, number] => {
    // black → deep red → orange → yellow → white
    const stops: [number, [number, number, number]][] = [[0, [0, 0, 0]], [0.25, [120, 20, 4]], [0.5, [235, 90, 20]], [0.75, [255, 190, 80]], [1, [255, 245, 220]]];
    for (let i = 1; i < stops.length; i++) if (h <= stops[i][0]) {
      const [a, ca] = stops[i - 1], [b, cb] = stops[i]; const t = (h - a) / (b - a);
      return [ca[0] + (cb[0] - ca[0]) * t, ca[1] + (cb[1] - ca[1]) * t, ca[2] + (cb[2] - ca[2]) * t];
    }
    return stops[stops.length - 1][1];
  };
  for (let j = 0; j < 128; j++) for (let i = 0; i < 64; i++) {
    const r = i / 63, y = j / 127;                       // r: distance from the core, y: height
    const h = Math.max(0, (1 - r) ** 1.4 * (1 - y) ** 0.8 * 1.15 - 0.05);
    const [R, G, B] = ramp(Math.min(1, h));
    const k = (j * 64 + i) * 4; img.data[k] = R; img.data[k + 1] = G; img.data[k + 2] = B; img.data[k + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.flipY = false;                                       // row 0 is the base of the flame
  return t;
}

/** Glowing coals: scattered hot spots on black, drawn in code. */
function emberTexture() {
  const c = document.createElement("canvas"); c.width = 256; c.height = 128;
  const x = c.getContext("2d")!;
  x.fillStyle = "#000"; x.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 160; i++) {
    const px = Math.random() * 256, py = Math.random() * 128, r = 3 + Math.random() * 12;
    const g = x.createRadialGradient(px, py, 0, px, py, r);
    const a = 0.25 + Math.random() * 0.75;
    g.addColorStop(0, `rgba(255,${150 + Math.random() * 80},90,${a})`); g.addColorStop(1, "rgba(80,10,0,0)");
    x.fillStyle = g; x.beginPath(); x.arc(px, py, r, 0, Math.PI * 2); x.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------------------------------------------------------------- the room

export type Room = Awaited<ReturnType<typeof buildRoom>>;

export async function buildRoom(scene: THREE.Scene, manager: THREE.LoadingManager) {
  const arch = new THREE.Group(); arch.name = "arch"; scene.add(arch);
  const props = new THREE.Group(); props.name = "props"; scene.add(props);
  const cutaway: THREE.Object3D[] = [];   // walls removed when the camera leaves the room

  const M = {
    wall: pbr("plastered_wall_04", 0xb49b81, 1, 0.9),
    floor: pbr("old_wood_floor", 0xd8c8b8, 1, 1),
    stone: pbr("large_sandstone_blocks_01", 0xf0e8dc, 1, 1.2),
    wood: pbr("dark_wooden_planks", 0xbfb0a2, 1, 0.8),
    rug: pbr("quatrefoil_jacquard_fabric", 0xffffff, 1, 0.8),
    soot: new THREE.MeshStandardMaterial({ color: 0x0b0908, roughness: 0.95 }),
    log: new THREE.MeshStandardMaterial({ color: 0x0a0605, roughness: 0.95, emissive: 0x401004, emissiveIntensity: 0.6 }),
    candle: new THREE.MeshStandardMaterial({ color: 0xf2e8d2, roughness: 0.55, emissive: 0x3a2a14, emissiveIntensity: 0.2 }),
    paper: new THREE.MeshStandardMaterial({ color: 0xe0d6c0, roughness: 0.85 }),
    wax: new THREE.MeshStandardMaterial({ color: 0xd29a40, roughness: 0.45 }),
  };

  // walls, floor, ceiling
  arch.add(box([0, -0.05, 0.7], [6, 0.1, 5], M.floor, 1.4));
  const ceil = box([0, 3.15, 0.7], [6, 0.1, 5], M.wall); arch.add(ceil); cutaway.push(ceil);
  arch.add(box([-0.925, 1.55, -1.9], [4.15, 3.1, 0.2], M.wall));
  arch.add(box([1.35, 1.55, -1.9], [0.4, 3.1, 0.2], M.wall));
  arch.add(box([2.75, 1.55, -1.9], [0.6, 3.1, 0.2], M.wall));
  arch.add(box([2.0, 0.475, -1.9], [0.9, 0.95, 0.2], M.wall));
  arch.add(box([2.0, 2.725, -1.9], [0.9, 0.75, 0.2], M.wall));
  arch.add(box([-2.7, 1.55, 0.7], [0.2, 3.1, 5], M.wall));
  const right = box([3.1, 1.55, 0.7], [0.2, 3.1, 5], M.wall); arch.add(right); cutaway.push(right);
  const front = box([0, 1.55, 3.25], [6, 3.1, 0.2], M.wall); arch.add(front); cutaway.push(front);
  arch.add(box([0, 0.07, -1.785], [6, 0.14, 0.03], M.wood));
  // window frame
  for (const x of [1.55, 2.0, 2.45]) arch.add(box([x, 1.65, -1.92], [0.05, 1.4, 0.08], M.wood, 0.6));
  for (const y of [0.95, 1.65, 2.35]) arch.add(box([2.0, y, -1.92], [0.95, 0.05, 0.08], M.wood, 0.6));
  arch.add(box([2.0, 0.93, -1.76], [1.05, 0.05, 0.16], M.wood, 0.6));
  // fireplace
  arch.add(box([FX, 0.03, -1.35], [1.9, 0.06, 0.55], M.stone, 1.2));
  arch.add(box([FX - 0.65, 0.6, -1.65], [0.32, 1.2, 0.34], M.stone, 1.2));
  arch.add(box([FX + 0.65, 0.6, -1.65], [0.32, 1.2, 0.34], M.stone, 1.2));
  arch.add(box([FX, 1.08, -1.65], [1.62, 0.26, 0.36], M.stone, 1.2));
  arch.add(box([FX, 1.25, -1.6], [1.95, 0.08, 0.42], M.stone, 1.2));
  arch.add(box([FX, 0.5, -1.76], [1.0, 1.0, 0.04], M.soot));
  arch.add(box([FX - 0.47, 0.48, -1.7], [0.04, 0.96, 0.26], M.soot));
  arch.add(box([FX + 0.47, 0.48, -1.7], [0.04, 0.96, 0.26], M.soot));
  arch.add(box([FX, 0.95, -1.7], [0.98, 0.04, 0.26], M.soot));
  arch.add(box([FX, 2.2, -1.68], [1.45, 1.85, 0.3], M.wall));

  // ---------------------------------------------------------------- outside: sky, clouds, moon
  const skyTex = new THREE.TextureLoader(manager).load(`${BASE}tex/sky_8k.jpg`);
  skyTex.colorSpace = THREE.SRGBColorSpace;
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(14, 9), new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uDay: { value: 0 }, tSky: { value: skyTex } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform float uTime, uDay; uniform sampler2D tSky; varying vec2 vUv; ${NOISE}
      void main(){
        vec2 p = vUv;
        // the same real star map as the space chapters, a patch near the Milky Way
        vec3 night = texture2D(tSky, vec2(0.6 + p.x * 0.16, 0.42 + p.y * 0.2)).rgb * 2.2;
        float cl = smoothstep(0.45, 0.85, fbm3(vec3(p*vec2(3.0,6.0) + vec2(uTime*0.012, 0.0), uTime*0.01)));
        vec3 day = mix(vec3(0.75,0.85,1.0), vec3(0.45,0.62,0.9), p.y) * 2.2;
        day = mix(day, vec3(2.4), cl * 0.8);
        gl_FragColor = vec4(mix(night, day, uDay), 1.0);
      }`,
    depthWrite: false, toneMapped: false,
  }));
  sky.position.set(2, 1.8, -4.8);
  scene.add(sky);
  const moon = new THREE.Mesh(new THREE.SphereGeometry(0.085, 32, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 5, 5.4), toneMapped: false }));
  moon.position.set(1.86, 2.22, -4.7);
  scene.add(moon);

  // ---------------------------------------------------------------- lights
  const hemi = new THREE.HemisphereLight(0x29324a, 0x120c08, 0.35);
  scene.add(hemi);
  const moonLight = new THREE.SpotLight(0x9fb4ff, 160, 18, 0.3, 0.55, 1.4);
  moonLight.position.set(3.2, 4.2, -5.5);
  moonLight.target.position.set(1.22, 0, 0.6);
  moonLight.castShadow = true; moonLight.shadow.mapSize.set(1024, 1024); moonLight.shadow.bias = -0.0008;
  moonLight.shadow.camera.near = 2; moonLight.shadow.camera.far = 14;
  scene.add(moonLight, moonLight.target);

  const fireLight = new THREE.PointLight(0xff8a3c, 7, 12, 1.6);
  fireLight.position.set(FX, 0.5, -1.12);
  // no shadows from the fire: a point light's shadows cost six extra renders every frame
  scene.add(fireLight);
  const fireFill = new THREE.PointLight(0xff6a20, 2.5, 4, 2);    // a low glow on the hearth and floor
  fireFill.position.set(FX, 0.12, -1.0);
  scene.add(fireFill);
  const candleLight = new THREE.PointLight(0xffb060, 0.9, 3.2, 1.8);
  candleLight.position.set(1.63, 1.3, -0.75);
  scene.add(candleLight);

  // ---------------------------------------------------------------- the fire: ray-marched volume, logs, embers
  const logs = new THREE.Group();
  for (const [dx, rz, ry, dy] of [[-0.1, 15, 4, 0], [0.12, -20, -6, 0], [0.0, 80, 2, 0.1]] as const) {
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.62, 16), M.log);
    l.rotation.set(0, THREE.MathUtils.degToRad(rz), Math.PI / 2 + THREE.MathUtils.degToRad(ry));
    l.position.set(FX + dx, 0.14 + dy, -1.55);
    l.castShadow = true; logs.add(l);
  }
  arch.add(logs);
  const coals = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.04, 0.3), new THREE.MeshStandardMaterial({ color: 0x0c0705, emissive: 0xff5a14, emissiveMap: emberTexture(), emissiveIntensity: 2.2, roughness: 0.9 }));
  coals.position.set(FX, 0.07, -1.58); arch.add(coals);

  const fireTex = fireTexture();
  // two volumes of ray-marched fire, added onto the scene so their thin edges never show as dark shapes
  const FIRE_TINT = new THREE.Color(0.34, 0.16, 0.065);
  const mkFire = (mag: number, ns: [number, number, number, number]) => {
    const f = new FireMesh({ fireTex, color: FIRE_TINT, magnitude: mag, iterations: 18, octaves: 3, noiseScale: ns, lacunarity: 2.0, gain: 0.5 });
    const m = f.material as THREE.ShaderMaterial;
    m.blending = THREE.AdditiveBlending; m.depthWrite = false; m.toneMapped = false;
    return f;
  };
  const fire = mkFire(1.75, [1, 2, 1, 0.4]);
  fire.scale.set(0.66, 0.82, 0.66);
  fire.position.set(FX - 0.04, 0.5, -1.58);
  scene.add(fire);
  const fire2 = mkFire(1.8, [1.4, 2.6, 1.4, 0.45]);
  fire2.scale.set(0.5, 0.62, 0.5);
  fire2.position.set(FX + 0.14, 0.4, -1.56);
  scene.add(fire2);

  const embers = makeEmbers();
  embers.points.position.set(FX, 0.15, -1.55);
  scene.add(embers.points);

  // candle and its flame
  const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.18, 20), M.candle);
  candle.position.set(1.63, 1.12, -0.75); candle.castShadow = true; props.add(candle);
  const flame = makeCandleFlame();
  flame.position.set(1.63, 1.225, -0.75);
  scene.add(flame);

  // moonbeam: a volume of soft light from the window to the floor, with dust drifting through it
  const beam = makeBeam();
  scene.add(beam);
  const dust = makeDust();
  scene.add(dust.points);

  // ---------------------------------------------------------------- props
  const loader = new GLTFLoader(manager);
  const dissolves: Record<string, Dissolve> = {};
  const named: Record<string, THREE.Object3D> = {};
  const deg = THREE.MathUtils.degToRad;
  async function prop(id: string, pos: [number, number, number], rotY = 0, scale = 1, key = id) {
    const g = await loader.loadAsync(`${BASE}models/${id}/${id}_1k.gltf`);
    const root = g.scene;
    root.position.set(...pos); root.rotation.y = deg(rotY); root.scale.setScalar(scale);
    const u = dissolves[key] ?? (dissolves[key] = { value: 0 });
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = m.receiveShadow = true;
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      mats.forEach((mm) => addDissolve(mm, u));
    });
    props.add(root); named[key] = root;
    return root;
  }
  // small things made here share the "table" dissolve
  const table: Dissolve = dissolves.table = { value: 0 };
  const extra = (o: THREE.Mesh, key: string) => { const u = dissolves[key] ?? (dissolves[key] = { value: 0 }); addDissolve(o.material as THREE.Material, u); };
  const wax = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.05, 0.06), M.wax.clone()); wax.position.set(1.45, 0.725, -0.52); wax.rotation.y = deg(20); props.add(wax); extra(wax, "table");
  const paper = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.002, 0.29), M.paper.clone()); paper.position.set(1.66, 0.703, -0.48); paper.rotation.y = deg(-12); props.add(paper); extra(paper, "table");
  extra(candle, "table");
  const rug = box([0.85, 0.006, 0.05], [2.1, 0.012, 1.5], M.rug.clone(), 0.7); rug.rotation.y = deg(-8); rug.castShadow = false; props.add(rug); extra(rug, "rug");
  logs.children.forEach((l) => extra(l as THREE.Mesh, "fire"));
  void table;

  await Promise.all([
    prop("mantel_clock_01", [FX - 0.55, 1.29, -1.58], 0, 1, "clock"),
    prop("marble_bust_01", [FX + 0.6, 1.29, -1.58], -15, 1, "bust"),
    prop("brass_goblets", [FX + 0.05, 1.29, -1.6], 10, 0.5, "goblets"),
    prop("ArmChair_01", [1.05, 0, 0.15], 135, 1, "chair"),
    prop("ClassicNightstand_01", [1.6, 0, -0.65], 200, 1, "table"),
    prop("GothicCabinet_01", [LEFT + 0.58, 0, 0.6], 90, 1, "cabinet"),
    prop("book_encyclopedia_set_01", [LEFT + 0.3, 2.37, 1.0], 90, 1, "cabinet"),
    prop("antique_ceramic_vase_01", [LEFT + 0.45, 2.37, 0.15], 30, 0.9, "cabinet"),
    prop("brass_candleholders", [1.75, 0.70, -0.72], 200, 0.55, "table"),
    prop("food_apple_01", [1.8, 0.705, -0.42], 0, 1, "apple"),
    prop("fancy_picture_frame_01", [0.62, 1.62, -1.79], 0, 1.25, "painting"),
  ]);

  // ---------------------------------------------------------------- state controls
  const state = { fire: 1, dream: 0, moonOn: true, daylight: 0 };

  // ---------------------------------------------------------------- things to test reality with
  // the clock gets real hands: they tick once a second when awake, and spin when dreaming
  const clockBox = new THREE.Box3().setFromObject(named.clock);
  const cc = clockBox.getCenter(new THREE.Vector3());
  const face = new THREE.Vector3(cc.x, clockBox.min.y + (clockBox.max.y - clockBox.min.y) * 0.6, clockBox.max.z + 0.004);
  const handMat = new THREE.MeshBasicMaterial({ color: 0x120c08 });
  const mkHand = (len: number, w: number) => { const g = new THREE.PlaneGeometry(w, len); g.translate(0, len * 0.42, 0); const m = new THREE.Mesh(g, handMat); m.position.copy(face); props.add(m); return m; };
  const hourHand = mkHand(0.045, 0.007), minHand = mkHand(0.065, 0.005), secHand = mkHand(0.07, 0.0025);
  secHand.material = new THREE.MeshBasicMaterial({ color: 0x7a1a10 });
  [hourHand, minHand, secHand].forEach((h) => addDissolve(h.material as THREE.Material, dissolves.clock));

  // a page of Descartes on the table, in ink; in a dream it rewrites itself each time you look
  const PAGE = "I am in this place, seated by the fire, clothed in a winter dressing gown, holding in my hands this piece of paper.";
  const page = new Text();
  page.text = PAGE; page.font = inkFont; page.fontSize = 0.0105; page.color = 0x2a1d12; page.maxWidth = 0.17; page.lineHeight = 1.35;
  page.anchorX = "center"; page.anchorY = "middle";
  page.position.set(1.66, 0.7055, -0.48); page.rotation.set(-Math.PI / 2, 0, THREE.MathUtils.degToRad(-12));
  page.sync(); props.add(page);
  const scramble = (s: string) => s.split(" ").map((w) => Math.random() < 0.5 ? w.split("").sort(() => Math.random() - 0.5).join("") : w).sort(() => Math.random() - 0.3).join(" ");
  function readPage() { page.text = state.dream ? scramble(PAGE) : PAGE; page.sync(); return page.text; }

  const apple = named.apple;
  const appleY = apple.position.y;

  /** 0 = out, 1 = burning. */
  function setFire(v: number) {
    state.fire = v;
    fire.visible = fire2.visible = v > 0.02;
    fire.fireColor = FIRE_TINT.clone().multiplyScalar(v);
    fire2.fireColor = FIRE_TINT.clone().multiplyScalar(v * 0.8);
    (coals.material as THREE.MeshStandardMaterial).emissiveIntensity = 2.2 * v;
    embers.rate = v;
    flame.visible = v > 0.05;
    (flame.material as THREE.ShaderMaterial).uniforms.uAmount.value = v;
  }

  /** The dream: daylight at night, a candle burning downward, an apple resting on nothing. */
  function setDream(on: boolean) {
    (sky.material as THREE.ShaderMaterial).uniforms.uDay.value = on ? 1 : state.daylight;
    moon.visible = !on && state.moonOn && state.daylight < 0.5;
    moonLight.color.set(on ? 0xfff0d8 : 0x9fb4ff);
    moonLight.intensity = on ? 420 : 160;
    (beam.material as THREE.ShaderMaterial).uniforms.uColor.value.set(on ? 0xfff2dc : 0x8ea4ff);
    (flame.material as THREE.ShaderMaterial).uniforms.uFlip.value = on ? -1 : 1;
    flame.position.y = on ? 1.245 : 1.225;
    apple.position.y = on ? appleY + 0.13 : appleY;
    state.dream = on ? 1 : 0;
  }

  let spin = 0;
  function update(t: number, dt: number) {
    fire.update(t); fire2.update(t * 1.1 + 3.0);
    page.visible = dissolves.table.value < 0.35;
    // the clock: honest ticks when awake, nonsense when dreaming
    if (state.dream) { spin += dt * (2 + Math.sin(t * 1.3) * 6); secHand.rotation.z = -spin * 3.1; minHand.rotation.z = -spin * 0.9 + Math.sin(t * 2.0); hourHand.rotation.z = spin * 0.4; }
    else {
      const now = new Date(); const s = now.getSeconds(), m = now.getMinutes() + s / 60, h = (now.getHours() % 12) + m / 60;
      secHand.rotation.z = -(s / 60) * Math.PI * 2; minHand.rotation.z = -(m / 60) * Math.PI * 2; hourHand.rotation.z = -(h / 12) * Math.PI * 2;
    }
    (sky.material as THREE.ShaderMaterial).uniforms.uTime.value = t;
    (beam.material as THREE.ShaderMaterial).uniforms.uTime.value = t;
    (flame.material as THREE.ShaderMaterial).uniforms.uTime.value = t;
    // firelight breathes on three overlapping rhythms, so it never loops visibly
    const f = 0.82 + 0.1 * Math.sin(t * 7.3) * Math.sin(t * 2.1 + 1.0) + 0.08 * Math.sin(t * 17.0 + Math.sin(t * 3.0)) + 0.05 * Math.sin(t * 1.3);
    fireLight.intensity = 7 * f * state.fire;
    fireFill.intensity = 2.5 * (0.9 + 0.1 * Math.sin(t * 11.0)) * state.fire;
    candleLight.intensity = 0.9 * (0.92 + 0.08 * Math.sin(t * 13.0 + Math.sin(t * 5.0))) * (flame.visible ? 1 : 0);
    embers.update(dt);
    dust.update(t);
  }

  return {
    arch, props, cutaway, named, dissolves, moon, sky, fire, fire2, flame, embers, beam, dust,
    lights: { moonLight, fireLight, fireFill, candleLight, hemi },
    setFire, setDream, update, state, readPage, clockFace: face,
  };
}

// ---------------------------------------------------------------- embers: sparks rising from the logs

function makeEmbers() {
  const N = 260;
  const pos = new Float32Array(N * 3), life = new Float32Array(N), vel = new Float32Array(N * 3), seed = new Float32Array(N);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("aLife", new THREE.BufferAttribute(life, 1));
  g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
  const reset = (i: number) => {
    pos[i * 3] = (Math.random() - 0.5) * 0.5; pos[i * 3 + 1] = Math.random() * 0.2; pos[i * 3 + 2] = (Math.random() - 0.5) * 0.18;
    vel[i * 3] = (Math.random() - 0.5) * 0.08; vel[i * 3 + 1] = 0.25 + Math.random() * 0.45; vel[i * 3 + 2] = (Math.random() - 0.4) * 0.1;
    life[i] = 0; seed[i] = Math.random();
  };
  for (let i = 0; i < N; i++) { reset(i); life[i] = Math.random(); }
  const mat = new THREE.ShaderMaterial({
    uniforms: { uPx: { value: Math.min(devicePixelRatio, 2) } },
    vertexShader: `attribute float aLife; attribute float aSeed; uniform float uPx; varying float vA;
      void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv;
        vA = smoothstep(0.0,0.08,aLife) * (1.0 - aLife) * step(0.001, aLife);
        gl_PointSize = (2.0 + aSeed * 3.5) * uPx * (1.0 / -mv.z) * 3.0; }`,
    fragmentShader: `varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5,0.0,d) * vA;
      gl_FragColor = vec4(vec3(4.0,1.3,0.3) * a, a); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  });
  const points = new THREE.Points(g, mat);
  points.frustumCulled = false;
  const api = {
    points, rate: 1,
    update(dt: number) {
      const t = performance.now() / 1000;
      for (let i = 0; i < N; i++) {
        if (life[i] >= 1 || life[i] === 0) { if (Math.random() < api.rate * 0.03) { reset(i); life[i] = 0.001; } else { life[i] = 0; continue; } }
        life[i] += dt * (0.35 + seed[i] * 0.4);
        const k = i * 3;
        vel[k] += Math.sin(t * 2.0 + seed[i] * 20.0) * dt * 0.15;
        vel[k + 2] += Math.cos(t * 1.7 + seed[i] * 13.0) * dt * 0.1;
        pos[k] += vel[k] * dt; pos[k + 1] += vel[k + 1] * dt; pos[k + 2] += vel[k + 2] * dt;
        if (pos[k + 1] > 1.1) { pos[k + 2] += 0.4 * dt; }   // drawn up the chimney and out into the room
      }
      g.attributes.position.needsUpdate = true; g.attributes.aLife.needsUpdate = true;
    },
  };
  return api;
}

// ---------------------------------------------------------------- the candle flame

function makeCandleFlame() {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.11), new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uAmount: { value: 1 }, uFlip: { value: 1 } },
    vertexShader: `uniform float uFlip; varying vec2 vUv; void main(){ vUv = uv;
      vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);   // always faces the camera
      mv.xy += vec2(position.x, (position.y + 0.035) * uFlip);
      gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uTime, uAmount; varying vec2 vUv;
      void main(){
        vec2 p = vUv - vec2(0.5, 0.18);
        p.x += sin(uTime*9.0 + p.y*14.0) * 0.03 * p.y * 3.0;
        float w = mix(0.22, 0.02, smoothstep(0.0, 0.8, p.y));
        float d = abs(p.x) / max(w, 0.001) + max(-p.y, 0.0) * 9.0;
        float core = smoothstep(1.0, 0.2, d) * smoothstep(0.85, 0.2, p.y);
        float halo = exp(-length(p * vec2(1.6, 0.9)) * 7.0) * 0.6;
        vec3 col = mix(vec3(1.0,0.45,0.1), vec3(1.0,0.92,0.7), smoothstep(0.3,0.9,core)) * (core * 5.0) + vec3(1.0,0.55,0.2) * halo;
        col += vec3(0.15,0.3,1.0) * smoothstep(0.6,0.0,abs(p.y+0.02)*14.0) * smoothstep(0.35,0.1,abs(p.x)) * 0.8;
        float a = clamp(core + halo, 0.0, 1.0) * uAmount;
        gl_FragColor = vec4(col * uAmount, a);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  }));
  return m;
}

// ---------------------------------------------------------------- moonbeam volume

function makeBeam() {
  const dir = new THREE.Vector3(-1.2, -2.55, 3.7);
  const near = [[1.55, 0.95], [2.45, 0.95], [2.45, 2.35], [1.55, 2.35]].map(([x, y]) => new THREE.Vector3(x, y, -1.86));
  const far = near.map((c) => c.clone().addScaledVector(dir, c.y / 2.55));
  const pos: number[] = [], along: number[] = [];
  for (let i = 0; i < 4; i++) {
    const a = near[i], b = near[(i + 1) % 4], c = far[(i + 1) % 4], d = far[i];
    for (const [v, s] of [[a, 0], [b, 0], [c, 1], [a, 0], [c, 1], [d, 1]] as const) { pos.push(v.x, v.y, v.z); along.push(s); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("aAlong", new THREE.Float32BufferAttribute(along, 1));
  return new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(0x8ea4ff) }, uAmount: { value: 1 } },
    vertexShader: `attribute float aAlong; varying float vAlong; varying vec3 vW; varying vec3 vN; varying vec3 vV;
      void main(){ vAlong = aAlong; vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; vV = normalize(cameraPosition - w.xyz);
        gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float uTime, uAmount; uniform vec3 uColor; varying float vAlong; varying vec3 vW; ${NOISE}
      void main(){
        float n = fbm3(vW * 2.2 + vec3(0.0, uTime * 0.05, uTime * 0.03));
        float a = (1.0 - vAlong * 0.75) * (0.55 + 0.6 * n) * 0.05 * uAmount;
        gl_FragColor = vec4(uColor * a, a);
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  }));
}

function makeDust() {
  const N = 380;
  const base = new Float32Array(N * 3), pos = new Float32Array(N * 3), seed = new Float32Array(N);
  const dir = new THREE.Vector3(-1.2, -2.55, 3.7).normalize();
  for (let i = 0; i < N; i++) {
    // scatter along the beam axis, mostly inside it
    const s = Math.random() * 3.8;
    const p = new THREE.Vector3(2.0, 1.65, -1.8).addScaledVector(dir, s);
    p.x += (Math.random() - 0.5) * 1.1; p.y += (Math.random() - 0.5) * 1.3; p.z += (Math.random() - 0.5) * 0.8;
    base.set([p.x, Math.max(0.05, p.y), p.z], i * 3); seed[i] = Math.random();
  }
  pos.set(base);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uPx: { value: Math.min(devicePixelRatio, 2) }, uAmount: { value: 1 } },
    vertexShader: `attribute float aSeed; uniform float uTime, uPx; varying float vA;
      void main(){
        vec3 p = position + vec3(sin(uTime*0.13 + aSeed*40.0), sin(uTime*0.07 + aSeed*17.0)*0.6 - mod(uTime*0.01 + aSeed, 1.0)*0.15, cos(uTime*0.11 + aSeed*23.0)) * 0.12;
        vec4 mv = modelViewMatrix * vec4(p,1.0); gl_Position = projectionMatrix * mv;
        // only motes inside the shaft of moonlight are lit
        vec3 axisO = vec3(2.0,1.65,-1.8); vec3 axisD = normalize(vec3(-1.2,-2.55,3.7));
        vec3 q = p - axisO; float along = dot(q, axisD); float off = length(q - axisD * along);
        vA = smoothstep(0.5, 0.12, off) * (0.3 + 0.5 * aSeed) * smoothstep(-0.1, 0.4, along);
        vA *= 0.6 + 0.4 * sin(uTime * (0.5 + aSeed) + aSeed * 30.0);
        gl_PointSize = min(3.0 * uPx, (0.8 + aSeed * 1.2) * uPx * 3.0 / -mv.z); }`,
    fragmentShader: `uniform float uAmount; varying float vA; void main(){ float d = length(gl_PointCoord-0.5); float a = smoothstep(0.5,0.0,d) * vA * uAmount;
      gl_FragColor = vec4(vec3(0.75,0.82,1.0) * a * 1.2, a); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(g, mat);
  points.frustumCulled = false;
  return { points, update(t: number) { mat.uniforms.uTime.value = t; } };
}
