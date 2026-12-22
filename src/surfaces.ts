// What things are made of. Surfaces built in code wear photographs of real wood, plaster, stone and cloth (Poly Haven,
// CC0); scanned furniture brings its own. Every one of them is lit by the light stored on its points: see light.ts.

import * as THREE from "three";
import PARTS from "./roomparts.json";
import { lit, type Dissolve, type Lamps } from "./light";
import { loadPack } from "./pack";
import { halve, small } from "./tidy";

const BASE = import.meta.env.BASE_URL;
type RGB = [number, number, number];
/** t: a set of photographs (colour, bumps, roughness). d, n: just one of them. c: what the colour is multiplied by. ro, m: how rough, how metallic. */
type Surface = { t?: string; d?: string; n?: string; c: RGB; ro: number; m?: number; ns?: number; sheen?: RGB; cut?: number; ember?: "log" | "ash" };
const SURFACES: Record<string, Surface> = {
  // the study
  plaster: { t: "white_plaster_02", c: [1.451, 1.6, 1.658], ro: 1, ns: 0.8 },
  floor: { t: "wood_table_worn", c: [1.69, 2.69, 5.0], ro: 0.72, ns: 0.7 },
  oak: { t: "fine_grained_wood", c: [1.48, 1.54, 1.73], ro: 0.62, ns: 0.8 },
  oak2: { t: "fine_grained_wood", c: [2.08, 2.23, 2.56], ro: 0.6, ns: 0.8 },
  beam: { t: "rough_wood", c: [0.78, 0.58, 0.453], ro: 1, ns: 1 },
  stone: { d: "limestone_d", n: "limestone_n", c: [1.02, 1.2, 1.62], ro: 0.62, ns: 0.5 },
  brick: { t: "castle_brick_02_red", c: [1, 0.95, 0.9], ro: 1, ns: 1.2 },
  bark: { t: "pine_bark", c: [1, 0.95, 0.9], ro: 1 }, splitwood: { t: "rough_wood", c: [2.73, 2.16, 1.53], ro: 1, ns: 0.8 },
  char: { t: "pine_bark", c: [0.11, 0.115, 0.13], ro: 1, ember: "log" }, ash: { c: [0.05, 0.044, 0.04], ro: 1, ember: "ash" },
  iron: { c: [0.011, 0.0102, 0.0098], ro: 0.5, m: 0.2 }, brass: { c: [0.72, 0.5, 0.22], ro: 0.26, m: 1 }, lead: { c: [0.045, 0.048, 0.055], ro: 0.5, m: 0.6 }, gold: { c: [0.42, 0.25, 0.07], ro: 0.55 },
  ebony: { c: [0.01, 0.009, 0.008], ro: 0.28 }, black: { c: [0.002, 0.002, 0.002], ro: 1 },
  map: { d: "map_d", c: [0.92, 0.92, 0.88], ro: 0.85 }, rug: { d: "rug_d", c: [1.45, 1.35, 1.3], ro: 0.95, cut: 0.4 },
  page: { c: [0.42, 0.42, 0.42], ro: 0.9 }, page_blank: { c: [0.26, 0.235, 0.185], ro: 0.9 },
  velvet: { t: "velour_velvet", c: [0.438, 0.495, 0.265], ro: 1, ns: 0.9, sheen: [0.34, 0.07, 0.07] }, wool: { t: "poly_wool_herringbone", c: [1.69, 1.29, 0.597], ro: 1, sheen: [0.1, 0.075, 0.04] },
  // the lab
  lab_floor: { t: "concrete", c: [0.62, 0.64, 0.62], ro: 0.8, ns: 0.7 }, lab_low: { t: "white_plaster_02", c: [0.308, 0.54, 0.545], ro: 0.75, ns: 0.4 }, lab_high: { t: "white_plaster_02", c: [1.306, 1.44, 1.485], ro: 0.85, ns: 0.5 },
  rackmetal: { c: [0.155, 0.185, 0.175], ro: 0.42, m: 0.15 }, rackdark: { c: [0.016, 0.016, 0.018], ro: 0.38 }, steel: { c: [0.46, 0.48, 0.5], ro: 0.34, m: 1 }, keys: { c: [0.42, 0.4, 0.33], ro: 0.4 }, reel: { c: [0.5, 0.51, 0.52], ro: 0.28, m: 0.85 },
  pipe: { c: [0.2, 0.215, 0.21], ro: 0.45 }, pipered: { c: [0.24, 0.035, 0.022], ro: 0.42 }, cable: { c: [0.013, 0.013, 0.014], ro: 0.5 }, eeg: { c: [1, 1, 1], ro: 0.9 },
};
type Part = { glass?: number; d?: string; n?: string; a?: string; r?: string; c?: number[]; m?: number; ro?: number; mask?: number };

