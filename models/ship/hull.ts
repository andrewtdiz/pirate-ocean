import { Matrix4, Vector2, Vector3 } from "three";
import { DECK, DRAUGHT, FORE, half, high, normal, POOP, PORTS, QUARTER, side, top, upward, xStem, xStern } from "./form";
import { at, bar, bead, beamOf, Bin, block, clamp, curve, dice, flat, frame, lathe, mix, moulding, net, punch, Stamp, Step, tint, tube, turned, v3 } from "./kit";

/** What she is made of: one bin, and later one mesh, for each stuff. */
export class Yard {
    readonly hull = new Bin("hull"); readonly deck = new Bin("deck"); readonly timber = new Bin("timber"); readonly gold = new Bin("gold"); readonly iron = new Bin("iron");
    readonly spars = new Bin("spars"); readonly ropes = new Bin("ropes"); readonly sails = new Bin("sails"); readonly flag = new Bin("flag"); readonly glass = new Bin("glass");
    /** Nothing that is seen: a pane in the mouth of every gunport, where the ship ends for whatever flies outside (ship.ts). */
    readonly panes = new Bin("panes");
}
export const OAK = tint(0x5b3a22), TAR = tint(0x2b1d15), RED = tint(0x7b1e17), OCHRE = tint(0xa87a3c), PLANK = tint(0xa98a5e), BLACK = tint(0x120e0c), GOLD = tint(0xd9a441), SCALY = [0.69, 0.37, 0.16], PINE = tint(0x9c7446), IRON = tint(0x2a2b2e), WHITE = tint(0xe8e0d0);
const UP = new Vector3(0, 1, 0);

/** Places along her side for the net: close where something ends, else every 0.34 m. */
function places(a: number, b: number, must: number[], step: number): number[] {
    const keys = [a, ...must.filter((x) => x > a + 0.012 && x < b - 0.012), b].sort((p, q) => p - q), out: number[] = [];
    keys.forEach((x, i) => {
        if (i > 0) { const last = keys[i - 1], n = Math.max(1, Math.ceil((x - last) / step)); for (let k = 1; k < n; k++) { out.push(mix(last, x, k / n)); } }
        if (i === 0 || x - out[out.length - 1] > 0.004) { out.push(x); }
    });
    return out;
}
const hances: number[] = [];
for (const q of [0, 0.3, 0.5, 0.66, 0.78, 0.87, 0.93, 0.97, 0.99, 1, 1.03]) { hances.push(QUARTER + 0.75 - 0.9 * q, POOP + 0.75 - 0.9 * q, FORE - 0.75 + 0.9 * q); }
const edges: number[] = [];
for (const p of PORTS) { edges.push(p[0] - p[3], p[0] + p[3]); }
const XS = places(-15.5, 15, [...hances, ...edges, -15.2, -14.8, 14.0, 14.4, 14.7, 14.85, 14.95], 0.34);
const HS = [-DRAUGHT, -4.67, -4.58, -4.4, -4.15, -3.8, -3.4, -2.95, -2.5, -2.0, -1.6, -1.2, -0.8, -0.4, 0, 0.3, 0.6, 0.95, 1.3, 1.68, 1.95, 2.23, 2.5, 2.8, 3.1, 3.45, 3.65, 3.84, 4.13, 4.42, 4.6, 4.78, 5.0, 5.3, 5.62, 5.86, 6.1, 6.4, 6.75, 7.1, 7.5, 7.95];
const inPort = (x: number, h: number): boolean => { for (const p of PORTS) { if (Math.abs(x - p[0]) < p[3] && h > p[1] && h < p[2]) { return true; } } return false; };

