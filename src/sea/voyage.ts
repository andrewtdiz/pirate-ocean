import { Vector2, Vector4 } from "three";
import { FIRST_HEADING, ISLES, REACH, toWorld } from "../world";
import { LIFTING, seaHeight } from "./waves";

/**
 * Her course. The ship stays at 0, 0 of the scene and the sea slides by under her, so the numbers in the shaders stay small.
 * Where she was is written down 60 times a second and kept for 45 seconds: her wake, her splashes and the camera all look back along it.
 */
/** Metres a second under full sail, and how much of that each degree a second of turning costs her. */
export const FAST = 8.0;
const DRAG = 0.045;
/** Degrees a second with the wheel hard over. A real galleon would take a minute for a turn; a game is no fun that way. */
const HARD = 12.5;
/** Seconds to lay the wheel over, and seconds until she answers. */
const WHEEL = 0.8, ANSWER = 0.45;
/** Her stern follows the course exactly, as the hind wheels of a cart do. Her middle is so many metres before it. */
export const STERN = 13;

const DEG = Math.PI / 180, STEP = 1 / 60, KEPT = 2700;
/** `time`: the second of the sea. `rudder`: -1 hard to port, 1 hard to starboard. `speed`: metres a second. */
export const voyage = { time: 250, rudder: 0, speed: FAST };

/** The log, a ring of the last KEPT steps: her middle (x, z), her heading (radians, from x toward z), how fast she turns (radians a second). */
const logX = new Float64Array(KEPT), logZ = new Float64Array(KEPT), logA = new Float64Array(KEPT), logW = new Float64Array(KEPT);
let begun = voyage.time, last = 0, sternX = 0, sternZ = 0, heading = 0, turn = 0;
function slot(n: number): number { return ((n % KEPT) + KEPT) % KEPT; }
function write(n: number): void { const i = slot(n); logX[i] = sternX + STERN * Math.cos(heading); logZ[i] = sternZ + STERN * Math.sin(heading); logA[i] = heading; logW[i] = turn; }
/** Puts her at a place of the sea, on a heading (degrees from x toward z), as if she had come straight on for 45 seconds. */
export function begin(x: number, z: number, degrees: number): void {
    begun = voyage.time; last = 0; heading = degrees * DEG; turn = 0; voyage.rudder = 0; voyage.speed = FAST;
    for (let n = 1 - KEPT; n <= 0; n++) { const way = n * STEP * FAST - STERN; sternX = x + way * Math.cos(heading); sternZ = z + way * Math.sin(heading); write(n); }
}
begin(0, 0, FIRST_HEADING);

const shores = ISLES.map((one): number[] => [...toWorld(one.east, one.south), one.size * REACH]);
/** Near an island the helmsman turns away by himself: how much of the wheel he takes (0 to 1), and which way he lays it. */
function shy(x: number, z: number, a: number): number[] {
    let much = 0, side = 0;
    for (const [ix, iz, reach] of shores) {
        const dx = ix - x, dz = iz - z, far = Math.hypot(dx, dz), ahead = (dx * Math.cos(a) + dz * Math.sin(a)) / Math.max(1, far), k = Math.max(0, Math.min(1, (reach + 75 - far) / 45)) * Math.max(0, Math.min(1, ahead * 3 + 0.4));
        if (k > much) { much = k; side = dz * Math.cos(a) - dx * Math.sin(a) > 0 ? -1 : 1; }
    }
    return [much, side];
}
/** Sails on for `dt` seconds. `wheel`: -1 to port, 1 to starboard. */
export function sail(dt: number, wheel: number): void {
    voyage.time += Math.min(dt, 0.1);
    while (begun + last * STEP < voyage.time) {
        const now = where(begun + last * STEP), [much, side] = shy(now.x, now.z, heading), wants = wheel * (1 - much) + side * much;
        voyage.rudder += Math.max(-STEP / WHEEL, Math.min(STEP / WHEEL, wants - voyage.rudder));
        turn += (voyage.rudder * HARD * DEG - turn) * (1 - Math.exp(-STEP / ANSWER));
        voyage.speed = FAST - DRAG * Math.abs(turn) / DEG;
        heading += turn * STEP;
        sternX += Math.cos(heading) * voyage.speed * STEP; sternZ += Math.sin(heading) * voyage.speed * STEP;
        last += 1; write(last);
    }
}

