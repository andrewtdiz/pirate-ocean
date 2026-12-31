import { Matrix4, Vector2, Vector3 } from "three";
import { half, high, RAIL, side, stern, sternNormal, xStern } from "./form";
import { at, bar, bead, beamOf, Bin, clamp, curve, flat, frame, lathe, mix, moulding, net, smooth, Step, tube, v3 } from "./kit";
import { fence, GOLD, OAK, pane, RED, TAR, Yard } from "./hull";

/** The stern: tuck and counter, two rows of windows, a balcony, the carved crest, side galleries and three lanterns. */
const KNEE = 2.4, SIDE = high(RAIL.poop, -15.5);
/** Upper edge of the carved crest at w (-1..1). */
const crest = (w: number): number => { const a = Math.abs(w); return SIDE + 0.12 + 1.30 * Math.pow(Math.max(0, Math.cos(a * Math.PI / 2 * 0.98)), 1.3) + 0.16 * Math.exp(-Math.pow((a - 0.80) / 0.10, 2)); };
/** Across the stern at a height, `out` off it. */
function across(yy: (w: number) => number, out: number, a = -1, b = 1, n = 28): Step[] {
    const ws: number[] = []; for (let i = 0; i <= n; i++) { ws.push(mix(a, b, i / n)); }
    const p = ws.map((w) => stern(w, yy(w), out));
    return ws.map((w, i) => {
        const o = sternNormal(w, yy(w)), t = p[Math.min(n, i + 1)].clone().sub(p[Math.max(0, i - 1)]).normalize();
        o.addScaledVector(t, -o.dot(t)).normalize();
        const up = new Vector3().crossVectors(o, t); if (up.y < 0) { up.multiplyScalar(-1); }
        return { p: p[i], out: o, up };
    });
}
const flatly = (h: number) => (_w: number): number => h;
/** A spot on the stern z metres from the middle. */
const on = (z: number, y: number, out: number): Vector3 => stern(clamp(z / half(xStern(y), y), -1.02, 1.02), y, out);
/** Carved work: a line in (z, y) on the stern, swelling and tapering like a leaf. */
function carve(y: Yard, line: number[][], r: number, swell = 0.5, n = 14, out = 0.03): void {
    const pts = curve(line.map((q) => v3(q[0], q[1], 0)), n).map((q) => on(q.x, q.y, out));
    tube(y.gold, pts, (t) => r * (0.25 + 0.75 * Math.pow(Math.sin(Math.PI * clamp(mix(0.06, 0.97, t), 0, 1)), swell)), 8, GOLD);
}
function spiral(y: Yard, z: number, h: number, r: number, turns: number, hand: number, start: number, thick: number): void {
    const line: number[][] = []; const n = Math.round(turns * 14);
    for (let i = 0; i <= n; i++) { const t = i / n, a = start + hand * t * turns * Math.PI * 2, q = r * (1 - 0.86 * t); line.push([z + Math.cos(a) * q, h + Math.sin(a) * q]); }
    const pts = line.map((q) => on(q[0], q[1], 0.035));
    tube(y.gold, pts, (t) => thick * (1 - 0.35 * t), 8, GOLD);
    lathe(y.gold, [[0, thick * 1.5], [0.05, thick * 1.4], [0.085, thick * 0.6], [0.09, 0.0001]], 12, frame(on(z, h, 0.0), v3(0, 0, 1), sternNormal(0, h)), GOLD);
}
export function aft(y: Yard): void {
    // Below the knuckle she is planked like the hull; above it panelled.
    const plate = (bin: Bin, ys: number[], colour: number[], limit: boolean, inside: boolean): void => {
        const n = 32, k = ys.length - 1;
        const q = net((i, j, o) => { const w = (i / n * 2 - 1) * (inside ? -0.96 : 1), h = limit ? Math.min(ys[j], crest(w)) : ys[j]; o.copy(stern(w, h, inside ? -0.16 : 0)); }, n, k);
        for (let c = 0; c < q.t.length; c += 2) { q.t[c] = q.p[c / 2 * 3 + 2]; q.t[c + 1] = q.p[c / 2 * 3 + 1]; }
        bin.add(q, colour);
    };
    plate(y.hull, [-4.7, -4.6, -4.3, -3.9, -3.4, -3, -2.6, -2.2, -1.8, -1.4, -1, -0.6, -0.2, 0.2, 0.6, 1, 1.4, 1.8, 2.1, KNEE], [1, 1, 1], false, false);
    plate(y.timber, [KNEE, 2.6, 2.8, 3.0, 3.2, 3.4, 3.6, 3.9], RED, false, false);
    plate(y.timber, [3.9, 4.2, 4.6, 5.0, 5.3, 5.6, 6.0, 6.4, 6.8, 7.2, 7.5], OAK, false, false);
    const upper = [7.5, 7.8, 8.1, 8.4, 8.6, 8.8, 9.0, 9.2, 9.4, 9.6, 9.8, 10.0, 10.2]; plate(y.timber, upper, RED, true, false); plate(y.timber, [7.4, ...upper], RED, true, true);
    // Mouldings, each a dark step with a gilded line on it.
    const line = (h: number, out: number, tall: number, gilt = true): void => { moulding(y.timber, across(flatly(h), -0.02), bar(out + 0.02, tall, 0.025), TAR); if (gilt) { moulding(y.gold, across(flatly(h + tall / 2), out), bead(0.035, tall * 0.55), GOLD); } };
    line(KNEE - 0.08, 0.12, 0.20); line(3.60, 0.10, 0.14); line(3.86, 0.16, 0.12); line(5.18, 0.10, 0.12); line(7.36, 0.14, 0.16); line(7.62, 0.08, 0.08);
    moulding(y.gold, across(crest, 0.0, -1, 1, 60), [[-0.20, 0], [0.10, 0], [0.14, 0.05], [0.10, 0.10], [-0.20, 0.10]], GOLD);
    // The balcony: floor on brackets, a turned railing.
    moulding(y.timber, across(flatly(5.42), -0.05, -0.98, 0.98), bar(0.66, 0.11, 0.03), OAK); moulding(y.gold, across(flatly(5.475), 0.61, -0.98, 0.98), bead(0.04, 0.09), GOLD);
    for (let i = 0; i <= 8; i++) { const w = mix(-0.92, 0.92, i / 8), z = w * half(xStern(5), 5); carve3(y, [on(z, 5.02, 0.02), on(z, 5.12, 0.24), on(z, 5.30, 0.42), on(z, 5.40, 0.56)], 0.06); }
    for (let i = 0; i < 6; i++) { const w0 = mix(-0.96, 0.96, i / 6), w1 = mix(-0.96, 0.96, (i + 1) / 6), f = (w: number): Vector3 => { const q = stern(w, 5.53, 0.53); return q; }; fence(y, f(w0), f(w1), 0.56, OAK, 0.15); }
    // Windows with gilded posts between them.
    const right = (z: number, h: number): Vector3 => on(z + 0.05, h, 0).sub(on(z - 0.05, h, 0)).normalize(), rise = (z: number, h: number): Vector3 => on(z, h + 0.05, 0).sub(on(z, h - 0.05, 0)).normalize();
    for (const row of [[4.52, 0.88, 6, 0.58, 0.96], [6.62, 0.86, 5, 0.58, 1.06]]) {
        for (let i = 0; i < row[2]; i++) { const z = (i - (row[2] - 1) / 2) * row[1]; pane(y, on(z, row[0], 0.02), right(z, row[0]), rise(z, row[0]), row[3], row[4], 4, 6); arch(y, z, row[0] + row[4] / 2 + 0.10, row[3] / 2 + 0.05); }
        for (let i = 0; i <= row[2]; i++) {
            const z = (i - row[2] / 2) * row[1], a = row[0] - row[4] / 2 - 0.05, b = row[0] + row[4] / 2 + 0.06;
            tube(y.gold, [on(z, a, 0.06), on(z, a + 0.12, 0.07), on(z, mix(a, b, 0.4), 0.07), on(z, mix(a, b, 0.75), 0.07), on(z, b - 0.08, 0.08), on(z, b + 0.05, 0.09)], (t) => t < 0.12 ? 0.065 : t > 0.86 ? 0.075 : mix(0.052, 0.038, t), 10, GOLD);
        }
    }
    // The crest: a compass star in a wreath, held by two sea serpents' tails, and scrolls to the corners.
    const c = 8.92;
    for (const r of [[0.60, 0.055], [0.47, 0.030]]) { const ring: Vector3[] = []; for (let i = 0; i <= 56; i++) { const a = i / 56 * Math.PI * 2; ring.push(on(Math.cos(a) * r[0], c + Math.sin(a) * r[0], 0.04)); } tube(y.gold, ring, (t) => r[1] * (1 + 0.28 * Math.abs(Math.sin(t * Math.PI * 28))), 8, GOLD); }
    const star: Vector2[] = []; for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, r = i % 2 === 1 ? 0.13 : i % 4 === 0 ? 0.45 : 0.29; star.push(new Vector2(Math.cos(a) * r, Math.sin(a) * r)); }
    y.gold.add(flat(star, 0.07), GOLD, frame(on(0, c, 0.05), v3(0, 0, 1), rise(0, c)));
    lathe(y.gold, [[0, 0.12], [0.05, 0.11], [0.09, 0.06], [0.10, 0.0001]], 16, frame(on(0, c, 0.06), v3(0, 0, 1), sternNormal(0, c)), GOLD);
    for (const s of [-1, 1]) {
        spiral(y, s * 1.05, 8.62, 0.27, 1.7, s, s > 0 ? Math.PI * 0.9 : Math.PI * 0.1, 0.045);
        carve(y, [[s * 0.62, 8.55], [s * 0.80, 8.98], [s * 1.12, 9.12], [s * 1.42, 8.86], [s * 1.62, 8.42]], 0.065);
        spiral(y, s * 1.66, 8.20, 0.20, 1.5, -s, s > 0 ? Math.PI * 0.5 : Math.PI * 0.5, 0.036);
        carve(y, [[s * 0.28, 9.52], [s * 0.55, 9.62], [s * 0.86, 9.36], [s * 1.12, 9.22]], 0.05);
        carve(y, [[s * 0.55, 8.32], [s * 0.95, 8.10], [s * 1.30, 8.02], [s * 1.44, 8.18]], 0.05);
        for (let i = 0; i < 5; i++) { const z = s * (0.66 + i * 0.17); carve(y, [[z, 8.46 - i * 0.05], [z + s * 0.10, 8.36 - i * 0.05], [z + s * 0.13, 8.20 - i * 0.04]], 0.035); }
        // Counter: long leaves between the stern ports.
        carve(y, [[s * 0.35, 3.18], [s * 0.70, 3.38], [s * 1.10, 3.30], [s * 1.35, 3.05]], 0.055); spiral(y, s * 1.55, 3.12, 0.17, 1.4, -s, Math.PI * 0.5, 0.032);
        carve(y, [[s * 1.75, 3.02], [s * 2.10, 3.30], [s * 2.45, 3.24], [s * 2.62, 3.02]], 0.05); carve(y, [[s * 0.30, 3.02], [s * 0.72, 2.92], [s * 1.12, 2.86]], 0.04);
        // Corner posts, carved.
        const w = s * 0.985; tube(y.gold, curve([3.7, 4.2, 4.8, 5.4, 6.1, 6.8, 7.4].map((h) => stern(w, h, 0.05)), 40), (t) => 0.085 + 0.028 * Math.sin(t * Math.PI * 9), 10, GOLD);
    }
    tube(y.gold, [on(-0.24, 3.1, 0.04), on(0, 3.22, 0.05), on(0.24, 3.1, 0.04)], (t) => 0.04 + 0.05 * Math.sin(Math.PI * t), 8, GOLD);
    // Lanterns.
    lantern(y, stern(0, crest(0), 0.10).add(v3(0, 0.10, 0)), 1.25); for (const s of [-1, 1]) { lantern(y, stern(s * 0.80, crest(0.80), 0.06).add(v3(0, 0.08, 0)), 0.95); }
}
function carve3(y: Yard, pts: Vector3[], r: number): void { tube(y.gold, curve(pts, 8), (t) => r * (0.6 + 0.6 * t), 8, GOLD); }
function arch(y: Yard, z: number, h: number, w: number): void { carve(y, [[z - w, h - 0.02], [z - w * 0.5, h + 0.08], [z, h + 0.12], [z + w * 0.5, h + 0.08], [z + w, h - 0.02]], 0.034, 0.3, 12, 0.05); }
/** A large lantern, `s` metres tall from its foot. */
export function lantern(y: Yard, o: Vector3, s: number): void {
    const m = new Matrix4().makeScale(s, s, s).setPosition(o.x, o.y, o.z);
    lathe(y.gold, [[-0.10, 0.035], [0.02, 0.035], [0.05, 0.08], [0.08, 0.05], [0.13, 0.05], [0.17, 0.17], [0.20, 0.20], [0.24, 0.20], [0.245, 0.0001]], 12, m, GOLD);
    lathe(y.glass, [[0.24, 0.165], [0.42, 0.215], [0.60, 0.245], [0.62, 0.245]], 6, m, [2.2, 1.35, 0.55], 20);
    lathe(y.gold, [[0.60, 0.26], [0.63, 0.29], [0.66, 0.28], [0.72, 0.21], [0.80, 0.15], [0.83, 0.15], [0.85, 0.09], [0.90, 0.055], [0.94, 0.07], [0.97, 0.05], [1.0, 0.0001]], 12, m, GOLD, 30);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, q = (r: number, h: number): Vector3 => v3(Math.cos(a) * r, h, Math.sin(a) * r).applyMatrix4(m); tube(y.gold, [q(0.175, 0.22), q(0.225, 0.42), q(0.255, 0.62)], () => 0.017 * s, 6, GOLD); beamOf(y.gold, v3(Math.cos(a) * 0.225, 0.42, Math.sin(a) * 0.225).applyMatrix4(m), v3(Math.cos(a + Math.PI / 3) * 0.225, 0.42, Math.sin(a + Math.PI / 3) * 0.225).applyMatrix4(m), 0.018 * s, 0.018 * s, GOLD); }
}
/** The gallery that bulges from her side at the stern: windows two high, a leaded roof, a carved foot. Starboard; `mirror` makes the other. */
export function gallery(y: Yard): void {
    const bins = [y.timber, y.gold, y.glass], marks = bins.map((b) => b.mark());
    const us = [0, 0.02, 0.10, 0.18, 0.26, 0.27, 0.40, 0.50, 0.60, 0.73, 0.74, 0.82, 0.90, 0.98, 1], x0 = (u: number): number => mix(-15.42, -13.05, u);
    const bulge = (u: number): number => Math.min(1, 0.05 + Math.min(u, 1 - u) / 0.265);
    const depth = (h: number): number => h < 3.45 ? 0.80 * Math.pow(smooth(2.0, 3.45, h), 0.8) : h < 6.85 ? 0.80 : 0.80 * Math.sqrt(Math.max(0, 1 - Math.pow((h - 6.85) / 0.95, 2)));
    const spot = (u: number, h: number, more = 0): Vector3 => side(x0(u), h, depth(h) * bulge(u) + more);
    const part = (hs: number[], colour: number[], crease: number): void => {
        const q = net((i, j, o) => { o.copy(spot(us[i], hs[j])); }, us.length - 1, hs.length - 1, "", crease);
        for (let c = 0; c < q.t.length; c += 2) { q.t[c] = q.p[c / 2 * 3]; q.t[c + 1] = q.p[c / 2 * 3 + 1]; }
        y.timber.add(q, colour);
    };
    part([2.0, 2.2, 2.4, 2.6, 2.8, 3.0, 3.2, 3.45], RED, 25); part([3.45, 3.8, 4.2, 4.6, 5.0, 5.3, 5.7, 6.1, 6.5, 6.85], OAK, 25); part([6.85, 7.05, 7.25, 7.45, 7.6, 7.7, 7.77, 7.8], TAR, 25);
    const round = (h: number, more: number): Step[] => us.map((u) => { const p = spot(u, h, more), o = spot(u, h, more + 0.1).sub(p).normalize(), t = spot(Math.min(1, u + 0.02), h, more).sub(spot(Math.max(0, u - 0.02), h, more)).normalize(); o.addScaledVector(t, -o.dot(t)).normalize(); const up = new Vector3().crossVectors(o, t); if (up.y < 0) { up.multiplyScalar(-1); } return { p, out: o, up }; });
    for (const h of [3.38, 5.02, 5.22, 6.80]) { moulding(y.timber, round(h, -0.02), bar(0.11, 0.11, 0.025), TAR); moulding(y.gold, round(h + 0.055, 0.09), bead(0.03, 0.06), GOLD); }
    // Windows: on the slanting faces and two on the long one, in both storeys.
    for (const row of [[4.22, 0.98], [6.02, 1.00]]) {
        for (const q of [[0.14, 0.52], [0.385, 0.50], [0.615, 0.50], [0.865, 0.44]]) {
            const o = spot(q[0], row[0], 0.012), r = spot(q[0] + 0.03, row[0]).sub(spot(q[0] - 0.03, row[0])).normalize(), up = spot(q[0], row[0] + 0.1).sub(spot(q[0], row[0] - 0.1)).normalize();
            pane(y, o, r, up, q[1], row[1], 3, 6);
        }
        for (const u of [0.015, 0.265, 0.5, 0.735, 0.985]) { tube(y.gold, [spot(u, row[0] - 0.62, 0.05), spot(u, row[0] - 0.45, 0.05), spot(u, row[0] + 0.3, 0.05), spot(u, row[0] + 0.5, 0.06), spot(u, row[0] + 0.60, 0.06)], (t) => t < 0.14 || t > 0.86 ? 0.06 : 0.042, 8, GOLD); }
    }
    // Ribs of the roof and leaves under the foot.
    for (const u of [0.02, 0.265, 0.5, 0.735, 0.98]) {
        const roof: Vector3[] = [], foot: Vector3[] = [];
        for (let i = 0; i <= 8; i++) { roof.push(spot(u, mix(6.9, 7.79, i / 8), 0.02)); foot.push(spot(mix(0.5, u, smooth(0, 1, i / 8)), mix(2.05, 3.36, i / 8), 0.02)); }
        tube(y.gold, roof, () => 0.03, 6, GOLD); tube(y.gold, foot, (t) => 0.03 + 0.04 * Math.sin(Math.PI * t), 8, GOLD);
    }
    const k = side(x0(0.5), 7.85, 0.12); lathe(y.gold, [[-0.1, 0.10], [0.0, 0.12], [0.06, 0.06], [0.12, 0.09], [0.20, 0.07], [0.26, 0.0001]], 12, at(k.x, k.y, k.z), GOLD);
    const f = side(x0(0.5), 1.98, 0.05); lathe(y.gold, [[-0.30, 0.0001], [-0.24, 0.05], [-0.14, 0.09], [-0.04, 0.05], [0.04, 0.10], [0.12, 0.04]], 12, at(f.x, f.y, f.z), GOLD);
    bins.forEach((b, i) => { b.mirror(marks[i]); });
}
