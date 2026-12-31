/**
 * Where things lie. Metres, x and z as in the scene: x is 84 degrees on the compass, because the sun and the painted sky are fixed to these axes. The ship sets out from 0, 0.
 */
const COMPASS = 84;
/** Her heading when she sets out, in degrees from x toward z. On the compass that is 55. */
export const FIRST_HEADING = -29;

const DEG = Math.PI / 180, SIN = Math.sin(COMPASS * DEG), COS = Math.cos(COMPASS * DEG);
/** To the map's axes: metres east, metres south. */
export function toMap(x: number, z: number): number[] { return [x * SIN + z * COS, -x * COS + z * SIN]; }
/** And back. */
export function toWorld(east: number, south: number): number[] { return [east * SIN - south * COS, east * COS + south * SIN]; }
/** A heading in radians, as `voyage.ts` has it, in degrees clockwise from north. */
export function onCompass(a: number): number { return ((COMPASS + a / DEG) % 360 + 360) % 360; }

/** An island: metres east and south of where she sets out, how large it is, and by how many degrees it is turned (they are all the same model, seen from other sides). Map and sea are both made from this list. */
export type Isle = { east: number; south: number; size: number; turn: number };
export const ISLES: Isle[] = [
    { east: 459, south: -321, size: 1.0, turn: 0 }, // the first is the one she steers for: 560 m dead ahead
    { east: -115, south: -300, size: 1.5, turn: 115 },
    { east: 300, south: 225, size: 0.8, turn: 215 },
    { east: -60, south: 155, size: 0.6, turn: 300 },
];
/** Metres from the middle of an island of size 1 to its outermost rock. */
export const REACH = 92;
