// The sun, filmed. Nothing here is drawn by code: it is real footage from NASA's Solar Dynamics Observatory, a
// telescope in orbit that has photographed the sun every few seconds since 2010.
//   sun_rise  19 July 2012: loops of plasma hang over the edge of the sun for hours, and rain back down
//   sun_leave 31 August 2012: a filament half a million kilometres long tears loose
// Each frame is two photographs, in two colours of ultraviolet light (17.1 and 30.4 nanometres), tinted gold and red.
// Courtesy of NASA/SDO and the AIA, EVE, and HMI science teams, by way of Helioviewer.org.

import * as THREE from "three";
import { letGo } from "./pictures";

const BASE = import.meta.env.BASE_URL;
const narrow = () => innerWidth / innerHeight < 0.8;

export type Clip = { video: HTMLVideoElement; tex: THREE.VideoTexture; ready: Promise<boolean>; /** seconds into the film of the frame that is on screen now */ at: () => number; play: (from?: number) => void; stop: () => void; free: () => void };

/** A silent film that can be drawn into the scene. It is fetched whole the first time `ready` is asked for, so it never stops to load. */
export function clip(name: string): Clip {
  const video = document.createElement("video");
  video.muted = true; video.playsInline = true; video.preload = "auto"; video.setAttribute("playsinline", "");
  const mp4 = video.canPlayType('video/mp4; codecs="avc1.64002a"') !== "";
  const tex = new THREE.VideoTexture(video); tex.colorSpace = THREE.NoColorSpace; tex.generateMipmaps = false; tex.minFilter = tex.magFilter = THREE.LinearFilter;
  let shown = 0, url = "";
  type RVFC = HTMLVideoElement & { requestVideoFrameCallback?: (f: (now: number, m: { mediaTime: number }) => void) => number };
  const v = video as RVFC, tick = (_n: number, m: { mediaTime: number }) => { shown = m.mediaTime; v.requestVideoFrameCallback!(tick); };
  const exact = "requestVideoFrameCallback" in HTMLVideoElement.prototype; if (exact) v.requestVideoFrameCallback!(tick);
  let asked: Promise<boolean> | null = null;
  const get = () => fetch(`${BASE}film/${name}.${mp4 ? "mp4" : "webm"}`).then((r) => { if (!r.ok) throw new Error(name); return r.blob(); }).then((b) => new Promise<boolean>((res) => {
    url = URL.createObjectURL(b); video.src = url; video.load();
    const ok = () => res(true); video.addEventListener("canplay", ok, { once: true }); video.addEventListener("error", () => res(false), { once: true });
  })).catch(() => false);
  return {
    video, tex, get ready() { return (asked ??= get()); }, at: () => (exact ? shown : video.currentTime),
    play(from = 0) { video.currentTime = from; void video.play().catch(() => {}); },
    stop() { video.pause(); },
    /** Give it back. Asking whether it is `ready` fetches it again. */
    free() { asked = null; video.pause(); video.removeAttribute("src"); video.load(); if (url) URL.revokeObjectURL(url); url = ""; tex.dispose(); },
  };
}

// film to light: undo the display curve, then let what was near white blaze, so the lens glow has something to catch
const LOOK = { value: new THREE.Vector4(1.6, 1.1, 2.6, 1.15) };   // overall gain, how much the brightest parts blaze, contrast, warmth
const TO_LIGHT = /* glsl */ `
  uniform vec4 uLook;
  vec3 toLight(vec3 v){ v *= 1.2; float hi = max(v.r, max(v.g, v.b)); vec3 c = pow(v, vec3(uLook.z)); c.g *= uLook.w; c.b *= 0.8; return c * (uLook.x + uLook.y * smoothstep(0.74, 1.15, hi)); }`;

