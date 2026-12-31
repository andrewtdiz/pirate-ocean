import { Matrix4, Vector3 } from "three";
import * as s from "clay/modeling";
import { Bin, clamp, Dice, lift, mix, net, smooth, TAU, tint } from "../ship/kit";
import type { Corner, Stamp, Touch } from "../ship/kit";

/**
 * Rock, ground and surf of the island. Its own space: metres, X to the right in the picture, Y up, Z toward the ship, y = 0 the still sea.
 */
const LIGHT = tint(0x9b9184), DARK = tint(0x44423f), RUST = tint(0x7f6650), WET = tint(0x2b2a29), MOSS = tint(0x3c5128);
const LEAF = tint(0x35522b), DEEP = tint(0x14281a), LIME = tint(0x56652b), GRASS = tint(0x72824a), SAND = tint(0xcfc3a9), DAMP = tint(0x9b896f);
function set(c: Corner, a: number[], b: number[], k: number): void { c.r = mix(a[0], b[0], k); c.g = mix(a[1], b[1], k); c.b = mix(a[2], b[2], k); }
function over(c: Corner, b: number[], k: number): void { c.r = mix(c.r, b[0], k); c.g = mix(c.g, b[1], k); c.b = mix(c.b, b[2], k); }

/** Bands of light and dark stone, a rusty one here and there, green wherever something can hold on, dark and wet at the foot. `green`: how much grows on it. */
function stone(green: number, seed: number): Touch {
    return (c: Corner): void => {
        const band = s.noise(c.x / 26, c.y / 3.4, c.z / 26, seed), spot = s.noise(c.x / 7, c.y / 11, c.z / 7, seed + 3);
        set(c, DARK, LIGHT, clamp(0.62 + band * 0.55 + spot * 0.45, 0, 1)); over(c, RUST, clamp(s.noise(c.x / 18, c.y / 8, c.z / 18, seed + 7) * 1.3 - 0.35, 0, 0.5));
        const holds = smooth(0.30, 0.62, c.ny + 0.30 * s.noise(c.x / 6, c.y / 6, c.z / 6, seed + 9) + green * 0.25 * (1 - c.y / 60)) * green;
        over(c, MOSS, holds); over(c, DEEP, holds * clamp(spot, 0, 0.6));
        over(c, WET, smooth(3.2, 0.6, c.y) * 0.85);
        c.u = 1; c.v = holds > 0.5 ? 1 : 0;
    };
}

/** A pillar of rock with flat, broken sides and a slanting top: x, z, how high its top stands, how thick it is. `lean`: how far the top stands beside the foot (x, z). */
export type Pillar = { x: number; z: number; top: number; wide: number; lean: number[]; green: number };
let made = 0;
export function pillar(bin: Bin, q: Pillar, foot: number, d: Dice): void {
    made += 1; const sides = 6, points: Vector3[] = [], first = d.of(0, 6), high = q.top - foot, slant = d.of(0, 6);
    // [height, thickness]: it draws in a little, then breaks off to its top.
    for (const [up, thick, loose] of [[0, 1.12, 0.10], [0.42, 1.0, 0.16], [0.78, 0.68, 0.20], [0.98, 0.26, 0.30]]) {
        for (let i = 0; i < sides; i++) {
            const a = first + (i + d.of(-0.28, 0.28)) / sides * TAU + up * 0.5, r = q.wide * thick * d.of(1 - loose, 1 + loose), y = foot + high * (up + (up > 0.5 ? 0.09 * Math.cos(a - slant) * up : 0)), bent = up * up;
            points.push(new Vector3(q.x + Math.cos(a) * r + q.lean[0] * bent, -(q.z + Math.sin(a) * r + q.lean[1] * bent), y));
        }
    }
    // The modeller stands on its x and y: hence the turned z above.
    const part = s.hull("pillar" + made, points);
    s.displace(part, Math.min(1.5, q.wide * 0.17), Math.max(3, q.wide * 0.72), { noise: "ridged", octaves: 2, seed: made, step: Math.max(2.4, high / 11) }); s.shade(part, 20);
    bin.add(lift(part), LIGHT, undefined, stone(q.green, made));
}

