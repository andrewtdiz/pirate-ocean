import { Vector2, Vector3 } from "three";
import { DECK, high, side, xStem } from "./form";
import { at, bar, bead, beamOf, block, clamp, curve, flat, frame, lathe, lerp, mix, moulding, Step, tube, v3 } from "./kit";
import { GOLD, SCALY, IRON, OAK, RED, ROPE, TAR, Yard } from "./hull";

/** The bow: the knee before the stem, the head with its rails and gratings, the sea serpent, anchors, and the bowsprit. */
export const sprit = (x: number): Vector3 => v3(x, 5.75 + (x - 12.4) * 0.44, 0);
export function fore(y: Yard): void {
    // The knee.
    const line: Vector2[] = [];
    for (const h of [-2.9, -2.2, -1.4, -0.6, 0.2, 1, 2, 3, 4, 5.2]) { line.push(new Vector2(xStem(h) - 0.10, h)); }
    for (const q of [[17.2, 4.92], [18.2, 4.86], [19.1, 5.06], [19.75, 5.45], [20.0, 5.30], [19.85, 4.80], [19.35, 4.15], [18.5, 3.40], [17.5, 2.62], [16.6, 1.75], [15.95, 0.85], [15.45, 0.0], [15.15, -0.7], [14.5, -1.7], [13.5, -2.6], [12.6, -3.05], [11.6, -3.05]]) { line.push(new Vector2(q[0], q[1])); }
    y.timber.add(flat([...line].reverse(), 0.36), TAR);
    // The stem itself, over the ends of the planks.
    const stem: Vector3[] = []; for (let h = -2.6; h <= 6.7; h += 0.3) { stem.push(v3(xStem(h) + 0.04, h, 0)); }
    tube(y.timber, stem, () => 0.20, 10, TAR);

    const bins = [y.timber, y.gold, y.iron, y.ropes], marks = bins.map((b) => b.mark());
    // Rails of the head, from her side to the serpent's neck.
    const ways = [
        [side(12.7, 5.02, 0.05), side(14.2, 4.86, 0.18), v3(16.6, 4.86, 1.52), v3(18.1, 4.92, 0.86), v3(19.1, 5.36, 0.50), v3(19.7, 6.05, 0.36)],
        [side(13.3, 4.16, 0.05), side(14.5, 3.98, 0.20), v3(16.8, 4.02, 1.06), v3(18.1, 4.22, 0.62), v3(19.1, 4.72, 0.38), v3(19.75, 5.30, 0.28)],
        [side(13.9, 3.20, 0.05), side(14.7, 3.10, 0.16), v3(16.8, 3.18, 0.66), v3(17.9, 3.48, 0.42), v3(18.9, 4.02, 0.28), v3(19.6, 4.62, 0.22)],
    ].map((q) => curve(q, 30));
    ways.forEach((pts, k) => {
        const n = pts.length - 1, steps: Step[] = pts.map((p, i) => { const t = pts[Math.min(n, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize(), o = new Vector3().crossVectors(t, v3(0, 1, 0)).normalize(); if (o.z < 0) { o.multiplyScalar(-1); } const up = new Vector3().crossVectors(o, t); if (up.y < 0) { up.multiplyScalar(-1); } return { p, out: o, up }; });
        const s = k === 0 ? 1 : 0.8; moulding(y.timber, steps, bar(0.13 * s, 0.17 * s, 0.03, -0.06, -0.08), k === 0 ? OAK : RED); moulding(y.gold, steps.map((q) => ({ p: q.p.clone().addScaledVector(q.out, 0.06 * s), out: q.out, up: q.up })), bead(0.03, 0.06), GOLD);
    });
    for (const t of [0.30, 0.44, 0.57, 0.69, 0.80]) {
        const i = Math.round(t * 30), a = ways[0][i], b = ways[1][Math.min(30, i + 1)], c = ways[2][Math.min(30, i + 2)], d = v3(c.x + 0.12, c.y - 0.42, 0.17);
        tube(y.timber, curve([a, b, c, d], 14), (q) => mix(0.085, 0.06, q), 8, OAK); tube(y.gold, curve([a, b, c, d], 14).map((p) => p.clone().add(v3(0, 0, 0.045))), (q) => 0.05 * Math.sin(Math.PI * clamp(q * 1.6, 0, 1)) + 0.008, 6, GOLD);
    }
    // The grating to stand on.
    for (let i = 5; i <= 23; i++) { const a = ways[0][i]; block(y.timber, a.z * 2, 0.05, 0.10, at(a.x, a.y - 0.10, 0, 90), OAK, 0.01); if (i < 23) { const b = lerp(a, ways[0][i + 1], 0.5); block(y.timber, b.z * 2, 0.05, 0.08, at(b.x, b.y - 0.10, 0, 90), OAK, 0.01); } }
    // Cheeks: two carved timbers from her side to the knee, and a leaf scroll between them.
    for (const q of [[2.30, 1.95, 2.55, 3.42, 16.6, 18.15], [1.66, 1.35, 1.72, 2.12, 15.9, 16.75]]) { tube(y.timber, curve([side(12.9, q[0] + 0.10, 0.0), side(14.4, q[1], 0.06), v3(q[4], q[2] - 0.15, 0.30), v3(q[5], q[3], 0.17)], 18), (t) => 0.012 + mix(0.125, 0.075, t) * Math.min(1, Math.sin(Math.PI * clamp(t, 0.0, 1.0)) * 2.6), 10, OAK); }
    tube(y.gold, curve([v3(16.2, 2.2, 0.30), v3(16.8, 2.72, 0.22), v3(17.5, 3.0, 0.21), v3(18.2, 3.62, 0.20), v3(18.8, 4.2, 0.19)], 24), (t) => 0.035 + 0.055 * Math.abs(Math.sin(t * Math.PI * 4)), 8, GOLD);
    // Hawse holes and cables.
    for (const x of [13.7, 14.25]) { const c = side(x, 2.42, 0.03), o = side(x, 2.42, 0.2).sub(c).normalize(), ring: Vector3[] = [], r = new Vector3().crossVectors(o, v3(0, 1, 0)).normalize(), u = new Vector3().crossVectors(r, o); for (let i = 0; i <= 20; i++) { const a = i / 20 * Math.PI * 2; ring.push(c.clone().addScaledVector(r, Math.cos(a) * 0.17).addScaledVector(u, Math.sin(a) * 0.17)); } tube(y.iron, ring, () => 0.055, 8, IRON); lathe(y.iron, [[0, 0.15], [0.01, 0.0001]], 14, frame(c, r, o), [0.002, 0.002, 0.002]); }
    // Cathead and anchor.
    const c0 = v3(12.35, high(DECK.fore, 12.3) + 0.55, 1.9), c1 = v3(13.25, high(DECK.fore, 12.3) + 0.86, 4.55);
    beamOf(y.timber, c0, c1, 0.30, 0.28, OAK, v3(0, 1, 0), 0.03); lathe(y.gold, [[0, 0.17], [0.03, 0.16], [0.05, 0.09], [0.08, 0.05], [0.085, 0.0001]], 14, frame(c1, v3(0, 1, 0), c1.clone().sub(c0)), GOLD);
    const knee = side(12.7, 4.6, 0.02); tube(y.timber, curve([knee, knee.clone().add(v3(0.1, 0.35, 0.3)), lerp(c0, c1, 0.72).add(v3(0, -0.12, 0))], 8), () => 0.09, 8, OAK);
    const ring = c1.clone().add(v3(-0.05, -0.95, -0.12)); anchor(y, ring, side(10.1, 3.75, 0.42).sub(ring), v3(0.1, 0.35, 0.9));
    for (const q of [-0.07, 0.0, 0.07]) { tube(y.ropes, [c1.clone().add(v3(q - 0.05, -0.12, -0.12)), ring.clone().add(v3(q * 0.5, 0.05, 0))], () => 0.016, 5, ROPE); }
    bins.forEach((b, i) => { b.mirror(marks[i]); });

    serpent(y);
    // Bowsprit, its cap, the boom, and the lashing that holds it down.
    const thick: Vector3[] = []; for (let i = 0; i <= 14; i++) { thick.push(sprit(mix(11.4, 21.9, i / 14))); } tube(y.spars, thick, (t) => mix(0.31, 0.20, t), 18, TAR.map((q) => q * 2.2));
    const boom: Vector3[] = []; for (let i = 0; i <= 10; i++) { boom.push(sprit(mix(19.4, 25.6, i / 10)).add(v3(-0.10, 0.27, 0))); } tube(y.spars, boom, (t) => mix(0.125, 0.055, t), 12, [0.36, 0.165, 0.05]);
    for (const x of [19.7, 21.75]) { const p = sprit(x).add(v3(-0.05, 0.12, 0)); block(y.iron, 0.12, 0.72, 0.46, at(p.x, p.y, p.z, 0, 23.7), IRON, 0.03); }
    for (let i = 0; i < 8; i++) {
        const q = i - 3.5, loop: Vector3[] = [], top = sprit(17.3 + q * 0.078).y + 0.29, foot = 4.55;
        for (let k = 0; k <= 28; k++) {
            const a = k / 28 * Math.PI * 2, h = 0.5 + 0.5 * Math.cos(a), waist = 1 - 0.62 * Math.sin(Math.PI * clamp(h * 1.12, 0, 1)), z = (h > 0.88 ? 0.31 * Math.sqrt(Math.max(0, 1 - Math.pow((h - 0.88) / 0.12, 2))) : mix(0.215, 0.31, h / 0.88)) * (h > 0.88 ? 1 : 1 - 0.50 * Math.sin(Math.PI * h / 0.88));
            loop.push(v3(17.3 + q * 0.078 * waist, mix(foot, top, h), Math.sign(Math.sin(a) + 1e-9) * (h < 0.02 ? 0.12 : z)));
        }
        tube(y.ropes, loop, () => 0.034, 6, ROPE);
    }
    for (let i = 0; i < 6; i++) { const ring: Vector3[] = []; for (let k = 0; k <= 18; k++) { const a = k / 18 * Math.PI * 2; ring.push(v3(17.3 + Math.cos(a) * 0.175, 6.02 + i * 0.066 + 0.01 * Math.sin(a), Math.sin(a) * 0.185)); } tube(y.ropes, ring, () => 0.033, 6, ROPE); }
}
function serpent(y: Yard): void {
    const neck = curve([v3(18.5, 3.95, 0), v3(19.45, 4.65, 0), v3(20.25, 5.35, 0), v3(20.55, 6.15, 0), v3(20.42, 6.85, 0), v3(20.62, 7.35, 0), v3(21.08, 7.50, 0)], 40);
    tube(y.gold, neck, (t) => mix(0.36, 0.20, Math.pow(t, 0.8)), 28, SCALY);
    for (let i = 2; i < 40; i++) {
        // Plates down the throat, each lapping over the next.
        const p = neck[i], t = neck[Math.min(40, i + 1)].clone().sub(neck[i - 1]).normalize(), f = v3(t.y, -t.x, 0), r = mix(0.36, 0.20, Math.pow(i / 40, 0.8)), arc: Vector3[] = [];
        for (let k = 0; k <= 10; k++) { const a = mix(-1.02, 1.02, k / 10); arc.push(p.clone().addScaledVector(f, Math.cos(a) * (r + 0.012)).add(v3(0, 0, Math.sin(a) * (r + 0.012))).addScaledVector(t, -0.05 * Math.cos(a))); }
        tube(y.gold, arc, (q) => 0.008 + 0.040 * Math.sqrt(Math.max(0, Math.sin(Math.PI * q))), 7, GOLD);
    }
    // Head: skull, muzzle, jaws, brows, eyes, horns, ears like fins.
    const skull = curve([v3(20.86, 7.46, 0), v3(21.10, 7.56, 0), v3(21.40, 7.52, 0), v3(21.72, 7.36, 0), v3(22.02, 7.28, 0)], 16);
    tube(y.gold, skull, (t) => t < 0.35 ? mix(0.20, 0.265, t / 0.35) : mix(0.265, 0.10, Math.pow((t - 0.35) / 0.65, 0.8)) + 0.035 * Math.exp(-Math.pow((t - 0.92) / 0.08, 2)), 14, GOLD);
    tube(y.gold, curve([v3(21.02, 7.30, 0), v3(21.32, 7.12, 0), v3(21.62, 7.00, 0), v3(21.86, 6.98, 0)], 10), (t) => mix(0.16, 0.07, t), 12, GOLD);
    for (const s of [-1, 1]) {
        tube(y.gold, curve([v3(21.05, 7.70, s * 0.13), v3(21.28, 7.76, s * 0.19), v3(21.52, 7.62, s * 0.17)], 8), (t) => 0.03 + 0.045 * Math.sin(Math.PI * t), 8, GOLD);
        lathe(y.iron, [[-0.05, 0.0001], [-0.035, 0.036], [0, 0.05], [0.035, 0.036], [0.05, 0.0001]], 10, at(21.36, 7.60, s * 0.205), IRON);
        tube(y.gold, curve([v3(21.0, 7.66, s * 0.14), v3(20.72, 7.95, s * 0.24), v3(20.34, 8.10, s * 0.32), v3(20.0, 8.02, s * 0.36), v3(19.8, 7.86, s * 0.36)], 16), (t) => 0.075 * (1 - 0.93 * t), 10, GOLD);
        for (let i = 0; i < 4; i++) { const a = -0.5 + i * 0.36, o = v3(20.90, 7.42, s * 0.20); tube(y.gold, curve([o, o.clone().add(v3(-0.22 * Math.cos(a), 0.22 * Math.sin(a), s * 0.16)), o.clone().add(v3(-0.46 * Math.cos(a), 0.46 * Math.sin(a), s * 0.24))], 6), (t) => 0.045 * (1 - 0.8 * t), 6, GOLD); }
        for (let i = 0; i < 5; i++) { const x = 21.46 + i * 0.105, q = (i + 1) / 6; tube(y.gold, [v3(x, mix(7.40, 7.24, q), s * mix(0.17, 0.10, q)), v3(x + 0.02, mix(7.27, 7.12, q), s * mix(0.165, 0.095, q))], (t) => 0.022 * (1 - 0.9 * t), 5, [0.85, 0.78, 0.62]); }
        // Webbed wings along the knee.
        for (let i = 0; i < 6; i++) { const a = 0.35 + i * 0.30, o = v3(19.75 - i * 0.10, 5.25 - i * 0.08, s * 0.30); tube(y.gold, curve([o, o.clone().add(v3(-0.45 * Math.cos(a), 0.50 * Math.sin(a), s * 0.22)), o.clone().add(v3(-1.0 * Math.cos(a), 0.86 * Math.sin(a), s * 0.24))], 8), (t) => 0.055 * (1 - 0.75 * t), 7, GOLD); }
    }
    // A crest of spines down the neck.
    for (let i = 4; i < 38; i += 2) { const p = neck[i], t = neck[i + 1].clone().sub(neck[i - 1]).normalize(), o = v3(-t.y, t.x, 0), r = mix(0.36, 0.20, Math.pow(i / 40, 0.8)), long = 0.30 * Math.sin(Math.PI * clamp(i / 40, 0.12, 0.92)) + 0.08; tube(y.gold, [p.clone().addScaledVector(o, r * 0.8), p.clone().addScaledVector(o, r + long * 0.5).addScaledVector(t, -0.05), p.clone().addScaledVector(o, r + long).addScaledVector(t, -0.16)], (q) => 0.055 * (1 - 0.9 * q), 6, GOLD); }
}
/** An anchor: its ring at `o`, the shank along `way`, the arms spread toward `arms`. */
function anchor(y: Yard, o: Vector3, way: Vector3, arms: Vector3): void {
    const long = way.length(), d = way.clone().normalize(), a = arms.clone().addScaledVector(d, -arms.dot(d)).normalize(), s = new Vector3().crossVectors(d, a), crownp = o.clone().addScaledVector(d, long);
    tube(y.iron, [o.clone().addScaledVector(d, 0.1), o.clone().addScaledVector(d, long * 0.5), crownp], (t) => mix(0.06, 0.09, t), 8, IRON);
    const arc: Vector3[] = []; for (let i = 0; i <= 16; i++) { const q = mix(-1.05, 1.05, i / 16); arc.push(crownp.clone().addScaledVector(d, 0.05 - 1.15 * (1 - Math.cos(q)) * 1.0).addScaledVector(a, Math.sin(q) * 1.15)); }
    tube(y.iron, arc, (t) => 0.035 + 0.06 * Math.sin(Math.PI * t), 8, IRON);
    for (const i of [1, 15]) { const p = arc[i], t = arc[i === 1 ? 0 : 16].clone().sub(p).normalize(), inward = new Vector3().crossVectors(s, t).multiplyScalar(i === 1 ? 1 : -1); block(y.iron, 0.46, 0.035, 0.40, frame(p.clone().addScaledVector(inward, 0.05).addScaledVector(t, -0.16), t, inward), IRON, 0.02); }
    for (const q of [-1, 1]) { const m = o.clone().addScaledVector(d, 0.38); beamOf(y.timber, m.clone().addScaledVector(s, q * 0.02), m.clone().addScaledVector(s, q * 1.45), 0.19, 0.19, OAK, a, 0.03); for (const w of [0.18, 0.7]) { block(y.iron, 0.06, 0.215, 0.215, frame(m.clone().addScaledVector(s, q * w), s, a), IRON, 0.01); } }
    const ring: Vector3[] = []; for (let i = 0; i <= 18; i++) { const q = i / 18 * Math.PI * 2; ring.push(o.clone().addScaledVector(d, -0.10 + Math.cos(q) * 0.19).addScaledVector(s, Math.sin(q) * 0.19)); } tube(y.iron, ring, () => 0.028, 7, IRON);
}
