// Moore's hands, in glass. The hand is a rigged model (the open WebXR "generic hand", MIT licence) with every
// finger joint free to move, drawn as clear glass so the real night sky bends through it.

import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

const BASE = import.meta.env.BASE_URL;
const FINGERS = ["index-finger", "middle-finger", "ring-finger", "pinky-finger"];

type Hand = { root: THREE.Group; bones: Record<string, THREE.Object3D>; rest: Map<THREE.Object3D, THREE.Quaternion>; raise: number; side: number };

export async function buildHands(scene: THREE.Scene, camera: THREE.PerspectiveCamera, renderer: THREE.WebGLRenderer) {
  // a plain studio of soft white lights to reflect in the glass, the way glass is lit for a photograph
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture; pmrem.dispose();
  const glass = new THREE.MeshPhysicalMaterial({
    transmission: 1, thickness: 0.03, ior: 1.5, roughness: 0.02, color: 0xffffff, dispersion: 3,
    attenuationColor: new THREE.Color(0xd4e4ff), attenuationDistance: 6,
    envMap: env, envMapIntensity: 1.1, clearcoat: 1, clearcoatRoughness: 0.02, specularIntensity: 1,
  });
  // glass shows most at its edges: add a thin cool light where the surface turns away from you
  glass.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
      { float fr = pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 2.7);
        totalEmissiveRadiance += vec3(0.55, 0.72, 1.0) * (fr * 1.2 + 0.018); }`);
  };
  const loader = new GLTFLoader();
  const tune = { rot: new THREE.Euler(0, 1.57, 3.14), scale: 19, x: 2.1, y: -0.1, z: 9, curlAxis: new THREE.Vector3(1, 0, 0), curlSign: 1, extra: 0, px: 0.27, py: 1.15, ps: 0.36 };

  async function load(file: string, side: number): Promise<Hand> {
    const g = await loader.loadAsync(`${BASE}models/${file}.glb`);
    const root = new THREE.Group(); const inner = g.scene; root.add(inner);
    const bones: Record<string, THREE.Object3D> = {}; const rest = new Map<THREE.Object3D, THREE.Quaternion>();
    inner.traverse((o) => {
      if ((o as THREE.SkinnedMesh).isSkinnedMesh || (o as THREE.Mesh).isMesh) { (o as THREE.Mesh).material = glass; (o as THREE.Mesh).frustumCulled = false; }
      if (o.name) { bones[o.name] = o; rest.set(o, o.quaternion.clone()); }
    });
    // centre the model on its palm so it turns about the middle of the hand
    const box = new THREE.Box3().setFromObject(inner); inner.position.sub(box.getCenter(new THREE.Vector3()));
    root.visible = false; scene.add(root);
    return { root, bones, rest, raise: 0, side };
  }
  const hands = await Promise.all([load("hand_left", -1), load("hand_right", 1)]);

  const q = new THREE.Quaternion();
  /** Curl the fingers: 0 = open flat, 1 = a loose fist. */
  function curl(h: Hand, amount: number, t: number) {
    FINGERS.forEach((f, i) => {
      const a = amount * (1.25 + i * 0.05) + Math.sin(t * 0.9 + i * 1.3 + h.side) * 0.03;
      for (const [part, k] of [["phalanx-proximal", 1.0], ["phalanx-intermediate", 1.15], ["phalanx-distal", 0.7]] as const) {
        const b = h.bones[`${f}-${part}`]; if (!b) continue;
        b.quaternion.copy(h.rest.get(b)!).multiply(q.setFromAxisAngle(tune.curlAxis, tune.curlSign * a * k));
      }
    });
    for (const [part, k] of [["thumb-phalanx-proximal", 0.5], ["thumb-phalanx-distal", 0.7]] as const) {
      const b = h.bones[part]; if (b) b.quaternion.copy(h.rest.get(b)!).multiply(q.setFromAxisAngle(tune.curlAxis, tune.curlSign * amount * k));
    }
  }

  const pointer = new THREE.Vector2(), ps = new THREE.Vector2();
  addEventListener("pointermove", (e) => pointer.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1));
  const fwd = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(), e = new THREE.Euler(), qq = new THREE.Quaternion();

  return {
    hands, tune, glass,
    /** 0 = out of sight below the frame, 1 = held up in front of you, fingers open. */
    setRaise(i: number, v: number) { const h = hands[i]; if (!h) return; h.raise = v; h.root.visible = v > 0.001; },
    hide() { hands.forEach((h) => { h.raise = 0; h.root.visible = false; }); },
    update(t: number) {
      ps.lerp(pointer, 0.06);
      camera.getWorldDirection(fwd); right.setFromMatrixColumn(camera.matrixWorld, 0); up.setFromMatrixColumn(camera.matrixWorld, 1);
      const portrait = camera.aspect < 0.8;
      for (const h of hands) {
        if (!h.root.visible) continue;
        const r = h.raise, ease = r * r * (3 - 2 * r);
        // on a tall screen the text fills the lower half, so the hands are smaller and sit in the sky above it
        const x = h.side * tune.x * (portrait ? tune.px : 1) + (portrait ? 0 : 1.3), y = tune.y - (1 - ease) * 7 + Math.sin(t * 0.7 + h.side) * 0.08 + (portrait ? tune.py : 0);
        h.root.position.copy(camera.position).addScaledVector(fwd, tune.z).addScaledVector(right, x).addScaledVector(up, y);
        // palm towards you, tipping a little with the pointer, as if you were turning your own hand over
        e.set(tune.rot.x + ps.y * 0.35 - (1 - ease) * 0.9, -h.side * tune.rot.y + ps.x * 0.5 - h.side * 0.12, tune.rot.z + h.side * (1 - ease) * 0.5);
        h.root.quaternion.copy(camera.quaternion).multiply(qq.setFromEuler(e));
        h.root.scale.setScalar(tune.scale * (portrait ? tune.ps : 1));
        curl(h, (1 - ease) * 0.9 + 0.06 + tune.extra, t);
      }
    },
  };
}