/**
 * Load a set: its points, with the light on them, and its pictures. `burn` gives each group of things the dial that
 * burns it away; `drawn` supplies pictures that are painted live. Things that turn about their own axle come back in
 * `pivots`, and sheets of clear glass, which can't burn, in `panes`.
 */
export async function loadSet(file: string, manager: THREE.LoadingManager, lamps: Lamps, o: { burn: (group: string) => Dissolve; home: (group: string) => THREE.Object3D; bare?: (name: string, group: string) => boolean; drawn?: Record<string, THREE.Texture> }) {
  const tl = new THREE.TextureLoader(manager), cache = new Map<string, THREE.Texture>(), made = new Map<string, THREE.Material>();
  const tex = (n: string, color: boolean, flip: boolean) => {
    let t = cache.get(n); if (t) return t;
    t = tl.load(`${BASE}tex/room/${n}.webp`, small ? halve : undefined); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.flipY = flip; if (color) t.colorSpace = THREE.SRGBColorSpace; cache.set(n, t); return t;
  };
  const surface = (name: string, group: string, bare: boolean) => {
    const key = `${name}@${group}${bare ? "b" : ""}`; let m = made.get(key); if (m) return m;
    if (name.includes("|")) {
      const p = (PARTS as unknown as Record<string, Part>)[name];
      if (p.glass) m = new THREE.MeshStandardMaterial({ color: 0x10110f, transparent: true, opacity: 0.1, roughness: 0.04, metalness: 0, depthWrite: false, envMapIntensity: 1.6 });
      else {
        const s = new THREE.MeshStandardMaterial({ roughness: p.ro ?? 1, metalness: p.m ?? 0, side: p.mask ? THREE.DoubleSide : THREE.FrontSide });
        if (p.d) s.map = tex(p.d, true, false); else if (p.c) s.color.setRGB(p.c[0], p.c[1], p.c[2]);
        if (p.n) s.normalMap = tex(p.n, false, false);
        if (p.a) s.roughnessMap = s.metalnessMap = tex(p.a, false, false); else if (p.r) s.roughnessMap = tex(p.r, false, false);
        if (p.mask) s.alphaTest = p.mask;
        m = lit(s, lamps, o.burn(group));
      }
    } else {
      const d = SURFACES[name], q = { roughness: d.ro, metalness: d.m ?? 0 }, T = d.t;
      const s = d.sheen ? new THREE.MeshPhysicalMaterial({ ...q, sheen: 1, sheenRoughness: 0.42, sheenColor: new THREE.Color(...d.sheen), side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial(q);
      s.color.setRGB(...d.c);
      if (T || d.d) s.map = tex(T ? `${T}_d` : d.d!, true, true);
      if (T || d.n) { s.normalMap = tex(T ? `${T}_n` : d.n!, false, true); s.normalScale.setScalar(d.ns ?? 1); }
      if (T) s.roughnessMap = tex(`${T}_r`, false, true);
      if (d.cut) s.alphaTest = d.cut;
      const live = o.drawn?.[name]; if (live) s.map = live;
      m = lit(s, lamps, o.burn(group), { bare, ember: d.ember });
    }
    made.set(key, m); return m;
  };

  const gltf = await loadPack(file, manager); gltf.scene.updateMatrixWorld(true);
  const pivots: Record<string, THREE.Object3D> = {}, panes: { mesh: THREE.Mesh; burn: Dissolve }[] = [], found: THREE.Mesh[] = []; gltf.scene.traverse((x) => { if ((x as THREE.Mesh).isMesh) found.push(x as THREE.Mesh); });
  for (const m of found) {
    const e = { ...(m.parent?.userData ?? {}), ...m.userData } as { m: string; g: string; n: string; t?: string; o?: RGB; q?: number[] }, home = o.home(e.g);
    (m.material as THREE.Material).dispose(); m.material = surface(e.m, e.g, !!m.geometry.attributes._bare && !!o.bare?.(e.n, e.g)); m.name = e.n;
    m.matrixWorld.decompose(m.position, m.quaternion, m.scale); home.add(m);                    // where it was in the file is where it stands in its place
    if (e.o && e.q) {
      const p = new THREE.Group(), q = e.q; p.position.set(...e.o); p.quaternion.setFromRotationMatrix(new THREE.Matrix4().set(q[0], q[1], q[2], 0, q[3], q[4], q[5], 0, q[6], q[7], q[8], 0, 0, 0, 0, 1)); home.add(p); home.updateWorldMatrix(true, true);
      p.attach(m); pivots[e.t!] = p; p.userData.rest = p.quaternion.clone(); p.userData.y = p.position.y;
    }
    if ((m.material as THREE.Material).transparent) { m.renderOrder = 5; panes.push({ mesh: m, burn: o.burn(e.g) }); }
  }
  return { pivots, panes, meshes: found };
}
