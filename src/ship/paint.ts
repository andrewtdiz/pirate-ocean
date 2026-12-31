import { SKY } from "../sky/sky";
import { SHADE } from "./shade";
import { RISE } from "./lines";

/**
 * How the ship is painted: one text for all her meshes, with a part of its own for each stuff.
 * The model brings: position and normal in the ship's space; uv, metres along and across the grain (hull: x and height over the water amidships; sails: place on the cloth, 0..1);
 * colour, rgb the paint (sails: width / 20, height / 20, number / 32), alpha how open to the sky the spot lies.
 * Lighting is worked out in the world, linear: the sun with its soft shade (shade.ts), the sky from all round, the sea's light from below.
 */
export type Stuff = "hull" | "deck" | "timber" | "gold" | "iron" | "spars" | "ropes" | "sails" | "flag" | "glass";

/** What both shaders share. One name to a line: the engine does not find the later ones of a list. */
const SHARED = `
uniform float uTime;
uniform float uFlip;
uniform float uFlipAt;
uniform float uHeight;
varying vec3 vAt;
varying vec3 vN;
varying vec3 vRest;
varying vec3 vWorld;
varying vec2 vUv;
varying vec4 vTint;
varying float vFaint;
`;

/* ---------- how the vertices move ---------- */
const MOVES: Record<string, string> = {
    // The sails breathe: the cloth goes out and in where nothing holds it. Ropes sewn on it carry the uv of their place, so they go with it.
    sails: `
    float id = floor(fract(color.b * 2.0) * 16.0 + 0.5);
    float hold = sin(3.14159 * clamp(uv.x, 0.0, 1.0)) * sin(3.14159 * pow(clamp(uv.y, 0.0, 1.0), 0.8));
    float gust = 0.55 * sin(uTime * 0.83 + id * 1.7) + 0.30 * sin(uTime * 1.9 + uv.x * 4.0 - uv.y * 3.0 + id) + 0.15 * sin(uTime * 3.7 - uv.x * 9.0 + uv.y * 7.0);
    vec3 way = id < 7.5 ? vec3(0.921, 0.0, 0.389) : vec3(0.2, 0.0, 0.98);
    p += way * hold * gust * 0.0075 * color.r * 20.0;`,
    // The flags run waves from the staff to the free end; the normal follows from the slope of the wave.
    flag: `
    vec3 wind = vec3(0.9207, 0.0, 0.3903), aside = vec3(-0.3903, 0.0, 0.9207);
    float s = uv.x * color.r * 20.0, big = color.b < 0.25 ? 1.0 : 0.62, k = color.b < 0.25 ? 2.15 : 2.7, a = big * 0.36 * smoothstep(0.0, 1.6, s), q = s * k - uTime * 5.2, q2 = s * k * 1.9 - uTime * 7.4 + uv.y * 1.6;
    p += aside * a * (sin(q) + 0.35 * sin(q2)) - vec3(0.0, 0.028 * s * s * big, 0.0);
    n = normalize(aside - wind * a * k * (cos(q) + 0.665 * cos(q2)) - vec3(0.0, 0.16 * cos(q2) * a, 0.0));`,
    // Ropes are never thinner than a good half of a picture's line, or they would crumble in the distance; the painter makes them fainter instead.
    ropes: `
    vec4 far = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    float r = color.g * 0.1, least = isOrthographic ? 0.0 : 0.50 * 2.0 * far.w / (projectionMatrix[1][1] * uHeight);
    vFaint = clamp(r / max(least, 0.0001), 0.12, 1.0);
    p += n * max(0.0, least - r);`,
};
export function moves(stuff: Stuff): string {
    return `
${SHARED}
void main() {
    vec3 p = position, n = normal;
    vFaint = 1.0;
    ${MOVES[stuff] ?? ""}
    vAt = position; vRest = n; vUv = uv; vTint = color;
    vec4 w = modelMatrix * vec4(p, 1.0);
    vec3 wn = normalize(mat3(modelMatrix) * n);
    gl_Position = projectionMatrix * viewMatrix * w;
    // Drawn once more upside down for the mirror of the sea, she is lit where she really is.
    if (uFlip > 0.5) { w.y = 2.0 * uFlipAt - w.y; wn.y = -wn.y; }
    vWorld = w.xyz; vN = wn;
}`;
}
/** The same, seen from the sun: only where everything is. */
export function casts(stuff: Stuff): string {
    return `
uniform float uTime;
uniform float uHeight;
void main() {
    vec3 p = position, n = normal; float vFaint;
    ${MOVES[stuff] ?? ""}
    gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(p, 1.0);
}`;
}

