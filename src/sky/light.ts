/** Written by tools/sky (go run . bake) together with assets/textures/sky.png and sky-soft.png: numbers taken from the same sky. Do not edit by hand. */
export const LIGHT = `
/** Light on a white surface from the sky and from the sea below it, by its normal. */
vec3 skyAmbient(vec3 n) {
    return max(vec3(0.0), vec3(0.14139, 0.20379, 0.30568)
        + vec3(0.05901, 0.07210, 0.14348) * n.y
        + vec3(-0.02366, -0.02898, -0.03441) * n.z
        + vec3(-0.02668, -0.03375, -0.03902) * n.x
        + vec3(-0.00953, -0.01292, -0.01693) * n.x * n.y
        + vec3(-0.01443, -0.01671, -0.01943) * n.y * n.z
        + vec3(0.00743, 0.00907, 0.01106) * (3.0 * n.z * n.z - 1.0)
        + vec3(0.04313, 0.04581, 0.04677) * n.x * n.z
        + vec3(0.04253, 0.04600, 0.04935) * (n.x * n.x - n.y * n.y)
    );
}
/** The colour of the air at the horizon in this direction: what a far piece of sea fades into. */
vec3 skyRim(vec3 dir) {
    float c = dot(dir.xz, SUN.xz) / max(1e-5, length(dir.xz) * length(SUN.xz));
    return vec3(0.45169, 0.50826, 0.52306) + c * (vec3(0.22094, 0.22599, 0.23205) + c * (vec3(0.50545, 0.62564, 0.72570) + c * (vec3(-0.55738, -0.80906, -1.09993) + c * (vec3(-0.85526, -1.40933, -2.01810) + c * (vec3(1.07747, 1.21932, 1.40086) + c * (vec3(1.19697, 1.56606, 1.98761)))))));
}
`;