/** The shore: how far out from the middle it lies in direction (cos, sin), 1 on average. */
function shore(ca: number, sa: number): number { return 1 + 0.17 * s.noise(ca * 1.3 + 4, 0.5, sa * 1.3, 21) + 0.07 * s.noise(ca * 4.2, 2.5, sa * 4.2 + 9, 22); }
const WIDE = 60, DEEP_BY = 37;
function hump(x: number, z: number, a: number, b: number, c: number, d: number): number { return Math.exp(-(x - a) * (x - a) / (c * c) - (z - b) * (z - b) / (d * d)); }
/** How high the ground stands, and whether trees grow there: r is 0 in the middle and 1 on the shore. The beach is widest to the right in front. */
function ground(x: number, z: number, r: number): number[] {
    const bay = smooth(4, 34, x) * smooth(-8, 12, z), edge = mix(0.95, 0.87, bay), beach = mix(2.4, 3.4, bay);
    const sand = r > 1 ? (1 - r) * 32 : beach * Math.pow((1 - r) / (1 - edge), 0.8), inland = smooth(edge + 0.02, edge - 0.26, r);
    const trees = smooth(edge + 0.01, edge - 0.05, r), hills = 5 + 19 * hump(x, z, 25, -4, 19, 20) + 9 * hump(x, z, 44, -6, 12, 16) + 8 * hump(x, z, -16, 0, 30, 24);
    return [(r > edge ? sand : beach) + inland * hills + trees * (2.8 + 4.4 * s.noise(x / 6.2, 1.5, z / 6.2, 31, "cells") + 1.8 * s.noise(x / 11, 4, z / 11, 32)), trees];
}
/** The same for any place: how far out it lies is found first. */
function groundBy(x: number, z: number): number[] {
    const l = Math.hypot(x / WIDE, z / DEEP_BY), m = Math.max(l, 0.001); return ground(x, z, l / shore(x / WIDE / m, z / DEEP_BY / m));
}
export function groundAt(x: number, z: number): number { return groundBy(x, z)[0]; }
export function land(bin: Bin): void {
    const n = 128, k = 34;
    bin.add(net((i: number, j: number, o: Vector3): void => {
        const a = -i / n * TAU, ca = Math.cos(a), sa = Math.sin(a), r = 1.16 * (1 - j / k), e = shore(ca, sa) * r, x = ca * e * WIDE, z = sa * e * DEEP_BY;
        o.set(x, ground(x, z, r)[0], z);
    }, n, k, "i"), SAND, undefined, (c: Corner): void => {
        const trees = groundBy(c.x, c.z)[1], tone = s.noise(c.x / 6.2, 1.5, c.z / 6.2, 31, "cells"), patch = s.noise(c.x / 14, 2, c.z / 14, 33);
        set(c, DEEP, LEAF, clamp(0.45 + 0.8 * tone, 0, 1)); over(c, LIME, clamp(patch * 0.9 + tone * 0.5 - 0.2, 0, 0.6)); over(c, GRASS, clamp(1.4 - trees * 1.2, 0, 0.8));
        const damp = smooth(2.6, 0.9, c.y + 0.5 * s.noise(c.x / 6, 0, c.z / 6, 5)), bare = 1 - trees;
        over(c, [mix(SAND[0], DAMP[0], damp), mix(SAND[1], DAMP[1], damp), mix(SAND[2], DAMP[2], damp)], bare); c.u = 1; c.v = trees;
    });
}