/* ---------- light ---------- */
const TOOLS = `
${SHARED}
#include <common>
${SKY}
${SHADE}
// How much higher she rides than she was drawn: her waterline is at vAt.y = -RISE.
const float RISE = ${RISE.toFixed(2)};
// At the edge of a triangle a value is read a little outside of it, and two normals can cancel out: never divide by nothing.
vec3 unit(vec3 v) { return v / max(length(v), 1e-5); }
float hash1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float hash2(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise2(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash2(i), hash2(i + vec2(1.0, 0.0)), f.x), mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), f.x), f.y);
}
float cloud(vec2 p) { return 0.5 * noise2(p) + 0.27 * noise2(p * 2.03 + 7.1) + 0.15 * noise2(p * 4.1 + 3.3) + 0.08 * noise2(p * 8.3 + 1.7); }
// Noise that fades to its mean where it gets finer than the picture.
float fine(vec2 p) { vec2 w = fwidth(p); return mix(noise2(p), 0.5, smoothstep(0.35, 1.1, max(w.x, w.y))); }
// Lines at whole numbers of x, w wide, softened to the picture's grain and paler when they come too close.
float lines(float x, float w) {
    float a = fwidth(x), d = 0.5 - abs(fract(x) - 0.5), line = 1.0 - smoothstep(w, w + max(a, 0.0001) * 1.2, d);
    return line * mix(1.0, clamp(w * 2.0, 0.0, 1.0), smoothstep(0.12, 0.5, a));
}
// Relief from a height in metres.
vec3 bump(vec3 n, float h) {
    vec3 ax = dFdx(vWorld), ay = dFdy(vWorld), r1 = cross(ay, n), r2 = cross(n, ax); float det = dot(ax, r1);
    return unit(max(abs(det), 1e-9) * n - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2));
}
vec3 eyeOf() { vec3 e = cameraPosition; if (uFlip > 0.5) { e.y = 2.0 * uFlipAt - e.y; } return e; }

/** Light on a spot: paint, normal, how open, sunlit or not, how much it shines (0 dull, 1 wet), and the colour of the shine head-on. */
vec3 lit(vec3 paint, vec3 n, float open, float sunny, float shine, vec3 sheen) {
    vec3 v = unit(eyeOf() - vWorld), r = reflect(-v, n), h = unit(v + SUN);
    float nl = max(dot(n, SUN), 0.0), nv = clamp(dot(n, v), 0.02, 1.0), nh = clamp(dot(n, h), 0.0, 1.0);
    // The sun thrown back by the sea, trembling: it reaches what looks aft, to port and down.
    vec3 low = vec3(SUN.x, -SUN.y, SUN.z);
    vec2 k = vAt.xz * 0.9 + vec2(vAt.y * 0.7, -vAt.y * 0.5);
    float web = sin(k.x * 2.1 + uTime * 1.3 + 1.7 * sin(k.y * 1.7 + uTime * 0.9)) + sin(k.y * 2.6 - uTime * 1.1 + 1.6 * sin(k.x * 1.4 - uTime * 0.7));
    float glints = pow(max(0.0, 1.0 - abs(web) * 0.55), 3.0);
    vec3 back = SUNLIGHT * vec3(0.10, 0.115, 0.10) * max(dot(n, low), 0.0) * (0.55 + 0.75 * glints) * exp(-max(vAt.y, 0.0) * 0.09);
    // Where the sun does not reach, the bright clouds opposite and the sea light her: green from the waves below, warm from the glitter astern.
    float dim = 1.0 - clamp(nl * sunny * 1.8, 0.0, 1.0), more = mix(1.0, LIFT, dim), near = exp(-max(vAt.y, 0.0) * 0.10);
    vec3 sea = vec3(0.060, 0.105, 0.105) * (0.62 - 0.62 * n.y) * (0.45 + 0.55 * near) * (0.80 + 0.70 * glints * near);
    sea += vec3(0.150, 0.098, 0.052) * dim * clamp(dot(n, vec3(-0.577, -0.408, 0.707)) * 0.8 + 0.2, 0.0, 1.0) * (0.5 + 0.5 * near);
    // Deep corners take on the colour of what stands round them.
    vec3 air = pow(vec3(max(open, 0.0)), 1.0 - 0.45 * clamp(paint * 1.6, 0.0, 1.0));
    vec3 c = paint * (SUNLIGHT * nl * sunny + (skyAmbient(n) + sea) * more * air + back * open);
    float rough = mix(0.62, 0.13, shine), a2 = pow(rough, 4.0), d = nh * nh * (a2 - 1.0) + 1.0;
    vec3 f = sheen + (max(vec3(0.75 * shine + 0.05), sheen) - sheen) * pow(1.0 - nv, 5.0);
    float shut = clamp(open * open * 1.15, 0.0, 1.0);
    c += f * mix(skySoft(r), sky(r), shine * shine * 0.6) * shut * mix(0.35, 1.0, shine) * mix(1.0, more, 0.55);
    c += (sheen + 0.25 * pow(1.0 - clamp(dot(v, h), 0.0, 1.0), 5.0)) * SUNLIGHT * nl * sunny * min(a2 / (12.6 * d * d * rough), 6.0) ;
    return c;
}
/** What lies under water is not lit by the sun itself: light falls on it from the whole bright surface over it, most from where the sun stands, and some comes back up. (How the water dims it, and the web of light on it, is the water's part: src/sea/water.ts.) */
vec3 sunken(vec3 c, vec3 paint, vec3 n, float open) {
    float k = smoothstep(-0.4, -2.0, vWorld.y); if (k <= 0.0) return c;
    vec3 light = vec3(0.86, 0.95, 0.90) * (0.50 + 0.20 * n.y) + vec3(0.80, 0.86, 0.72) * 0.75 * max(dot(n, vec3(-0.571, 0.719, -0.397)), 0.0);
    return mix(c, paint * light * mix(0.65, 1.0, clamp(open * 1.4, 0.0, 1.0)), k);
}
/** Her bottom is painted with tallow and lime against the worm: greyish cream once, worn to the wood in places, green with slime, darker toward the keel. q: along her and up; edge: metres over the line where it begins; wood: what lies under it. */
vec3 tallow(vec2 q, float edge, float one, float g, float seam, vec3 wood) {
    float big = cloud(q * vec2(0.23, 0.55) + 17.0), mid = cloud(q * vec2(0.9, 2.1) + 5.0), flow = fine(vec2(q.x * 0.8 + 3.0, q.y * 9.0)) * 0.6 + fine(vec2(q.x * 2.3, q.y * 27.0)) * 0.4;
    vec3 lime = mix(vec3(0.330, 0.305, 0.232), vec3(0.560, 0.530, 0.430), one * 0.40 + g * 0.25 + flow * 0.35) * (0.72 + 0.50 * mid);
    lime = mix(lime, lime * vec3(0.62, 0.72, 0.45), 0.75 * smoothstep(0.52, 0.74, big * 0.75 + flow * 0.25));
    lime = mix(lime, wood * 1.5, 0.82 * smoothstep(0.57, 0.68, mid * 0.66 + flow * 0.22 + one * 0.16));
    lime *= mix(1.0, 0.52, smoothstep(-1.2, -4.8, edge)); lime = mix(lime, lime * 0.22, seam * 0.75);
    return lime;
}
// Boards side by side: x along them, y across, both in metres. Gives: x a number for each board, y the seam (0..1), z how the surface leans near the seam (-1..1), w nails.
vec4 boards(vec2 q, float wide, float longest) {
    float row = floor(q.y / wide), f = q.y / wide - row, along = q.x / longest + hash1(row * 1.37 + 3.1) * 7.0, butt = floor(along), a = fwidth(q.y);
    float seen = 1.0 - smoothstep(0.10, 0.45, a / wide), d = min(f, 1.0 - f) * wide, e = min(fract(along), 1.0 - fract(along)) * longest;
    float seam = 1.0 - smoothstep(0.004, 0.009 + a, d), end = 1.0 - smoothstep(0.003, 0.006 + fwidth(q.x), e);
    float lean = (1.0 - smoothstep(0.0, 0.035, f * wide)) - (1.0 - smoothstep(0.0, 0.035, (1.0 - f) * wide));
    vec2 nail = vec2(min(abs(e - 0.06), abs(mod(q.x + row * 0.31, 1.1) - 0.55)), abs(abs(f - 0.5) - 0.28) * wide);
    float nails = 1.0 - smoothstep(0.010, 0.016 + a, length(nail));
    return vec4(row * 13.7 + butt * 5.3, max(seam, end) * mix(0.25, 1.0, seen), -lean * seen, nails * seen);
}
// The grain of wood: x along, y across.
float grain(vec2 q, float id) {
    vec2 p = vec2(q.x * 0.9, q.y * 34.0 + 1.6 * noise2(vec2(q.x * 0.55 + id, q.y * 3.0))) + id * 3.7;
    return fine(p) * 0.6 + fine(p * vec2(3.0, 2.7)) * 0.4;
}
`;

