// Gas, dust and bent light are soft, so they don't need every pixel. A veil is drawn at a fraction of the screen's
// sharpness into a picture of its own, and that picture is laid into the scene. It is what keeps the heavy shots fast.

import * as THREE from "three";

export type Uniforms = Record<string, { value: unknown }>;

const FULL = /* glsl */ `varying vec2 vNdc; void main(){ vNdc = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

export function makeVeil(o: { fragment: string; uniforms: Uniforms; scale: number; order: number; /** covers everything behind it; its fourth number says where there is gas, and only the gas is smoothed */ smooth?: boolean }) {
  const target = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), tri = new THREE.BufferGeometry();
  tri.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const uniforms: Uniforms = { ...o.uniforms, uCam: { value: new THREE.Vector3() }, uAxes: { value: new THREE.Matrix3() }, uTan: { value: new THREE.Vector2(1, 1) }, uShift: { value: new THREE.Vector2() }, uRes: { value: new THREE.Vector2(2, 2) }, uTime: { value: 0 } };
  const mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: uniforms as THREE.ShaderMaterialParameters["uniforms"], vertexShader: FULL.replace("varying", "out"), fragmentShader: `precision highp sampler3D;\nin vec2 vNdc; out vec4 frag; uniform vec3 uCam; uniform mat3 uAxes; uniform vec2 uTan, uShift, uRes; uniform float uTime;\n${o.fragment}`, depthTest: false, depthWrite: false });
  const draw = new THREE.Mesh(tri, mat); draw.frustumCulled = false; scene.add(draw);
  // laid over the scene: what it gives off is added, and what it hides is hidden
  const mesh = new THREE.Mesh(tri, new THREE.ShaderMaterial({
    uniforms: { tVeil: { value: target.texture }, uAmt: (o.uniforms.uAmt ?? { value: 1 }) as { value: number } }, vertexShader: FULL,
    // the steps start at a slightly different depth in every pixel, in a pattern that any three by three square of
    // pixels averages out. So one small blur, on the gas alone, takes the graininess away and leaves the stars sharp
    fragmentShader: o.smooth ? `uniform sampler2D tVeil; uniform float uAmt; varying vec2 vNdc; void main(){ vec2 uv = vNdc * 0.5 + 0.5, px = 1.0 / vec2(textureSize(tVeil, 0)); vec4 c = texture2D(tVeil, uv), s = vec4(0.0);
        for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) s += min(texture2D(tVeil, uv + vec2(float(i), float(j)) * px), 24.0); s /= 9.0;
        gl_FragColor = vec4(mix(c.rgb, s.rgb, smoothstep(0.003, 0.06, max(c.a, s.a))), uAmt); }`
      : `uniform sampler2D tVeil; varying vec2 vNdc; void main(){ vec2 uv = vNdc * 0.5 + 0.5, px = 1.0 / vec2(textureSize(tVeil, 0)); vec4 s = vec4(0.0); for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) s += texture2D(tVeil, uv + vec2(float(i), float(j)) * px); gl_FragColor = s / 9.0; }`,
    transparent: true, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  }));
  mesh.frustumCulled = false; mesh.renderOrder = o.order; mesh.visible = false;
  const inv = new THREE.Matrix4(), size = new THREE.Vector2(); let scale = o.scale;
  return {
    mesh, uniforms, target,
    set scale(v: number) { scale = v; },
    /** Draw it, seen from this camera. `home` turns a place in the scene into the veil's own coordinates. */
    render(renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, home: THREE.Matrix4, t: number) {
      renderer.getDrawingBufferSize(size); const w = Math.max(2, Math.round(size.x * scale)), h = Math.max(2, Math.round(size.y * scale));
      if (target.width !== w || target.height !== h) target.setSize(w, h);
      (uniforms.uRes.value as THREE.Vector2).set(w, h); uniforms.uTime.value = t;
      camera.updateMatrixWorld(); inv.multiplyMatrices(home, camera.matrixWorld);
      (uniforms.uCam.value as THREE.Vector3).setFromMatrixPosition(inv); const a = uniforms.uAxes.value as THREE.Matrix3; a.setFromMatrix4(inv);
      // the way the scene's camera is stretched and shifted is all in its projection matrix
      const p = camera.projectionMatrix.elements; (uniforms.uTan.value as THREE.Vector2).set(1 / p[0], 1 / p[5]); (uniforms.uShift.value as THREE.Vector2).set(p[8], p[9]);
      const old = renderer.getRenderTarget(), auto = renderer.autoClear; renderer.autoClear = true; renderer.setRenderTarget(target); renderer.render(scene, cam); renderer.setRenderTarget(old); renderer.autoClear = auto;
    },
    dispose() { target.dispose(); mat.dispose(); (mesh.material as THREE.Material).dispose(); tri.dispose(); },
  };
}
/** The direction each pixel looks in, in the veil's own coordinates. */
export const LOOK_DIR = /* glsl */ `vec3 lookDir(){ return normalize(uAxes * vec3((vNdc + uShift) * uTan, -1.0)); }
float grain(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }`;

let noise: Promise<THREE.Data3DTexture> | null = null;
/** A block of noise that repeats in every direction, four kinds in one: soft, billowing, stringy and fine. */
export function noiseBlock() {
  return (noise ??= fetch(`${import.meta.env.BASE_URL}tex/noise64.bin`).then((r) => r.arrayBuffer()).then((b) => {
    const t = new THREE.Data3DTexture(new Uint8Array(b), 64, 64, 64); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
    t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
  }));
}
