import { NoColorSpace, RepeatWrapping } from "three";
import { assets } from "clay";

/** Two pictures that tile, painted by tools/sea. ripples: the slopes of thousands of small ripples (r, g) and how steep they are, squared (b). lace: the lace that foam leaves (r), its bubbles (g), slow patches (b). */
export const ripples = assets.texture("assets/textures/ripples.png"), lace = assets.texture("assets/textures/foam.png");
for (const t of [ripples, lace]) { t.colorSpace = NoColorSpace; t.wrapS = RepeatWrapping; t.wrapT = RepeatWrapping; t.anisotropy = 16; }