/** Which place of the sea is under her middle, her heading, and how fast she turns. */
export type Spot = { x: number; z: number; a: number; cos: number; sin: number; turn: number };
/** At second `t`. For a second that is still to come, as if she went on turning just as now. */
export function where(t: number): Spot {
    const u = (t - begun) / STEP;
    if (u >= last) {
        const i = slot(last), ahead = (u - last) * STEP, a = logA[i] + logW[i] * ahead, mid = logA[i] + logW[i] * ahead / 2, way = voyage.speed * ahead;
        const x = logX[i] - STERN * Math.cos(logA[i]) + Math.cos(mid) * way, z = logZ[i] - STERN * Math.sin(logA[i]) + Math.sin(mid) * way;
        return { x: x + STERN * Math.cos(a), z: z + STERN * Math.sin(a), a, cos: Math.cos(a), sin: Math.sin(a), turn: logW[i] };
    }
    const v = Math.max(last - KEPT + 1, u), n = Math.floor(v), k = v - n, i = slot(n), j = slot(n + 1), a = logA[i] + (logA[j] - logA[i]) * k;
    return { x: logX[i] + (logX[j] - logX[i]) * k, z: logZ[i] + (logZ[j] - logZ[i]) * k, a, cos: Math.cos(a), sin: Math.sin(a), turn: logW[i] + (logW[j] - logW[i]) * k };
}
/** How high the sea stands beside her: x metres before her middle, z to starboard of it. */
export function seaAt(s: Spot, x: number, z: number, t: number, many: number): number { return seaHeight(s.x + x * s.cos - z * s.sin, s.z + x * s.sin + z * s.cos, t, many); }

export const voyageU = {
    uTime: { value: voyage.time },
    /** Which place of the sea is under her: what lies at (x, z) of the scene is the place (x, z) + uHere of the sea. */
    uHere: { value: new Vector2(0, 0) },
};
export const VOYAGE = `
uniform float uTime;
uniform vec2 uHere;
`;
/** Her way for the shader that draws her wake: where her stern was GAP / 2, 1.5 GAP, 2.5 GAP ... seconds ago, seen from where she is now (metres before her middle, metres to starboard of it), and her heading then against her heading now (cos, sin). */
export const GAP = 0.065, RINGS = 340;
const trail: Vector4[] = []; for (let i = 0; i < RINGS; i++) { trail.push(new Vector4(0, 0, 1, 0)); }
export const trailU = { uTrail: { value: trail } };
/** Before every picture. */
export function tellCourse(): void {
    const t = voyage.time, now = where(t);
    voyageU.uTime.value = t; voyageU.uHere.value.set(now.x, now.z);
    for (let i = 0; i < RINGS; i++) {
        const s = where(t - GAP * (i + 0.5)), x = s.x - now.x, z = s.z - now.z, c = s.cos * now.cos + s.sin * now.sin, d = s.sin * now.cos - s.cos * now.sin;
        trail[i].set(x * now.cos + z * now.sin - STERN * c, z * now.cos - x * now.sin - STERN * d, c, d);
    }
}

/** How she lies: height in metres, pitch and roll in radians. */
export type Ride = { y: number; pitch: number; roll: number };
/** She is heavy and answers the sea so many seconds late. At 0 she would bob like a cork; at 0.65 her bow is still going down when the next crest comes, and she crashes into it. */
const LATE = 0.65;
/** How far a turn leans her outward: degrees for each degree a second. */
const HEEL = 0.66;
/** The water under her: four places round her hull each ask the sea how high it stands there. */
function lie(t: number): Ride {
    const s = where(t);
    const bow = seaAt(s, 13, 0, t, LIFTING), stern = seaAt(s, -13, 0, t, LIFTING);
    const port = seaAt(s, 0, -8, t, LIFTING), starboard = seaAt(s, 0, 8, t, LIFTING);
    return { y: (bow + stern + port + starboard) / 4, pitch: Math.atan2(bow - stern, 26), roll: Math.atan2(port - starboard, 16) };
}
/** How she rides: as the water lay a moment ago, the mean of three such moments, and leaning out of her turn. */
export function ride(t: number): Ride {
    const a = lie(t - LATE * 0.6), b = lie(t - LATE), c = lie(t - LATE * 1.4);
    let lean = 0; for (let i = 0; i < 6; i++) { lean -= where(t - 0.15 - 0.15 * i).turn / 6; }
    return { y: (a.y + b.y + c.y) / 3, pitch: (a.pitch + b.pitch + c.pitch) / 3, roll: (a.roll + b.roll + c.roll) / 3 + lean * HEEL };
}
