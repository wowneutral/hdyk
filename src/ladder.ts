// The ladder at the end. Sextus Empiricus said a skeptic's argument is like a ladder: you climb it, and then you kick it
// away. Fritz Mauthner said you have to smash every rung as you step on it, so here every rung breaks as it is passed.
//
// It is built in code, out of a scan of old weathered wood (Poly Haven, CC0). Each rung that will break is made in two
// halves whose ends fit into each other, splinter for splinter, so until it goes nobody can see that it is already broken.

import * as THREE from "three";
import gsap from "gsap";

const BASE = import.meta.env.BASE_URL;
/** Metres from one rung to the next, how far the two sides are apart, and how thick a rung is. */
const GAP = 0.30, HALF = 0.205, R = 0.0175, LEAN = 0.22;

type Free = { on: boolean; pos: THREE.Vector3; look: THREE.Vector3; fov: number; roll: number; sway: number };
type Space = { scene: THREE.Scene; free: Free; onFrame: (f: (t: number, dt: number) => void) => void };
type Bit = { mesh: THREE.Object3D; v: THREE.Vector3; w: THREE.Vector3; t: number; hinge: number; side: number };

/** The same dice every time, so it is always the same ladder. */
function dice(seed: number) { let a = seed; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/** Smooth noise along a line. */
function wander(seed: number) { const r = dice(seed), a = Array.from({ length: 5 }, (_, i) => [r() * 6.28, (0.7 + r()) * Math.pow(1.9, i), 1 / Math.pow(1.7, i)]); return (x: number) => a.reduce((s, [p, f, k]) => s + Math.sin(x * f + p) * k, 0) / 2.2; }

/** One of the two sides: a long squared pole, a little crooked, with its edges worn round. */
function pole(from: number, to: number, seed: number) {
  const AROUND = 20, rows = Math.round((to - from) / 0.05), wx = wander(seed), wz = wander(seed + 1), fat = wander(seed + 2), pos: number[] = [], uv: number[] = [], col: number[] = [], ix: number[] = [], u0 = (seed * 0.37) % 1;
  for (let j = 0; j <= rows; j++) { const y = from + ((to - from) * j) / rows, k = 1 + fat(y * 0.9) * 0.035, near = Math.abs(y / GAP - Math.round(y / GAP)) * GAP;
    for (let i = 0; i <= AROUND; i++) { const a = (i / AROUND) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), e = 0.26, x = Math.sign(c) * Math.pow(Math.abs(c), e) * 0.019 * k, z = Math.sign(s) * Math.pow(Math.abs(s), e) * 0.037 * k;
      pos.push(x + wx(y * 0.55) * 0.006, y, z + wz(y * 0.5) * 0.007); uv.push(u0 + (i / AROUND) * 0.26, y * 0.62 + seed * 0.19); const d = 1 - 0.42 * Math.exp(-near / 0.026); col.push(d, d, d); } }
  for (let j = 0; j < rows; j++) for (let i = 0; i < AROUND; i++) { const a = j * (AROUND + 1) + i, b = a + AROUND + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); }
  return shape(pos, uv, col, ix);
}
/** How a rung comes apart in one place: for each splinter, how far it reaches past where the wood gave. */
type Crack = { rim: number[]; mid: number[]; core: number };
function crack(seed: number, at: number, wild = 1): Crack { const r = dice(seed), rim = Array.from({ length: 18 }, () => at + ((r() - 0.5) * 0.024 + (r() > 0.76 ? (r() - 0.5) * 0.085 : 0)) * wild); return { rim, mid: rim.map((v) => v + (r() - 0.5) * 0.030 * wild), core: at + (r() - 0.5) * 0.026 * wild }; }
/** A rung, or the piece of it between two cracks, with pale new wood where it broke. */
function rung(seed: number, from?: Crack, to?: Crack) {
  const N = 18, r = dice(seed), bow = (r() - 0.5) * 0.010, sag = -0.002 - r() * 0.005, u0 = r(), v0 = r(), thick = wander(seed), pos: number[] = [], uv: number[] = [], col: number[] = [], ix: number[] = [], L = HALF + 0.028, n = from || to ? 7 : 12;
  const ring = (x: number, k: number, i: number) => { const a = (i / N) * Math.PI * 2, q = 1 - (x / L) * (x / L), rr = R * (1 + thick(x * 9) * 0.05) * (1 - 0.05 * Math.cos(2 * a)) * k; return [x, Math.cos(a) * rr + sag * q, Math.sin(a) * rr + bow * q] as const; };
  for (let j = 0; j <= n; j++) for (let i = 0; i <= N; i++) { const a = from ? from.rim[i % N] : -L, b = to ? to.rim[i % N] : L, x = a + ((b - a) * j) / n, worn = 1 + 0.16 * Math.max(0, Math.cos((i / N) * Math.PI * 2)) * Math.exp(-Math.pow(x / 0.12, 2)), d = (1 - 0.52 * Math.exp(-(HALF - Math.min(HALF, Math.abs(x)) + 0.004) / 0.020)) * worn;
    pos.push(...ring(x, 1, i)); uv.push(u0 + (i / N) * 0.13, v0 + x * 0.95); col.push(d, d, d); }
  for (let j = 0; j < n; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; ix.push(a, a + 1, b, a + 1, b + 1, b); }
  for (const [c, out] of [[from, -1], [to, 1]] as const) { if (!c) continue;                     // the broken end: rim, halfway in, middle
    const at = pos.length / 3, fresh = [2.2, 1.74, 1.20], mid = at + 2 * (N + 1); for (const [k, xs] of [[0.985, c.rim], [0.5, c.mid]] as const) for (let i = 0; i <= N; i++) { pos.push(...ring(xs[i % N] + out * 0.0004, k, i)); uv.push(u0 + 0.4 + i * 0.012, v0 + k * 0.05); col.push(...fresh); }
    pos.push(...ring(c.core, 0, 0)); uv.push(u0 + 0.5, v0); col.push(...fresh); const t = (p: number, q: number, s: number) => (out < 0 ? ix.push(p, q, s) : ix.push(p, s, q));
    for (let i = 0; i < N; i++) { const a = at + i, b = a + N + 1; t(a, b, a + 1); t(a + 1, b, b + 1); t(b, mid, b + 1); }
  }
  return shape(pos, uv, col, ix);
}
function shape(pos: number[], uv: number[], col: number[], ix: number[]) { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setIndex(ix); g.computeVertexNormals(); return g; }