/** The opening shot: the edge of the sun fills the bottom of the frame, with the loops standing on it. */
export function makeSunrise() {
  const phone = narrow(), film = clip(phone ? "sun_rise_m" : "sun_rise"); void film.ready;
  // where things are in the film, in pixels: the size of the frame, the middle of the sun, and its radius
  const W = phone ? 1000 : 1920, H = 1200, CX = phone ? 555 : 960, R = 1900.4, EDGE = 744;
  const u = { uLook: LOOK, tMap: { value: film.tex as THREE.Texture }, uAmt: { value: 0 }, uEdge: { value: 1.2 }, uZoom: { value: 1 }, uAspect: { value: 1.78 }, uSun: { value: new THREE.Vector3(CX, EDGE + R, R) }, uSize: { value: new THREE.Vector2(W, H) } };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    // pinned to the screen: as wide as the frame, or on a tall phone as tall as it has to be to reach the bottom.
    // uEdge is how far down the screen the edge of the sun sits (0 top, 1 bottom)
    vertexShader: `uniform float uEdge, uZoom, uAspect; uniform vec2 uSize; varying vec2 vUv;
      void main(){ vUv = uv; float h = max(uAspect * 1.06 * uSize.y / uSize.x, 0.98) * uZoom, w = h * uSize.x / uSize.y / uAspect;
        gl_Position = vec4((uv.x - 0.5) * 2.0 * w, 1.0 - 2.0 * (uEdge + ((1.0 - uv.y) - ${(EDGE / H).toFixed(4)}) * h), 0.0, 1.0); }`,
    fragmentShader: `uniform sampler2D tMap; uniform float uAmt; uniform vec3 uSun; uniform vec2 uSize; varying vec2 vUv; ${TO_LIGHT}
      void main(){ vec2 px = vec2(vUv.x, 1.0 - vUv.y) * uSize; float solid = smoothstep(uSun.z + 4.0, uSun.z - 5.0, distance(px, uSun.xy));
        vec3 c = toLight(texture2D(tMap, vUv).rgb) * smoothstep(0.0, 0.05, vUv.x) * smoothstep(1.0, 0.95, vUv.x);
        gl_FragColor = vec4(c * uAmt, solid * uAmt); }`,
  }));
  mesh.frustumCulled = false; mesh.renderOrder = 30; mesh.visible = false;
  /** What anything laid over the film needs to know: where it is, how it becomes light, and where in it the loops are. */
  const about = { tex: film.tex as THREE.Texture, edge: u.uEdge, zoom: u.uZoom, amt: u.uAmt, size: u.uSize.value, light: new THREE.Vector2((888 - 960 + CX) / W, 0.455), middle: CX, radius: R, edgeAt: EDGE / H };
  return { mesh, film, about, amt: u.uAmt, edge: u.uEdge, zoom: u.uZoom, look: LOOK.value, setAspect(a: number) { u.uAspect.value = a; mesh.visible = u.uAmt.value > 0.001; } };
}

// ---------------------------------------------------------------- the long pull back

export const DROP = 15.15;                       // when the orchestra comes in, and the camera lets go
const RAMP = 1.5, DRIFT = 0.0102, SPEED = 0.66;
/** How much wider the view has grown since the start, as a natural log. The film was made with the same formula. */
export function pull(t: number, ease = 1e9, tau = 2.8) {
  const x = Math.min(1, Math.max(0, (t - DROP) / RAMP)), ramp = RAMP * (x ** 3 - x ** 4 / 2), after = Math.max(0, t - DROP - RAMP);
  // late on, the move settles: past `ease` seconds after the launch the speed dies away
  const run = after < ease ? after : ease + tau * (1 - Math.exp(-(after - ease) / tau));
  return DRIFT * t + SPEED * (ramp + run);
}
const smooth5 = (a: number, b: number, v: number) => { const x = Math.min(1, Math.max(0, (v - a) / (b - a))); return x * x * x * (x * (6 * x - 15) + 10); };

