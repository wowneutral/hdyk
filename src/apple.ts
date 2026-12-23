// The apple from the table, in a small window of its own: a scanned apple (Poly Haven, CC0) on worn wood, by the light
// of one candle, with the study itself in its shine. The reply's "look closer" button moves the camera in on it.

import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";
import { album } from "./pictures";
import { free } from "./tidy";

const BASE = import.meta.env.BASE_URL;

export async function mountApple(host: HTMLElement) {
  const canvas = document.createElement("canvas");
  canvas.className = "apple-canvas";
  canvas.style.opacity = "0"; canvas.style.transition = "opacity 1.4s ease";
  host.appendChild(canvas);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = 1.25;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.VSMShadowMap;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, 1, 0.1, 30), book = album("apple");

  const [g, hdr] = await Promise.all([new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`${BASE}models/apple.glb`), new HDRLoader().loadAsync(`${BASE}hdri/study_night.hdr`)]);
  const pmrem = new THREE.PMREMGenerator(renderer), env = pmrem.fromEquirectangular(hdr).texture; hdr.dispose(); pmrem.dispose();
  scene.environment = env; scene.environmentIntensity = 0.7;

  // it stands on the wood, and turns
  const apple = new THREE.Group(); apple.add(g.scene);
  const box = new THREE.Box3().setFromObject(g.scene), size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  g.scene.position.set(-c.x, -box.min.y, -c.z);
  apple.scale.setScalar(1.6 / Math.max(size.x, size.y, size.z)); scene.add(apple);
  // the same pictures the study uses, so they are already here
  const tex = (n: string, set: (t: THREE.Texture) => void, colour = false) => book.loadAsync(`room/${n}.webp`).then((t) => { t.anisotropy = 8; if (colour) t.colorSpace = THREE.SRGBColorSpace; set(t); return t; });
  const flat = (t: THREE.Texture) => { t.flipY = false; }, tile = (t: THREE.Texture) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1.5, 1.5); };
  const [skin, bumps, gloss, woodD, woodN, woodR] = await Promise.all([tex("food_apple_01_diff", flat, true), tex("food_apple_01_nor_gl", flat), tex("food_apple_01_rough", flat), tex("wood_table_worn_d", tile, true), tex("wood_table_worn_n", tile), tex("wood_table_worn_r", tile)]); book.close();
  const peel = new THREE.MeshStandardMaterial({ map: skin, normalMap: bumps, roughnessMap: gloss, roughness: 0.82 });
  g.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.material = peel; } });
  const board = new THREE.MeshStandardMaterial({ map: woodD, normalMap: woodN, roughnessMap: woodR, color: new THREE.Color(0.95, 1.05, 1.3), roughness: 0.62, transparent: true });
  // the wood fades out into the dark, and is darkest right under the apple
  board.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vFlat;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvFlat = position.xz;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vFlat;").replace("#include <dithering_fragment>", "#include <dithering_fragment>\nfloat far = length(vFlat * vec2(0.80, 1.0)); gl_FragColor.rgb *= mix(0.10, 1.0, smoothstep(0.18, 0.86, length(vFlat))); float show = 1.0 - smoothstep(0.7, 2.5, far); gl_FragColor.a *= show * show;");
  };
  const table = new THREE.Mesh(new THREE.CircleGeometry(3, 64).rotateX(-Math.PI / 2), board); table.receiveShadow = true; scene.add(table);

  const candle = new THREE.SpotLight(0xffa050, 1, 0, 0.42, 0.9, 2); candle.position.set(-2.7, 2.5, 2.0); candle.target.position.set(0, 0.5, 0); candle.castShadow = true;
  candle.shadow.mapSize.set(1024, 1024); candle.shadow.radius = 9; candle.shadow.blurSamples = 20; candle.shadow.camera.near = 1; candle.shadow.camera.far = 8; candle.shadow.bias = -0.0006;
  const moon = new THREE.DirectionalLight(0x8fb4ff, 1.5); moon.position.set(2.6, 1.7, -2.6); scene.add(candle, candle.target, moon);

  let dist = 5.6, zoomTo = 4.9, alive = true;
  const resize = () => { const w = host.clientWidth || 300, h = host.clientHeight || 300; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); };
  resize();
  const ro = new ResizeObserver(resize); ro.observe(host);
  const t0 = performance.now(); let last = t0;
  const frame = () => {
    if (!alive || !host.isConnected) { alive = false; ro.disconnect(); free(scene); env.dispose(); renderer.dispose(); renderer.forceContextLoss(); return; }
    const now = performance.now(), t = (now - t0) / 1000, dt = Math.min(0.05, (now - last) / 1000); last = now;
    dist += (zoomTo - dist) * (1 - Math.exp(-dt * 2.6));
    const near = (4.9 - dist) / 1.6;
    cam.position.set(Math.sin(t * 0.23) * 0.10, 1.32 - near * 0.42, dist); cam.lookAt(0, 0.70, 0);
    apple.rotation.y = 0.6 + t * 0.30;
    candle.intensity = 118 * (1 + 0.05 * Math.sin(t * 7.3) + 0.035 * Math.sin(t * 11.9 + 1.0) + 0.05 * Math.sin(t * 2.1));
    renderer.render(scene, cam);
    requestAnimationFrame(frame);
  };
  frame(); canvas.style.opacity = "1";
  /** Move in, but never so far that the apple no longer fits in its window. */
  return { zoom(k: number) { zoomTo = Math.max(3.45, 4.9 - (k - 1) * 0.8); } };
}
