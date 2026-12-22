// Looking after the graphics card's memory: smaller pictures for small devices, and nothing kept once its chapter is over.

import * as THREE from "three";

/** Phones and tablets have a fraction of the graphics memory of a laptop. */
export const small = matchMedia("(pointer: coarse)").matches && Math.min(screen.width, screen.height) < 900;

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
