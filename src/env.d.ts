/// <reference types="vite/client" />

declare module "troika-three-text" {
  import { Mesh } from "three";
  export class Text extends Mesh {
    text: string; font: string; fontSize: number; color: number | string; anchorX: string | number; anchorY: string | number;
    maxWidth: number; fillOpacity: number; depthOffset: number; lineHeight: number; outlineWidth: number | string; outlineOpacity: number; letterSpacing: number; textAlign: string;
    sync(cb?: () => void): void; dispose(): void;
  }
}