/** Follows her side from x = a to b at height h(x), `out` metres off it. */
export function way(a: number, b: number, h: (x: number) => number, out = 0, hand = 1, must: number[] = []): Step[] {
    const xs = places(a, b, must, 0.4), pts = xs.map((x) => side(x, h(x), out, hand)), n = xs.length - 1;
    return xs.map((x, i) => {
        const o = normal(x, h(x)); o.z *= hand;
        const t = pts[Math.min(n, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize();
        o.addScaledVector(t, -o.dot(t)).normalize();
        const up = new Vector3().crossVectors(o, t); if (up.y < 0) { up.multiplyScalar(-1); }
        return { p: pts[i], out: o, up };
    });
}
const level = (h: number) => (_x: number): number => h;

export function planking(y: Yard): void {
    const n = XS.length - 1, k = HS.length - 1, mark = y.hull.mark();
    const hAt = (i: number, j: number): number => Math.min(HS[j], top(XS[i]));
    const q = net((i, j, o) => { o.copy(side(XS[i], hAt(i, j))); }, n, k);
    const open = punch(q, (u, v) => !inPort(mid(XS, u * n), mid(HS, v * k)));
    for (let c = 0; c < q.t.length; c += 2) {
        const i = Math.round(q.t[c] * n), j = Math.round(q.t[c + 1] * k), h = hAt(i, j), o = normal(XS[i], h);
        q.n[c / 2 * 3] = o.x; q.n[c / 2 * 3 + 1] = o.y; q.n[c / 2 * 3 + 2] = o.z; q.t[c] = q.p[c / 2 * 3]; q.t[c + 1] = h;
    }
    y.hull.add(open, [1, 1, 1]); y.hull.mirror(mark);

    // The inside of the bulwarks, from the deck to the rail.
    const inner = (a: number, b: number, floor: number, ports: boolean): void => {
        const xs = places(a, b, [...hances, ...edges], 0.4), hs = HS.filter((h) => h > floor + 0.05), rows = [floor - 0.12, ...hs], m = y.timber.mark();
        const hh = (i: number, j: number): number => Math.min(rows[j], top(xs[i]));
        const w = net((i, j, o) => { o.copy(side(xs[xs.length - 1 - i], hh(xs.length - 1 - i, j), -0.2)); if (o.z < 0.03) { o.z = 0.03; } }, xs.length - 1, rows.length - 1, "", 60);
        const kept = ports ? punch(w, (u, v) => !inPort(mid(xs, (1 - u) * (xs.length - 1)), mid(rows, v * (rows.length - 1)))) : w;
        for (let c = 0; c < w.t.length; c += 2) { w.t[c] = w.p[c / 2 * 3]; w.t[c + 1] = w.p[c / 2 * 3 + 1]; }
        y.timber.add(kept, RED); y.timber.mirror(m);
    };
    inner(QUARTER + 0.1, FORE - 0.1, DECK.main, true); inner(POOP + 0.1, QUARTER - 0.05, DECK.quarter, true); inner(-15.45, POOP - 0.05, DECK.poop, false); inner(FORE + 0.05, 14.75, DECK.fore, false);
}
/** The value of a list at a broken index. */
function mid(list: number[], f: number): number { const i = clamp(Math.floor(f), 0, list.length - 2); return mix(list[i], list[i + 1], f - i); }

/** Rails, wales and mouldings: starboard first, then mirrored. */
export function trim(y: Yard): void {
    const bins = [y.timber, y.gold, y.iron, y.ropes, y.panes], marks = bins.map((b) => b.mark());
    // Wales: thick strakes that keep her in shape.
    const wale = (h: number, tall: number, out: number, a = -15.45, b = 14.9): void => moulding(y.timber, way(a, b, level(h), -0.02), bar(out + 0.02, tall, 0.03), TAR);
    wale(0.42, 0.24, 0.07); wale(1.08, 0.36, 0.13); wale(2.84, 0.32, 0.12);
    // The edge between dark and light strakes, and the line of the deck.
    const gilt = (h: (x: number) => number, r: number, a: number, b: number, must: number[] = []): void => moulding(y.gold, way(a, b, h, 0.0, 1, must), bead(r, r * 1.7), GOLD);
    gilt(level(3.36), 0.035, -15.45, 14.9); gilt(level(3.56), 0.05, -15.45, 14.9);
    gilt((x) => top(x) - 0.16, 0.04, -15.45, 14.9, hances);
    moulding(y.timber, way(-15.45, QUARTER - 0.2, level(4.78), -0.02), bar(0.10, 0.10, 0.025), TAR); moulding(y.timber, way(FORE + 0.2, 14.9, level(4.78), -0.02), bar(0.10, 0.10, 0.025), TAR);
    gilt(level(4.96), 0.035, -15.45, QUARTER - 0.2); gilt(level(4.96), 0.035, FORE + 0.2, 14.9);
    moulding(y.timber, way(-15.45, POOP - 0.2, level(6.40), -0.02), bar(0.09, 0.09, 0.025), TAR); gilt(level(6.56), 0.03, -15.45, POOP - 0.2);
    // The rail.
    moulding(y.timber, way(-15.5, 14.9, top, 0, 1, hances), [[-0.29, 0], [0.09, 0], [0.12, 0.03], [0.12, 0.07], [0.09, 0.10], [-0.29, 0.10], [-0.32, 0.07], [-0.32, 0.03]], OAK);
    // Every port: its frame, the dark room behind it, and for the lower deck the lid that hangs open.
    for (const p of PORTS) { port(y, p); }
    carving(y);
    // The way up her side.
    for (let h = 0.75; h < 4.7; h += 0.34) { const o = normal(1.25, h), c = side(1.25, h, 0.09); block(y.timber, 0.62, 0.075, 0.17, frame(c, v3(1, 0, 0), upward(1.25, h)), OAK, 0.02); if (h > 3.4) { block(y.timber, 0.10, 0.10, 0.10, frame(side(1.25, h, 0.02), v3(1, 0, 0), o), OAK); } }
    bins.forEach((b, i) => { b.mirror(marks[i]); });
}
/** Gilded carving on her upper works: rosettes with swags between them, and a vine along the red strakes under the quarterdeck. */
function carving(y: Yard): void {
    const on = (x: number, h: number, out: number): Vector3 => side(x, h, out);
    const rose = (x: number, h: number, size: number): void => {
        const o = normal(x, h), u = upward(x, h), m = side(x, h, 0.0), a = new Vector3().crossVectors(u, o).normalize();
        lathe(y.gold, [[0, size * 0.62], [0.025, size * 0.60], [0.045, size * 0.50], [0.05, size * 0.34], [0.085, size * 0.24], [0.105, size * 0.10], [0.108, 0.0001]], 18, frame(m, a, o), GOLD);
        for (let i = 0; i < 8; i++) {
            // A petal: a drop that rises from the heart and bends back to the wood.
            const q = i / 8 * Math.PI * 2, d = a.clone().multiplyScalar(Math.cos(q)).addScaledVector(u, Math.sin(q)), pt = (s: number, f: number): Vector3 => m.clone().addScaledVector(d, size * s).addScaledVector(o, f);
            tube(y.gold, [pt(0.30, 0.05), pt(0.55, 0.075), pt(0.80, 0.065), pt(1.0, 0.03)], (s) => size * (0.10 + 0.17 * Math.sin(Math.PI * clamp(s * 0.9 + 0.12, 0, 1))), 7, GOLD);
        }
    };
    const swag = (a: number, b: number, h: number, deep: number): void => {
        const pts: Vector3[] = []; for (let i = 0; i <= 22; i++) { const s = i / 22; pts.push(on(mix(a, b, s), h - deep * Math.sin(Math.PI * s), 0.045)); }
        tube(y.gold, pts, (s) => (0.016 + 0.052 * Math.sin(Math.PI * s)) * (0.80 + 0.20 * Math.abs(Math.sin(s * Math.PI * 8))), 9, GOLD);
    };
    const row = (xs: number[], h: number, size: number, deep: number): void => { xs.forEach((x, i) => { rose(x, h, size); if (i > 0 && deep > 0) { swag(xs[i - 1] + size * 0.8, x - size * 0.8, h - 0.02, deep); } tube(y.gold, curve([on(x, h - size * 0.7, 0.03), on(x, h - size - 0.10, 0.045), on(x, h - size - 0.22, 0.045), on(x, h - size - 0.34, 0.03)], 18), (q) => 0.010 + 0.046 * Math.abs(Math.sin(q * Math.PI * 3)) * (1 - 0.55 * q), 8, GOLD); }); };
    row([8.95, 10.25, 11.55, 13.0, 14.3], 5.66, 0.17, 0.26);
    row([-5.05, -7.35, -9.62], 5.92, 0.16, 0.0);
    row([3.55], 4.15, 0.17, 0); row([5.80], 4.15, 0.17, 0);
    // The vine.
    const a = -12.55, b = -5.2, period = 1.47, wave = (x: number): number => 4.24 + 0.17 * Math.sin((x - a) / period * Math.PI * 2), stem: Vector3[] = [];
    for (let i = 0; i <= 150; i++) { const x = mix(a, b, i / 150); stem.push(on(x, wave(x), 0.03)); }
    tube(y.gold, stem, (s) => 0.034 * Math.min(1, 0.2 + 8 * s, 0.2 + 8 * (1 - s)), 7, GOLD);
    for (let k = 0; k < 10; k++) {
        const up = k % 2 === 0 ? 1 : -1, c = a + (k * 0.5 + 0.25) * period, line: Vector3[] = [];
        for (let i = 0; i <= 26; i++) { const s = i / 26, q = Math.PI * (up > 0 ? 1 : -1) + up * s * Math.PI * 3.2, w = 0.25 * (1 - 0.80 * s); line.push(on(c + 0.03 + Math.cos(q) * w * 1.15, 4.24 - up * 0.10 + Math.sin(q) * w * up * 0.80 * up, 0.035)); }
        tube(y.gold, line, (s) => 0.030 * (1 - 0.35 * s), 7, GOLD);
        lathe(y.gold, [[0, 0.055], [0.04, 0.05], [0.065, 0.025], [0.07, 0.0001]], 10, frame(on(c + 0.03, 4.24 - up * 0.10, 0.0), v3(1, 0, 0), normal(c, 4.24)), GOLD);
    }
}
const barrel = (long: number, r: number): number[][] => [[0, 0.0001], [0.02, r * 0.95], [0.05, r * 1.2], [long * 0.30, r * 1.12], [long * 0.31, r * 1.24], [long * 0.34, r * 1.24], [long * 0.35, r * 1.05], [long * 0.56, r * 0.98], [long * 0.57, r * 1.08], [long * 0.59, r * 1.08], [long * 0.60, r * 0.92], [long * 0.90, r * 0.76], [long * 0.91, r * 0.90], [long * 0.94, r * 1.06], [long * 0.98, r * 1.08], [long, r * 0.96], [long, r * 0.50], [long * 0.9, r * 0.46], [long * 0.8, 0.0001]];
const guns = new Map<string, Stamp>();
/** A cannon whose muzzle points along `aim`, its breech at `o`. */
export function cannon(y: Yard, o: Vector3, aim: Vector3, long: number, r: number): void {
    const key = `${long}`; let g = guns.get(key); if (g === undefined) { g = turned(barrel(long, r), 20, 40); guns.set(key, g); }
    const u = aim.clone().normalize(), x = new Vector3().crossVectors(u, UP).normalize(), z = new Vector3().crossVectors(x, u);
    y.iron.add(g, IRON, new Matrix4().makeBasis(x, u, z).setPosition(o.x, o.y, o.z));
}
function port(y: Yard, p: number[]): void {
    const x = p[0], a = p[1], b = p[2], w = p[3], lower = a < 3, c = (a + b) / 2, o = normal(x, c), u = upward(x, c), m = side(x, c), t = new Vector3().crossVectors(u, o).normalize();
    const place = (dx: number, dy: number, out: number): Vector3 => m.clone().addScaledVector(t, dx).addScaledVector(u, dy).addScaledVector(o, out);
    const tall = b - a, deep = lower ? 0.36 : 0.24, f = lower ? 0.09 : 0.065;
    // Frame.
    for (const s of [-1, 1]) {
        beamOf(y.timber, place(s * (w + f * 0.35), -tall / 2 - f, -deep / 2 + 0.06), place(s * (w + f * 0.35), tall / 2 + f, -deep / 2 + 0.06), deep, f, lower ? RED : OAK, o, 0.012);
        beamOf(y.timber, place(-w, s * (tall / 2 + f * 0.35), -deep / 2 + 0.065), place(w, s * (tall / 2 + f * 0.35), -deep / 2 + 0.065), f, deep, lower ? RED : OAK, u, 0.012);
    }
    if (!lower) {
        // Closed by two boards that shut round the gun, or one would look through her at the sky.
        for (const s of [-1, 1]) { block(y.timber, 2 * w + 0.10, tall / 2 + 0.045, 0.045, frame(place(0, s * (tall / 4 + 0.022), -0.12), t, u), TAR, 0.014); }
        block(y.timber, 2 * w + 0.10, 0.08, 0.03, frame(place(0, 0, -0.155), t, u), BLACK, 0.004);
        if (a > 5) {
            // A gilded wreath round the ports of the quarterdeck.
            const ring: Vector3[] = []; for (let i = 0; i <= 40; i++) { const q = i / 40 * Math.PI * 2; ring.push(place(Math.cos(q) * (w + 0.13), Math.sin(q) * (tall / 2 + 0.16), 0.05)); }
            tube(y.gold, ring, (q) => 0.058 + 0.018 * Math.abs(Math.sin(q * Math.PI * 14)), 8, GOLD);
        }
        return;
    }
    // The gun room behind: a dark box, shut on all sides but the port itself: its walls begin within the frame. In its mouth the pane.
    y.panes.add(net((i, j, q) => { q.copy(place((i * 2 - 1) * w, (j - 0.5) * tall, 0.03)); }, 1, 1), BLACK);
    const r = 1.36, mid0 = -0.10 - r / 2, box = (dx: number, dy: number, dz: number, along: Vector3, sx: number, sy: number, sz: number): void => block(y.timber, sx, sy, sz, frame(place(dx, dy, dz), along, u), BLACK, 0.01);
    box(0, 0, -0.10 - r, t, 1.5, 1.3, 0.05); box(0, 0.62, mid0, t, 1.5, 0.05, r); box(0, -0.62, mid0, t, 1.5, 0.05, r); box(-0.72, 0, mid0, t, 0.05, 1.3, r); box(0.72, 0, mid0, t, 0.05, 1.3, r);
    cannon(y, place(0, -0.06, -1.25), o.clone().add(v3(0, 0.12, 0)), 1.95, 0.175);
    block(y.timber, 0.5, 0.3, 0.9, frame(place(0, -0.42, -0.75), t, u), OAK);
    // The lid, open: two layers of wood, red inside, on iron straps, held by two ropes.
    const tilt = 0.30 + dice.of(-0.05, 0.05), along = o.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(u, Math.sin(tilt)), face = new Vector3().crossVectors(t, along), hinge = place(0, tall / 2 + f + 0.02, 0.09);
    if (face.y < 0) { face.multiplyScalar(-1); }
    const mid = hinge.clone().addScaledVector(along, tall / 2 + 0.02);
    block(y.timber, tall + 0.04, 0.045, 2 * w + 0.06, frame(mid.clone().addScaledVector(face, 0.024), along, face), OCHRE, 0.012);
    block(y.timber, tall - 0.06, 0.04, 2 * w - 0.05, frame(mid.clone().addScaledVector(face, -0.018), along, face), RED, 0.012);
    for (const s of [-1, 1]) {
        block(y.iron, tall * 0.86, 0.018, 0.07, frame(mid.clone().addScaledVector(face, 0.052).addScaledVector(t, s * w * 0.55), along, face), IRON, 0.006);
        const ring = mid.clone().addScaledVector(face, 0.05).addScaledVector(t, s * w * 0.55).addScaledVector(along, tall * 0.36), eye = place(s * w * 0.55, tall / 2 + 0.62, 0.03);
        tube(y.ropes, [ring, eye], () => 0.012, 4, ROPE);
    }
}
export const ROPE = tint(0x8d7650), TARRED = tint(0x2e241b);

/* ---------- decks ---------- */
function sheet(y: Yard, a: number, b: number, h: number, inset = 0.17): void {
    const n = Math.ceil((b - a) / 0.35), k = 14;
    const q = net((i, j, o) => {
        const x = mix(a, b, i / n), w = 1 - 2 * j / k, yy = high(h, x), z = Math.max(0.02, half(x, yy) - inset);
        o.set(x, yy + 0.09 * (1 - w * w), w * z);
    }, n, k);
    for (let c = 0; c < q.t.length; c += 2) { q.t[c] = q.p[c / 2 * 3]; q.t[c + 1] = q.p[c / 2 * 3 + 2]; }
    y.deck.add(q, PLANK);
}
export const crown = (h: number, x: number, z: number): number => { const yy = high(h, x), w = z / Math.max(0.1, half(x, yy)); return yy + 0.09 * (1 - w * w); };
export function decks(y: Yard): void {
    sheet(y, QUARTER - 0.3, FORE + 0.3, DECK.main); sheet(y, POOP - 0.3, QUARTER + 0.22, DECK.quarter); sheet(y, -16.9, POOP + 0.22, DECK.poop); sheet(y, FORE - 0.22, 15.6, DECK.fore);
    bulkhead(y, QUARTER, DECK.main, DECK.quarter, 1); bulkhead(y, POOP, DECK.quarter, DECK.poop, 1); bulkhead(y, FORE, DECK.main, DECK.fore, -1);
    // Railings with turned posts at the breaks of the decks; gaps for the stairs.
    for (const s of [-1, 1]) {
        fence(y, v3(QUARTER + 0.12, crown(DECK.quarter, QUARTER, 0), 0), v3(QUARTER + 0.12, crown(DECK.quarter, QUARTER, 1.5), s * 1.55), 0.86);
        fence(y, v3(POOP + 0.12, crown(DECK.poop, POOP, 0), 0), v3(POOP + 0.12, crown(DECK.poop, POOP, 1.4), s * 1.45), 0.80);
        fence(y, v3(FORE - 0.12, crown(DECK.fore, FORE, 0), 0), v3(FORE - 0.12, crown(DECK.fore, FORE, 1.5), s * 1.55), 0.80);
        stairs(y, v3(QUARTER + 0.2, crown(DECK.quarter, QUARTER, 2.1), s * 2.15), crown(DECK.main, QUARTER + 1.5, 2.1), 1, 1.0);
        stairs(y, v3(POOP + 0.2, crown(DECK.poop, POOP, 2), s * 2.0), crown(DECK.quarter, POOP + 1.4, 2), 1, 0.95);
        stairs(y, v3(FORE - 0.2, crown(DECK.fore, FORE, 2.1), s * 2.15), crown(DECK.main, FORE - 1.5, 2.1), -1, 1.0);
    }
}
/** The wall under the edge of a deck, looking forward (`face` 1) or aft (-1): boards, a door, two windows a side, posts with gilded caps. */
function bulkhead(y: Yard, x: number, h0: number, h1: number, face: number): void {
    const y0 = high(h0, x) - 0.1, y1 = high(h1, x) + 0.03, b = half(x, y1) - 0.1, n = 24, k = 8;
    const q = net((i, j, o) => { o.set(x, mix(y0, y1, j / k), -face * mix(-b, b, i / n)); }, n, k);
    for (let c = 0; c < q.t.length; c += 2) { q.t[c] = q.p[c / 2 * 3 + 1] + 7; q.t[c + 1] = q.p[c / 2 * 3 + 2]; }
    y.timber.add(q, OAK);
    const f = face, on = (z: number, yy: number, out: number): Matrix4 => at(x + f * out, yy, z, 90);
    const tall = y1 - y0, floor = y0 + 0.1;
    // Vertical boards with gaps between them.
    for (let z = -b + 0.12; z < b; z += 0.26) { block(y.timber, tall - 0.05, 0.245, 0.03, new Matrix4().makeBasis(v3(0, 1, 0), v3(0, 0, 1), v3(1, 0, 0)).setPosition(x + f * 0.012, (y0 + y1) / 2, z), OAK, 0.01); }
    block(y.timber, 2 * b, 0.16, 0.10, on(0, y1 - 0.16, 0.05), RED, 0.02); block(y.timber, 2 * b, 0.14, 0.07, on(0, floor + 0.05, 0.03), TAR, 0.02);
    // The edge of the deck above.
    block(y.timber, 2 * b + 0.05, 0.11, 0.09, on(0, y1 + 0.02, 0.24), OAK, 0.02);
    for (let i = 0; i <= 8; i++) { const z = mix(-b + 0.1, b - 0.1, i / 8); if (Math.abs(z) < 0.3) { continue; } block(y.timber, tall - 0.3, 0.12, 0.12, new Matrix4().makeBasis(v3(0, 1, 0), v3(0, 0, 1), v3(1, 0, 0)).setPosition(x + f * 0.06, (floor + y1) / 2 - 0.03, z), RED, 0.02); block(y.gold, 0.17, 0.08, 0.17, at(x + f * 0.07, y1 - 0.27, z), GOLD, 0.02); block(y.gold, 0.16, 0.05, 0.16, at(x + f * 0.07, floor + 0.2, z), GOLD, 0.015); }
    // Door.
    const dw = 0.78, dh = Math.min(1.62, tall - 0.34);
    block(y.timber, dh, dw, 0.05, new Matrix4().makeBasis(v3(0, 1, 0), v3(0, 0, 1), v3(1, 0, 0)).setPosition(x + f * 0.04, floor + dh / 2, 0), TAR, 0.012);
    for (const s of [-1, 1]) { block(y.timber, dh + 0.08, 0.09, 0.09, new Matrix4().makeBasis(v3(0, 1, 0), v3(0, 0, 1), v3(1, 0, 0)).setPosition(x + f * 0.05, floor + dh / 2, s * (dw / 2 + 0.03)), OAK, 0.015); }
    block(y.timber, dw + 0.24, 0.10, 0.11, on(0, floor + dh + 0.03, 0.05), OAK, 0.02);
    for (const q2 of [0.3, 0.72]) { block(y.iron, dw * 0.8, 0.05, 0.02, on(0, floor + dh * q2, 0.075), IRON, 0.006); }
    // Windows.
    for (let i = 0; i < 2; i++) { for (const s of [-1, 1]) { const z = s * mix(-b + 0.1, b - 0.1, (i + 5.5) / 8); pane(y, v3(x + f * 0.03, floor + tall * 0.52, z), v3(0, 0, f), UP, 0.40, 0.62, 3, 4); } }
}
/** A window: glass in small panes behind a wooden frame. `right` is where its right side lies as seen from outside. */
export function pane(y: Yard, o: Vector3, right: Vector3, up: Vector3, w: number, h: number, nx: number, ny: number, thick = 0.07): void {
    const out = new Vector3().crossVectors(right, up).normalize(), spot = (a: number, b: number, c: number): Vector3 => o.clone().addScaledVector(right, a).addScaledVector(up, b).addScaledVector(out, c);
    const q = net((i, j, t) => { t.copy(spot((i / 2 - 0.5) * w, (j / 2 - 0.5) * h, 0.012)); }, 2, 2);
    const id = dice.of(0, 50); for (let c = 0; c < q.t.length; c += 2) { q.t[c] = q.t[c] * nx + Math.floor(id) * nx; q.t[c + 1] = q.t[c + 1] * ny; }
    y.glass.add(q, [1, 0.72, 0.36]);
    for (let i = 1; i < nx; i++) { beamOf(y.timber, spot((i / nx - 0.5) * w, -h / 2, 0.022), spot((i / nx - 0.5) * w, h / 2, 0.022), 0.022, 0.02, OCHRE, out, 0.004); }
    for (let j = 1; j < ny; j++) { beamOf(y.timber, spot(-w / 2, (j / ny - 0.5) * h, 0.022), spot(w / 2, (j / ny - 0.5) * h, 0.022), 0.022, 0.02, OCHRE, out, 0.004); }
    for (const s of [-1, 1]) {
        beamOf(y.timber, spot(s * (w / 2 + thick / 2), -h / 2 - thick, 0.03), spot(s * (w / 2 + thick / 2), h / 2 + thick, 0.03), 0.08, thick, RED, out, 0.012);
        beamOf(y.timber, spot(-w / 2, s * (h / 2 + thick / 2), 0.03), spot(w / 2, s * (h / 2 + thick / 2), 0.03), 0.08, thick, RED, out, 0.012);
    }
}
let post: Stamp | null = null;
/** A railing with turned posts from a to b (at the foot of the posts). */
export function fence(y: Yard, a: Vector3, b: Vector3, tall: number, colour = OAK, gap = 0.2): void {
    if (post === null) { post = turned([[0, 0.034], [0.10, 0.034], [0.11, 0.020], [0.18, 0.030], [0.32, 0.042], [0.44, 0.028], [0.60, 0.019], [0.80, 0.022], [0.84, 0.032], [0.88, 0.022], [0.90, 0.034], [1, 0.034]], 8, 50); }
    const n = Math.max(1, Math.round(a.distanceTo(b) / gap));
    for (let i = 0; i <= n; i++) {
        const p = a.clone().lerp(b, i / n);
        if (i % 7 === 0 || i === n) { block(y.timber, tall + 0.10, 0.085, 0.085, new Matrix4().makeBasis(v3(0, 1, 0), v3(0, 0, 1), v3(1, 0, 0)).setPosition(p.x, p.y + tall / 2 + 0.03, p.z), colour, 0.012); lathe(y.gold, [[0, 0.02], [0.02, 0.05], [0.06, 0.055], [0.10, 0.035], [0.12, 0.001]], 10, at(p.x, p.y + tall + 0.07, p.z), GOLD); }
        else { y.timber.add(post, colour, new Matrix4().makeScale(1, tall - 0.05, 1).setPosition(p.x, p.y, p.z)); }
    }
    const lift = v3(0, tall, 0); beamOf(y.timber, a.clone().add(lift), b.clone().add(lift), 0.07, 0.13, colour, UP, 0.02); beamOf(y.timber, a.clone().add(v3(0, 0.05, 0)), b.clone().add(v3(0, 0.05, 0)), 0.06, 0.10, colour, UP, 0.015);
}
/** Stairs from the edge of a deck down to `low`, running in the direction `dir` (1 forward). */
function stairs(y: Yard, topp: Vector3, low: number, dir: number, wide: number): void {
    const fall = topp.y - low, n = Math.round(fall / 0.22), run = fall * 0.72;
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; block(y.timber, wide, 0.045, 0.25, at(topp.x + dir * run * t, topp.y - fall * t - 0.08, topp.z, 90), PLANK, 0.012); }
    for (const s of [-1, 1]) {
        const z = topp.z + s * wide / 2;
        beamOf(y.timber, v3(topp.x - dir * 0.02, topp.y - 0.08, z), v3(topp.x + dir * run, low + 0.02, z), 0.26, 0.055, OAK);
        beamOf(y.timber, v3(topp.x, topp.y + 0.82, z), v3(topp.x + dir * run, low + 0.88, z), 0.06, 0.07, OAK);
        for (const t of [0.02, 0.5, 0.98]) { const c = v3(topp.x + dir * run * t, topp.y - fall * t, z); beamOf(y.timber, c.clone().add(v3(0, -0.05, 0)), c.clone().add(v3(0, 0.84, 0)), 0.06, 0.06, OAK, v3(1, 0, 0)); }
    }
}
/** The keel under her, the stem that rises from it, and the sternpost: the keel ends under it, a little raised. */
export function keel(y: Yard): void {
    beamOf(y.timber, v3(xStern(-DRAUGHT) - 0.22, -DRAUGHT - 0.02, 0), v3(-13.6, -DRAUGHT - 0.12, 0), 0.54, 0.36, TAR, v3(0, 1, 0), 0.05);
    beamOf(y.timber, v3(xStern(-DRAUGHT - 0.1) - POST / 2 + 0.03, -DRAUGHT - 0.1, 0), v3(xStern(2.35) - POST / 2 + 0.03, 2.35, 0), 0.32, POST, TAR, v3(0, 0, 1), 0.02);
    beamOf(y.timber, v3(-13.7, -DRAUGHT - 0.12, 0), v3(xStem(-DRAUGHT) - 0.3, -DRAUGHT - 0.12, 0), 0.62, 0.38, TAR, v3(0, 1, 0), 0.03);
    const hs = [-DRAUGHT - 0.05, -4.2, -3.6, -3.0, -2.4, -1.8, -1.2, -0.6, 0.0, 0.5];
    for (let i = 0; i + 1 < hs.length; i++) { const a = v3(xStem(hs[i]) - 0.02, hs[i], 0), b = v3(xStem(hs[i + 1]) - 0.02, hs[i + 1], 0), d = b.clone().sub(a).normalize().multiplyScalar(0.06); beamOf(y.timber, a.sub(d), b.add(d), 0.34, 0.30, TAR, v3(0, 0, 1), 0.02); }
}
/** How thick the sternpost is, from its fore side to its after side. */
const POST = 0.30;
/** The rudder and the irons it hangs on: a hand's breadth of air between it and the sternpost, its heel rounded and rising aft. */
export function rudder(y: Yard): void {
    const line: Vector2[] = [];
    for (const h of [-4.5, -3.0, -1.5, 0, 1.4, 2.38, 2.5]) { line.push(new Vector2(xStern(Math.min(h, 2.38)) - POST - 0.02, h)); }
    for (const q of [[-16.35, 2.5], [-16.5, 1.4], [-16.75, 0.1], [-17.02, -1.0], [-17.14, -1.9], [-17.2, -2.8], [-17.17, -3.3], [-17.06, -3.7], [-16.88, -4.02], [-16.62, -4.25], [-16.3, -4.39], [-15.9, -4.47]]) { line.push(new Vector2(q[0], q[1])); }
    y.timber.add(flat([...line].reverse(), 0.26), TAR);
    for (const h of [-3.4, -1.2, 0.5, 1.7]) { block(y.iron, 0.8, 0.09, 0.31, at(xStern(h) - 0.42, h, 0), IRON, 0.01); }
}
