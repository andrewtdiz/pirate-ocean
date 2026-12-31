import { Vector4 } from "three";

/**
 * The foam that splashes leave on the water beside her. `splashed(p)` gives 0 to 1; src/sea/wake.ts draws it into the picture of her wake.
 * The list is filled by updateSpray (spray.ts) before each picture; the sea carries the patches away behind her.
 */
export const PATCHES = 48;
const list: Vector4[] = []; for (let i = 0; i < PATCHES; i++) { list.push(new Vector4(0, 0, 1, 0)); }
/** Each: where it lies beside the ship (x, z), how wide it is, how much foam is left of it. Those that are left come first. */
export const splashU = { uSplash: { value: list } };
export const SPLASH = `
uniform vec4 uSplash[${PATCHES}];
float splashed(vec2 p) {
    float calm = 1.0;
    for (int i = 0; i < ${PATCHES}; i++) {
        vec4 s = uSplash[i]; if (s.w <= 0.0) break;
        vec2 d = (p - s.xy) / s.z; calm *= 1.0 - s.w * exp(-dot(d, d) * 2.0);
    }
    return 1.0 - calm;
}
`;
