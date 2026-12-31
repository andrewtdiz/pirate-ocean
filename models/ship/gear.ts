import { Matrix4, Vector3 } from "three";
import { DECK, FORE, FOREMAST, half, high, MAINMAST, Mast, MIZZEN, POOP, PORTS, QUARTER, side } from "./form";
import { at, beamOf, block, curve, dice, frame, lathe, mix, net, Stamp, tint, tube, turned, v3 } from "./kit";
import { BLACK, cannon, crown, GOLD, IRON, OAK, PLANK, RED, ROPE, TAR, Yard } from "./hull";
import { lantern } from "./stern";

/** What stands on her decks. */
const UP = new Vector3(0, 1, 0), CASK = tint(0x7d5630), CRATE = tint(0x8f6c42);
let cask: Stamp | null = null, hoops: Stamp | null = null;
function barrel(y: Yard, x: number, floor: number, z: number, s = 1, lying = false): void {
    if (cask === null || hoops === null) {
        cask = turned([[0, 0.0001], [0.0, 0.24], [0.04, 0.26], [0.22, 0.315], [0.43, 0.335], [0.64, 0.315], [0.82, 0.26], [0.86, 0.24], [0.86, 0.225], [0.83, 0.22], [0.83, 0.0001]], 18, 40);
        const r: number[][] = []; for (const h of [0.07, 0.24, 0.60, 0.77]) { const q = 0.335 - 0.36 * Math.pow(Math.abs(h - 0.43), 2) / 0.5; r.push([h - 0.03, q - 0.02], [h - 0.028, q + 0.006], [h + 0.028, q + 0.006], [h + 0.03, q - 0.02]); }
        hoops = turned(r, 18, 20);
    }
    const m = lying ? at(x - 0.43 * s, floor + 0.335 * s, z, dice.of(-8, 8), -90) : at(x, floor, z, dice.of(0, 360)); m.scale(v3(s, s, s));
    if (lying) { m.setPosition(x - 0.43 * s, floor + 0.335 * s, z); }
    y.timber.add(cask, CASK, m); y.iron.add(hoops, IRON, m);
}
function crate(y: Yard, x: number, floor: number, z: number, w: number, h: number, d: number, turn: number): void {
    const m = at(x, floor + h / 2, z, turn); block(y.timber, w - 0.03, h - 0.03, d - 0.03, m, CRATE, 0.01);
    const put = (px: number, py: number, pz: number, a: number, b: number, c: number): void => block(y.timber, a, b, c, m.clone().multiply(new Matrix4().makeTranslation(px, py, pz)), CRATE.map((q) => q * 0.8), 0.008);
    for (const s of [-1, 1]) { for (const t of [-1, 1]) { put(s * (w / 2 - 0.04), 0, t * d / 2, 0.08, h, 0.03); put(0, s * (h / 2 - 0.04), t * d / 2, w, 0.08, 0.03); put(t * w / 2, s * (h / 2 - 0.04), 0, 0.03, 0.08, d); } put(s * w / 2, 0, 0, 0.03, h, 0.07); }
}
/** Rope laid in a ring on the deck. */
function coil(y: Yard, x: number, floor: number, z: number, r: number, turns: number, thick = 0.022): void {
    const pts: Vector3[] = [], n = turns * 14; for (let i = 0; i <= n; i++) { const a = i / 14 * Math.PI * 2, q = i / n, rr = r * (0.75 + 0.25 * Math.sin(q * Math.PI * turns * 0.7)); pts.push(v3(x + Math.cos(a) * rr, floor + thick + q * thick * turns * 0.9, z + Math.sin(a) * rr)); }
    tube(y.ropes, pts, () => thick, 5, ROPE);
}
/** A ship's gun on its carriage, muzzle through the port. */
function gun(y: Yard, p: number[], hand: number): void {
    const x = p[0], floorH = p[1] > 5 ? DECK.quarter : DECK.main, s = side(x, p[1] + 0.26, 0, hand), floor = crown(floorH, x, Math.abs(s.z) - 0.9), h = s.y - 0.04;
    cannon(y, v3(x, h, s.z - hand * 1.30), v3(0, 0.03, hand), 1.75, 0.125);
    const z = s.z - hand * 0.78; for (const q of [-1, 1]) { block(y.timber, 1.05, 0.26, 0.075, at(x + q * 0.15, floor + 0.26, z, 90), RED, 0.02); block(y.timber, 0.55, 0.16, 0.07, at(x + q * 0.15, floor + 0.44, z + hand * 0.22, 90), RED, 0.02); for (const w of [-0.38, 0.36]) { lathe(y.timber, [[-0.035, 0.0001], [-0.035, 0.115], [0.035, 0.115], [0.035, 0.0001]], 14, frame(v3(x + q * 0.23, floor + 0.115, z + w), v3(0, 0, 1), v3(1, 0, 0)), TAR); } }
    for (const w of [-0.38, 0.36]) { block(y.timber, 0.44, 0.09, 0.10, at(x, floor + 0.12, z + w), OAK, 0.01); } block(y.timber, 0.34, 0.14, 0.24, at(x, floor + 0.36, z - hand * 0.34), OAK, 0.02);
    for (const q of [-1, 1]) { const e = side(x + q * 0.52, p[1] + 0.05, -0.22, hand); tube(y.ropes, curve([e, v3(x + q * 0.42, floor + 0.22, z - hand * 0.1), v3(x + q * 0.12, h + 0.02, s.z - hand * 1.36), v3(x, h + 0.03, s.z - hand * 1.44)], 10), () => 0.022, 5, ROPE); }
}
function grating(y: Yard, x0: number, x1: number, z: number, floor: number): void {
    const l = x1 - x0, c = (x0 + x1) / 2, t = floor + 0.20;
    block(y.timber, l, 0.02, 2 * z, at(c, floor + 0.03, 0), BLACK, 0.004);
    for (const s of [-1, 1]) { block(y.timber, l + 0.28, 0.36, 0.14, at(c, floor + 0.05, s * (z + 0.07)), OAK, 0.03); block(y.timber, 2 * z + 0.28, 0.36, 0.14, at(c + s * (l / 2 + 0.07), floor + 0.05, 0, 90), OAK, 0.03); }
    const step = 0.155, nx = Math.round(l / step), nz = Math.round(2 * z / step);
    for (let i = 1; i < nx; i++) { block(y.timber, 2 * z, 0.05, 0.062, at(x0 + l * i / nx, t - 0.01, 0, 90), PLANK, 0.008); } for (let i = 1; i < nz; i++) { block(y.timber, l, 0.05, 0.062, at(c, t, -z + 2 * z * i / nz), PLANK, 0.008); }
}
/** The ship's boat, upright on its chocks. */
function boat(y: Yard, x: number, floor: number, z: number): void {
    const long = 5.4, w = 0.86, d = 0.74, n = 28, k = 12;
    const shape = (u: number, a: number, inn: number): Vector3 => { const t = u * 2 - 1, b = (w - inn) * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t), t > 0 ? 2.6 : 4.2)), 0.62), dd = (d - inn) * (1 - 0.35 * Math.pow(Math.abs(t), 4)), q = a * Math.PI / 2, sheerUp = 0.20 * t * t; return v3(x + t * (long / 2 - inn), floor + 0.16 + d + sheerUp - dd * Math.pow(Math.max(0, Math.cos(q)), 0.75), z + b * Math.sign(q) * Math.pow(Math.abs(Math.sin(q)), 0.8)); };
    const out = net((i, j, o) => { o.copy(shape(i / n, 1 - j / k * 2, 0)); }, n, k), inside = net((i, j, o) => { o.copy(shape(i / n, j / k * 2 - 1, 0.05)); }, n, k);
    const turnUp = (q: Stamp): Stamp => { for (let i = 0; i < q.p.length; i += 3) { q.t[i / 3 * 2] = q.p[i]; q.t[i / 3 * 2 + 1] = Math.atan2(q.p[i + 2] - z, floor + 1.0 - q.p[i + 1]); } return q; };
    // The net's outside faces down and out: see which way it really looks, and turn it if need be.
    const look = (q: Stamp, down: boolean): Stamp => { let s = 0; for (let i = 0; i < q.n.length; i += 3) { s += q.n[i + 1]; } if ((s > 0) === down) { for (let i = 0; i < q.n.length; i++) { q.n[i] = -q.n[i]; } for (let i = 0; i < q.i.length; i += 3) { const e = q.i[i + 1]; q.i[i + 1] = q.i[i + 2]; q.i[i + 2] = e; } } return q; };
    y.timber.add(turnUp(look(out, true)), tint(0xb9ab8c)); y.timber.add(turnUp(look(inside, false)), tint(0x8a6238));
    for (const s of [-1, 1]) { const e: Vector3[] = []; for (let i = 0; i <= n; i++) { const p = shape(i / n, s, 0.02); p.y += 0.02; e.push(p); } tube(y.timber, e, () => 0.042, 7, RED); const st: Vector3[] = []; for (let i = 1; i < n; i++) { const p = shape(i / n, s * 0.80, -0.015); st.push(p); } tube(y.timber, st, () => 0.028, 6, RED); }
    for (const t of [-1.7, -0.7, 0.4, 1.5]) { block(y.timber, 1.58 * Math.pow(1 - Math.pow(Math.abs(t) / 2.75, 3), 0.6), 0.045, 0.26, at(x + t, floor + 0.16 + d - 0.20, z, 90), PLANK, 0.01); }
    for (const t of [-1.4, 1.4]) { block(y.timber, 1.5, 0.30, 0.16, at(x + t, floor + 0.15, z, 90), OAK, 0.03); } beamOf(y.timber, v3(x - long / 2 + 0.05, floor + 0.13, z), v3(x + long / 2 - 0.1, floor + 0.13, z), 0.10, 0.07, TAR);
    for (const s of [-0.2, 0.05, 0.25]) { tube(y.timber, [v3(x - 2.1, floor + d + 0.12, z + s), v3(x + 2.1, floor + d + 0.14, z + s * 1.2)], (t) => t > 0.82 ? 0.055 : 0.028, 7, PLANK); }
}
/** Pins along a rail, each with a coil of rope hung on it. */
function pins(y: Yard, a: Vector3, b: Vector3, inward: Vector3, gap = 0.3): void {
    beamOf(y.timber, a, b, 0.07, 0.17, OAK); const n = Math.round(a.distanceTo(b) / gap);
    for (let i = 0; i < n; i++) {
        const p = a.clone().lerp(b, (i + 0.5) / n); lathe(y.timber, [[-0.20, 0.013], [0.03, 0.016], [0.035, 0.022], [0.13, 0.026], [0.17, 0.014], [0.18, 0.0001]], 8, at(p.x, p.y, p.z), PLANK);
        if (dice.of(0, 1) < 0.8) { const loop: Vector3[] = [], l = dice.of(0.30, 0.46), w = dice.of(0.07, 0.11), side2 = b.clone().sub(a).normalize(); for (let k = 0; k <= 42; k++) { const q = k / 14 * Math.PI * 2, s = 1 - 0.12 * Math.floor(k / 14); loop.push(p.clone().addScaledVector(side2, Math.sin(q) * w * s).addScaledVector(inward, 0.10 + 0.012 * k / 14).add(v3(0, 0.03 - l * s * 0.5 * (1 - Math.cos(q)), 0))); } tube(y.ropes, loop, () => 0.015, 4, ROPE); }
    }
}
function fife(y: Yard, m: Mast, deck: number): void {
    const f = crown(deck, m.x, 0), h = f + 0.86; for (const s of [-1, 1]) { for (const q of [-1, 1]) { const p = v3(m.x + s * 0.85, f, q * 0.85); block(y.timber, 1.05, 0.13, 0.13, new Matrix4().makeBasis(UP, v3(0, 0, 1), v3(1, 0, 0)).setPosition(p.x, f + 0.5, p.z), OAK, 0.02); } pins(y, v3(m.x + s * 0.85, h, -1.0), v3(m.x + s * 0.85, h, 1.0), v3(s, 0, 0), 0.26); pins(y, v3(m.x - 1.0, h, s * 0.85), v3(m.x + 1.0, h, s * 0.85), v3(0, 0, s), 0.26); }
    lathe(y.timber, [[0, m.thick * 1.7], [0.06, m.thick * 1.6], [0.20, m.thick * 1.15]], 20, at(m.x, f - 0.02, 0), TAR);
}
export function gear(y: Yard): void {
    const M = (x: number, z = 0): number => crown(DECK.main, x, z), Q = (x: number, z = 0): number => crown(DECK.quarter, x, z), P = (x: number, z = 0): number => crown(DECK.poop, x, z), F = (x: number, z = 0): number => crown(DECK.fore, x, z);
    for (const p of PORTS) { if (p[1] > 3) { gun(y, p, 1); gun(y, p, -1); } }
    fife(y, MAINMAST, DECK.main); fife(y, MIZZEN, DECK.quarter); fife(y, FOREMAST, DECK.fore);
    for (const s of [-1, 1]) {
        for (const q of [[1.5, 6.4, DECK.main], [-9.3, -5.2, DECK.quarter], [-15, -11.2, DECK.poop], [9.0, 12.2, DECK.fore]]) {
            const n = Math.ceil((q[1] - q[0]) / 1.6); for (let i = 0; i < n; i++) { const a = mix(q[0], q[1], i / n), b = mix(q[0], q[1], (i + 1) / n), h = q[2] + (q[2] === DECK.poop || q[2] === DECK.fore ? 0.62 : 1.06); if (q[2] === DECK.main && i % 1 === 0) { pins(y, side(a, h - 0.02, -0.29, s), side(b, h - 0.02, -0.29, s), v3(0, 0, -s), 0.32); } else if (q[2] !== DECK.main) { pins(y, side(a, h, -0.29, s), side(b, h, -0.29, s), v3(0, 0, -s), 0.34); } }
        }
    }
    // The waist: hatch, boat, casks and crates.
    grating(y, 3.6, 6.6, 1.05, M(5)); grating(y, -3.6, -2.4, 0.7, M(-3)); boat(y, 4.4, M(4.4) + 0.22, 0);
    for (const q of [[7.5, 2.75, 1], [7.45, 2.05, 1], [7.0, 3.05, 0.9]]) { barrel(y, q[0], M(q[0], q[1]), q[1], q[2]); } barrel(y, 7.55, M(7.5, -2.6), -2.6, 1.05); barrel(y, 7.5, M(7.5, -1.9), -1.9, 0.95); barrel(y, -3.9, M(-3.9, -1.2), -1.2); barrel(y, -3.9, M(-3.9, 1.25), 1.25, 1.05);
    crate(y, 7.3, M(7.3, 1.2), 1.15, 0.8, 0.62, 0.7, 8); crate(y, 7.3, M(7.3, 1.2) + 0.62, 1.12, 0.55, 0.45, 0.5, -14); crate(y, 7.2, M(7.2, -1.0), -1.0, 0.9, 0.7, 0.75, -6);
    coil(y, 1.9, M(1.9, 2.3), 2.3, 0.34, 6, 0.03); coil(y, 1.6, M(1.6, -2.2), -2.2, 0.32, 5, 0.03); coil(y, 13.2, F(13.2, 0.9), 0.9, 0.36, 7, 0.034); coil(y, -7.6, Q(-7.6, 1.6), 1.6, 0.30, 5); coil(y, -13.5, P(-13.5, 1.4), 1.4, 0.3, 5); coil(y, 11.6, F(11.6, -1.5), -1.5, 0.33, 6, 0.03);
    // Shot in racks by the hatch.
    for (const s of [-1, 1]) { block(y.timber, 2.6, 0.09, 0.2, at(5.1, M(5.1, 1.5) + 0.05, s * 1.62), OAK, 0.02); for (let i = 0; i < 13; i++) { lathe(y.iron, [[-0.07, 0.0001], [-0.05, 0.05], [0, 0.07], [0.05, 0.05], [0.07, 0.0001]], 10, at(3.94 + i * 0.193, M(5.1, 1.5) + 0.13, s * 1.62), IRON); } }
    // Quarterdeck: wheel, compass box, capstan, light over the cabin stairs.
    wheel(y, v3(-8.05, Q(-8.05), 0)); block(y.timber, 0.55, 0.95, 0.75, at(-6.95, Q(-6.95) + 0.47, 0), OAK, 0.03); block(y.timber, 0.66, 0.08, 0.88, at(-6.95, Q(-6.95) + 0.98, 0), RED, 0.025); lathe(y.gold, [[0, 0.16], [0.02, 0.17], [0.10, 0.15], [0.20, 0.08], [0.24, 0.02], [0.25, 0.0001]], 14, at(-6.95, Q(-6.95) + 1.0, 0), GOLD);
    capstan(y, v3(-5.75, Q(-5.75), 0)); grating(y, -13.6, -12.4, 0.7, P(-13));
    // Forecastle: bitts, belfry, the iron of the stove pipe.
    for (const x of [11.4, 12.6]) { for (const s of [-1, 1]) { block(y.timber, 0.95, 0.20, 0.20, new Matrix4().makeBasis(UP, v3(0, 0, 1), v3(1, 0, 0)).setPosition(x, F(x) + 0.42, s * 0.62), OAK, 0.03); } block(y.timber, 1.75, 0.17, 0.19, at(x + 0.13, F(x) + 0.62, 0, 90), OAK, 0.03); }
    const b = v3(FORE + 0.25, F(FORE + 0.2), 0); for (const s of [-1, 1]) { block(y.timber, 1.45, 0.11, 0.11, new Matrix4().makeBasis(UP, v3(0, 0, 1), v3(1, 0, 0)).setPosition(b.x, b.y + 0.72, s * 0.42), RED, 0.02); } tube(y.timber, curve([v3(b.x, b.y + 1.42, -0.62), v3(b.x, b.y + 1.60, -0.3), v3(b.x, b.y + 1.68, 0), v3(b.x, b.y + 1.60, 0.3), v3(b.x, b.y + 1.42, 0.62)], 12), () => 0.07, 8, RED); lathe(y.gold, [[-0.36, 0.215], [-0.34, 0.225], [-0.30, 0.19], [-0.18, 0.145], [-0.06, 0.125], [-0.01, 0.08], [0.0, 0.03], [0.10, 0.03], [0.10, 0.0001]], 20, at(b.x, b.y + 1.42, 0), GOLD);
    lantern(y, v3(FORE - 0.12, F(FORE) + 1.02, 1.55), 0.55); lantern(y, v3(FORE - 0.12, F(FORE) + 1.02, -1.55), 0.55); lantern(y, v3(QUARTER + 0.12, Q(QUARTER) + 1.08, 1.55), 0.55); lantern(y, v3(QUARTER + 0.12, Q(QUARTER) + 1.08, -1.55), 0.55);
    // A chest and a table with charts by the poop, casks lashed at its wall.
    crate(y, POOP + 0.6, Q(POOP + 0.6, 1.0), 0.95, 0.55, 0.5, 0.8, 0); barrel(y, POOP + 0.5, Q(POOP + 0.5, 3.1), 2.95, 0.9); barrel(y, POOP + 0.5, Q(POOP + 0.5, 3.1), -2.95, 0.9);
    half(0, 0); high(0, 0);
}
function wheel(y: Yard, o: Vector3): void {
    for (const s of [-1, 1]) { block(y.timber, 1.12, 0.20, 0.14, new Matrix4().makeBasis(UP, v3(0, 0, 1), v3(1, 0, 0)).setPosition(o.x + s * 0.30, o.y + 0.56, o.z), OAK, 0.03); block(y.timber, 0.14, 0.12, 0.62, at(o.x + s * 0.30, o.y + 0.06, o.z), OAK, 0.03); }
    const c = v3(o.x + 0.52, o.y + 1.0, o.z), ring = (r: number, t: number, colour: number[], gold: boolean): void => { const p: Vector3[] = []; for (let i = 0; i <= 48; i++) { const a = i / 48 * Math.PI * 2; p.push(c.clone().add(v3(0, Math.cos(a) * r, Math.sin(a) * r))); } tube(gold ? y.gold : y.timber, p, () => t, 9, colour); };
    ring(0.62, 0.042, OAK, false); ring(0.62, 0.030, GOLD, true); ring(0.24, 0.034, OAK, false); lathe(y.timber, [[-0.70, 0.0001], [-0.70, 0.12], [0.0, 0.12], [0.0, 0.085], [0.10, 0.10], [0.13, 0.0001]], 16, frame(c, v3(0, 0, 1), v3(1, 0, 0)), OAK);
    lathe(y.gold, [[0.10, 0.07], [0.15, 0.065], [0.17, 0.03], [0.175, 0.0001]], 14, frame(c, v3(0, 0, 1), v3(1, 0, 0)), GOLD);
    const spoke = turned([[0.08, 0.026], [0.22, 0.028], [0.26, 0.036], [0.34, 0.024], [0.46, 0.036], [0.56, 0.022], [0.66, 0.022], [0.69, 0.034], [0.78, 0.030], [0.86, 0.034], [0.89, 0.018], [0.895, 0.0001]], 9, 50);
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 + 0.1, d = v3(0, Math.cos(a), Math.sin(a)); y.timber.add(spoke, OAK, frame(c, v3(1, 0, 0), d)); }
}
function capstan(y: Yard, o: Vector3): void {
    lathe(y.timber, [[0, 0.52], [0.05, 0.52], [0.08, 0.44], [0.14, 0.36], [0.45, 0.24], [0.72, 0.30], [0.76, 0.40], [0.80, 0.42], [0.98, 0.42], [1.02, 0.36], [1.03, 0.0001]], 20, at(o.x, o.y, o.z), OAK);
    for (let i = 0; i < 8; i++) { const a = i / 8 * 360; block(y.timber, 0.12, 0.58, 0.07, at(o.x + Math.cos(a * Math.PI / 180) * 0.33, o.y + 0.42, o.z - Math.sin(a * Math.PI / 180) * 0.33, a), RED, 0.015); block(y.timber, 0.02, 0.10, 0.10, at(o.x + Math.cos((a + 22) * Math.PI / 180) * 0.415, o.y + 0.89, o.z - Math.sin((a + 22) * Math.PI / 180) * 0.415, a + 22), BLACK, 0.003); }
    lathe(y.gold, [[1.03, 0.20], [1.05, 0.19], [1.07, 0.05], [1.08, 0.0001]], 16, at(o.x, o.y, o.z), GOLD);
}
