// The big models, and the pictures for phones, are zipped on top of their own compression. This unzips them as they
// arrive.

import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";

const BASE = import.meta.env.BASE_URL;

/** Fetch a file and unzip it. The loading bar hears about it through `manager`. */
export async function unzip(file: string, manager: THREE.LoadingManager = THREE.DefaultLoadingManager): Promise<ArrayBuffer> {
  const url = BASE + file; manager.itemStart(url);
  try {
    const r = await fetch(url); if (!r.ok) throw new Error(`${file}: ${r.status}`);
    const b = await r.arrayBuffer(), head = new Uint8Array(b, 0, 2);
    // some servers unzip it on the way, so look before unzipping
    if (head[0] !== 0x1f || head[1] !== 0x8b) return b;
    if ("DecompressionStream" in window) return await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
    const { gunzipSync } = await import("three/examples/jsm/libs/fflate.module.js"); return gunzipSync(new Uint8Array(b)).buffer as ArrayBuffer;
  } finally { manager.itemEnd(url); }
}

/** Load `models/<name>.pack`. */
export async function loadPack(name: string, manager?: THREE.LoadingManager): Promise<GLTF> {
  return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(await unzip(`models/${name}.pack`, manager), "");
}
