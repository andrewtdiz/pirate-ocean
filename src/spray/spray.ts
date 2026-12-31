import { InstancedBufferAttribute, InstancedMesh, NoColorSpace, PerspectiveCamera, PlaneGeometry, ShaderMaterial, Vector4 } from "three";
import { assets, scene } from "clay";
import { held } from "../sea/side";
import { Ride, Spot, VOYAGE, ride, seaAt, voyage, voyageU, where } from "../sea/voyage";
import { WAKE, wakeU } from "../sea/wake";
import { MANY, SPLASHING, wavesU } from "../sea/waves";
import { beam, HALF, RISE } from "../ship/lines";
import { SHADE, shadeU } from "../ship/shade";
import { SKY_LIGHT, skyU } from "../sky/sky";
import { SUN_GLSL } from "../sky/sun";
import { PATCHES, splashU } from "./foam";

/**
 * The splashes. The rule is in `closing`, `begun`, `splash` and `launch`.
 * All along her waterline there are places that ask, eight times a second, two things: does a crest stand here, and how fast do the water and her planks close? She is heavy, so her bow is still going down when the next crest comes up to meet it: there they close fast, and the water bursts, first at her stem and then along her side as the crest runs aft. In a trough nothing bursts, however fast she falls into it.
 * A burst is a fan of water, thrown up and out the harder the faster they closed. Every drop of it has its own push and falls as things fall. Nothing is remembered: from the second of the sea follow the bursts, and from a burst the place of each of its drops.
 */
/** Metres a second. Where a crest and her planks close faster than this, the water breaks and flies. */
const BURST = 2.0;
/** Metres over the still sea: from here on it is a crest. */
const CREST = 0.4;
/** The sea is asked at every whole multiple of so many seconds. */
const GRID = 0.12;
/** How long a burst is looked after. */
const LIFE = 3.2;

