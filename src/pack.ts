// The big models are zipped on top of their own compression, which saves another third. This unzips them as they arrive.

import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";

const BASE = import.meta.env.BASE_URL;

/** Load `models/<name>.pack`. The loading bar hears about it through `manager`. */
export async function loadPack(name: string, manager: THREE.LoadingManager = THREE.DefaultLoadingManager): Promise<GLTF> {
  const url = `${BASE}models/${name}.pack`; manager.itemStart(url);
  try {
    const r = await fetch(url); if (!r.ok) throw new Error(`${name}: ${r.status}`);
    let b = await r.arrayBuffer(); const head = new Uint8Array(b, 0, 2);
    // some servers unzip it on the way, so look before unzipping
    if (head[0] === 0x1f && head[1] === 0x8b) {
      if ("DecompressionStream" in window) b = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
      else { const { gunzipSync } = await import("three/examples/jsm/libs/fflate.module.js"); b = gunzipSync(new Uint8Array(b)).buffer as ArrayBuffer; }
    }
    return await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(b, "");
  } finally { manager.itemEnd(url); }
}
