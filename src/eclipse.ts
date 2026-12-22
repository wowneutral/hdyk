// The screen before the film: a sun with something in front of it. The ring of light draws itself round as the page
// loads, and when everything is ready it catches and becomes a corona, with the word that starts the film inside it.

import * as THREE from "three";

export function makeEclipse(scene: THREE.Scene, tNoise: THREE.Data3DTexture) {
  const u = { tNoise: { value: tNoise }, uAmt: { value: 0 }, uDone: { value: 0 }, uLit: { value: 0 }, uBead: { value: 0 }, uR: { value: 0.41 }, uAt: { value: new THREE.Vector2(0, 0.10) }, uAsp: { value: 1.78 }, uTime: { value: 0 } };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, transparent: true, toneMapped: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `varying vec2 vN; void main(){ vN = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: `precision highp sampler3D; uniform sampler3D tNoise; uniform float uAmt, uDone, uLit, uBead, uR, uAsp, uTime; uniform vec2 uAt; varying vec2 vN;
      float N(vec3 p){ return texture(tNoise, p).r; }
      void main(){ vec2 p = vN * (uAsp > 1.0 ? vec2(uAsp, 1.0) : vec2(1.0, 1.0 / uAsp)) - uAt; float r = length(p) / uR, x = r - 1.0; vec2 d = p / max(length(p), 1e-4);
        float turn = atan(d.x, d.y) / 6.2831853; turn = turn < 0.0 ? turn + 1.0 : turn;                               // from the top, clockwise
        float drawn = smoothstep(uDone + 0.004, uDone - 0.03, turn) + step(0.999, uDone); drawn = min(1.0, drawn);
        float o = max(0.0, x), px = fwidth(r);
        // the corona: long pale streamers that follow the sun's own magnetism, reaching furthest out along its middle
        vec3 q = vec3(d * 0.62, uTime * 0.0045); float w = N(q * 0.7 + 0.3) - 0.5; float broad = N(q + w * 0.35), fine = N(vec3(d * 2.6 + w * 0.5, o * 0.10 - uTime * 0.006)), hair = texture(tNoise, vec3(d * 6.5 + w, o * 0.06 + uTime * 0.004)).b;
        float along = pow(abs(dot(d, normalize(vec2(0.94, 0.34)))), 3.0), reach = 0.34 + 0.95 * broad * broad + 0.75 * along;
        float s = (0.35 + 0.9 * fine) * (0.72 + 0.55 * hair);
        float light = (exp(-o * 30.0) * 2.3 + exp(-o * 9.0 / reach) * 0.85 * s + exp(-o * 3.0 / reach) * 0.30 * s * (0.4 + broad)) * step(0.0, x);
        float edge = smoothstep(-2.0 * px, 0.5 * px, x);
        vec3 c = mix(vec3(1.0, 0.62, 0.27), vec3(1.0, 0.90, 0.74), exp(-o * 8.0)) * light * edge * uLit * 1.12;
        // the skin of the sun shows round the edge as a hair of fire, with a few flames standing on it
        float flame = pow(N(vec3(d * 4.2, 0.6 + uTime * 0.003)), 6.0) * 0.055; c += vec3(1.0, 0.24, 0.12) * smoothstep(0.006 + flame, 0.0, abs(x - flame * 0.4)) * edge * 1.3 * uLit;
        // while it loads: only a thin line, drawn as far as things have come
        c += vec3(1.0, 0.90, 0.74) * (exp(-abs(x) * 150.0) * 1.1 + exp(-abs(x) * 24.0) * 0.12) * drawn * (1.0 - uLit * 0.6); { float h = distance(p / uR, vec2(sin(uDone * 6.2831853), cos(uDone * 6.2831853))); c += vec3(1.0, 0.92, 0.8) * exp(-h * 38.0) * 3.0 * (1.0 - uLit) * step(0.002, uDone); }
        // one bead of sunlight at the rim
        vec2 b = p / uR - vec2(0.7071, 0.7071) * 1.0; float bd = length(b), sp = exp(-abs(b.x * 0.7071 + b.y * 0.7071) * 34.0) * exp(-bd * 1.7) + exp(-abs(b.x * 0.7071 - b.y * 0.7071) * 34.0) * exp(-bd * 1.2);
        c += vec3(1.0, 0.90, 0.72) * uBead * (exp(-bd * 15.0) * 6.0 + exp(-bd * 3.6) * 0.42 * mix(0.35, 1.0, edge) + sp * 0.55 * smoothstep(-0.16, 0.02, x));
        float a = (1.0 - edge) * 1.0; gl_FragColor = vec4(c * uAmt, a * uAmt); }` }));
  mesh.frustumCulled = false; mesh.renderOrder = 80; scene.add(mesh);
  return { u, mesh, update(t: number, aspect: number) { mesh.visible = u.uAmt.value > 0.001; u.uTime.value = t; u.uAsp.value = aspect; }, dispose() { scene.remove(mesh); mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose(); } };
}