type Place = { x: number; z: number; outX: number; outZ: number; bow: number; force: number; head: number };
const step01 = (a: number, b: number, v: number): number => { const k = Math.max(0, Math.min(1, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
const fract = (v: number): number => v - Math.floor(v);
/** Forty places on each side of her: first starboard from the stern to the stem, then port. */
const PLACES: Place[] = [];
const ROW = 40, FROM = -14.6, STEP = 29.4 / (ROW - 1);
for (const side of [1, -1]) {
    for (let i = 0; i < ROW; i++) {
        const x = FROM + STEP * i, slope = (beam(x + 0.1) - beam(x - 0.1)) / 0.2, long = Math.hypot(1, slope);
        // Her bow meets the crest with all her weight; along her sides it only slaps.
        PLACES.push({ x, z: side * (beam(x) + 0.12), outX: -slope / long, outZ: side / long, bow: step01(3.5, 12.5, x), force: 0.40 + 0.60 * step01(5, 12, x), head: Math.exp(-(x - 11) * (x - 11) / 9) });
    }
}
/** Half her width at `x`, `y` over (or under) her waterline, as the model is built (models/ship/form.ts): the stem leans forward and the bow is fuller higher up. */
function half(x: number, y: number): number {
    const h = Math.max(-1.5, Math.min(2.4, y)), aft = -15.5 - 0.13 * h, fore = h > 0 ? 15 + 0.42 * h - 0.028 * h * h : 15 + 0.42 * h - 0.22 * h * h, u = Math.max(0, Math.min(1, (x - aft) / (fore - aft)));
    const full = h > 0 ? 2.5 + 1.5 * step01(0, 6, h) : 2.5 + 0.32 * h, slim = h > 0 ? 0.46 - 0.17 * step01(0, 3.6, h) : 0.46;
    return Math.max(0, HALF * (u > 0.52 ? 1 - Math.pow((u - 0.52) / 0.48, full) : 1 - slim * Math.pow((0.52 - u) / 0.52, 2.3)) * (1 + 0.045 * h));
}
/** At place `i` of her side: how high the water stands there, and how high it stands against her planks (measured from her waterline). `s`: which place of the sea is under her, `r`: how she rides. */
function meets(i: number, t: number, s: Spot, r: Ride): number[] {
    const p = PLACES[i], water = seaAt(s, p.x, p.z, t, SPLASHING);
    return [water, water - (r.y + p.x * Math.sin(r.pitch) - p.z * Math.sin(r.roll))];
}

type Burst = {
    /** The place at her side, and whether it is a piece of the lasting bow wave (and no burst at all). */
    place: number; curl: boolean;
    /** The second of the sea at which it began, and how old it is now. */
    born: number; age: number;
    /** How strong it is (0 to about 4), and for how long they close faster than BURST on a crest. */
    strength: number; long: number;
    /** Where it leaves the hull, the push of its middle, and along the hull as wide as it is. */
    from: number[]; push: number[]; along: number[];
    seed: number;
};
const rows = new Map<number, Float32Array>(), born = new Map<number, Burst[]>();
/** The answers of a tick never change, so they are kept: for every place how high the water stands, and then for every place how high it stands against her planks. */
function row(k: number): Float32Array {
    const old = rows.get(k); if (old !== undefined) { return old; }
    const t = k * GRID, r = ride(t), s = where(t), n = PLACES.length, all = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { const m = meets(i, t, s, r); all[i] = m[0]; all[n + i] = m[1]; }
    rows.set(k, all); return all;
}
function water(i: number, k: number): number { return row(k)[i]; }
function against(i: number, k: number): number { return row(k)[PLACES.length + i]; }
function closing(i: number, k: number): number { return (against(i, k) - against(i, k - 1)) / GRID; }
/** Over 0 where it bursts: on a crest, and faster than BURST. */
function over(i: number, k: number): number { return Math.min(closing(i, k) - BURST, 4 * (water(i, k) - CREST)); }
/** The water that she pushes up at her sides (wake.ts). */
function swell(x: number): number { return 0.62 * step01(3, 13.5, x) + 0.22 * step01(-9, -15, x); }
/** Waves are not equally steep all along: here a crest hits with all its weight, some metres farther it only brushes by. A number from 0 to 1 for each place of the sea. */
function weight(x: number): number {
    const n = Math.floor(x / 6.5), u = x / 6.5 - n, k = u * u * (3 - 2 * u), dice = (i: number): number => fract(Math.sin(i * 127.1) * 43758.5453);
    return step01(0.12, 0.62, dice(n) * (1 - k) + dice(n + 1) * k);
}
/** Where the water touches the planks at place `i` of her side: x, y, z. (Her hull has pushed it down there: side.ts.) */
function touch(i: number, t: number): number[] {
    const p = PLACES[i], r = ride(t), line = r.y + p.x * Math.sin(r.pitch) - p.z * Math.sin(r.roll), high = held(seaAt(where(t), p.x, p.z, t, SPLASHING) + swell(p.x) * 0.8 - line), water = line + high;
    return [p.x - high * Math.sin(r.pitch), water, (p.z > 0 ? 1 : -1) * (half(p.x, Math.max(0, high - RISE) + 1.3) + 0.22) + high * Math.sin(r.roll)];
}
/** `closes`: how fast they closed, metres a second. `curl`: it is the bow wave, which comes with every crest that her stem cuts, and `closes` says how full it is. */
function launch(i: number, t: number, id: number, closes: number, long: number, wide: number, curl: boolean): Burst {
    const p = PLACES[i], at = touch(i, t);
    // The faster they closed, the harder it is thrown: over the rail at her bow, to the gunports along her sides.
    const force = p.force * closes * (0.82 + 0.18 * weight(p.x + where(t).x));
    const up = curl ? 2.6 + 1.6 * closes : Math.min(16, 1.2 + 1.85 * force), out = 0.6 + (curl ? 0.56 : 0.30 + 0.17 * p.bow) * up;
    return {
        place: i, curl, born: t, age: 0, strength: curl ? closes : Math.min(4, force / 2.2), long,
        from: [at[0], at[1] - 0.05, at[2]],
        // Out from the planks and up; from her shoulder forward as well. And since she sails away from under it, it falls behind.
        push: [p.outX * out + 0.11 * p.head * up - (curl ? 0.42 : 0.34 - 0.18 * p.bow) * voyage.speed, up, p.outZ * out],
        along: [-p.outZ * wide, 0, p.outX * wide], seed: fract(id * 0.7548777),
    };
}
/** At place `i` it has just begun to burst, between the ticks `k - 1` and `k`. */
function splash(i: number, k: number, all: Burst[]): void {
    // When exactly? And how fast do they close, before it is over?
    const a = over(i, k - 1), b = over(i, k), at = (k - 1 + a / Math.min(-0.0001, a - b)) * GRID;
    let most = closing(i, k), j = k;
    while (j < k + 6 && over(i, j + 1) > 0) { j += 1; most = Math.max(most, closing(i, j)); }
    all.push(launch(i, at, k * 100 + i, most, Math.max(0.22, Math.min(0.55, (j - k + 0.6) * GRID)), STEP * 1.5, false));
}
/** All bursts that begin in the tick before `k`. */
function begun(k: number): Burst[] {
    const old = born.get(k); if (old !== undefined) { return old; }
    const all: Burst[] = [];
    for (let i = 0; i < PLACES.length; i++) {
        if (over(i, k - 1) > 0) { continue; } // there it flies already
        const crest = water(i, k) > CREST;
        const closes = closing(i, k);
        if (crest && closes > BURST) {
            splash(i, k, all);
        }
    }
    // The bow wave: white water that curls off both sides of the stem where it cuts a crest, fuller the deeper she is in it.
    for (const i of [ROW - 3, ROW * 2 - 3]) {
        const full = step01(-0.2, 1.4, against(i, k)) * step01(-0.5, 0.7, water(i, k)); if (full < 0.05) { continue; }
        all.push(launch(i, k * GRID, k * 100 + 80 + (i < ROW ? 0 : 1), full, GRID * 1.6, 3.1, true));
    }
    // What is long over is forgotten.
    rows.delete(k - 90); born.delete(k - 90);
    born.set(k, all); return all;
}
/** The bursts that are in the air at second `t` of the sea. */
function living(t: number): Burst[] {
    const list: Burst[] = [], last = Math.ceil(t / GRID);
    // (The list of a tick holds what began before it, so the last one may begin after now.)
    for (let k = last - Math.ceil(LIFE / GRID); k <= last; k++) {
        for (const b of begun(k)) {
            const age = t - b.born;
            // Until its last drop is down, and the mist of a great one gone.
            if (age >= 0 && age < Math.min(LIFE, b.long + Math.max(0.2 + 0.23 * b.push[1], b.strength > 0.9 && !b.curl ? 2.0 : 0))) { list.push({ ...b, age }); }
        }
    }
    return list;
}

/** How many bursts can be in the picture, and how many drops, pieces of torn water and puffs of mist each has. */
const MOST = 128, DROPS = 640, TORN = 110, MIST = 10;
let seed = 11;
function chance(): number { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
/** Four numbers by chance for every drop, the same in each burst; and to which burst it belongs, and the how manieth it is of it. */
function throwDice(many: number): Float32Array[] {
    const one = new Float32Array(many * 4); for (let i = 0; i < one.length; i++) { one[i] = chance(); }
    const dice = new Float32Array(many * MOST * 4), whose = new Float32Array(many * MOST * 2);
    for (let b = 0; b < MOST; b++) {
        dice.set(one, b * many * 4);
        for (let i = 0; i < many; i++) { whose[(b * many + i) * 2] = b; whose[(b * many + i) * 2 + 1] = i; }
    }
    return [one, dice, whose];
}
const drops = throwDice(DROPS), torn = throwDice(TORN), mist = throwDice(MIST);

const list: Vector4[] = []; for (let i = 0; i < MOST * 3; i++) { list.push(new Vector4(0, -99, 0, -1)); }
const picture = assets.texture("assets/textures/spray.png"); picture.colorSpace = NoColorSpace; picture.anisotropy = 4;
const inner = {
    ...wavesU, ...voyageU, ...wakeU, ...shadeU, skyRound: skyU.skyRound,
    uBurst: { value: list }, tTorn: { value: picture },
    /** How large a pixel is, one metre away. */
    uPixel: { value: 0.001 },
};

/** The way of a drop. */
const FLY = `
uniform vec4 uWaves[${MANY}];
uniform vec4 uBurst[${MOST * 3}];
uniform float uPixel;
attribute vec4 dice;  // four numbers by chance
attribute vec2 whose; // to which burst it belongs, and which of its drops it is
varying vec2 vAt;
varying vec4 vHow;
varying vec3 vWorld;
varying vec3 vFacing;
varying vec3 vSun;
varying float vShade;
${SUN_GLSL}
${VOYAGE}
${WAKE}
${SHADE}
/** How high the water stands beside the ship: the longest waves will do. */
float surface(vec2 at) {
    vec2 here = at + uHere, p = here; float y = 0.0;
    for (int k = 0; k < 3; k++) {
        vec2 off = vec2(0.0); y = 0.0;
        for (int i = 0; i < 24; i++) {
            vec4 wave = uWaves[i]; float high = wave.w, phase = dot(wave.xy, p) * wave.z - sqrt(9.81 * wave.z) * uTime;
            y += high * sin(phase); off += wave.xy * high * cos(phase);
        }
        p += (here - p - off) * 0.85;
    }
    return giveWay(at, y + wake(at).x);
}
/** Where a drop leaves the hull, how it is pushed, how much later than the first of its burst, and which of its tongues it belongs to (a number by chance). a, b, c: the three rows of the burst. */
void leave(vec4 a, vec4 b, vec4 c, vec4 d, out vec3 from, out vec3 push, out float late, out float own) {
    // Water is thrown in tongues: two to a burst, each with a strength and a lean of its own.
    float n = d.x * 2.0, tongue = floor(n), across = fract(n) - 0.5, wide = length(c.xy); across *= 0.5 + abs(across);
    own = fract(tongue * 0.618034 + c.w * 1.37);
    vec3 along = vec3(c.x, 0.0, c.y) / max(wide, 0.001), e = fract(d.yzw * 17.31 + d.zwx * 5.7) - 0.5;
    late = d.w * c.z;
    from = a.xyz + along * wide * ((tongue + 0.5) / 2.0 - 0.5 + across * 0.8) + vec3(0.0, 0.9 * late, 0.0);
    float fast = (0.26 + 0.74 * sqrt(d.y)) * (0.58 + 0.56 * own) * (1.0 - 0.24 * d.w);
    push = b.xyz * fast + along * (across * 1.6 + (fract(own * 7.31) - 0.5) * 0.42 * b.y * fast) + e * length(b.xyz) * (0.07 + 0.22 * d.y * d.y * d.y);
}
/** How much sun gets through to a drop: the splash shades itself, and each of its tongues the next. */
float sunny(vec3 p, vec4 a, vec4 b, float own) {
    vec3 mid = a.xyz + b.xyz * 0.55 * a.w - vec3(0.0, 4.905 * a.w * a.w, 0.0);
    return smoothstep(-1.15, 1.05, dot(p - mid, SUN) / (0.45 + 0.30 * length(b.xyz) * min(a.w, 1.0)) + 1.1 * (own - 0.5));
}
vec4 shuffled(float s) { return fract(dice + s * vec4(1.0, 3.7, 7.3, 5.1)); }
const vec4 NOWHERE = vec4(2.0, 2.0, 2.0, 1.0);
`;
/** How thrown water is lit. Where it is thick it is full of air and white, as the foam is; where it is thin it is glass, in the green of the sea, and shines against the sun. */
const LIT = `
varying vec2 vAt;
varying vec4 vHow;
varying vec3 vWorld;
varying vec3 vFacing;
varying vec3 vSun;
varying float vShade;
uniform vec4 uBow;
${SKY_LIGHT}
/** The light that comes from all round: in white water it wanders from drop to drop, so it is less blue than the sky. */
vec3 allRound(vec3 facing) { vec3 c = skyAmbient(facing); return 1.55 * mix(c, vec3(dot(c, vec3(0.25, 0.45, 0.30))), 0.45); }
/** The ship's shadow is not black in it. And her sails let the sun through to it: on her starboard side only the hull stands in its way, and what flies higher or farther out than the shadow of her rail is lit. */
float sunlit(float through) {
    float over = smoothstep(-1.1, 1.3, vWorld.y - 7.8 + 0.72 * dot(vWorld.xz, vec2(-uBow.y, uBow.x)));
    return mix(0.24, 1.0, max(vShade, 0.85 * over)) * mix(0.25, 1.0, through);
}
const vec3 PALE = vec3(0.30, 0.59, 0.11);
vec3 white(vec3 facing, float day, float sun) { return mix(SUNLIGHT, vec3(dot(SUNLIGHT, PALE)), 0.30) * 0.60 * day * sun + allRound(facing) * (0.62 + 0.52 * day); }
`;
const END = `
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
`;
const PLACE = `
    vShade = shadeQuick(vWorld);
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
`;

/** Single drops: from near one sees that they are beads of clear water. */
const DROP = [`
${FLY}
void main() {
    int row = int(whose.x + 0.5) * 3;
    vec4 a = uBurst[row], b = uBurst[row + 1], c = uBurst[row + 2], d = shuffled(c.w);
    vec3 from, push, gravity = vec3(0.0, 9.81, 0.0); float late, own;
    leave(a, b, c, d, from, push, late, own);
    float age = a.w - late;
    vec3 drop = from + push * age
        - 0.5 * gravity * age * age;

    float share = whose.y / ${DROPS.toFixed(1)}, part = clamp(0.12 + 0.36 * b.w, 0.0, 1.0) - share;
    bool there = age > 0.0 && drop.y > surface(drop.xz) - 0.02 && part > 0.0;
    vec3 speed = push - gravity * age, eye = cameraPosition - drop; float far = length(eye); eye /= max(far, 0.01);
    vec3 side = cross(speed, eye); side /= max(length(side), 0.0001); vec3 head = cross(eye, side);
    float size = fract(d.x * 91.7 + d.z * 13.3), wide = 0.0045 + 0.011 * size * size + 0.030 * pow(size, 12.0);
    // Never thinner than a pixel can show: then it is fainter instead.
    float least = 0.85 * uPixel * far, seen = min(1.0, wide / least); wide = max(wide, least);
    float long = wide * (1.0 + 0.5 * fract(size * 37.0)) + length(speed) * 0.0026;
    vAt = position.xy; vFacing = side; vSun = vec3(wide / (uPixel * far), size, sunny(drop, a, b, own));
    vHow = vec4(seen * seen * smoothstep(0.25, 0.9, far) * smoothstep(0.0, 0.05, part), 0.0, 0.0, 0.0);
    vWorld = drop + side * wide * position.x + head * long * position.y;
    ${PLACE}
    if (!there) gl_Position = NOWHERE;
}`, `
${LIT}
void main() {
    float r = length(vAt), full = 1.0 - smoothstep(0.55, 1.0, r), sun = sunlit(vSun.z);
    vec3 eye = normalize(cameraPosition - vWorld), side = normalize(vFacing), n = normalize(side * vAt.x + cross(eye, side) * vAt.y + eye * sqrt(max(0.03, 1.0 - r * r)));
    vec3 c = white(n, clamp(0.55 + 0.75 * dot(n, SUN), 0.0, 1.3), sun) * 1.12;
    // Large ones are glass: the world stands in them upside down, the sky is mirrored at their rim, and the sun is a point in front and a glow behind.
    float glass = smoothstep(2.2, 5.0, vSun.x); vec3 back = reflect(-eye, n), through = normalize(-0.62 * eye - n);
    vec3 bead = 0.16 * c + skySoft(through) * 0.95 + skySoft(back) * (0.03 + 0.97 * pow(1.0 - max(dot(n, eye), 0.0), 4.0)) + SUNLIGHT * sun * (3.2 * pow(max(dot(back, SUN), 0.0), 90.0) + 0.9 * pow(max(dot(through, SUN), 0.0), 10.0));
    c = mix(c, bead, glass);
    gl_FragColor = vec4(c, full * vHow.x * 0.96);
    ${END}
}`];
/** Torn water: closed sheets at first, which tear into nets, threads and drops while they fly. */
const PIECE = [`
${FLY}
void main() {
    int row = int(whose.x + 0.5) * 3;
    vec4 a = uBurst[row], b = uBurst[row + 1], c = uBurst[row + 2], d = shuffled(c.w);
    vec3 from, push, gravity = vec3(0.0, 9.81, 0.0); float late, own;
    leave(a, b, c, vec4(d.x, d.y * 0.92, d.z, d.w), from, push, late, own);
    float age = a.w - late;
    vec3 drop = from + push * age
        - 0.5 * gravity * age * age;

    float share = whose.y / ${TORN.toFixed(1)}, flight = 2.0 * push.y / 9.81 + 0.25, done = age / flight;
    float part = clamp(0.16 + 0.34 * b.w, 0.0, 1.0) - share;
    bool there = age > 0.0 && done < 1.25 && part > 0.0;
    vec3 speed = push - gravity * age, eye = cameraPosition - drop; float far = length(eye); eye /= max(far, 0.01);
    vec3 side = cross(speed, eye); side /= max(length(side), 0.0001); vec3 head = cross(eye, side);
    float lean = (d.z - 0.5) * mix(1.1, 0.35, d.y), turn = sin(lean), stay = cos(lean); vec3 s = side * stay + head * turn; head = head * stay - side * turn;
    float wide = (0.13 + 0.40 * fract(d.z * 7.7) * fract(d.z * 7.7)) * (0.62 + 0.20 * b.w) * (0.70 + 1.3 * min(age, 1.2)) * (1.0 - 0.32 * d.y * d.y), long = wide * (1.25 + 0.10 * length(speed));
    vWorld = drop + s * wide * position.x + head * long * position.y + eye * wide * 0.6;
    float quarter = floor(d.w * 3.999), flip = d.y > 0.5 ? 1.0 : -1.0;
    vAt = (vec2(position.x * 0.5 * flip, position.y * 0.5) + 0.5 + vec2(mod(quarter, 2.0), floor(quarter * 0.5))) * 0.5;
    // How far it is torn, how it fades, how high over the water this corner is; which way the sun lies in its picture, and how much of it gets here.
    vHow = vec4(0.10 + 0.14 * d.y * d.y + 0.54 * pow(clamp(done, 0.0, 1.0), 0.7), smoothstep(0.0, 0.05, age) * smoothstep(0.0, 0.10, part) * (1.0 - smoothstep(0.85, 1.20, done)) * smoothstep(0.8, 2.6, far), vWorld.y - surface(drop.xz), fract(d.x * 31.7 + d.w * 11.3));
    vSun = vec3(dot(SUN, s) * flip, dot(SUN, head), sunny(vWorld, a, b, own));
    vFacing = normalize(eye * 0.6 + vec3(b.x, 0.0, b.z) * 0.08 + vec3(0.0, 0.5, 0.0) + s * position.x * 0.5 + head * position.y * 0.4);
    ${PLACE}
    if (!there) gl_Position = NOWHERE;
}`, `
uniform sampler2D tTorn;
${LIT}
void main() {
    vec4 water = texture2D(tTorn, vAt); float deep = water.r - vHow.x;
    float full = smoothstep(0.0, 0.10 + 0.16 * vHow.x, deep) * vHow.y * smoothstep(-0.12, 0.12, vHow.z);
    if (full < 0.004) { gl_FragColor = vec4(0.0); return; }
    // Where it falls away toward the sun it is lit, behind every fold it is not.
    vec4 next = texture2D(tTorn, vAt + vSun.xy * 0.011);
    float day = clamp(0.52 + 1.5 * (water.g - next.g) + 1.1 * (water.r - next.r) + 0.5 * (water.g - 0.5), 0.0, 1.35), low = smoothstep(-0.3, 1.6, vHow.z);
    float sun = sunlit(vSun.z) * (0.55 + 0.45 * low), thick = smoothstep(0.03, 0.26, deep);
    vec3 facing = normalize(vFacing), eye = normalize(cameraPosition - vWorld);
    vec3 foam = white(facing, day, sun) * (0.80 + 0.20 * low) * (0.86 + 0.28 * vHow.w);
    float against = pow(max(0.0, -dot(eye, SUN)), 3.0);
    vec3 glass = vec3(0.09, 0.36, 0.38) * (SUNLIGHT * 0.45 * sun + 1.4 * allRound(facing)) + 0.28 * skySoft(reflect(-eye, facing)) + SUNLIGHT * sun * (0.10 + 1.1 * against);
    vec3 c = mix(glass, foam, thick);
    gl_FragColor = vec4(c, full * mix(0.42, 0.94 - 0.25 * vHow.x, thick));
    ${END}
}`];
/** Mist: what is too fine to fall. The wind takes it. */
const HAZE = [`
${FLY}
void main() {
    int row = int(whose.x + 0.5) * 3;
    vec4 a = uBurst[row], b = uBurst[row + 1], c = uBurst[row + 2], d = shuffled(c.w);
    vec3 from, push; float late, own; leave(a, b, c, d, from, push, late, own);
    float age = a.w - late, slowed = (1.0 - exp(-2.4 * max(age, 0.0))) / 2.4;
    vec3 drop = from + push * vec3(0.9, 0.55 + 0.4 * d.y, 0.9) * slowed + vec3(-2.2, -0.10, 1.2 * sign(b.z)) * max(age, 0.0);
    bool there = age > 0.0 && whose.y / ${MIST.toFixed(1)} < clamp(0.5 * b.w - 0.40, 0.0, 1.0);
    vec3 eye = cameraPosition - drop; float far = length(eye); eye /= max(far, 0.01); vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), eye)), head = cross(eye, side);
    float lean = d.z * 6.2832, turn = sin(lean), stay = cos(lean); vec3 s = side * stay + head * turn; head = head * stay - side * turn;
    float wide = (0.55 + 0.6 * d.w) * (0.6 + 0.25 * b.w) * (0.7 + 1.5 * max(age, 0.0));
    vWorld = drop + s * wide * position.x + head * wide * position.y + eye * wide * 0.5;
    float quarter = floor(d.y * 3.999);
    vAt = (position.xy * 0.5 + 0.5 + vec2(mod(quarter, 2.0), floor(quarter * 0.5))) * 0.5;
    vHow = vec4(0.0, 0.060 * smoothstep(0.0, 0.25, age) * exp(-1.9 * max(age, 0.0)) * (1.0 - smoothstep(1.1, 1.8, age)) * smoothstep(2.0, 6.0, far), vWorld.y - surface(drop.xz), 0.0);
    vFacing = normalize(eye * 0.4 + vec3(0.0, 0.8, 0.0)); vSun = vec3(0.0, 0.0, sunny(vWorld, a, b, 0.5));
    ${PLACE}
    if (!there) gl_Position = NOWHERE;
}`, `
uniform sampler2D tTorn;
${LIT}
void main() {
    float sun = sunlit(vSun.z), full = texture2D(tTorn, vAt).b * vHow.y * smoothstep(-0.1, 0.5, vHow.z) * (0.3 + 0.7 * min(1.0, 1.6 * sun));
    vec3 c = white(normalize(vFacing), 0.8, 0.8 * sun);
    gl_FragColor = vec4(c, full);
    ${END}
}`];
function cloud(name: string, code: string[], given: Float32Array[], order: number): InstancedMesh {
    const g = new PlaneGeometry(2, 2);
    g.setAttribute("dice", new InstancedBufferAttribute(given[1], 4)); g.setAttribute("whose", new InstancedBufferAttribute(given[2], 2));
    const m = new InstancedMesh(g, new ShaderMaterial({ uniforms: inner, transparent: true, depthWrite: false, vertexShader: code[0], fragmentShader: code[1] }), given[2].length / 2);
    m.name = name; m.frustumCulled = false; m.renderOrder = order; scene.add(m);
    return m;
}
const clouds = [cloud("Mist", HAZE, mist, 20), cloud("Torn water", PIECE, torn, 21), cloud("Drops", DROP, drops, 22)];

type Patch = { x: number; z: number; wide: number; left: number };
/** What the bursts of the last seconds have left on the water: it lies where they came down, and stays behind with the sea. */
function leaveFoam(t: number): void {
    const all: Patch[] = [], last = Math.ceil(t / GRID), here = where(t);
    for (let k = last - Math.ceil(8 / GRID); k <= last; k++) {
        for (const b of begun(k)) {
            if (b.curl || b.strength < 0.35) { continue; }
            const flight = 1.3 * b.push[1] / 9.81, old = t - b.born - flight * 0.45; if (old <= 0) { continue; }
            const left = Math.min(0.95, b.strength * 0.42) * step01(0, flight * 0.6, old) * Math.exp(-old / 3.4) * (1 - step01(5.5, 7.4, old));
            if (left <= 0.03) { continue; }
            // Where it came down, beside her as she lay then; and since then the sea has slid on under her.
            const then = where(b.born + flight * 0.6), x = b.from[0] + b.push[0] * flight * 0.6, z = b.from[2] + b.push[2] * flight * 0.55;
            all.push({ x: x * then.cos - z * then.sin - (here.x - then.x), z: x * then.sin + z * then.cos - (here.z - then.z), wide: 0.65 + 0.25 * b.strength + 0.20 * old, left });
        }
    }
    all.sort((a: Patch, b: Patch): number => b.left - a.left);
    // If there are too many, all of them lose what the first one has that finds no room: so none of them ever blinks.
    const over = all.length > PATCHES ? all[PATCHES].left : 0, list = splashU.uSplash.value;
    for (let i = 0; i < PATCHES; i++) { if (i < all.length) { const p = all[i]; list[i].set(p.x, p.z, p.wide, p.left - over); } else { list[i].set(0, 0, 1, 0); } }
}

/** Before every picture: which bursts are in the air, the farthest first. `lines`: how many lines the picture has. */
export function updateSpray(camera: PerspectiveCamera, lines: number): void {
    const t = voyage.time; let all = living(t);
    // If there are too many, the least are left out, and those next to them are smaller, so that none blinks.
    if (all.length > MOST) {
        const dear = (b: Burst): number => (b.strength + 0.2) * (LIFE + 0.3 - b.age);
        all.sort((a: Burst, b: Burst): number => dear(b) - dear(a)); const least = dear(all[MOST]); all.length = MOST;
        all = all.map((b: Burst): Burst => ({ ...b, strength: b.strength * Math.min(1, (dear(b) - least) * 3) }));
    }
    // They are worked out along her and across her; in the scene they stand as she lies now.
    const s = where(t), turn = (v: number[]): number[] => [v[0] * s.cos - v[2] * s.sin, v[1], v[0] * s.sin + v[2] * s.cos];
    all = all.map((b: Burst): Burst => ({ ...b, from: turn(b.from), push: turn(b.push), along: turn(b.along) }));
    const ex = camera.position.x, ey = camera.position.y, ez = camera.position.z, far = (b: Burst): number => Math.hypot(b.from[0] - ex, b.from[1] - ey, b.from[2] - ez);
    all.sort((a: Burst, b: Burst): number => far(b) - far(a));
    for (let i = 0; i < all.length; i++) {
        const b = all[i];
        list[i * 3].set(b.from[0], b.from[1], b.from[2], b.age); list[i * 3 + 1].set(b.push[0], b.push[1], b.push[2], b.strength); list[i * 3 + 2].set(b.along[0], b.along[2], b.long, b.seed);
    }
    clouds[0].count = all.length * MIST; clouds[1].count = all.length * TORN; clouds[2].count = all.length * DROPS;
    for (const c of clouds) { c.visible = all.length > 0; }
    inner.uPixel.value = 2 * Math.tan(camera.fov * Math.PI / 360) / Math.max(1, lines);
    leaveFoam(t);
}
