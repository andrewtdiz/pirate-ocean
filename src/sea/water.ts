import { Color, DepthTexture, FloatType, HalfFloatType, NearestFilter, Vector2, Vector4, WebGLRenderTarget } from "three";
import { SHADE, shadeU } from "../ship/shade";
import { SKY, skyU } from "../sky/sky";
import { lace, ripples } from "./lace";
import { VOYAGE, voyageU } from "./voyage";
import { WAKE, wakeU } from "./wake";
import { FOAMING, MANY, SEA, wavesU } from "./waves";

/** A colour as it stands in a paint box, for the shader. */
function hex(c: string): string { const q = new Color(c); return `vec3(${q.r.toFixed(5)}, ${q.g.toFixed(5)}, ${q.b.toFixed(5)})`; }

/** The mirrored ship, drawn by sea.ts. */
export const mirrored = new WebGLRenderTarget(16, 16, { type: HalfFloatType, samples: 4 });
/** What stands in the water (her hull and keel), seen by the same lens as the picture, and how far off it is. Drawn by sea.ts. */
export const sunken = { far: new DepthTexture(16, 16, FloatType), target: new WebGLRenderTarget(16, 16) };
/** Nearest and farthest that the lens sees. */
export const NEAR = 0.5, FAR = 12000;

/** How the water looks. Change a number and save: the game shows it at once. */
export const waterU = {
    /** Where the waves have squeezed the sheet to less than this, it breaks into foam: 0.5 is a calm day, 1 a storm. */
    uFoam: { value: 0.86 },
    /** How steep the small ripples stand: 0 is a sea of oil. */
    uSteep: { value: 0.56 },
    /** How far one sees into the water, in metres: 1 is ink, 40 is glass. */
    uClear: { value: 4 },
    /**
     * What a real sea shows from above and to the horizon, 0 to 1 each. x: gusts: where one falls the water is rougher and darker, breaks more easily, and faint streaks of foam run with the wind. y: the shadows of a few large clouds.
     * z: long ripples far out, where the waves are too short to be seen. w: the last strip melts into the light of the horizon.
     */
    uBreeze: { value: new Vector4(0.93, 0.80, 0.70, 1.0) },
    /** Pixels of the picture. */
    uView: { value: new Vector2(1920, 1080) },
    tRipples: { value: ripples }, tLace: { value: lace }, tMirror: { value: mirrored.texture }, tSunk: { value: sunken.target.texture }, tSunkFar: { value: sunken.far },
    ...wavesU, ...voyageU, ...wakeU, ...skyU, ...shadeU,
};
export function sizeSunken(wide: number, high: number): void {
    if (sunken.target.width === wide && sunken.target.height === high) { return; }
    sunken.target.dispose(); sunken.far = new DepthTexture(wide, high, FloatType); sunken.far.minFilter = NearestFilter; sunken.far.magFilter = NearestFilter;
    sunken.target = new WebGLRenderTarget(wide, high, { type: HalfFloatType, depthTexture: sunken.far });
    waterU.tSunk.value = sunken.target.texture; waterU.tSunkFar.value = sunken.far;
}

