// Every picture comes through here. A computer gets ordinary JPEGs and WebPs. A phone has to unpack one of those
// completely before it can show it, and by the end of the days that came to two gigabytes, far more than a phone lets a
// web page have: it closed the page. So phones get a set of their own, in the packed form their graphics chips read
// directly (tools/phone_pictures.py makes it), which takes a sixth of the room or less. And on every machine, once a
// picture is on the graphics card, the copy in ordinary memory is let go.

import * as THREE from "three";
import { unzip } from "./pack";
import { halve, small } from "./tidy";

const BASE = import.meta.env.BASE_URL;
const FORMAT: Record<number, THREE.CompressedPixelFormat> = { 4: THREE.RGBA_ASTC_4x4_Format, 5: THREE.RGBA_ASTC_5x5_Format, 6: THREE.RGBA_ASTC_6x6_Format, 8: THREE.RGBA_ASTC_8x8_Format };

/** Is this a phone whose graphics chip reads packed pictures? Every iPhone since 2014 does, and nearly every Android. */
export const packed = small && (() => {
  const g = document.createElement("canvas").getContext("webgl2"), ok = !!g?.getExtension("WEBGL_compressed_texture_astc");
  g?.getExtension("WEBGL_lose_context")?.loseContext(); return ok;
})();

/** Once this picture has gone to the graphics card, keep no other copy of it. */
export function letGo<T extends THREE.Texture>(t: T): T {
  t.onUpdate = () => {
    const d = t.source.data as { width?: number; height?: number; close?: () => void } | null;
    if (d instanceof HTMLCanvasElement) d.width = d.height = 0; else d?.close?.();
    t.mipmaps = []; t.source.data = null; t.onUpdate = null;
  };
  return t;
}

type Row = [file: string, w: number, h: number, block: number, srgb: number, levels: number, at: number];
export type Album = {
  /** A picture, at once. It is empty until it has arrived. */
  load(file: string, done?: () => void): THREE.Texture;
  /** A picture, once it has arrived. */
  loadAsync(file: string): Promise<THREE.Texture>;
  /** Everything that is wanted has been asked for: let go of the album once it has all arrived. */
  close(): void;
};

/** The pictures of one part of the story. `file` is where it is under tex/. */
export function album(name: string, manager: THREE.LoadingManager = THREE.DefaultLoadingManager): Album {
  if (!packed) {
    const tl = new THREE.TextureLoader(manager), half = (t: THREE.Texture) => { if (small && /^room\//.test(t.name)) halve(t); return t; };
    return {
      load(file, done) { const t = letGo(tl.load(`${BASE}tex/${file}`, (x) => { half(x); done?.(); })); t.name = file; return t; },
      loadAsync: (file) => tl.loadAsync(`${BASE}tex/${file}`).then((t) => { t.name = file; return letGo(half(t)); }),
      close() {},
    };
  }
  let pack: Promise<{ b: ArrayBuffer; from: number; rows: Map<string, Row> }> | null = unzip(`tex/phone/${name}.pack`, manager).then((b) => { const n = new DataView(b).getUint32(0, true); return { b, from: 4 + n, rows: new Map((JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))) as Row[]).map((r) => [r[0], r])) }; });
  const loadAsync = async (file: string, t = new THREE.CompressedTexture([], 1, 1, FORMAT[6])) => {
    const { b, from, rows } = await pack!, r = rows.get(file); if (!r) throw new Error(`${file} is not in ${name}.pack`);
    let [, w, h, block, , levels, at] = r; t.name = file; t.format = FORMAT[block]; t.image = { width: w, height: h };
    t.mipmaps = Array.from({ length: levels }, () => { const n = Math.ceil(w / block) * Math.ceil(h / block) * 16, m = { data: new Uint8Array(b, from + at, n), width: w, height: h }; at += n; w = Math.max(1, w >> 1); h = Math.max(1, h >> 1); return m; });
    if (levels === 1) t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return letGo(t);
  };
  const asked: Promise<unknown>[] = [], ask = <T>(p: Promise<T>) => { asked.push(p); return p; };
  return { close() { void Promise.allSettled(asked).then(() => { pack = null; asked.length = 0; }); }, loadAsync: (file) => ask(loadAsync(file)), load(file, done) { const t = new THREE.CompressedTexture([], 1, 1, FORMAT[6]); void ask(loadAsync(file, t)).then(done, (e) => console.warn("picture", e)); return t; } };
}
