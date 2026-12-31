import { Vector3 } from "three";
import { beam, HALF } from "../../src/ship/lines";
import { clamp, smooth } from "./kit";

/**
 * The shape of her hull, as functions. Heights are given as `h`, the height amidships: decks, planks, wales and gunports all rise toward bow and stern by `sheer`.
 * At h = 0 the hull is exactly `beam(x)` of src/ship/lines.ts.
 */
export const sheer = (x: number): number => x < 1 ? 0.85 * Math.pow((1 - x) / 18, 2) : 0.75 * Math.pow((x - 1) / 15, 2);
export const high = (h: number, x: number): number => h + sheer(x) * smooth(0, 1.6, h);

/** Decks and the rails over them (heights amidships), and where along the ship they begin. */
export const DECK = { main: 3.45, quarter: 5.30, poop: 7.00, fore: 5.20 };
export const RAIL = { main: 4.78, quarter: 6.40, poop: 7.95, fore: 6.15 };
export const QUARTER = -4.6, POOP = -10.8, FORE = 8.2;
/** How deep she goes: from the waterline to the keel. */
export const DRAUGHT = 4.7;
/** The ends of the hull at a height: stem and stern. */
export function xStem(y: number): number { return y > 0 ? 15 + 0.42 * y - 0.028 * y * y : 15 + 0.42 * y - 0.13 * y * y; }
export function xStern(y: number): number {
    if (y < 2.4) { return -15.5 - 0.13 * y; }
    return -15.5 - 0.13 * 2.4 - 1.05 * Math.pow(smooth(1.9, 3.7, y) - smooth(1.9, 3.7, 2.4), 1) - 0.2 * Math.max(0, y - 3.0);
}
/** Half her width at x along her and y over the water. */
export function half(x: number, y: number): number {
    const a = xStern(y), b = xStem(y), u = clamp((x - a) / (b - a), 0, 1), t = clamp(-y / DRAUGHT, 0, 1);
    if (y === 0) { return beam(x); }
    const pf = y > 0 ? 2.5 + 1.5 * smooth(0, 6, y) : 2.5 - 0.95 * t;
    const pa = y > 0 ? 2.3 : 2.3 - 0.9 * t, ka = y > 0 ? 0.46 - 0.17 * smooth(0, 3.6, y) : 0.46 + 0.50 * Math.pow(t, 0.8);
    const along = u > 0.52 ? 1 - Math.pow((u - 0.52) / 0.48, pf) : 1 - ka * Math.pow((0.52 - u) / 0.52, pa);
    const up = y > 0 ? 1 + 0.045 * y - 0.016 * y * y + 0.0008 * y * y * y : Math.pow(Math.max(0, 1 - Math.pow(t, 2.6)), 0.6);
    return Math.max(0, HALF * along * up);
}
/** Height of the top of her side (the rail) at x, amidships height: steps down from poop to waist in quarter circles, up again to the forecastle. */
export function top(x: number): number {
    const drop = (t: number): number => { const q = clamp(t, 0, 1); return 1 - Math.sqrt(Math.max(0, 1 - q * q * 0.985)); };
    const whole = drop(1);
    let h = RAIL.main;
    h += (RAIL.quarter - RAIL.main) * drop((QUARTER + 0.75 - x) / 0.9) / whole;
    h += (RAIL.poop - RAIL.quarter) * drop((POOP + 0.75 - x) / 0.9) / whole;
    h += (RAIL.fore - RAIL.main) * drop((x - (FORE - 0.75)) / 0.9) / whole;
    return h;
}
/** A spot on her side: `x0` from -15.5 (stern) to 15 (stem) is where it lies at the waterline; toward the ends the spots move with stem and stern. `side` 1 is starboard. */
export function shift(x0: number, y: number): number {
    // Deep down the forefoot runs far aft: more of her side goes with it.
    const from = 11.4 - 3.6 * clamp(-y / 3, 0, 1);
    if (x0 > from) { return x0 + (xStem(y) - 15) * Math.pow((x0 - from) / (15 - from), 1.5); }
    if (x0 < -13.2) { return x0 + (xStern(y) + 15.5) * Math.pow((-13.2 - x0) / 2.3, 1.4); }
    return x0;
}
export function side(x0: number, h: number, out = 0, hand = 1): Vector3 {
    const y = high(h, x0), x = shift(x0, y), p = new Vector3(x, y, half(x, y));
    if (out !== 0) { p.addScaledVector(normal(x0, h), out); }
    p.z *= hand;
    return p;
}
/** Outward, starboard side. */
export function normal(x0: number, h: number): Vector3 {
    const e = 0.02, a = Math.min(x0, 14.95), p = (x: number, y: number): Vector3 => { const yy = high(y, x), xx = shift(x, yy); return new Vector3(xx, yy, half(xx, yy)); };
    const du = p(a + e, h).sub(p(a - e, h)), dv = p(a, h + e).sub(p(a, h - e));
    return new Vector3().crossVectors(du, dv).normalize();
}
/** Which way is up along her side, square to the way forward. */
export function upward(x0: number, h: number): Vector3 { const e = 0.02; return side(x0, h + e).sub(side(x0, h - e)).normalize(); }

/** The gunports: lower deck, upper deck in the waist, and the quarterdeck. Each: x, sill, lintel, half its width. */
export const PORTS: number[][] = [];
for (let i = 0; i < 11; i++) { PORTS.push([-12.55 + 2.3 * i, 1.68, 2.50, 0.41]); }
for (const x of [-2.2, 0.1, 2.4, 4.7, 6.9]) { PORTS.push([x, 3.84, 4.42, 0.31]); }
for (const x of [-6.2, -8.5]) { PORTS.push([x, 5.62, 6.10, 0.27]); }

/** A spot on the stern: w from -1 (port) to 1 (starboard), y over the water. She is a little rounded there. */
export function stern(w: number, y: number, out = 0): Vector3 {
    const x = xStern(y), b = half(x, y);
    const p = new Vector3(x - 0.34 * (1 - w * w) * smooth(0.0, 3.4, y), y, w * b);
    if (out !== 0) { p.addScaledVector(sternNormal(w, y), out); }
    return p;
}
export function sternNormal(w: number, y: number): Vector3 {
    const e = 0.02, du = stern(w + e, y).sub(stern(w - e, y)), dv = stern(w, y + e).sub(stern(w, y - e));
    return new Vector3().crossVectors(du, dv).normalize();
}
/** The three masts: where they stand on the deck, how much they lean aft (metres a metre), and their heights over the water. */
export type Mast = { x: number; lean: number; deck: number; top: number; cross: number; head: number; thick: number };
export const FOREMAST: Mast = { x: 9.7, lean: 0.0, deck: 5.3, top: 12.6, cross: 18.7, head: 24.0, thick: 0.30 };
export const MAINMAST: Mast = { x: -0.5, lean: 0.022, deck: 3.45, top: 14.6, cross: 22.2, head: 29.0, thick: 0.36 };
export const MIZZEN: Mast = { x: -9.7, lean: 0.045, deck: 5.5, top: 12.0, cross: 17.0, head: 21.0, thick: 0.24 };
export function onMast(m: Mast, y: number, ahead = 0): Vector3 { return new Vector3(m.x - (y - m.deck) * m.lean + ahead, y, 0); }