/** GLSL: how the sea moves. The vertex shader needs no more than this. */
export const MOVES = `
${SEA}
${VOYAGE}
${WAKE}
`;
/** GLSL: how it is painted. */
export const PAINT = `
${MOVES}
${SKY}
${SHADE}
uniform sampler2D tRipples;
uniform sampler2D tLace;
uniform sampler2D tMirror;
uniform sampler2D tSunk;
uniform sampler2D tSunkFar;
uniform float uClear;
uniform vec2 uView;
uniform float uFoam;
uniform float uSteep;
uniform vec4 uBreeze;

const vec3 DEEP = ${hex("#06222E")};
const vec3 CREST = ${hex("#1E8E96")};
const vec3 WHITE = ${hex("#EEF3F2")};
// Water drinks the red of the light first.
const vec3 THIRST = vec3(2.60, 1.04, 1.00);
// Toward the sun as it stands when one looks up at it from under the water: steeper.
const vec3 FALL = vec3(-0.572, 0.716, -0.397);

/** The two directions along the sheet at the drop p, after the waves have bent it. */
void bend(vec2 p, float t, float grain, int many, out vec3 along, out vec3 across) {
    along = vec3(1.0, 0.0, 0.0); across = vec3(0.0, 0.0, 1.0);
    for (int i = 0; i < ${MANY}; i++) {
        if (i >= many) break;
        vec4 wave = uWaves[i];
        vec2 way = wave.xy;
        float phase = dot(way, p) * wave.z - sqrt(9.81 * wave.z) * t;
        float steep = wave.w * wave.z * there(i, grain), s = steep * sin(phase), c = steep * cos(phase);
        along += vec3(-way.x * way.x * s, way.x * c, -way.x * way.y * s);
        across += vec3(-way.x * way.y * s, way.y * c, -way.y * way.y * s);
    }
}
/** The small ripples, too many to count one by one: two pictures of them slide over each other. Their slopes, and how rough they are where they are too small to be seen. */
vec3 ripples(vec2 p) {
    vec4 a = texture2D(tRipples, p * 0.190 + vec2(0.021, 0.034) * uTime), b = texture2D(tRipples, p.yx * 0.071 + vec2(-0.012, 0.019) * uTime);
    vec2 tilt = uSteep * (a.xy + b.yx - 1.0);
    return vec3(tilt, uSteep * uSteep * (max(0.0, a.z * 0.25 - dot(a.xy - 0.5, a.xy - 0.5)) + max(0.0, b.z * 0.25 - dot(b.xy - 0.5, b.xy - 0.5))));
}
/** The axes of a picture turned against those of the sea, so that nothing of its tiles is seen. */
vec2 swung(vec2 p, vec2 by) { return vec2(p.x * by.x - p.y * by.y, p.x * by.y + p.y * by.x); }
/** The weather over the sea at the place p. x: a gust, 0 to 1. y: in the shadow of a cloud, 0 to 1. z: foam in streaks along the wind. Slow pictures of different size, turned against each other; the gusts are longer along the wind than across it and drift with it. */
vec3 weather(vec2 p) {
    vec2 wind = vec2(-dot(p, vec2(0.94, 0.34)) - 5.0 * uTime, dot(p, vec2(0.34, -0.94)));
    float gust = 0.42 * texture2D(tLace, swung(wind * vec2(0.00105, 0.00170), vec2(0.800, 0.600)) + vec2(0.13, 0.71)).z + 0.35 * texture2D(tLace, swung(wind * vec2(0.00310, 0.00520), vec2(0.342, -0.940)) + vec2(0.40, 0.20)).z
        + 0.23 * texture2D(tLace, swung(wind * vec2(0.00890, 0.01350), vec2(0.940, 0.342)) + vec2(0.70, 0.90)).z;
    float cloud = 0.68 * texture2D(tLace, swung(wind * vec2(0.00046, 0.00052), vec2(0.906, 0.423)) + vec2(0.10, 0.35)).z + 0.32 * texture2D(tLace, swung(wind * vec2(0.00130, 0.00150), vec2(0.260, -0.966)) + vec2(0.31, 0.47)).z;
    float streak = texture2D(tLace, swung((wind + vec2(3.5 * uTime, 0.0)) * vec2(0.0043, 0.0520), vec2(0.999, 0.040))).x * 0.65 + texture2D(tLace, swung((wind + vec2(3.5 * uTime, 0.0)) * vec2(0.0110, 0.1170), vec2(0.998, -0.060)) + 0.37).x * 0.35;
    return vec3(smoothstep(0.38, 0.62, gust), smoothstep(0.52, 0.64, cloud), smoothstep(0.62, 0.92, streak));
}
/** The larger ripples of the far sea: their slopes along both axes, and how rough they are where they are too small to be seen. */
vec3 longRipples(vec2 p) {
    vec2 by = vec2(0.770, 0.638), by2 = vec2(0.300, -0.954);
    vec4 a = texture2D(tRipples, swung(p, by) * 0.0205 + vec2(0.0040, 0.0062) * uTime), b = texture2D(tRipples, swung(p, by2) * 0.0083 - vec2(0.0021, 0.0030) * uTime);
    vec2 tilt = 0.62 * swung(a.xy - 0.5, vec2(by.x, -by.y)) + 0.55 * swung(b.xy - 0.5, vec2(by2.x, -by2.y));
    return vec3(tilt, 0.34 * (max(0.0, a.z * 0.25 - dot(a.xy - 0.5, a.xy - 0.5)) + max(0.0, b.z * 0.25 - dot(b.xy - 0.5, b.xy - 0.5))));
}
/** The sun in the water: how bright it is mirrored by facets that are tilted by chance, the more the rougher. */
float glint(vec3 normal, vec3 eye, float rough) {
    vec3 h = normalize(SUN + eye); float a = max(rough, 0.0009), d = max(dot(normal, h), 0.02), tan2 = (1.0 - d * d) / (d * d);
    float f = 0.02 + 0.98 * pow(1.0 - max(dot(h, eye), 0.0), 5.0);
    return min(26.0, f * exp(-tan2 / (2.0 * a)) / (6.2832 * a * d * d * d * d) / (4.0 * max(dot(normal, eye), 0.12)));
}
/** The ship in the mirror, a little blurred: ripples too small to be seen shake her picture. */
vec4 mirrored(vec2 at) {
    vec4 all = vec4(0.0);
    for (int i = 0; i < 5; i++) {
        vec4 one = texture2D(tMirror, at + vec2(i == 1 ? 1.5 : i == 2 ? -1.5 : 0.0, i == 3 ? 2.5 : i == 4 ? -2.5 : 0.0) / uView);
        if (one.r + one.g + one.b >= 0.0 && one.r + one.g + one.b < 1000.0) all += vec4(min(one.rgb, 3.0), one.a) * 0.2;
    }
    return all;
}
/** The web of light that waves throw on what lies under them: the bright seams where they gather it. Finer near the surface, washed out farther down. */
float web(vec2 p, float deep) {
    float soft = 1.6 + 0.35 * deep, a = textureLod(tLace, p * 0.0190 + vec2(0.0060, 0.0040) * uTime, soft).y, b = textureLod(tLace, p.yx * 0.0230 - vec2(0.0050, 0.0065) * uTime, soft).y;
    return smoothstep(0.48, 1.02, a + b);
}
/** How much light is left at a place in the water, so many metres deep. */
vec3 daylight(vec3 p, float deep) {
    vec2 over = p.xz + FALL.xz / FALL.y * deep + uHere;
    vec3 left = exp(-deep * THIRST / uClear); float light = 0.80 + 3.4 * web(over, deep) * exp(-deep * 0.10);
    return left * light;
}
/** What stands in the water where the eye looks through a spot of the picture, lit as it is down there; a: how far it is from the lens (99999: nothing). top: how high the water stands over it. */
float sunkFar(float d) { return ${(NEAR * FAR).toFixed(1)} / (${NEAR.toFixed(1)} + d * ${(FAR - NEAR).toFixed(1)}); }
vec4 sunkAt(vec2 at, vec3 eye, float top) {
    float d = textureLod(tSunkFar, at, 0.0).r; if (d < 0.00001) return vec4(0.0, 0.0, 0.0, 99999.0);
    float far = sunkFar(d) / max(0.05, dot(eye, vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2])));
    vec3 c = textureLod(tSunk, at, 0.0).rgb, p = cameraPosition - eye * far; if (!(c.r + c.g + c.b >= 0.0 && c.r + c.g + c.b < 1000.0)) c = vec3(0.0);
    // Down there the sky does not shine on her any more; and what bends away downward, toward the keel, gets less of the light.
    c = max(c - vec3(0.010, 0.012, 0.014), vec3(0.0));
    float over = textureLod(tSunkFar, at + vec2(0.0, 2.0) / uView, 0.0).r, lean = over < 0.00001 ? -0.4 : (sunkFar(over) - sunkFar(d)) / (0.0013 * far * 1080.0 / uView.y), up = lean / sqrt(1.0 + lean * lean);
    return vec4(c * daylight(p, max(0.0, top - p.y)) * (0.86 + 0.50 * up), far);
}
/** Everything the water is made of at one place, before it is laid together. */
struct Water {
    vec3 eye; float far;
    vec3 body;     // its own colour
    vec3 sunk;     // what stands in it there, and how far the light has to go through the water from there
    vec3 way;
    float mirror;  // how much of a mirror it is here
    vec3 light;    // what stands in the mirror: sky and ship
    vec3 sun;      // the sun in it
    float foam;    // how much foam there is
    float bubbles; // and where just here it is white
    vec3 milk;     // the water under it, full of air
    vec3 white;    // the foam itself
};
Water readWater(vec2 drop, vec3 world, float grain, float shadow, vec2 uv) {
    Water w;
    vec3 eye = normalize(cameraPosition - world), along, across; bend(drop, uTime, grain, ${MANY}, along, across);
    vec2 own = aboard(world.xz); vec4 push = wake(world.xz); along.y += push.y; across.y += push.z; leanAway(world, along, across);
    vec3 normal = normalize(cross(across, along));
    float far = distance(cameraPosition, world), rough = 0.0008;
    // Waves too short to be seen from here still scatter the light.
    for (int i = 20; i < ${MANY}; i += 4) { float s = uWaves[i].w * uWaves[i].z; rough += 2.0 * s * s * (1.0 - there(i, grain)); }

    vec3 small = ripples(drop), broad = normal;
    // The wide sea: gusts, clouds, and what the far waves have lost.
    vec3 air = weather(drop) * uBreeze.xyx; float steep = mix(1.0, mix(0.50, 1.40, air.x), uBreeze.x), wide = smoothstep(60.0, 300.0, far);
    small *= vec3(steep, steep, steep * steep); small += longRipples(drop) * smoothstep(0.10, 1.10, grain) * uBreeze.z * mix(0.75, 1.15, air.x);
    float eases = uBreeze.x * mix(0.15, -0.05, air.x); // how much harder it is here for a crest to break
    shadow *= 1.0 - 0.72 * air.y;
    normal = normalize(normal + vec3(-small.x, 0.0, -small.y));
    rough += small.z;
    w.eye = eye; w.far = far;

    // Its own colour: light that went down and came up again. A crest is thin, and the sun shines through it.
    float height = smoothstep(-1.5, 1.9, world.y - push.x * 0.5);
    vec3 water = mix(DEEP, CREST, height * height * 0.34);
    float through = pow(max(0.0, dot(eye, -normalize(SUN * vec3(1.0, 0.35, 1.0)))), 3.0) * smoothstep(0.45, 1.15, height + 0.9 * (1.0 - normal.y));
    water *= mix(1.0, mix(mix(1.16, 1.65, wide), mix(0.80, 0.66, wide), air.x), uBreeze.x) * (1.0 - 0.36 * air.y);
    w.body = water * (0.8 + 0.2 * shadow) + CREST * SUNLIGHT * 0.36 * through * (0.35 + 0.65 * shadow);

    // What stands in the water: the mean of eight looks. The waves bend them, the more the farther from her side, and spread them.
    // Here the depth counts as well as the way: under open waves she is hidden sooner.
    float aside = length(vec2(max(0.0, abs(own.y) - beam(clamp(own.x, -15.5, 15.0))), max(0.0, abs(own.x + 0.25) - 15.25)));
    vec3 seen = vec3(0.0), all = vec3(0.00001);
    if (aside < 16.0) {
        vec3 lean = mat3(viewMatrix) * vec3(broad.x, 0.0, broad.z); vec2 bent = uv - lean.xy * vec2(0.42, 0.75) * min(aside, 3.0) / far, turn = vec2(0.8, 0.6);
        for (int i = 0; i < 8; i++) {
            vec4 one = sunkAt(bent + turn * vec2(0.84, 1.50) * sqrt((float(i) + 0.5) / 8.0) * (0.03 + 0.11 * min(aside, 3.0)) / far, eye, world.y);
            vec3 left = exp(-(max(0.0, one.a - far) + 2.0 * max(0.0, world.y - cameraPosition.y + eye.y * one.a)) * THIRST / uClear) * smoothstep(-0.30, -0.05, one.a - far);
            seen += left * mix(one.rgb, dot(one.rgb, vec3(0.25, 0.55, 0.20)) * vec3(0.20, 0.50, 0.56), 1.0 - left.g); all += left; turn = SHADE_TURN * turn;
        }
    }
    w.sunk = seen / all; w.way = -uClear * log(min(all / 8.0, vec3(1.0)));

    // The mirror: 2 percent of the light when one looks straight down, all of it when one looks along the water.
    float graze = clamp(1.0 - dot(eye, normal), 0.0, 1.0); // 0: one looks straight down, 1: along the water
    float mirror = 0.02 + 0.98 * pow(graze, 5.0);
    w.mirror = mix(mirror, mirror * 0.80, smoothstep(0.0, 0.06, rough));
    vec3 up = reflect(-eye, normal);
    vec3 light = mix(sky(normalize(vec3(up.x, abs(up.y) + 0.02, up.z))), skySoft(up), smoothstep(0.004, 0.05, rough));
    light /= 1.0 + 0.45 * max(0.0, max(light.r, light.g) - 0.75); // the glow round the sun, or the water there would be one white patch
    vec4 her = mirrored(uv + vec2(normal.x, -normal.z) * vec2(1.0, 1.4) * 2.6 / max(far, 4.0));
    w.light = light * (1.0 - her.a) + her.rgb;
    // A gust makes the far sea rough, so it mirrors less and one looks into dark teal; and under a cloud there is less light to mirror. From up there one sees both as broad fields.
    w.mirror *= 1.0 - 0.46 * air.x * wide; w.light *= (1.0 - 0.45 * air.y * smoothstep(40.0, 200.0, far)) * (1.0 + 0.07 * uBreeze.x * wide);
    // So low over the water its light is golden. Far out, where the sparks are too small to be seen one by one, their mean is held back, or the road there would be one white field without a wave in it.
    float sparks = glint(normal, eye, rough); w.sun = SUNLIGHT * vec3(1.12, 1.00, 0.80) * sparks / (1.0 + 0.24 * sparks) * mix(1.0, 0.36, smoothstep(0.006, 0.045, rough)) * shadow;

    // Foam: where the waves squeeze the sheet together it breaks. It stays for a while after the crest has gone on.
    float squeeze = along.x * across.z - along.z * across.x + eases; // 1: not at all
    float foam = smoothstep(0.0, 0.34, uFoam - squeeze);
    for (int j = 1; j < 5; j++) {
        vec3 a, b; bend(drop, uTime - 0.55 * float(j), grain, ${FOAMING}, a, b);
        foam = max(foam, smoothstep(0.0, 0.34, uFoam - a.x * b.z + a.z * b.x - eases) * (1.0 - 0.19 * float(j)));
    }
    foam = max(foam, 0.34 * air.z * air.x);
    foam = min(foam * 0.92 + max(push.a, 0.75 * smoothstep(0.34, 0.75, push.x)), 0.80 + 0.12 * smoothstep(0.80, 1.25, uFoam));
    vec4 big = texture2D(tLace, drop * 0.118 + vec2(0.003, -0.004) * uTime), tiny = texture2D(tLace, drop.yx * 0.43 - vec2(0.006, 0.002) * uTime);
    w.foam = foam; w.bubbles = smoothstep(1.0 - foam, 1.0 - foam + 0.28, big.x * 0.72 + tiny.x * 0.28) * smoothstep(0.0, 0.12, foam);
    // In the shade it is lit by white clouds as well as by the blue sky; and where it is thick it stands higher, and brighter.
    vec3 cloud = skyAmbient(normal); cloud = mix(cloud, vec3(dot(cloud, vec3(0.25, 0.45, 0.30))), 0.62);
    w.white = WHITE * (SUNLIGHT * 0.52 * max(0.0, dot(normalize(normal + vec3(0.0, 0.6, 0.0)), SUN)) * shadow + 1.12 * cloud) * mix(0.60, 1.16, smoothstep(0.15, 0.85, big.x * 0.55 + tiny.x * 0.45)) * (0.80 + 0.30 * tiny.y);
    // Under the foam the water is full of air and turns milky green.
    w.milk = CREST * (0.30 * SUNLIGHT * SUN.y * shadow + 0.45 * skyAmbient(vec3(0.0, 1.0, 0.0)));
    return w;
}
/** The layers laid on each other. drop: where the water rests, in the sea. world: where it is now, beside the ship. grain: metres to a pixel there. shadow: 1 in the sun. uv: the place in the picture. */
vec3 paintWater(vec2 drop, vec3 world, float grain, float shadow, vec2 uv) {
    Water w = readWater(drop, world, grain, shadow, uv);
    vec3 water = mix(w.body, w.sunk, exp(-w.way / uClear)); // what one sees in it
    water = mix(water, w.light, w.mirror);                  // what it mirrors
    water += w.sun;                                         // the sun on it
    water = mix(water, w.milk, w.foam * 0.55 * (1.0 - w.bubbles));
    water = mix(water, w.white, w.bubbles * 0.94);
    // The air between us and the far sea.
    float air = 1.0 - exp(-pow(w.far / 2600.0, 1.25)); air = mix(air, 1.0, uBreeze.w * smoothstep(1500.0, 5200.0, w.far));
    return mix(water, skyRim(-w.eye), air);
}
`;