/** The eruption, hung in space at the sun's true size, so the camera can fly away from it. `radius` is in scene units. */
export function makeLeaving(radius: number) {
  const phone = narrow(), film = clip(phone ? "sun_leave_m" : "sun_leave");
  const ASP = phone ? 2 / 3 : 1.5, BASE_H = phone ? 800 : 560, RSUN = 1583.7, FULL = 2300, ANG = (35 * Math.PI) / 180;
  const u = { uLook: LOOK, tMap: { value: film.tex as THREE.Texture }, uAmt: { value: 0 }, uMid: { value: new THREE.Vector2() }, uHalf: { value: new THREE.Vector2(1, 1) }, uFar: { value: 0 }, uFull: { value: 0 } };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    // always faces the camera; vP is measured in solar radii from the middle of the sun
    vertexShader: `uniform vec2 uMid, uHalf; varying vec2 vUv, vP; void main(){ vUv = uv; vP = uMid + position.xy * uHalf; vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); mv.xy += vP * ${radius.toFixed(5)}; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform sampler2D tMap; uniform float uAmt, uFar, uFull; varying vec2 vUv, vP; ${TO_LIGHT}
      void main(){ float r = length(vP), solid = smoothstep(1.006, 0.99, r); vec2 e = min(vUv, 1.0 - vUv);
        vec3 c = toLight(texture2D(tMap, vUv).rgb) * mix(1.0, smoothstep(0.0, 0.06, min(e.x, e.y)), uFull);
        // the further away it is, the more it is simply a light
        c = mix(c, vec3(9.0, 7.2, 5.0) * solid, uFar);
        gl_FragColor = vec4(c * uAmt, solid * uAmt); }`,
  }));
  mesh.frustumCulled = false; mesh.renderOrder = 20; mesh.visible = false;
  /** What the film shows at time t: half its height, and its middle, both in solar radii. */
  const frame = (t: number) => {
    const h = Math.min(BASE_H * Math.exp(pull(t)), FULL) / RSUN, c = (0.9 - 0.04 * smooth5(0, DROP, t)) * (1 - smooth5(DROP, DROP + 2.6, t));
    return { h, w: h * ASP, x: c * Math.cos(ANG), y: c * Math.sin(ANG), full: h * RSUN >= FULL - 1 };
  };
  return {
    mesh, film, amt: u.uAmt, far: u.uFar, radius, frame,
    /** Size the picture for the exact frame that is showing, so even a dropped frame stays in register. */
    update() { const f = frame(film.at()); u.uMid.value.set(f.x, f.y); u.uHalf.value.set(f.w, f.h); u.uFull.value = f.full ? 1 : 0; mesh.visible = u.uAmt.value > 0.001; },
    /** Half the height of the view at time t that keeps the whole screen inside the film, in scene units. */
    view(t: number, aspect: number, settle?: number) { const h0 = BASE_H / RSUN, fit = 0.955 * Math.min(1, ASP / aspect); return h0 * Math.exp(pull(t, settle)) * fit * radius; },
  };
}

/** A blinding point of light: a glare worked out from the way light bends round a pupil, stored as a logarithm. */
export function makeGlare(size = 1, soft = false) {
  const tex = letGo(new THREE.TextureLoader().load(`${BASE}tex/glare.png`)); tex.colorSpace = THREE.NoColorSpace; tex.generateMipmaps = true;
  const u = { tMap: { value: tex }, uAmt: { value: 0 }, uSize: { value: size }, uTint: { value: new THREE.Color(1, 0.93, 0.82) }, uTurn: { value: 0 } };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending,
    // keeps the same size on screen however far away it is; uSize is its half height as a share of the screen's
    vertexShader: `uniform float uSize; varying vec2 vUv; void main(){ vUv = uv; vec4 c = projectionMatrix * modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); float a = projectionMatrix[0][0] / projectionMatrix[1][1]; c.xy += position.xy * vec2(a, 1.0) * uSize * c.w; gl_Position = c; }`,
    fragmentShader: `uniform sampler2D tMap; uniform float uAmt, uTurn; uniform vec3 uTint; varying vec2 vUv;
      void main(){ vec2 p = vUv - 0.5; float s = sin(uTurn), k = cos(uTurn); p = mat2(k, -s, s, k) * p; vec3 e = texture2D(tMap, p + 0.5).rgb; vec3 I = (exp(e * 16.811) - 1.0) * 5e-8;
        float r = length(vUv - 0.5) * 2.0; float fall = pow(max(0.0, 1.0 - r), 1.6); I = min(I * 1.5e4, vec3(5.0)) * fall + exp(-r * 9.0) * 0.09 * fall;
        ${soft ? "I = vec3(6.0 * smoothstep(0.060, 0.022, r) + 1.25 * exp(-r * 24.0) + 0.26 * exp(-r * 8.5) + 0.060 * exp(-r * 3.0)) * fall; I *= mix(vec3(1.0), uTint, smoothstep(0.03, 0.16, r));" : ""}                 // no spikes: only light spilling into the lens
        gl_FragColor = vec4(I * uTint * uAmt, 1.0); }`,
  }));
  mesh.frustumCulled = false; mesh.renderOrder = 21; mesh.visible = false;
  return { mesh, amt: u.uAmt, size: u.uSize, tint: u.uTint.value, turn: u.uTurn, update() { mesh.visible = u.uAmt.value > 0.001; } };
}
