// The apple, in 3D: a scanned apple (Poly Haven, CC0) turned slowly in its own little window, with soft light
// and real reflections. The reply's "look closer" button moves the camera in on it.

import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

const BASE = import.meta.env.BASE_URL;

export async function mountApple(host: HTMLElement) {
  const canvas = document.createElement("canvas");
  canvas.className = "apple-canvas";
  host.appendChild(canvas);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = 0.95;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.45;
  const cam = new THREE.PerspectiveCamera(30, 1, 0.01, 50);
  const key = new THREE.DirectionalLight(0xfff1e0, 1.5); key.position.set(2, 3, 2.5); scene.add(key);
  const rim = new THREE.DirectionalLight(0xa8c8ff, 0.8); rim.position.set(-3, 1, -2); scene.add(rim);

  const g = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`${BASE}models/food_apple_01/food_apple_01_1k.gltf`);
  const apple = new THREE.Group(); apple.add(g.scene);
  const box = new THREE.Box3().setFromObject(g.scene), size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  g.scene.position.sub(c);
  apple.scale.setScalar(1.6 / Math.max(size.x, size.y, size.z));
  scene.add(apple);

  let dist = 3.2, zoomTo = 3.2, alive = true;
  const resize = () => {
    const w = host.clientWidth || 300, h = host.clientHeight || 300;
    renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
  };
  resize();
  const ro = new ResizeObserver(resize); ro.observe(host);
  const t0 = performance.now();
  const frame = () => {
    if (!alive || !host.isConnected) { alive = false; ro.disconnect(); renderer.dispose(); pmrem.dispose(); return; }
    const t = (performance.now() - t0) / 1000;
    dist += (zoomTo - dist) * 0.06;
    cam.position.set(0, 0.25, dist);
    cam.lookAt(0, 0, 0);
    apple.rotation.y = t * 0.35;
    apple.rotation.x = Math.sin(t * 0.4) * 0.08;
    renderer.render(scene, cam);
    requestAnimationFrame(frame);
  };
  frame();
  return { zoom(k: number) { zoomTo = Math.max(1.9, 3.2 / k); } };
}
