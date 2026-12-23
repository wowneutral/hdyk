// Words made of light. Thousands of embers drift in the dark, turn in towards the middle, and become letters; later
// they come apart again. The letters are drawn once into a hidden picture, and each ember is given a place in them.

import * as THREE from "three";
import { small } from "./tidy";

export type Line = { text: string; font: string; /** how wide it is, as a share of the screen's width */ wide: number; /** how far below the middle, as a share of the width */ down: number; spacing?: number; n: number };

export async function makeWords(scene: THREE.Scene, px: { value: number }, lines: Line[]) {
  await Promise.all(lines.map((l) => document.fonts.load(l.font.replace(/\d+px/, "40px"), l.text).catch(() => [])));
  const narrow = innerWidth / innerHeight < 0.8, k = small ? 0.6 : 1, to: number[] = [], rnd: number[] = [], line: number[] = [], cv = document.createElement("canvas"), cx = cv.getContext("2d", { willReadFrequently: true })!;
  lines.forEach((l, li) => {
    cv.width = 1800; cv.height = 420; cx.font = l.font; cx.fillStyle = "#fff"; cx.textBaseline = "middle"; cx.textAlign = "left";
    const gap = (l.spacing ?? 0) * parseFloat(l.font.match(/(\d+)px/)![1]), chars = [...l.text], ws = chars.map((c, i) => cx.measureText(chars.slice(0, i + 1).join("")).width - cx.measureText(chars.slice(0, i).join("")).width + gap * (c === " " ? 1.2 : 1)), full = ws.reduce((a, b) => a + b, 0) - gap, s = Math.min(1, 1740 / full);
    cx.setTransform(s, 0, 0, s, 30, 210); let x = 0; chars.forEach((c, i) => { cx.fillText(c, x, 0); x += ws[i]; }); cx.setTransform(1, 0, 0, 1, 0, 0);
    const px2 = cx.getImageData(0, 0, 1800, 420).data, on: number[] = []; for (let i = 0; i < 1800 * 420; i++) if (px2[i * 4 + 3] > 120) on.push(i);
    const wide = l.wide * (narrow ? 1.34 : 1), sc = wide / (full * s);
    for (let i = 0; i < l.n * k && on.length; i++) { const p = on[(Math.random() * on.length) | 0], u = (p % 1800) + Math.random() - 30 - (full * s) / 2, v = Math.floor(p / 1800) + Math.random() - 210; to.push(u * sc, -(v * sc) - l.down * (narrow ? 1.5 : 1)); rnd.push(Math.random(), Math.random(), Math.random(), Math.random()); line.push(li); }
  });
  const N = line.length, g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(N * 3), 3)); g.setAttribute("aTo", new THREE.BufferAttribute(new Float32Array(to), 2)); g.setAttribute("aRnd", new THREE.BufferAttribute(new Float32Array(rnd), 4)); g.setAttribute("aLine", new THREE.BufferAttribute(new Float32Array(line), 1));
  const u = { uForm: { value: new THREE.Vector2() }, uHeat: { value: new THREE.Vector2() }, uGone: { value: 0 }, uAmt: { value: 0 }, uTime: { value: 0 }, uAsp: { value: 1.78 }, uPx: px, uPush: { value: 1 } };
  const pts = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec2 aTo; attribute vec4 aRnd; attribute float aLine; uniform vec2 uForm, uHeat; uniform float uGone, uAmt, uTime, uAsp, uPx, uPush; varying vec3 vC;
      void main(){ float form = aLine < 0.5 ? uForm.x : uForm.y, heat = aLine < 0.5 ? uHeat.x : uHeat.y;
        float f = clamp(form * 1.55 - aRnd.x * 0.55, 0.0, 1.0), s = 1.0 - f * f * (3.0 - 2.0 * f);
        // out in the dark they ride a slow wheel; on the way in the wheel winds up
        float a = aRnd.y * 6.2832 + uTime * (0.05 + 0.07 * aRnd.z), r = 0.12 + 0.62 * sqrt(aRnd.w); vec2 from = vec2(cos(a) * r, sin(a) * r * 0.40), d = from - aTo; float t = s * (1.0 - s) * 3.4; d = mat2(cos(t), sin(t), -sin(t), cos(t)) * d;
        vec2 p = aTo + d * s * s; p += 0.00055 * f * vec2(sin(uTime * 2.6 + aRnd.x * 60.0), cos(uTime * 2.2 + aRnd.y * 70.0));
        float go = uGone * uGone * (0.35 + aRnd.w); float b = aRnd.z * 6.2832 + uTime * 0.2; p += go * (vec2(cos(b), sin(b)) * 0.16 + aTo * 0.9 + vec2(0.0, 0.05));
        p *= uPush; gl_Position = vec4(p.x * 2.0, p.y * 2.0 * uAsp, 0.0, 1.0);
        gl_PointSize = mix(1.6 + 3.4 * aRnd.z * aRnd.z * aRnd.z, 1.7 + 0.5 * aRnd.w, f) * uPx * (1.0 + 0.5 * uGone);
        vec3 ember = mix(vec3(1.0, 0.24, 0.04), vec3(1.0, 0.55, 0.20), aRnd.x); float tw = 0.75 + 0.25 * sin(uTime * (2.0 + 5.0 * aRnd.x) + aRnd.y * 50.0);
        vC = mix(ember * (0.34 + 0.45 * f), mix(vec3(1.0, 0.62, 0.24), vec3(1.0, 0.82, 0.56), smoothstep(0.6, 2.2, heat)) * (0.30 + 1.0 * heat), f * min(1.0, heat * 1.4 + 0.08)) * tw * uAmt * pow(1.0 - uGone, 1.4) * mix(0.55, 1.0, f); }`,
    fragmentShader: `varying vec3 vC; void main(){ float r = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vC * smoothstep(0.5, 0.12, r), 1.0); }` }));
  pts.frustumCulled = false; pts.renderOrder = 75; pts.visible = false; scene.add(pts);
  return {
    u,
    update(t: number, aspect: number) { pts.visible = u.uAmt.value > 0.001 && u.uGone.value < 0.999; u.uTime.value = t; u.uAsp.value = aspect; },
    dispose() { scene.remove(pts); g.dispose(); (pts.material as THREE.Material).dispose(); },
  };
}
