// "I think", as one long shot cut to the music (Time and Space, by Scott Buckley). The low drums fall every 7.4
// seconds, and each one opens the next place: the sun lets go of us, other suns go by, a nebula opens, the galaxy
// turns below, and then the way back in, to the black hole in the middle of it. On the last drum there is nothing.

import * as THREE from "three";
import type { buildSpace } from "./space";
import { buildDeep, ease3 as ss, path, step5 } from "./deep";

export const BEAT = { launch: 15.23, suns: 22.61, nebula: 30.0, ridge: 37.36, galaxy: 44.78, whole: 52.16, dive: 59.53, disc: 66.95, stop: 74.29, one: 78.26, two: 82.16 };
const V3 = THREE.Vector3;

export async function makeThink(SP: ReturnType<typeof buildSpace>) {
  const L = SP.leaving, G = SP.glare, rig = SP.rig, free = SP.free, TAN = Math.tan((25 * Math.PI) / 180);
  const D = await buildDeep({ scene: SP.scene, tSky: SP.skyTex, skyTurn: new THREE.Matrix4().makeRotationFromEuler(SP.sky.rotation).invert(), px: SP.dots(1.75) });
  let used = false; const bloom0 = SP.bloom.intensity;
  SP.around((t) => { if (used) D.before(SP.renderer, SP.camera, t); }, () => { if (used) D.after(); });

  // ------------------------------------------------------------ the sun lets go
  const yaw0 = rig.yaw, dir = new V3(), right = new V3(), up = new V3(), Y = new V3(0, 1, 0);
  /** How far away the sun is at time t. It grows by the same share every second, which is what makes one move out of a fall from the skin of a star to the space between them. */
  const away = (t: number) => {
    const asp = innerWidth / innerHeight, k = TAN * (asp < 0.8 ? 1.3676 : 1), T0 = 20.6, at = (x: number) => L.view(Math.max(0, x), asp) / k;
    if (t <= T0) return at(t);
    // among the other suns it slows down enough to see them, then hurries on
    const s = t - T0, slow = 1.6, r0 = 0.6702, r1 = 0.335, w = Math.min(s, slow); let e = r0 * w + ((r1 - r0) * w * w) / (2 * slow) + Math.max(0, s - slow) * r1; e += 0.42 * Math.max(0, t - 28.2) ** 2; return at(T0) * Math.exp(e);
  };
  const turn = (t: number) => ({ yaw: yaw0 + 0.10 * ss(0, 15, t) + 0.55 * ss(16, 34, t), pitch: 0.05 + 0.10 * ss(17, 29, t) });
  const aim = (t: number) => { const a = turn(t); dir.set(Math.sin(a.yaw) * Math.cos(a.pitch), Math.sin(a.pitch), Math.cos(a.yaw) * Math.cos(a.pitch)); right.crossVectors(Y, dir).normalize(); up.crossVectors(dir, right); return a; };
  /** A place beside the road: where the camera is at time t, and then so far to the right, and up. */
  const beside = (t: number, x: number, y: number) => { aim(t); return dir.clone().multiplyScalar(away(t)).addScaledVector(right, x).addScaledVector(up, y); };
  const place = () => {
    D.giant.mesh.position.copy(beside(22.7, -14.5, -8.5)); D.blue.mesh.position.copy(beside(24.5, 19, 5.5)); D.gBlue.mesh.position.copy(D.blue.mesh.position);
    D.donor.mesh.position.copy(beside(26.1, -25, 15)); aim(27); const w = D.donor.mesh.position.clone().addScaledVector(right, 16.4).addScaledVector(up, -2.6).addScaledVector(dir, 3); D.feast.mesh.position.copy(w); D.gDwarf.mesh.position.copy(w);
    const ax = D.donor.mesh.position.clone().sub(w).normalize(), n = dir.clone().multiplyScalar(0.62).addScaledVector(up, 0.78).normalize(), z = n.addScaledVector(ax, -n.dot(ax)).normalize(), y = new V3().crossVectors(z, ax); D.feast.mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(ax, y, z));
  };
  const sun = (t: number) => {
    const d = away(t), size = L.radius / (d * TAN), w = L.frame(Math.max(0, t)), a = aim(t); free.on = false;
    rig.yaw = a.yaw; rig.pitch = a.pitch; rig.dist = d; rig.fov = 50; rig.target.set(0, 0, 0).addScaledVector(right, w.x * L.radius).addScaledVector(up, w.y * L.radius);
    L.amt.value = ss(0, 2.6, t) * ss(0.0012, 0.006, size); L.far.value = 1 - ss(0.014, 0.10, size);
    // from a disc to a blinding point, and from there to one light among the others
    G.amt.value = ss(0.13, 0.02, size) * (0.12 + 0.88 * ss(0.00004, 0.004, size)) * 0.95 * (1 - ss(28.8, 29.8, t)); G.size.value = 0.10 + 0.66 * ss(0.0004, 0.03, size);
    SP.starsDim.value = ss(4, 20, d) * (1 - ss(120, 260, d)); SP.skyDim.value = ss(4, 34, d) * 0.9;
    const s1 = ss(22.75, 23.15, t), s2 = ss(24.55, 25.1, t), s3 = ss(26.15, 26.6, t);
    D.giant.set(s1, t); D.blue.set(s2, t); D.donor.set(s3, t); D.feast.set(s3 * 1.0, t); D.gBlue.amt.value = s2 * 1.15; D.gBlue.size.value = 1.25 - 0.75 * ss(25, 28.5, t); D.gDwarf.amt.value = s3 * 0.55; D.gDwarf.size.value = 0.55 - 0.25 * ss(27, 29.5, t);
    D.dust(step5(28.5, 29.85, t), 0.2);
  };

  // ------------------------------------------------------------ the nebula: back out between the pillars, and over the ridge
  const nebula = path([
    [29.7, -0.62, 1.42, 1.95, -0.80, 1.22, 0, 42, 0.06], [33.4, -0.18, 1.12, 3.7, -0.22, 0.82, 0, 41, 0.03], [37.2, 0.42, 1.02, 7.2, 0.12, 0.45, 0, 40, 0.0], [41.2, 0.62, 1.75, 14.5, 0.30, 0.10, 0, 39, -0.02], [45.4, 0.1, 3.6, 30, 0.3, 0.0, 0, 39, -0.03],
  ]);
  const gas = D.neb.gas.uniforms;
  const cloud = (t: number) => {
    const [x, y, z, a, b, c, f, r] = nebula(t); free.on = true; free.pos.set(x, y, z); free.look.set(a, b, c); free.fov = f; free.roll = r; free.sway = 0.02 + z * 0.006;
    const amt = 1 - ss(43.2, 44.9, t); D.neb.set(amt, t); gas.uAmt.value = amt; gas.uClose.value = 1 - ss(29.6, 32.4, t); gas.uFar.value = Math.min(16, z + 1); gas.uThin.value = 0.03 * ss(34, 40, t); D.neb.pillars.u.uHaze.value = 0.012; D.neb.cliffs.u.uHaze.value = 0.010;
    SP.starsDim.value = 0; SP.skyDim.value = 0.16 + 0.5 * ss(40, 45, t); L.amt.value = 0; G.amt.value = 0; D.giant.set(0, 0); D.blue.set(0, 0); D.donor.set(0, 0); D.feast.set(0, 0); D.gBlue.amt.value = D.gDwarf.amt.value = 0;
    D.dust(1 - step5(29.85, 31.6, t), 0.2);
  };

  // ------------------------------------------------------------ the galaxy: along it, over it, still, and then down into the light
  const spiral = path([
    [43.6, 58, 2.4, 14, 0, 1.0, -4, 46, 0.10], [46.6, 63, 11, 22, 0, 0, -3, 46, 0.09], [49.6, 66, 46, 42, 0, -2, 0, 45, 0.05], [53.2, 48, 108, 66, 0, -4, 2, 44, 0.0], [57.4, 30, 142, 74, 0, -3, 2, 43, -0.03], [59.6, 24, 139, 70, 0, -2, 1, 43, -0.05], [61.5, 10, 62, 32, 0, 0, 0, 46, -0.14], [62.8, 1.0, 5.5, 3.2, 0, 0, 0, 52, -0.30],
  ]);
  const galaxy = (t: number) => {
    const [x, y, z, a, b, c, f, r] = spiral(t); free.on = true; free.pos.set(x, y, z); free.look.set(a, b, c); free.fov = f; free.roll = r; free.sway = 1.2;
    D.gal.set(ss(43.7, 45.3, t)); SP.skyDim.value = 0.20 * (1 - 0.4 * ss(46, 52, t)) * (1 - ss(60, 62, t)); SP.starsDim.value = 0;
    const l = ss(61.7, 62.75, t) ** 3; D.flood(3.2 * l, 1.7 * l, 0.6 * l);
  };

  // ------------------------------------------------------------ the black hole
  const fall = path([
    [62.4, -13, 6.4, 33, 1.5, 0.5, 0, 38, 0.10], [65.0, -8.5, 3.9, 22.5, 1.2, 0.5, 0, 42, 0.06], [67.2, -3.6, 1.9, 14.2, 0.6, 0.6, 0, 48, -0.06], [69.6, 0.2, 0.92, 9.2, -0.4, 0.75, 0, 55, -0.13], [71.8, 1.1, 0.62, 6.1, -0.3, 0.62, 0, 60, -0.10], [73.4, 0.6, 0.52, 4.05, 0, 0.5, 0, 63, -0.04], [74.4, 0.05, 0.42, 2.45, 0, 0.42, 0, 66, 0.0],
  ]);
  const H = D.hole.uniforms;
  const into = (t: number) => {
    const [x, y, z, a, b, c, f, r] = fall(t); free.on = true; free.pos.set(x, y, z); free.look.set(a, b, c); free.fov = f; free.roll = r; free.sway = 0.02 * z; D.gal.set(0); D.neb.set(0, 0); gas.uAmt.value = 0;
    SP.skyDim.value = 0; SP.starsDim.value = 0; H.uAmt.value = 1; H.uSky.value = 1.1; SP.bloom.intensity = 0.62 - 0.12 * ss(68, 73, t);
    const l = (1 - ss(62.75, 63.9, t)) ** 4; D.flood(3.2 * l, 1.7 * l, 0.6 * l); H.uExpo.value = 1 - 0.68 * ss(66.0, 72, t); D.sparks.set(ss(66.2, 67.6, t) * (1 - ss(72.6, 73.8, t)));
  };

  return {
    D,
    /** Put everything where it is at time t of the film. */
    frame(t: number) {
      if (!used) { used = true; place(); }
      if (t < 29.85) sun(t); else if (t < 44.0) cloud(t); else if (t < 62.75) { if (t < 45) cloud(t); else { D.neb.set(0, 0); gas.uAmt.value = 0; D.dust(0); } galaxy(t); } else into(t);
      if (t < 62.75) { SP.bloom.intensity = bloom0; H.uAmt.value = 0; D.sparks.set(0); if (t < 60) D.flood(0, 0, 0); if (t < 43) D.gal.set(0); if (t < 29.85) { D.neb.set(0, 0); gas.uAmt.value = 0; } }
    },
    /** The black hole, far away and quiet, for the page after the line. */
    rest(t: number, amt: number) { used = true; const a = 0.9 + t * 0.006; free.on = true; free.pos.set(Math.sin(a) * 27, 3.1 + 0.5 * Math.sin(t * 0.05), Math.cos(a) * 27); free.look.set(0, 0.2, 0); free.fov = 34; free.roll = 0.10; free.sway = 1.1; H.uAmt.value = amt; H.uSky.value = 0.8; H.uExpo.value = 1; SP.bloom.intensity = 0.62; },
    /** The end of it, for good. */
    dispose() { this.done(); D.dispose(); },
    done() { D.clear(); free.on = false; used = false; SP.bloom.intensity = bloom0; },
  };
}
