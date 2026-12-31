import { DepthTexture, FloatType, NearestFilter, OrthographicCamera, Vector3, Vector4, WebGLRenderTarget } from "three";
import { renderer, scene } from "clay";
import { voyage, where } from "../sea/voyage";
import { SUN } from "../sky/sun";

/**
 * Her shadow, as the sun throws it. The sun is no point, and the air round it glows as well: a rope close before a sail throws a thin soft line, a sail ten metres off a wide soft edge.
 * So the ship is drawn once as the sun sees her (how near to it is every spot?), and who asks for his shade looks round himself in that picture: how far off is what stands before me,
 * and how much of the sun does it hide? The farther off, the wider he has to look, and the softer the edge.
 *
 * GLSL (`SHADE`, uniforms `shadeU`; no vertex code needed):
 *   float shade(vec3 world, vec3 n)   1 in the sun, 0 in full shade. n: the normal of the surface there (any length but 0), so that it does not shade itself. For the water: vec3(0.0, 1.0, 0.0).
 *   float shadeQuick(vec3 world)      the same for spray and mist: eight looks, evenly soft.
 */
/** How wide the glow round the sun is, seen from the ship: metres to a metre (half of it). The bare sun would be 0.0046. */
const SOFT = 0.040;
/** The sun's own picture: how wide and high it is in metres, how deep, and where its middle lies seen from the middle of the ship. */
const WIDE = 36, HIGH = 47, DEEP = 60;
const RIGHT = new Vector3(SUN.z, 0, -SUN.x).normalize(), ABOVE = new Vector3().crossVectors(SUN, RIGHT);
const MIDDLE = new Vector3(-1.0, 10.8, 1.5);

const MANY_X = 3072, MANY_Y = 4096;
const depth = new DepthTexture(MANY_X, MANY_Y, FloatType);
depth.minFilter = NearestFilter; depth.magFilter = NearestFilter;
const picture = new WebGLRenderTarget(MANY_X, MANY_Y, { depthTexture: depth, minFilter: NearestFilter, magFilter: NearestFilter });
/** What throws the shadow is on this layer, which only the sun's lens sees. */
export const SHADE_LAYER = 2;
const eye = new OrthographicCamera(-WIDE / 2, WIDE / 2, HIGH / 2, -HIGH / 2, 1, 1 + DEEP);
eye.layers.set(SHADE_LAYER); eye.name = "The sun's lens"; scene.add(eye);

export const shadeU = {
    tShade: { value: depth },
    /** The middle of the sun's picture: metres to its right, up, and toward the sun; then how much wider it is than WIDE (1, and more when she turns her side to the sun). */
    uShade: { value: new Vector4(0, 0, 0, 0) },
};
/** Once for each picture, when the ship stands: `at` is her place. */
export function drawShade(at: Vector3): void {
    const m = shadeU.uShade.value;
    // When she turns, the sun sees more of her length, and her middle stands elsewhere in its picture.
    const lies = where(voyage.time), wide = 1 + 0.5 * Math.abs(lies.sin), aside = 3 * ((lies.cos - 1) * RIGHT.x + lies.sin * RIGHT.z);
    m.set(MIDDLE.x + aside + at.dot(RIGHT), MIDDLE.y + at.dot(ABOVE), MIDDLE.z + at.dot(SUN), wide);
    eye.left = -WIDE / 2 * wide; eye.right = WIDE / 2 * wide;
    eye.position.set(0, 0, 0).addScaledVector(RIGHT, m.x).addScaledVector(ABOVE, m.y).addScaledVector(SUN, m.z);
    const target = eye.position.clone();
    eye.position.addScaledVector(SUN, 1 + DEEP / 2); eye.lookAt(target); eye.updateProjectionMatrix(); eye.updateMatrixWorld(true);
    renderer.setRenderTarget(picture); renderer.render(scene, eye); renderer.setRenderTarget(null);
}