const HULL = `
    float x = vUv.x, h = vUv.y;
    vec4 b = boards(vec2(x, h + 0.02 * sin(x * 0.4)), 0.265, 5.6);
    float one = hash1(b.x), g = grain(vec2(x, h), b.x), patchy = cloud(vec2(x * 0.55, h * 1.3)), chip = cloud(vec2(x * 3.1 + b.x, h * 9.0));
    // From the keel up: tarred bottom, dark strakes, the light band of the gun deck, dark again, red bulwarks, and oak above.
    vec3 oak = mix(vec3(0.115, 0.057, 0.028), vec3(0.215, 0.112, 0.054), one * 0.6 + g * 0.4);
    vec3 tar = mix(vec3(0.046, 0.031, 0.021), vec3(0.098, 0.064, 0.040), one * 0.55 + g * 0.45);
    vec3 ochre = mix(vec3(0.290, 0.150, 0.046), vec3(0.440, 0.250, 0.085), one * 0.55 + g * 0.45);
    vec3 red = mix(vec3(0.110, 0.021, 0.013), vec3(0.178, 0.041, 0.024), one * 0.5 + g * 0.5);
    float a = max(fwidth(h), 0.004);
    vec3 paint = mix(tar, ochre, smoothstep(1.49 - a, 1.49 + a, h));
    paint = mix(paint, oak * 0.62, smoothstep(2.80 - a, 2.80 + a, h));
    paint = mix(paint, vec3(0.052, 0.033, 0.020) + vec3(0.028, 0.020, 0.013) * g, smoothstep(3.36 - a, 3.36 + a, h));
    paint = mix(paint, red, smoothstep(3.57 - a, 3.57 + a, h));
    paint = mix(paint, oak, smoothstep(4.88 - a, 4.88 + a, h));
    paint = mix(paint, red, smoothstep(6.48 - a, 6.48 + a, h));
    // Paint has gone where weather and ropes got at it.
    float bare = smoothstep(0.60, 0.72, chip * 0.62 + patchy * 0.46 + b.y * 0.10) * step(1.49, h);
    paint = mix(paint, mix(vec3(0.150, 0.092, 0.055), vec3(0.235, 0.165, 0.110), g), bare * 0.62);
    paint *= 0.80 + 0.42 * patchy;
    // Dirt runs down from every ledge.
    float runs = fine(vec2(x * 7.0, h * 0.35 + 3.0)) * fine(vec2(x * 2.1 + 9.0, h * 0.2));
    paint *= 1.0 - 0.50 * smoothstep(0.24, 0.62, runs);
    float open = clamp(vTint.a, 0.0, 1.0); paint *= mix(0.68, 1.0, smoothstep(0.25, 0.8, open));
    paint = mix(paint, paint * 0.18, b.y * 0.85); paint = mix(paint, vec3(0.018, 0.014, 0.012), b.w * 0.65);
    n = unit(n + vec3(0.0, 1.0, 0.0) * b.z * 0.42 + vec3(0.0, 1.0, 0.0) * (g - 0.5) * 0.10);
    // Near the water she is wet: darker, and she shines. Weed hangs from the line where she floats, shells sit in it; higher up the sea has dried to salt, and run down in streaks.
    float edge = vAt.y + 0.50 * (noise2(vec2(x * 1.15, 1.0)) - 0.5) + 0.22 * (noise2(vec2(x * 5.3, 4.0)) - 0.5) + 0.10 * (runs - 0.3), wet = 1.0 - smoothstep(0.62, 1.18, edge);
    float bottom = 1.0 - smoothstep(-0.52 - a, -0.52 + a, h + 0.05 * sin(x * 0.9) + 0.03 * sin(x * 3.7)); paint = mix(paint, tallow(vec2(x, h), h, one, g, b.y, paint), bottom);
    float strand = fine(vec2(x * 15.0, h * 1.6)), tuft = cloud(vec2(x * 1.9, h * 2.6) + 4.0), weed = (1.0 - smoothstep(0.05, 0.40, vAt.y + RISE + 0.55 * (strand - 0.5) + 0.75 * (tuft - 0.5))) * smoothstep(-2.4, -1.2, h);
    paint = mix(paint, mix(vec3(0.034, 0.037, 0.017), vec3(0.094, 0.091, 0.042), strand * 0.55 + g * 0.45), weed * (0.52 + 0.38 * tuft) * mix(0.35, 1.0, smoothstep(-1.1, -0.1, vAt.y + RISE)));
    // Farther down it grows in patches, and streams aft.
    float patches = smoothstep(0.50, 0.68, cloud(vec2(x * 0.42 + 31.0, h * 1.15)) * 0.8 + 0.2 * fine(vec2(x * 2.6, h * 21.0))) * bottom * (1.0 - 0.6 * smoothstep(-2.4, -4.4, h));
    paint = mix(paint, mix(vec3(0.030, 0.040, 0.016), vec3(0.115, 0.125, 0.050), fine(vec2(x * 3.1, h * 24.0)) * 0.7 + 0.3 * g), patches * 0.86);
    // Shells in colonies: two scatterings of different size, so that no rows show.
    float colony = smoothstep(0.46 + 0.05 * bottom, 0.70, cloud(vec2(x * 1.1 + 20.0, h * 1.5))) * (1.0 - smoothstep(0.10, 0.62, vAt.y + RISE + 0.6 * (tuft - 0.5))), shell = 0.0;
    for (int k = 0; k < 2; k++) {
        float f = k == 0 ? 11.0 : 23.0; vec2 bed = vec2(x + h * 0.37, h - x * 0.21) * f, grid = floor(bed), jit = vec2(hash2(grid + 7.0), hash2(grid + 3.0)); float size = hash2(grid + 1.0);
        shell = max(shell, (1.0 - smoothstep(0.05, 0.30, length(fract(bed) - 0.5 - 0.62 * (jit - 0.5)) - 0.20 * size)) * step(0.52, size) * (1.0 - smoothstep(0.35, 1.0, a * f)) * (0.55 + 0.45 * jit.x));
    }
    paint *= 1.0 - 0.50 * colony * bottom; paint = mix(paint, mix(vec3(0.170, 0.155, 0.125), vec3(0.500, 0.480, 0.410), bottom), shell * colony * mix(0.62, 0.85, bottom));
    // Salt: runs down in thin streaks from where the last wave stood, and stays as a pale rim.
    float drip = fine(vec2(x * 13.0, h * 0.40 + 2.0)) * 0.65 + 0.35 * fine(vec2(x * 31.0, h * 0.8)), where = noise2(vec2(x * 1.3, 8.0));
    float streaks = smoothstep(0.52, 0.80, drip * 0.8 + 0.36 * where) * smoothstep(0.85, 1.20, edge) * (1.0 - smoothstep(1.25, 2.9, edge + 0.9 * (drip - 0.5)));
    float rim = (1.0 - smoothstep(0.0, 0.10, abs(edge - 1.20))) * (0.25 + 0.75 * fine(vec2(x * 9.0, h * 6.0)));
    paint = mix(paint, vec3(0.270, 0.245, 0.205), clamp(streaks * 0.34 + rim * 0.20, 0.0, 0.5) * (1.0 - 0.7 * b.y));
    paint *= mix(1.0, 0.58, wet);
    vec3 c = lit(paint, n, open, sunny, mix(0.30 - 0.12 * bare + 0.10 * g, (0.84 + 0.16 * (g - 0.5)) * (1.0 - 0.45 * weed), wet), mix(vec3(0.035, 0.030, 0.024), vec3(0.060, 0.058, 0.054), wet) * (1.0 - 0.8 * b.y));
    c = sunken(c, paint * 1.55, n, open);
`;
const DECK = `
    vec4 b = boards(vUv, 0.172, 4.7);
    float one = hash1(b.x), g = grain(vUv, b.x), worn = cloud(vUv * vec2(0.5, 0.9));
    vec3 paint = mix(vec3(0.215, 0.140, 0.080), vec3(0.370, 0.270, 0.170), one * 0.55 + g * 0.45);
    paint *= 0.72 + 0.50 * worn;
    float open = clamp(vTint.a, 0.0, 1.0); paint *= mix(0.62, 1.0, smoothstep(0.2, 0.75, open));
    paint = mix(paint, vec3(0.012, 0.010, 0.009), b.y * 0.92); paint = mix(paint, vec3(0.030, 0.022, 0.018), b.w * 0.6);
    float wet = smoothstep(0.56, 0.74, cloud(vUv * vec2(0.8, 1.7) + 11.0)) * 0.7;
    paint *= 1.0 - 0.38 * wet;
    vec3 c = lit(paint, n, open, sunny, 0.12 + 0.55 * wet, vec3(0.030));
`;
const TIMBER = `
    float g = grain(vUv, 1.0), big = cloud(vUv * vec2(0.9, 2.2) + 5.0);
    float dark = 1.0 - smoothstep(0.02, 0.07, vTint.r);
    vec3 paint = (max(vTint.rgb, 0.0) + vec3(0.026, 0.0175, 0.0115) * dark) * (0.62 + 0.50 * g + 0.40 * (big - 0.5));
    float painted = smoothstep(2.6, 4.5, vTint.r / max(vTint.g, 0.001)), chip = smoothstep(0.60, 0.70, cloud(vUv * vec2(3.0, 11.0)) * 0.7 + big * 0.42);
    paint = mix(paint, mix(vec3(0.130, 0.078, 0.045), vec3(0.215, 0.145, 0.095), g), chip * mix(0.25, 0.75, painted) * (1.0 - 0.80 * dark));
    float open = clamp(vTint.a, 0.0, 1.0); paint *= mix(0.50, 1.0, smoothstep(0.2, 0.8, open));
    n = unit(n + (g - 0.5) * 0.10 * vec3(0.3, 1.0, 0.3));
    float edge = vAt.y + 0.50 * (noise2(vec2(vAt.x * 1.15, 1.0)) - 0.5) + 0.22 * (noise2(vec2(vAt.x * 5.3, 4.0)) - 0.5), wet = 1.0 - smoothstep(0.62, 1.18, edge);
    float bottom = 1.0 - smoothstep(-0.56, -0.48, vAt.y + 0.05 * sin(vAt.x * 0.9)); if (bottom > 0.0) paint = mix(paint, tallow(vec2(vAt.x, vAt.y + vAt.z * 0.5), vAt.y, 0.45, g, 0.0, vec3(0.105, 0.068, 0.040)), bottom * 0.9);
    paint *= mix(1.0, 0.58, wet);
    vec3 c = lit(paint, n, open, sunny, mix(0.30 + 0.12 * g - 0.12 * chip, 0.86, wet), mix(vec3(0.036, 0.031, 0.025), vec3(0.066), wet));
    if (vAt.y < 0.0) c = sunken(c, paint * 1.55, n, open);
`;
const GOLD = `
    float worn = cloud(vAt.xy * 5.0 + vAt.z * 3.7), open = clamp(vTint.a, 0.0, 1.0), fineg = fine(vAt.xy * 38.0 + vAt.z * 31.0);
    if (vTint.r < 0.86 && vTint.b > 0.3) { worn = 0.3; }
    // The serpent's scales: rounded tips, each row over the next.
    float groove = 0.0;
    if (vTint.b > 0.12 && vTint.b < 0.25) {
        vec2 q = vec2(-vUv.x / 0.092, vUv.y / 0.088); float row = floor(q.x), fx = q.x - row, fy = fract(q.y + 0.5 * mod(row - 1.0, 2.0)) - 0.5, tip = length(vec2(fy * 1.96, fx / 0.62));
        float over = tip < 1.0 ? 1.0 : 0.0, along = over > 0.5 ? 1.0 + fx : fx; if (over < 0.5) { fy = fract(q.y + 0.5 * mod(row, 2.0)) - 0.5; }
        float seenS = 1.0 - smoothstep(0.25, 0.8, fwidth(q.y));
        groove = (1.0 - over) * (1.0 - smoothstep(1.0, 1.35, tip)) * seenS;
        n = bump(n, (along * 0.010 - fy * fy * 0.022) * seenS);
    }
    float leaf = smoothstep(0.30, 0.44, open * 0.62 + (0.62 - worn) * 0.75);
    vec3 grime = vec3(0.060, 0.026, 0.012), metal = mix(vec3(0.44, 0.175, 0.030), vec3(0.90, 0.445, 0.092), smoothstep(0.35, 0.85, open)) * (0.72 + 0.40 * fineg + 0.22 * (worn - 0.5));
    n = unit(n + 0.10 * (vec3(noise2(vAt.xy * 17.0), noise2(vAt.yz * 17.0 + 5.0), noise2(vAt.zx * 17.0 + 9.0)) - 0.5));
    leaf *= 1.0 - 0.85 * groove;
    vec3 paint = mix(grime, metal * 0.30, leaf);
    vec3 c = lit(paint, n, open, sunny, mix(0.15, 0.62, leaf), mix(vec3(0.03), metal * 0.62, leaf));
`;
const IRON = `
    float rust = cloud(vAt.xy * 4.0 + vAt.z * 5.1), open = clamp(vTint.a, 0.0, 1.0);
    vec3 paint = mix(vTint.rgb * 0.40 + vec3(0.052, 0.036, 0.024), vec3(0.135, 0.054, 0.023), smoothstep(0.50, 0.74, rust) * 0.70);
    n = unit(n + 0.10 * (vec3(noise2(vAt.xy * 21.0), noise2(vAt.yz * 21.0 + 5.0), noise2(vAt.zx * 21.0 + 9.0)) - 0.5));
    vec3 c = lit(paint, n, open, sunny, 0.38 - 0.20 * rust, vec3(0.078, 0.055, 0.034));
`;
const ROPES = `
    float open = clamp(vTint.a, 0.0, 1.0), lay = 0.72 + 0.45 * fine(vec2(vUv.x * 16.0 + vUv.y * 22.0, 0.5)) ;
    vec3 paint = mix(vec3(0.050, 0.035, 0.024), vec3(0.265, 0.185, 0.105), vTint.r) * lay;
    vec3 c = lit(paint, n, open, sunny, 0.10, vec3(0.018));
    vec3 v = unit(vWorld - eyeOf());
    c = mix(skySoft(vec3(v.x, max(v.y, 0.02), v.z)) * 0.9, c, mix(0.30, 1.0, vFaint));
`;
const SAILS = `
    float id = floor(fract(vTint.b * 2.0) * 16.0 + 0.5), u = vUv.x, v = vUv.y, wide = vTint.r * 20.0, tall = vTint.g * 20.0, open = clamp(vTint.a, 0.0, 1.0), rope = step(0.5, vTint.b), three = step(7.5, id);
    vec2 q = vec2((u - 0.5) * wide, v * tall);
    // Strips of canvas sewn together, two threads to a seam; bands of double cloth at the edges and where the reef lines hang.
    float across = mix(q.x, id < 8.5 ? vAt.x : vAt.x + vAt.y * 0.33, three) / 0.66, strip = floor(across), seam = lines(across, 0.026), thread = lines(across + 0.045, 0.010) + lines(across - 0.045, 0.010);
    float border = min(min(u, 1.0 - u) * wide * mix(1.0, v, three), min(v, 1.0 - v) * tall), hem = 1.0 - smoothstep(0.26, 0.26 + max(fwidth(border), 0.004), border);
    float reefs = id == 2.0 || id == 5.0 ? 2.0 : id == 1.0 || id == 4.0 || id == 7.0 ? 1.0 : 0.0, k = clamp(floor(v / 0.135 + 0.5), 1.0, 2.0), band = (1.0 - smoothstep(0.10, 0.10 + max(fwidth(q.y), 0.004), abs(v - 0.135 * k) * tall)) * step(k, reefs);
    float hemline = lines(clamp(border, 0.0, 0.5) / 0.26, 0.018) * step(0.1, border) * step(border, 0.4);
    // A few patches.
    vec2 cell = floor(q / vec2(2.3, 1.7) + id * 3.1), in2 = fract(q / vec2(2.3, 1.7) + id * 3.1); float dice = hash2(cell + id);
    vec2 size = vec2(0.16 + 0.12 * hash2(cell + 3.0), 0.17 + 0.12 * hash2(cell + 8.0)), off = abs(in2 - 0.5 - 0.15 * (vec2(hash2(cell + 5.0), hash2(cell + 6.0)) - 0.5)) - size; float inside = max(off.x * 2.3, off.y * 1.7), aa = max(fwidth(q.x) + fwidth(q.y), 0.004);
    float mended = step(dice, 0.10) * (1.0 - smoothstep(-aa * 0.5, aa * 0.5, inside)), stitched = mended * (1.0 - smoothstep(0.012, 0.012 + aa, abs(inside + 0.045)));
    // Weather: tone from strip to strip, clouds of gray and rust, streaks below the yard, salt.
    float tone = hash1(strip + id * 17.0), stain = cloud(q * 0.42 + id * 5.0), streak = fine(vec2(q.x * 5.0, q.y * 0.3 + id)), weave = fine(q * vec2(95.0, 12.0)) * 0.5 + fine(q * vec2(12.0, 95.0)) * 0.5;
    vec3 linen = mix(vec3(0.520, 0.440, 0.315), vec3(0.640, 0.565, 0.440), tone * 0.55 + weave * 0.45);
    linen = mix(linen, vec3(0.330, 0.250, 0.165), 0.70 * smoothstep(0.46, 0.78, stain)); linen *= 1.0 - 0.30 * smoothstep(0.55, 0.9, streak) * (1.0 - smoothstep(0.1, 0.8, v));
    linen = mix(linen, vec3(0.300, 0.215, 0.135), 0.55 * (1.0 - smoothstep(0.0, 0.55, border)) * smoothstep(0.30, 0.70, cloud(q * 1.3 + 2.0)));
    linen = mix(linen, hash2(cell + 9.0) > 0.5 ? vec3(0.430, 0.330, 0.200) : vec3(0.590, 0.550, 0.470), mended * 0.65);
    linen *= 1.0 - 0.17 * seam - 0.15 * thread - 0.40 * stitched - 0.26 * hemline;
    float thin = 1.0 - 0.32 * max(max(seam, hem), band * 1.2) - 0.30 * mended - 0.25 * smoothstep(0.5, 0.8, stain) - 0.22 * stitched;
    // The skull on the main topsail.
    float mark = 0.0;
    if (id == 5.0) { vec2 e = vec2(q.x, q.y - tall * 0.545) / (tall * 0.80) + 0.5; mark = e.x > 0.0 && e.x < 1.0 && e.y > 0.0 && e.y < 1.0 ? texture2D(uSkull, vec2(e.x, 1.0 - e.y)).r : 0.0; mark *= 0.96 - 0.55 * smoothstep(0.56, 0.74, cloud(q * vec2(2.6, 2.6)) * 0.72 + 0.38 * weave) - 0.25 * thread; }
    linen = mix(linen, vec3(0.022, 0.017, 0.016), mark);
    vec3 v3 = unit(eyeOf() - vWorld), g3 = unit(cross(dFdx(vWorld), dFdy(vWorld))); if (dot(g3, v3) < 0.0) { g3 = -g3; } if (dot(n, g3) < 0.0) { n = -n; ns = -ns; }
    n = unit(n + ns.y * 0.0 + vec3(0.389, 0.0, -0.921) * -0.20 * (lines(across + 0.02, 0.03) - lines(across - 0.02, 0.03)));
    if (rope > 0.5) { linen = vec3(0.225, 0.155, 0.085); thin = 0.0; }
    float nl = dot(n, SUN);
    vec3 c = lit(linen, n, mix(0.45, 1.0, open), sunny, 0.04, vec3(0.012));
    // What comes through from behind: warmer, weaker where the cloth is double; masts, ropes and other sails draw their soft shade on it.
    vec3 warm = mix(vec3(0.400, 0.262, 0.128), vec3(0.500, 0.375, 0.225), tone * 0.4 + weave * 0.6);
    c += SUNLIGHT * warm * clamp(-nl * 0.92 + 0.08, 0.0, 1.0) * mix(0.10, 1.0, sunny) * thin * (1.0 - 0.90 * mark) * (0.80 + 0.40 * weave * tone);
    c += skyAmbient(-n) * warm * 0.35 * thin * (1.0 - 0.9 * mark);
`;
const FLAG = `
    float black = step(vTint.b, 0.25), long = vTint.r * 20.0, tall = vTint.g * 20.0, weave = fine(vec2(vUv.x * long, vUv.y * tall) * 90.0);
    vec2 q = vec2(vUv.x * long - long * 0.47, (vUv.y - 0.5) * tall) / (tall * 0.86) + 0.5;
    float mark = black * (q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < 1.0 ? texture2D(uSkull, q).r : 0.0);
    vec3 cloth = mix(vec3(0.230, 0.020, 0.014), vec3(0.021, 0.021, 0.022), black) * (0.8 + 0.4 * weave), bone = vec3(0.660, 0.600, 0.490) * (0.85 + 0.3 * weave);
    cloth *= 0.75 + 0.5 * cloud(vUv * vec2(6.0, 4.0)); cloth = mix(cloth, bone, mark);
    vec3 v3 = unit(eyeOf() - vWorld); if (dot(n, v3) < 0.0) { n = -n; ns = -ns; }
    vec3 c = lit(cloth, n, 1.0, sunny, 0.10, vec3(0.015));
    c += SUNLIGHT * cloth * mix(vec3(0.55, 0.45, 0.35), vec3(0.22, 0.24, 0.28), black) * max(-dot(n, SUN), 0.0) * sunny;
`;
const GLASS = `
    vec2 cell = floor(vUv); float lamp = step(1.5, vTint.r), one = hash2(cell), two = hash2(cell + 17.0), open = clamp(vTint.a, 0.0, 1.0);
    n = unit(n + (vec3(hash2(cell + 3.0), two, hash2(cell + 9.0)) - 0.5) * 0.10 * (1.0 - lamp) + (vec3(noise2(vUv * 5.0), noise2(vUv * 5.0 + 7.0), noise2(vUv * 5.0 + 13.0)) - 0.5) * 0.06);
    vec3 v = unit(eyeOf() - vWorld), r = reflect(-v, n), inner = mix(vec3(0.060, 0.038, 0.020), vec3(0.56, 0.245, 0.062) * (0.42 + 0.58 * one), smoothstep(0.06, 0.30, two));
    inner = mix(inner, vec3(1.45, 0.72, 0.22), lamp);
    float f = 0.07 + 0.80 * pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 5.0);
    vec3 c = inner * mix(0.9, 1.0, two) + f * sky(vec3(r.x, abs(r.y), r.z)) * clamp(open * 1.6, 0.0, 1.0) + vec3(0.035, 0.042, 0.032) * skyAmbient(n);
    vec3 half2 = unit(v + SUN); c += SUNLIGHT * sunny * 6.0 * pow(max(dot(n, half2), 0.0), 700.0);
`;
const BODY: Record<string, string> = { hull: HULL, deck: DECK, timber: TIMBER, spars: TIMBER.replace("vec3 paint = (max(vTint.rgb, 0.0) +", "vec3 paint = (max(vTint.rgb, 0.0) * vec3(1.12, 0.96, 0.80) +"), gold: GOLD, iron: IRON, ropes: ROPES, sails: SAILS, flag: FLAG, glass: GLASS };
/** How much of the light from sky and sea reaches what the sun does not: we look at her shaded side. */
const LIFT: Record<string, string> = { hull: "2.10", timber: "2.05", gold: "1.90", iron: "1.90", glass: "1.50", spars: "1.60", deck: "1.50", ropes: "1.45", flag: "1.40", sails: "1.05" };
export function colours(stuff: Stuff): string {
    return `
const float LIFT = ${LIFT[stuff]};
${stuff === "sails" || stuff === "flag" ? "uniform sampler2D uSkull;" : ""}
${TOOLS}
void main() {
    vec3 n = unit(vN), ns = unit(vRest);
    ${stuff === "sails" || stuff === "flag" ? "float sunny = shade(vWorld, n);" : "float sunny = dot(n, SUN) > -0.30 ? shade(vWorld, n) : 0.0;"}
    ${BODY[stuff]}
    if (!(dot(c, vec3(1.0)) >= 0.0 && dot(c, vec3(1.0)) < 10000.0)) c = vec3(0.012, 0.010, 0.009);
    gl_FragColor = vec4(c, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
}`;
}