/** Crowns of single trees over the wood, so that its outline is not smooth: `many` of them, thrown by chance over the side that is seen. */
export function crowns(bin: Bin, many: number, d: Dice): void {
    const shapes: Stamp[] = [1, 2, 3].map((k: number): Stamp => net((i: number, j: number, o: Vector3): void => {
        const a = -i / 8 * TAU, b = (j / 5 - 0.5) * Math.PI, x = Math.cos(a) * Math.cos(b), y = Math.sin(b), z = Math.sin(a) * Math.cos(b), r = 1 + 0.22 * s.noise(x * 1.7, y * 1.7 + k * 5, z * 1.7, 51, "cells");
        o.set(x * r, y * r * 0.78, z * r);
    }, 8, 5, "i", 0));
    let left = many, tries = 0;
    while (left > 0 && tries < many * 40) {
        tries += 1; const x = d.of(-54, 54), z = d.of(-16, 32), g = groundBy(x, z); if (g[1] < 0.75) { continue; }
        const size = d.of(1.7, 3.7), tall = d.of(0, 1) < 0.2 ? d.of(2, 4.5) : d.of(-0.6, 1.4), kind = d.of(0, 1), light = d.of(0.1, 0.7);
        bin.add(shapes[left % 3], LEAF, new Matrix4().makeRotationY(d.of(0, 6)).scale(new Vector3(size, size, size)).setPosition(x, g[0] + tall, z), (c: Corner): void => {
            set(c, DEEP, LEAF, clamp(0.45 + 0.6 * c.ny + (light - 0.4), 0, 1)); if (kind > 0.62) { over(c, LIME, clamp(0.35 + 0.35 * c.ny, 0, 0.6)); } c.u = 1; c.v = 1;
        });
        left -= 1;
    }
}

/** White water round a shore: a strip that rises from under the sea to a little way up the sand or the rock. */
function foam(bin: Bin, n: number, at: (ca: number, sa: number, u: number, o: Vector3) => void): void {
    bin.add(net((i: number, j: number, o: Vector3): void => { const a = -i / n * TAU; at(Math.cos(a), Math.sin(a), j / 3, o); }, n, 3, "i"), [1, 1, 1], undefined, (c: Corner): void => { c.u = 0; c.v = 0; });
}
const LOW = -1.2, UP = 2.1;
export function surf(bin: Bin, stacks: Pillar[]): void {
    foam(bin, 128, (ca: number, sa: number, u: number, o: Vector3): void => { const e = shore(ca, sa) * mix(1.07, 0.965, u); o.set(ca * e * WIDE, mix(LOW, UP, u), sa * e * DEEP_BY); });
    for (const q of stacks) { foam(bin, 28, (ca: number, sa: number, u: number, o: Vector3): void => { const e = mix(1.6, 1.10, u) * q.wide; o.set(q.x + ca * e, mix(LOW, UP, u), q.z + sa * e); }); }
}
/** Where across a strip of foam a corner lies, 0 outside to 1 inside, by its height. */
export function across(y: number): number { return clamp((y - LOW) / (UP - LOW), 0, 1); }

/** The far island: long and flat, a table of rock at one end. Only its outline is ever seen. */
export function farIsle(bin: Bin): void {
    const n = 84, k = 12;
    bin.add(net((i: number, j: number, o: Vector3): void => {
        const a = -i / n * TAU, r = 1 - j / k, e = r * (1 + 0.12 * s.noise(Math.cos(a) * 2, 1, Math.sin(a) * 2, 41)), x = Math.cos(a) * e * 190, z = Math.sin(a) * e * 60;
        const rise = smooth(1, 0.55, r);
        o.set(x, -3 + 7 * smooth(1, 0.86, r) + rise * (8 + 24 * hump(x, z, -52, 0, 46, 50) + 13 * hump(x, z, 62, 0, 58, 50) + 13 * smooth(-96, -84, x) * smooth(-28, -40, x) + 4 * s.noise(x / 17, 2, z / 17, 42)), z);
    }, n, k, "i"), LEAF, undefined, (c: Corner): void => { set(c, DAMP, DEEP, smooth(0.5, 3.5, c.y)); if (c.ny < 0.6 && c.y > 12) { over(c, DARK, 0.6); } c.u = 1; c.v = 0; });
}