export type Ladder = Awaited<ReturnType<typeof buildLadder>>;
/** `climbs` is how many times you climb, and `each` how many rungs you go up each time. */
export async function buildLadder(space: Space, climbs: number, each = 3) {
  const load = new THREE.TextureLoader(), pic = async (n: string, colour = false) => { const t = await load.loadAsync(`${BASE}tex/ladder_${n}.webp`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (colour) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const [d, n, r] = await Promise.all([pic("d", true), pic("n"), pic("r")]);
  const mat = new THREE.MeshStandardMaterial({ map: d, normalMap: n, roughnessMap: r, metalness: 0, roughness: 1.25, vertexColors: true, normalScale: new THREE.Vector2(1.5, 1.5) });
  const root = new THREE.Group(), ladder = new THREE.Group(), loose = new THREE.Group(); root.add(ladder, loose); root.visible = false; space.scene.add(root);
  const goes = climbs * each, top = (goes + 1.62) * GAP, low = -9.4 * GAP;
  for (const s of [-1, 1]) { const m = new THREE.Mesh(pole(low, top, s < 0 ? 3 : 8), mat); m.position.x = s * HALF; ladder.add(m); }
  const halves = new Map<number, THREE.Mesh[]>();
  for (let i = -9; i <= goes + 1; i++) {
    const put = (g: THREE.BufferGeometry) => { const m = new THREE.Mesh(g, mat); m.position.y = i * GAP; ladder.add(m); return m; }, s = i * 17 + 400;
    if (i < 0 || i >= goes) { put(rung(s)); continue; }
    // four pieces: the middle goes in two, and a stump is left at each end
    const c = dice(i * 31 + 5), l = crack(i * 31 + 6, -0.150 + (c() - 0.5) * 0.05, 0.8), m = crack(i * 31 + 7, (c() - 0.5) * 0.10), r = crack(i * 31 + 8, 0.150 + (c() - 0.5) * 0.05, 0.8);
    put(rung(s, undefined, l)); put(rung(s, r)); halves.set(i, [put(rung(s, l, m)), put(rung(s, m, r))]);
  }
  // the light: cold, from the stars, across the wood from the side and a little behind it, and something warm a long way down that is left behind
  const cold = new THREE.DirectionalLight(0xc8d8ff, 8.5), side = new THREE.DirectionalLight(0xdfe6ff, 1.25), warm = new THREE.DirectionalLight(0xffa860, 1.9), all = new THREE.HemisphereLight(0x8ea4d6, 0x2b1a10, 0.26); const lights = [cold, side, warm, all];
  cold.position.set(2.6, 1.9, -0.62); side.position.set(-2.0, 1.8, 1.9); warm.position.set(0.9, -2.6, 0.9); lights.forEach((l) => { root.add(l); if ("target" in l) root.add(l.target); });

  // splinters and dust
  const CHIPS = 90, chip = new THREE.InstancedMesh(new THREE.BoxGeometry(0.0028, 0.016, 0.0022), new THREE.MeshStandardMaterial({ color: 0xc9a878, roughness: 0.9 }), CHIPS), cs = Array.from({ length: CHIPS }, () => ({ p: new THREE.Vector3(0, -999, 0), v: new THREE.Vector3(), q: new THREE.Quaternion(), w: new THREE.Vector3(), s: 1 })); chip.frustumCulled = false; loose.add(chip); let ci = 0, live = 0;
  const bits: Bit[] = [], m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e4 = new THREE.Euler(), sc = new THREE.Vector3(), rnd = dice(99);

  const st = { h: 0, bob: 0, warm: 1, away: 0 }; let shown = false, snap: (i: number) => void = () => {};
  const up = new THREE.Vector3(0, Math.cos(LEAN), -Math.sin(LEAN)), at = new THREE.Vector3(), tall = () => innerWidth / innerHeight < 0.8;
  function brk(i: number) {
    const two = halves.get(i); if (!two) return; halves.delete(i); snap(i);
    two.forEach((m, k) => { const s = k ? 1 : -1, g = new THREE.Group(); g.position.set(s * 0.15, i * GAP, 0); ladder.add(g); m.position.set(-s * 0.15, 0, 0); g.add(m); bits.push({ mesh: g, v: new THREE.Vector3(s * (0.05 + rnd() * 0.12), -0.15 - rnd() * 0.2, 0.10 + rnd() * 0.25), w: new THREE.Vector3((rnd() - 0.5) * 2.2, (rnd() - 0.5) * 2.4, s * (2.2 + rnd() * 1.6)), t: -rnd() * 0.05, hinge: 0, side: s }); });
    for (let j = 0; j < 26; j++) { const c = cs[ci++ % CHIPS]; c.p.set((rnd() - 0.5) * 0.13, i * GAP + (rnd() - 0.5) * 0.02, (rnd() - 0.5) * 0.03); c.v.set((rnd() - 0.5) * 1.1, 0.25 + rnd() * 0.9, (rnd() - 0.25) * 1.2); c.w.set(rnd() * 14 - 7, rnd() * 14 - 7, rnd() * 14 - 7); c.q.random(); c.s = 0.4 + rnd() * 1.3; } live = 3;
  }
  const G = -6.2;                                                            // a little slower than it would really fall
  space.onFrame((t, dt) => {
    if (!shown) return; dt = Math.min(0.05, dt);
    for (let i = bits.length - 1; i >= 0; i--) { const b = bits[i]; b.t += dt; if (b.t < 0) continue;
      if (b.hinge < 0.50) { b.hinge += dt * (2.4 + b.hinge * 13); b.mesh.rotation.z = b.side * Math.min(0.50, b.hinge); continue; }   // it gives in the middle first, held by the sides
      b.v.y += G * dt; b.mesh.position.addScaledVector(b.v, dt); b.mesh.rotation.x += b.w.x * dt; b.mesh.rotation.y += b.w.y * dt; b.mesh.rotation.z += b.w.z * dt; if (b.t > 3.2) { b.mesh.removeFromParent(); (b.mesh.children[0] as THREE.Mesh)?.geometry.dispose(); bits.splice(i, 1); } }
    if (live > 0) { live -= dt; cs.forEach((c, i) => { c.v.y += G * dt; c.v.multiplyScalar(1 - dt * 0.9); c.p.addScaledVector(c.v, dt); c.q.multiply(q4.setFromEuler(e4.set(c.w.x * dt, c.w.y * dt, c.w.z * dt))); chip.setMatrixAt(i, m4.compose(c.p, c.q, sc.setScalar(c.s))); }); chip.instanceMatrix.needsUpdate = true; }
    // the camera goes up beside you
    const T = tall(), h = st.h * GAP; at.copy(up).multiplyScalar(h); const f = space.free, sway = Math.sin(t * 0.33) * 0.012;
    f.pos.copy(at).add(sc.set((T ? 0.36 : 0.62) + sway, (T ? -0.40 : -0.36) + st.bob * 0.012 + st.away * 0.10, (T ? 1.72 : 1.42) + Math.cos(t * 0.27) * 0.01)); f.look.copy(at).add(sc.set(0.0, (T ? -0.04 : 0.12) + st.away * 2.1, -0.10)); f.fov = 44; f.roll = Math.sin(st.bob * 1.4) * 0.006 + Math.sin(t * 0.21) * 0.003; f.sway = 0.05;
    lights.forEach((l) => { if (l !== all) { const o = l.userData.o ??= l.position.clone(); l.position.copy(at).add(o); (l as THREE.DirectionalLight).target.position.copy(at); } });
    warm.intensity = 1.9 * st.warm; ladder.rotation.x = loose.rotation.x = -LEAN;
  });

  return {
    st, root,
    show(on: boolean, onSnap?: (i: number) => void) { shown = root.visible = on; space.free.on = on; if (onSnap) snap = onSnap; },
    /** Up `each` rungs, and each one breaks as you leave it. `n` is how many times you have climbed before. */
    climb(n: number, D: (s: number) => number) {
      const from = n * each, tl = gsap.timeline(); gsap.to(st, { warm: 1 - (n + 1) / climbs, duration: D(2.6) });
      for (let k = 0; k < each; k++) tl.to(st, { h: from + k + 1, duration: D(0.62), ease: "power2.inOut" }, D(k * 0.72)).to(st, { bob: `+=${Math.PI}`, duration: D(0.62), ease: "sine.inOut" }, D(k * 0.72)).call(() => brk(from + k), [], D(k * 0.72 + 0.46));
      return tl.then();
    },
    /** Let go of it: it goes over backwards, slowly at first, and drops away into the dark. Then there are only stars. */
    away(D: (s: number) => number) {
      const h = (st.h - 9) * GAP, pivot = new THREE.Group(), fall = { a: 0 }; pivot.position.copy(up).multiplyScalar(h); root.add(pivot); pivot.attach(ladder); pivot.attach(loose);
      return gsap.timeline().to(fall, { a: 1, duration: D(5.0), ease: "power2.in", onUpdate: () => { const a = fall.a; pivot.rotation.x = -a * 1.30; pivot.rotation.z = a * a * 0.16; pivot.position.y = up.y * h - Math.pow(a, 2.2) * 4.2; pivot.position.z = up.z * h - a * 0.9; } }, 0).to(st, { away: 1, duration: D(5.2), ease: "sine.inOut" }, D(2.4)).then();
    },
    free() { shown = false; space.free.on = false; root.removeFromParent(); root.traverse((o) => (o as THREE.Mesh).geometry?.dispose()); [d, n, r].forEach((t) => t.dispose()); mat.dispose(); },
  };
}