const v = (p: Vector3): string => `vec3(${p.x.toFixed(6)}, ${p.y.toFixed(6)}, ${p.z.toFixed(6)})`;
export const SHADE = `
uniform sampler2D tShade;
uniform vec4 uShade;
const vec3 SHADE_X = ${v(RIGHT)};
const vec3 SHADE_Y = ${v(ABOVE)};
const vec3 SHADE_S = ${v(SUN)};
const mat2 SHADE_TURN = mat2(-0.737369, 0.675490, -0.675490, -0.737369); // by the golden angle
const vec2 SHADE_SIZE = vec2(${MANY_X}.0, ${MANY_Y}.0);
vec2 shadeGrain() { return vec2(${(WIDE / MANY_X).toFixed(8)} * uShade.w, ${(HIGH / MANY_Y).toFixed(8)}); }
/** What stands above the surface at spot i of the sun's picture, toward the sun, in metres; far below where there is nothing. The surface itself is taken at the middle of that very spot, or it would shade itself in steps. */
float shadeOver(vec2 i, vec2 at, vec2 tilt, float here) {
    float d = texelFetch(tShade, ivec2(clamp(i, vec2(0.0), SHADE_SIZE - 1.0)), 0).r;
    return d < 0.00001 ? -999.0 : (d - 0.5) * ${DEEP.toFixed(1)} - here - dot(tilt, (i + 0.5 - SHADE_SIZE * 0.5) * shadeGrain() - at);
}
float shade(vec3 world, vec3 n) {
    vec2 at = vec2(dot(world, SHADE_X), dot(world, SHADE_Y)) - uShade.xy; float here = dot(world, SHADE_S) - uShade.z;
    if (abs(at.x) > ${(WIDE / 2 + 1).toFixed(1)} * uShade.w || abs(at.y) > ${(HIGH / 2 + 1).toFixed(1)} || here > ${(DEEP / 2).toFixed(1)}) return 1.0;
    // How the surface itself rises toward the sun, to either side.
    float nl = dot(n, SHADE_S); vec2 tilt = -vec2(dot(n, SHADE_X), dot(n, SHADE_Y)) / (nl < 0.0 ? min(nl, -0.12 * length(n)) : max(nl, 0.12 * length(n)));
    // Who hides how much? Looks on a spiral that opens out: what is near counts only in the middle, what is far farther out as well.
    vec2 way = vec2(1.0, 0.0), grain = shadeGrain(), mid = at / grain + SHADE_SIZE * 0.5; float r = 0.006, hid = 0.0, off = 0.0, skin = 0.03 + 0.012 * length(tilt);
    for (int i = 0; i < 44; i++) {
        float d = shadeOver(floor(mid + way * r / grain), at, tilt, here), q = r / max(${SOFT.toFixed(4)} * d, 0.022); q *= q;
        if (d > skin + 0.05 * r && q < 1.0) { float w = q * (1.0 - q) * (1.0 - q); hid += w; off += w * d; }
        way = SHADE_TURN * way; r *= 1.12;
    }
    if (hid < 0.0004) return 1.0;
    // As wide as that: how much of the sun is left? What is too near to reach so far out does not count there.
    float wide = max(${SOFT.toFixed(4)} * off / hid, 0.022), all = 0.0, dark = 0.0;
    for (int i = 0; i < 72; i++) {
        float q = (float(i) + 0.5) / 72.0, w = (1.0 - q) * (1.0 - q), far = sqrt(q) * wide, least = skin + ${(0.2 / SOFT).toFixed(2)} * max(far - 0.02, 0.0);
        vec2 p = mid + way * far / grain - 0.5, c = floor(p), f = p - c; all += w;
        dark += w * mix(mix(step(least, shadeOver(c, at, tilt, here)), step(least, shadeOver(c + vec2(1.0, 0.0), at, tilt, here)), f.x), mix(step(least, shadeOver(c + vec2(0.0, 1.0), at, tilt, here)), step(least, shadeOver(c + vec2(1.0, 1.0), at, tilt, here)), f.x), f.y);
        way = SHADE_TURN * way;
    }
    return 1.0 - dark / all;
}
/** How far toward the sun (metres from the middle) the first thing lies that it meets at a place of its picture. */
float shadeTop(vec2 at) {
    float d = textureLod(tShade, clamp(at * vec2(${(1 / WIDE).toFixed(7)} / max(uShade.w, 1.0), ${(1 / HIGH).toFixed(7)}) + 0.5, 0.0, 1.0), 0.0).r;
    return d < 0.00001 ? -999.0 : (d - 0.5) * ${DEEP.toFixed(1)};
}
float shadeQuick(vec3 world) {
    vec2 at = vec2(dot(world, SHADE_X), dot(world, SHADE_Y)) - uShade.xy; float here = dot(world, SHADE_S) - uShade.z;
    if (abs(at.x) > ${(WIDE / 2 + 1).toFixed(1)} * uShade.w || abs(at.y) > ${(HIGH / 2 + 1).toFixed(1)}) return 1.0;
    vec2 way = vec2(1.0, 0.0); float dark = 0.0;
    for (int i = 0; i < 8; i++) { dark += step(0.2, shadeTop(at + way * sqrt((float(i) + 0.5) / 8.0) * 0.45) - here); way = SHADE_TURN * way; }
    return 1.0 - dark / 8.0;
}
`;
