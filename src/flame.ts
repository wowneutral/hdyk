// Fire. A simulation of burning gas, solved once and filmed: fuel seeps off the logs, mixes with air as it rises, and burns
// where the mix is right. Here it is played back as light. The cave and the fireplace share the one film.

import * as THREE from "three";
import { clip, type Clip } from "./sunfilm";

let film: Clip | null = null, burning = false, seen = 0;

/** A flame that stands on its base and always faces you. `width` and `height` are the size of the whole picture, in metres. */
export function makeFlame(width: number, height: number, mirror = false) {
  if (!film) {
    film = clip("flame"); film.video.loop = true; void film.ready.then((ok) => { burning = ok; });
    setInterval(() => { if (!film!.video.paused && performance.now() - seen > 1500) film!.stop(); }, 1000);          // nobody is looking at a fire: let it rest
  }
  const u = { tMap: { value: film.tex as THREE.Texture }, uAmt: { value: 1 } };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
    vertexShader: `varying vec2 vUv; void main(){ vUv = vec2(${mirror ? "1.0 - uv.x" : "uv.x"}, uv.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    // the film was made with its brightness squeezed to fit a video; stretch it back out into light
    fragmentShader: `uniform sampler2D tMap; uniform float uAmt; varying vec2 vUv; void main(){ vec3 v = texture2D(tMap, vUv).rgb; float k = max(v.r, max(v.g, v.b)); vec3 c = pow(v, vec3(2.2)) * (1.7 + 7.5 * k * k) * vec3(1.05, 0.76, 0.46); gl_FragColor = vec4(c * uAmt, 1.0); }` }));
  mesh.scale.set(width, height, 1); mesh.frustumCulled = false; mesh.renderOrder = 3;
  return { mesh, film, amt: u.uAmt, update(camera: THREE.Camera, amt: number) { seen = performance.now(); if (burning && film!.video.paused) film!.play(film!.video.currentTime); u.uAmt.value = burning ? amt : 0; mesh.rotation.y = Math.atan2(camera.position.x - mesh.position.x, camera.position.z - mesh.position.z); } };
}
