// Looking after the graphics card's memory: smaller pictures for small devices, and nothing kept once its chapter is over.

import * as THREE from "three";

/** Phones and tablets have a fraction of the graphics memory of a laptop. */
export const small = matchMedia("(pointer: coarse)").matches && Math.min(screen.width, screen.height) < 1100;

/**
 * A place that isn't on screen doesn't need anything to draw on. Each lens effect keeps a picture or two the size of the
 * screen to work in, so three places waiting their turn would hold hundreds of megabytes of nothing.
 */
export function doze(renderer: THREE.WebGLRenderer, composer: { setSize(w: number, h: number): void }) { renderer.setSize(2, 2, false); composer.setSize(2, 2); }

/** Points that have been sent to the graphics card and will never change don't need to be kept here as well. */
export function handOver(root: THREE.Object3D) {
  const done = new Set<THREE.BufferGeometry>();
  root.traverse((o) => {
    if (!(o as THREE.Mesh).isMesh && !(o as THREE.Points).isPoints) return;                  // sprites all share one square between them, wherever they are
    const g = (o as THREE.Mesh).geometry; if (done.has(g)) return; done.add(g);
    if (!g.boundingSphere) g.computeBoundingSphere(); if (!g.boundingBox) g.computeBoundingBox();
    for (const a of [...Object.values(g.attributes), ...(g.index ? [g.index] : [])]) if (a instanceof THREE.BufferAttribute && a.usage === THREE.StaticDrawUsage && a.onUploadCallback === THREE.BufferAttribute.prototype.onUploadCallback) a.onUpload(function (this: THREE.BufferAttribute) { (this as unknown as { array: unknown }).array = null; });
  });
}

/** Shrink a picture to half its size before it is sent to the graphics card, which leaves a quarter of the memory. */
export function halve(t: THREE.Texture) {
  const i = t.image as HTMLImageElement; if (!i?.width || i.width < 600) return;
  const c = document.createElement("canvas"); c.width = Math.round(i.width / 2); c.height = Math.round(i.height / 2);
  const x = c.getContext("2d"); if (!x) return; x.imageSmoothingQuality = "high"; x.drawImage(i, 0, 0, c.width, c.height); t.image = c; t.needsUpdate = true;
}

/** Give back everything a scene had on the graphics card. Only for places the story never returns to. */
export function free(root: THREE.Object3D) {
  const gone = new Set<{ dispose(): void }>(), tex = (v: unknown) => { if (v instanceof THREE.Texture) gone.add(v); else if (Array.isArray(v)) v.forEach(tex); };
  root.traverse((o) => {
    const m = o as THREE.Mesh; if (m.geometry) gone.add(m.geometry);
    (Array.isArray(m.material) ? m.material : m.material ? [m.material] : []).forEach((q) => { Object.values(q).forEach(tex); Object.values((q as THREE.ShaderMaterial).uniforms ?? {}).forEach((u) => tex(u?.value)); gone.add(q); });
  });
  const s = root as THREE.Scene; tex(s.environment); tex(s.background); gone.forEach((g) => g.dispose());
}
