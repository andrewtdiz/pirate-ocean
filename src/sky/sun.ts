import { Color, Vector3 } from "three";

/** Toward the sun: low in the late afternoon, over the ship's port quarter, so that it shines along the hull, through the sails and through the crests of the waves. */
export const SUN = new Vector3(-0.72, 0.36, -0.50).normalize();
/** Its light on a surface that faces it, linear, before the picture's tone mapping (1.0 is nearly white paper on the screen). */
export const SUNLIGHT = new Color(2.45, 2.02, 1.50);
/** GLSL constants of the same. */
const v = (x: number, y: number, z: number): string => `vec3(${x.toFixed(5)}, ${y.toFixed(5)}, ${z.toFixed(5)})`;
export const SUN_GLSL = `
const vec3 SUN = ${v(SUN.x, SUN.y, SUN.z)};
const vec3 SUNLIGHT = ${v(SUNLIGHT.r, SUNLIGHT.g, SUNLIGHT.b)};
`;
