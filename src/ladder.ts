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
/** Where it is seen from while you read each piece of the story, so no two climbs look the same. `az` goes round the ladder
 *  (0 is in front of it, 180 behind), `r` is how far off, `y` how far above or below you the camera is, `at` what height it
 *  looks at, `fov` the lens, and `x` how far over the ladder stands, to leave room for the words. */
type Shot = { az: number; r: number; y: number; at: number; fov: number; x: number; tall?: Partial<Shot> };
const SHOTS: Shot[] = [
  { az: 26, r: 1.50, y: -0.36, at: 0.10, fov: 44, x: 0.30 },                                                 // beside you
  { az: 14, r: 0.72, y: -0.95, at: 1.30, fov: 58, x: 0.20 },                                                 // from underneath, and it goes up for ever
  { az: 152, r: 1.25, y: 0.10, at: 0.16, fov: 42, x: 0.28 },                                                 // through it, from the other side
  { az: 20, r: 12.0, y: -0.60, at: 0.90, fov: 40, x: 2.30 },                                                  // how small it is
  { az: -10, r: 0.62, y: 1.35, at: -1.10, fov: 60, x: 0.16 },                                                // straight down, to what is left of it
  { az: -48, r: 0.66, y: 0.10, at: 0.04, fov: 34, x: 0.12, tall: { az: -34, r: 1.00, y: -0.05, at: 0.26, fov: 42 } },                                                 // close enough to see the grain
  { az: 4, r: 2.90, y: -1.30, at: 1.00, fov: 46, x: 0.62 },                                                // all that is left to climb
  { az: 26, r: 1.50, y: -0.36, at: 0.12, fov: 44, x: 0.30 },                                                 // the top
];
/** How many rungs each climb is, and how long each rung takes. Slow at first; by the end you are running. */
const CLIMBS = [2, 3, 3, 5, 3, 2, 8], PACE = [0.95, 0.72, 0.80, 0.52, 0.72, 1.05, 0.33], SLOW = [1, 1, 0.55, 1, 0.8, 0.30, 1];
export async function buildLadder(space: Space) {
  const climbs = CLIMBS.length, start = CLIMBS.map((_, i) => CLIMBS.slice(0, i).reduce((a, b) => a + b, 0));
  const load = new THREE.TextureLoader(), pic = async (n: string, colour = false) => { const t = await load.loadAsync(`${BASE}tex/ladder_${n}.webp`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (colour) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const [d, n, r] = await Promise.all([pic("d", true), pic("n"), pic("r")]);
  const mat = new THREE.MeshStandardMaterial({ map: d, normalMap: n, roughnessMap: r, metalness: 0, roughness: 1.25, vertexColors: true, normalScale: new THREE.Vector2(1.5, 1.5) });
  const root = new THREE.Group(), ladder = new THREE.Group(), loose = new THREE.Group(); root.add(ladder, loose); root.visible = false; space.scene.add(root);
  const goes = start[climbs - 1] + CLIMBS[climbs - 1], top = (goes + 1.62) * GAP, low = -9.4 * GAP;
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

  const st = { h: 0, bob: 0, warm: 1, away: 0, shot: 0, /** how fast things fall */ slow: 1, jolt: 0 }; let shown = false, snap: (i: number) => void = () => {};
  const up = new THREE.Vector3(0, Math.cos(LEAN), -Math.sin(LEAN)), at = new THREE.Vector3(), tall = () => innerWidth / innerHeight < 0.8;
  function brk(i: number) {
    const two = halves.get(i); if (!two) return; halves.delete(i); snap(i); st.jolt = 1;
    two.forEach((m, k) => { const s = k ? 1 : -1, g = new THREE.Group(); g.position.set(s * 0.15, i * GAP, 0); ladder.add(g); m.position.set(-s * 0.15, 0, 0); g.add(m); bits.push({ mesh: g, v: new THREE.Vector3(s * (0.05 + rnd() * 0.12), -0.15 - rnd() * 0.2, 0.10 + rnd() * 0.25), w: new THREE.Vector3((rnd() - 0.5) * 2.2, (rnd() - 0.5) * 2.4, s * (2.2 + rnd() * 1.6)), t: -rnd() * 0.05, hinge: 0, side: s }); });
    for (let j = 0; j < 26; j++) { const c = cs[ci++ % CHIPS]; c.p.set((rnd() - 0.5) * 0.13, i * GAP + (rnd() - 0.5) * 0.02, (rnd() - 0.5) * 0.03); c.v.set((rnd() - 0.5) * 1.1, 0.25 + rnd() * 0.9, (rnd() - 0.25) * 1.2); c.w.set(rnd() * 14 - 7, rnd() * 14 - 7, rnd() * 14 - 7); c.q.random(); c.s = 0.4 + rnd() * 1.3; } live = 3;
  }
  const G = -6.2;                                                            // a little slower than it would really fall
  space.onFrame((t, dt) => {
    if (!shown) return; dt = Math.min(0.05, dt); const real = dt; dt *= st.slow;
    for (let i = bits.length - 1; i >= 0; i--) { const b = bits[i]; b.t += dt; if (b.t < 0) continue;
      if (b.hinge < 0.50) { b.hinge += dt * (2.4 + b.hinge * 13); b.mesh.rotation.z = b.side * Math.min(0.50, b.hinge); continue; }   // it gives in the middle first, held by the sides
      b.v.y += G * dt; b.mesh.position.addScaledVector(b.v, dt); b.mesh.rotation.x += b.w.x * dt; b.mesh.rotation.y += b.w.y * dt; b.mesh.rotation.z += b.w.z * dt; if (b.t > 3.2) { b.mesh.removeFromParent(); (b.mesh.children[0] as THREE.Mesh)?.geometry.dispose(); bits.splice(i, 1); } }
    if (live > 0) { live -= dt; cs.forEach((c, i) => { c.v.y += G * dt; c.v.multiplyScalar(1 - dt * 0.9); c.p.addScaledVector(c.v, dt); c.q.multiply(q4.setFromEuler(e4.set(c.w.x * dt, c.w.y * dt, c.w.z * dt))); chip.setMatrixAt(i, m4.compose(c.p, c.q, sc.setScalar(c.s))); }); chip.instanceMatrix.needsUpdate = true; }
    // the camera goes up with you, and round to somewhere new each time
    const T = tall(), h = st.h * GAP, f = space.free, i = Math.min(SHOTS.length - 2, Math.floor(st.shot)), k = st.shot - i, A = T ? { ...SHOTS[i], ...SHOTS[i].tall } : SHOTS[i], B = T ? { ...SHOTS[i + 1], ...SHOTS[i + 1].tall } : SHOTS[i + 1], mix = (n: "az" | "r" | "y" | "at" | "fov" | "x") => (n === "r" ? Math.exp(Math.log(A.r) * (1 - k) + Math.log(B.r) * k) : (A[n] as number) * (1 - k) + (B[n] as number) * k);
    at.copy(up).multiplyScalar(h); const az = (mix("az") * Math.PI) / 180 + Math.sin(t * 0.19) * 0.035, r = mix("r") * (T ? 1.22 : 1), dx = Math.sin(az), dz = Math.cos(az), x = T ? 0 : mix("x"), y = mix("y"), look = mix("at"), low = T ? 0.17 * Math.hypot(r, look - y) : 0;
    f.pos.copy(at).add(sc.set(dx * r - dz * x, y + st.bob * 0.004 + st.away * 0.10 - low, dz * r + dx * x + Math.cos(t * 0.27) * 0.01)); f.look.copy(at).add(sc.set(-dz * x, look + st.away * 2.1 - low, dx * x - 0.05));
    f.fov = mix("fov"); f.roll = Math.sin(st.bob * 1.4) * 0.006 + Math.sin(t * 0.21) * 0.003 + st.jolt * Math.sin(t * 47) * 0.006; f.pos.y += st.jolt * Math.sin(t * 61) * 0.004; f.sway = 0.05; st.jolt *= Math.exp(-real * 7);
    lights.forEach((l) => { if (l !== all) { const o = l.userData.o ??= l.position.clone(); l.position.copy(at).add(o); (l as THREE.DirectionalLight).target.position.copy(at); } });
    warm.intensity = 1.9 * st.warm; ladder.rotation.x = loose.rotation.x = -LEAN;
  });

  return {
    st, root,
    show(on: boolean, onSnap?: (i: number) => void) { shown = root.visible = on; space.free.on = on; if (onSnap) snap = onSnap; },
    /** Up to the next piece of the story. Each rung breaks as you leave it. `n` is how many times you have climbed before. */
    climb(n: number, D: (s: number) => number) {
      const from = start[n], count = CLIMBS[n], step = PACE[n], tl = gsap.timeline(); st.slow = SLOW[n]; gsap.to(st, { warm: 1 - (n + 1) / climbs, duration: D(2.6) });
      const all = Math.max(3.4, count * step + 1.3); tl.to(st, { shot: n + 1, duration: D(all), ease: "sine.inOut" }, 0);
      for (let k = 0; k < count; k++) { const a = k * step; tl.to(st, { h: from + k + 1, duration: D(step * 0.88), ease: step < 0.6 ? "sine.inOut" : "power2.inOut" }, D(a)).to(st, { bob: `+=${Math.PI}`, duration: D(step * 0.88), ease: "sine.inOut" }, D(a)).call(() => brk(from + k), [], D(a + step * 0.66)); }
      return tl.then();
    },
    /** Let go of it: it goes over backwards, slowly at first, and drops away into the dark. Then there are only stars. */
    away(D: (s: number) => number) {
      st.slow = 1; const h = (st.h - 9) * GAP, pivot = new THREE.Group(), fall = { a: 0 }; pivot.position.copy(up).multiplyScalar(h); root.add(pivot); pivot.attach(ladder); pivot.attach(loose);
      return gsap.timeline().to(fall, { a: 1, duration: D(5.0), ease: "power2.in", onUpdate: () => { const a = fall.a; pivot.rotation.x = -a * 1.30; pivot.rotation.z = a * a * 0.16; pivot.position.y = up.y * h - Math.pow(a, 2.2) * 4.2; pivot.position.z = up.z * h - a * 0.9; } }, 0).to(st, { away: 1, duration: D(5.2), ease: "sine.inOut" }, D(2.4)).then();
    },
    free() { shown = false; space.free.on = false; root.removeFromParent(); root.traverse((o) => (o as THREE.Mesh).geometry?.dispose()); [d, n, r].forEach((t) => t.dispose()); mat.dispose(); },
  };
}
