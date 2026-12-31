import { Vector3 } from "three";
import { FOREMAST, half, high, MAINMAST, Mast, MIZZEN, onMast, side, sheer, top } from "./form";
import { at, bar, beamOf, block, clamp, curve, dice, frame, lathe, lerp, mix, moulding, net, slack, spar, Stamp, tint, tube, turned, v3 } from "./kit";
import { GOLD, IRON, OAK, PINE, ROPE, TAR, TARRED, way, Yard } from "./hull";
import { sprit } from "./bow";

/** Masts, yards, sails and ropes. The wind comes from astern and a little from port, so the yards are braced round by `BRACE`: their starboard arms point aft. */
const BRACE = 0.40;
const ALONG = v3(-Math.sin(BRACE), 0, Math.cos(BRACE)), AHEAD = v3(Math.cos(BRACE), 0, Math.sin(BRACE));
const UP = new Vector3(0, 1, 0), SPAR = PINE.map((c) => c * 0.8), DARK = TAR.map((c) => c * 1.6);

/** A thin rope from a to b; r is its radius. */
function rope(y: Yard, a: Vector3, b: Vector3, r: number, colour = ROPE, sag = 0, n = 1, sides = 5): void {
    const pts = sag === 0 ? (n < 2 ? [a, b] : slack(a, b, 0, n)) : slack(a, b, sag, Math.max(n, 6));
    tube(y.ropes, pts, () => r, sides, colour);
}
let shell: Stamp | null = null;
/** A pulley block. */
function pulley(y: Yard, p: Vector3, s = 1): void {
    if (shell === null) { shell = turned([[-0.12, 0.0001], [-0.10, 0.05], [-0.04, 0.085], [0.04, 0.085], [0.10, 0.05], [0.12, 0.0001]], 10, 60); }
    y.spars.add(shell, OAK, at(p.x, p.y, p.z, dice.of(0, 180)).scale(v3(s, s * 1.1, s * 0.6)));
}
/** A ring of rope or iron round a spar. */
function band(y: Yard, p: Vector3, dir: Vector3, r: number, wide: number, iron: boolean): void {
    const m = frame(p, new Vector3().crossVectors(dir, Math.abs(dir.y) > 0.9 ? v3(0, 0, 1) : UP), dir);
    lathe(iron ? y.iron : y.ropes, [[-wide / 2, r * 0.9], [-wide / 2 + 0.01, r + 0.022], [0, r + 0.028], [wide / 2 - 0.01, r + 0.022], [wide / 2, r * 0.9]], r > 0.2 ? 28 : 16, m, iron ? IRON : TARRED);
}
function mast(y: Yard, m: Mast, basket: number): void {
    const cap = m.top + 1.55, t = m.thick, a1 = 0.42, a2 = 0.70;
    spar(y.spars, onMast(m, m.deck - 0.5), onMast(m, cap), [t, t, t * 0.98, t * 0.94, t * 0.88, t * 0.78], 28, SPAR);
    spar(y.spars, onMast(m, m.top - 0.35, a1), onMast(m, m.cross + 1.2, a1), [t * 0.60, t * 0.62, t * 0.58, t * 0.52, t * 0.44], 16, SPAR);
    if (m !== MIZZEN) { spar(y.spars, onMast(m, m.cross - 0.2, a2), onMast(m, m.head, a2), [t * 0.40, t * 0.38, t * 0.32, t * 0.22], 12, SPAR); }
    const end = onMast(m, m === MIZZEN ? m.cross + 1.2 : m.head, m === MIZZEN ? a1 : a2);
    if (m === MIZZEN) { spar(y.spars, onMast(m, m.cross - 0.2, a2), onMast(m, m.head, a2), [t * 0.36, t * 0.3, t * 0.2], 12, SPAR); }
    const truck = onMast(m, m.head, a2); lathe(y.gold, [[-0.03, 0.03], [0, 0.10], [0.05, 0.11], [0.09, 0.06], [0.10, 0.0001]], 14, at(truck.x, truck.y, truck.z), GOLD);
    if (end.y < 0) { return; }
    for (let h = m.deck + 1.3; h < m.top - 1; h += 1.25) { band(y, onMast(m, h), UP, t * mix(1, 0.88, (h - m.deck) / (m.top - m.deck)), 0.20, false); }
    band(y, onMast(m, m.deck + 0.25), UP, t * 1.12, 0.36, true);
    for (const q of [[cap, a1, 0.24, 1.25], [m.cross + 1.05, a2, 0.16, 0.8]]) { const p = onMast(m, q[0], q[1] / 2); block(y.iron, q[3], q[2], 0.62 * t / 0.3, at(p.x, p.y, p.z), IRON, 0.03); }
    // The top: a round floor on beams, and round it a flared basket.
    const o = onMast(m, m.top, 0.18), r = basket;
    for (const s of [-1, 1]) { beamOf(y.spars, o.clone().add(v3(-r * 0.95, -0.15, s * t * 0.95)), o.clone().add(v3(r * 0.95, -0.15, s * t * 0.95)), 0.24, 0.13, DARK); beamOf(y.spars, o.clone().add(v3(s * t * 1.3, -0.08, -r * 0.95)), o.clone().add(v3(s * t * 1.3, -0.08, r * 0.95)), 0.18, 0.13, DARK, UP); }
    lathe(y.spars, [[0, t * 1.05], [0, r * 0.98], [0.02, r], [0.07, r], [0.09, r * 0.98], [0.09, t * 1.05]], 36, at(o.x, o.y, o.z), OAK);
    const n = Math.round(r * 19), tall = 0.92; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); if (Math.abs(a - Math.PI) < 0.32) { continue; } beamOf(y.spars, o.clone().add(v3(c * r * 0.97, 0.05, s * r * 0.97)), o.clone().add(v3(c * r * 1.17, tall, s * r * 1.17)), 0.028, r * 0.27, i % 2 === 0 ? OAK : OAK.map((q) => q * 0.8), v3(c, 0, s), 0.008); }
    for (const q of [[0.18, 1.02, 0.03], [0.55, 1.10, 0.026], [tall, 1.19, 0.055]]) { const ring: Vector3[] = []; for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI * 2; ring.push(o.clone().add(v3(Math.cos(a) * r * q[1], q[0], Math.sin(a) * r * q[1]))); } tube(y.spars, ring, () => q[2], 8, DARK); }
    // Crosstrees.
    const c = onMast(m, m.cross, 0.5), w = r * 0.62; for (const s of [-1, 1]) { beamOf(y.spars, c.clone().add(v3(-w * 0.8, -0.05, s * 0.16)), c.clone().add(v3(w * 0.8, -0.05, s * 0.16)), 0.12, 0.09, DARK); beamOf(y.spars, c.clone().add(v3(s * w * 0.5, 0.02, -w)), c.clone().add(v3(s * w * 0.5, 0.02, w)), 0.10, 0.09, DARK); }
}
/** Shrouds with ratlines from her side to the top; the wide planks and blocks they are set up on; and those of the topmast. Both sides. */
function shrouds(y: Yard, m: Mast, xs: number[], h: number, reach: number, basket: number): void {
    const bins = [y.timber, y.spars, y.iron, y.ropes], marks = bins.map((b) => b.mark()), r = m.thick * 0.095;
    moulding(y.timber, way(xs[xs.length - 1] - 0.4, xs[0] + 0.4, () => h, -0.04), bar(reach + 0.04, 0.11, 0.03), TAR);
    const feet = xs.map((x) => side(x, h + 0.12, reach - 0.06)), head = onMast(m, m.top - 0.12, 0.02);
    const ups: Vector3[][] = feet.map((f, i) => {
        const e = head.clone().add(v3(mix(0.16, -0.16, i / Math.max(1, xs.length - 1)), 0, m.thick * 0.9)), d = e.clone().sub(f).normalize(), a = f.clone().addScaledVector(d, 0.14), b = f.clone().addScaledVector(d, 0.72);
        const disc = (p: Vector3): void => { const o = v3(0, 0, 1).addScaledVector(d, -d.z).normalize(); lathe(y.spars, [[-0.055, 0.0001], [-0.05, 0.085], [-0.02, 0.115], [0.02, 0.115], [0.05, 0.085], [0.055, 0.0001]], 14, frame(p, d, o), DARK); };
        disc(a); disc(b);
        for (const q of [-0.05, 0, 0.05]) { const s = new Vector3().crossVectors(d, v3(0, 0, 1)).normalize(); tube(y.ropes, [a.clone().addScaledVector(s, q), b.clone().addScaledVector(s, q)], () => 0.011, 4, ROPE); }
        // The iron that holds the lower block to her side.
        const low = side(xs[i], h - 0.62, 0.05); beamOf(y.iron, f.clone().add(v3(0, 0.02, 0.02)), low, 0.03, 0.045, IRON, v3(0, 0, 1), 0.006);
        tube(y.ropes, [b.clone().addScaledVector(d, 0.05), lerp(b, e, 0.5), e], () => r, 6, TARRED);
        return [b, e];
    });
    const ladder = (lines: Vector3[][], step: number, a: number, b: number, thick: number): void => {
        for (let yy = a; yy < b; yy += step) {
            const pts: Vector3[] = [], jig = dice.of(-0.02, 0.02);
            for (const l of lines) { const t = (yy + jig - l[0].y) / (l[1].y - l[0].y); if (t < 0.0 || t > 0.985) { continue; } const p = lerp(l[0], l[1], t); if (pts.length > 0) { const q = lerp(pts[pts.length - 1], p, 0.5); q.y -= 0.022; pts.push(q); } pts.push(p); }
            if (pts.length > 1) { tube(y.ropes, pts, () => thick, 4, TARRED); }
        }
    };
    ladder(ups, 0.38, Math.max(...ups.map((u) => u[0].y)) + 0.35, m.top - 0.7, 0.0115);
    const o = onMast(m, m.top, 0.18), over = onMast(m, m.cross - 0.1, 0.45), n = basket > 1.2 ? 5 : 4, high2: Vector3[][] = [];
    for (let i = 0; i < n; i++) {
        const a = mix(0.62, -0.72, i / (n - 1)), f = o.clone().add(v3(Math.sin(a) * basket * 1.02, 0.12, Math.cos(a) * basket * 1.02)), e = over.clone().add(v3(mix(0.08, -0.12, i / (n - 1)), 0, 0.12));
        tube(y.ropes, [f, lerp(f, e, 0.5), e], () => r * 0.72, 5, TARRED); high2.push([f, e]);
        const low = lerp(ups[Math.min(ups.length - 1, i)][0], ups[Math.min(ups.length - 1, i)][1], 0.90); tube(y.ropes, [f.clone().add(v3(0, -0.16, 0)), low], () => r * 0.6, 5, TARRED);
    }
    ladder(high2, 0.36, m.top + 1.0, m.cross - 0.8, 0.010);
    // Backstays, and the shrouds of the topgallant mast.
    const last = xs[xs.length - 1]; const bs = side(last - 0.28, h + 0.12, reach - 0.08);
    tube(y.ropes, slack(bs, onMast(m, m.cross, 0.4).add(v3(0, 0, 0.1)), 0.06, 6), () => r * 0.8, 5, TARRED); tube(y.ropes, slack(side(last - 0.12, h + 0.12, reach - 0.08), onMast(m, m.head - 0.9, 0.7).add(v3(0, 0, 0.05)), 0.06, 6), () => r * 0.6, 5, TARRED);
    for (const s of [-0.4, 0.4]) { tube(y.ropes, [onMast(m, m.cross, 0.5).add(v3(s * basket * 0.62, 0.05, basket * 0.6)), onMast(m, m.head - 0.8, 0.7)], () => r * 0.5, 5, TARRED); }
    bins.forEach((b, i) => { b.mirror(marks[i]); });
}

/* ---------- yards and sails ---------- */
type Yardarm = { o: Vector3; half: number; port: Vector3; star: Vector3; r: number };
function yard(y: Yard, m: Mast, h: number, halfw: number, ahead: number, r: number, foot = true): Yardarm {
    const o = onMast(m, h, 0).addScaledVector(AHEAD, ahead), a = o.clone().addScaledVector(ALONG, -halfw), b = o.clone().addScaledVector(ALONG, halfw);
    spar(y.spars, a, b, [r * 0.42, r * 0.62, r * 0.82, r * 0.95, r, r, r, r * 0.95, r * 0.82, r * 0.62, r * 0.42], 14, SPAR);
    for (const s of [-0.93, -0.5, -0.16, 0.16, 0.5, 0.93]) { band(y, o.clone().addScaledVector(ALONG, halfw * s), ALONG, r * mix(1.02, 0.55, Math.pow(Math.abs(s), 2)), 0.08, Math.abs(s) > 0.9 || Math.abs(s) < 0.3); }
    // The collar that holds it to the mast, and its halyard.
    const back = onMast(m, h, 0).addScaledVector(AHEAD, -m.thick * 1.05); for (const q of [-0.07, 0.07]) { tube(y.ropes, curve([o.clone().addScaledVector(ALONG, -0.42).add(v3(0, q, 0)), back.clone().addScaledVector(ALONG, -0.22).add(v3(0, q, 0)), back.clone().addScaledVector(ALONG, 0.22).add(v3(0, q, 0)), o.clone().addScaledVector(ALONG, 0.42).add(v3(0, q, 0))], 12), () => 0.028, 5, TARRED); }
    if (foot) {
        for (const s of [-1, 1]) {
            const p = o.clone().addScaledVector(ALONG, s * 0.5).add(v3(0, -0.15, 0)), q = o.clone().addScaledVector(ALONG, s * halfw * 0.92).add(v3(0, -0.10, 0)), line = slack(p, q, 0.62, 14).map((c) => c.addScaledVector(AHEAD, -0.12)); tube(y.ropes, line, () => 0.014, 5, TARRED);
            for (const t of [0.33, 0.66]) { const c = line[Math.round(14 * t)]; tube(y.ropes, [c, v3(c.x, o.y, c.z)], () => 0.010, 4, TARRED); }
        }
    }
    return { o, half: halfw, port: a, star: b, r };
}
/** One square sail. `net` coordinates: u from port to starboard, v from its head down to its foot. */
type Cloth = { id: number; wide: number; tall: number; at: (u: number, v: number) => Vector3 };
function square(y: Yard, id: number, m: Mast, head: Yardarm, wt: number, footY: number, wb: number, ahead: number, deep: number, roach: number, reefs: number): Cloth {
    const top0 = head.o.y - head.r - 0.03, tall = top0 - footY;
    const spot = (u: number, v: number): Vector3 => {
        const s = u * 2 - 1, k = Math.abs(s), yy = mix(top0, footY, v) + roach * (1 - k * k) * Math.pow(v, 5) - 0.05 * Math.pow(Math.abs(Math.sin(u * Math.PI * Math.round(wt / 0.42))), 0.7) * Math.exp(-v * 22);
        const o = onMast(m, yy, 0).addScaledVector(AHEAD, mix(head.r * 0.5 + ahead, ahead + 0.25, v));
        const w = mix(wt, wb, v) - 0.030 * tall * Math.sin(Math.PI * v), lee = s + 0.05 * (1 - s * s);
        let d = deep * (1 - Math.pow(k, 2.3)) * Math.sin(2.56 * Math.pow(v, 0.88)) + deep * 0.20 * Math.sin(Math.PI * v);
        // Folds: pulled from the corners below, and hanging from the lashings above.
        const cx = (1 - k) * wb, cy = (1 - v) * tall, q = Math.hypot(cx, cy), an = Math.atan2(cy, cx);
        d += 0.055 * Math.sin(an * 15) * Math.exp(-q * 0.55) * Math.min(1, q * 1.3) + 0.030 * Math.cos(u * Math.PI * 2 * Math.round(wt / 0.42)) * Math.exp(-v * tall * 1.1) * Math.min(1, v * 14) + 0.05 * Math.sin(u * 9 + v * 5 + id) * Math.sin(v * 7 - u * 4 + id * 2) * Math.sin(Math.PI * v) * (1 - k * k);
        return o.addScaledVector(ALONG, lee * w).addScaledVector(AHEAD, d);
    };
    const c: Cloth = { id, wide: wt + wb, tall, at: spot };
    cloth(y, c, 56, 44);
    // Lashings round the yard.
    const n = Math.round(wt / 0.42) * 2; for (let i = 0; i <= n; i++) { const p = head.o.clone().addScaledVector(ALONG, mix(-wt, wt, i / n) * 0.985), k = Math.abs(i / n * 2 - 1), rr = head.r * mix(1.0, 0.62, k * k) * wt / head.half + head.r * 0.08 + 0.012; const loop: Vector3[] = []; for (let j = 0; j <= 9; j++) { const a = j / 9 * Math.PI * 2; loop.push(p.clone().add(v3(0, Math.cos(a) * rr - 0.02, 0)).addScaledVector(AHEAD, Math.sin(a) * rr)); } tube(y.ropes, loop, () => 0.012, 4, ROPE); }
    // Reef lines hang from the cloth in front and behind.
    for (let k = 1; k <= reefs; k++) { const v = 0.135 * k; for (let i = 1; i < n; i++) { hang(y, c, (i + 0.0) / n, v, 0.42, 1); hang(y, c, (i + 0.0) / n, v, 0.42, -1); } }
    // Lines that gather the foot up, down the front of the sail.
    for (const u of [0.2, 0.4, 0.6, 0.8]) { onCloth(y, c, u, 0.0, u, 1.0, 0.013, 22); }
    return c;
}
/** The mesh of a sail: uv its own place on it, colour: width / 20, height / 20, number / 32. Ropes sewn on it have 0.5 more. */
function cloth(y: Yard, c: Cloth, n: number, k: number, border = true): void {
    y.sails.add(net((i, j, o) => { o.copy(c.at(i / n, 1 - j / k)); }, n, k), [c.wide / 20, c.tall / 20, c.id / 32], undefined, (q) => { q.v = 1 - q.v; });
    if (!border) { return; }
    const edge = (a: number[], b: number[], m: number): void => { const pts: Vector3[] = []; for (let i = 0; i <= m; i++) { const t = i / m; pts.push(c.at(mix(a[0], b[0], t), mix(a[1], b[1], t))); } tube(y.ropes, pts, () => 0.026, 6, ROPE); };
    edge([0, 0], [0, 1], 28); edge([1, 0], [1, 1], 28); edge([0, 1], [1, 1], 40); edge([0, 0.004], [1, 0.004], 40);
}
const sewn = (c: Cloth): number[] => [c.wide / 20, c.tall / 20, c.id / 32 + 0.5];
function lay(y: Yard, c: Cloth, pts: Vector3[], uv: number[], r: number): void { tube(y.sails, pts, () => r, 4, sewn(c), 0, (q) => { q.u = uv[0]; q.v = uv[1]; }); }
const outOf = (c: Cloth, u: number, v: number): Vector3 => { const e = 0.01, p = c.at(clamp(u + e, 0, 1), v).sub(c.at(clamp(u - e, 0, 1), v)), q = c.at(u, clamp(v - e, 0, 1)).sub(c.at(u, clamp(v + e, 0, 1))); return new Vector3().crossVectors(p, q).normalize(); };
function hang(y: Yard, c: Cloth, u: number, v: number, long: number, face: number): void {
    const p = c.at(u, v), o = outOf(c, u, v).multiplyScalar(face), l = long * dice.of(0.8, 1.15), dv = l / c.tall, w = dice.of(-0.05, 0.05);
    const end = c.at(u, Math.min(0.99, v + dv)).addScaledVector(o, 0.045).add(v3(0, 0, w)); lay(y, c, [p.clone().addScaledVector(o, 0.01), lerp(p, end, 0.4).addScaledVector(o, 0.035), end], [u, v + dv * 0.5], 0.013);
}
function onCloth(y: Yard, c: Cloth, u0: number, v0: number, u1: number, v1: number, r: number, n: number): void {
    // In pieces, so that each stays with the cloth beneath it when that moves.
    for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, p = (t: number): Vector3 => c.at(mix(u0, u1, t), mix(v0, v1, t)).addScaledVector(outOf(c, mix(u0, u1, t), mix(v0, v1, t)), r * 0.9); lay(y, c, [p(a), p(b)], [mix(u0, u1, (a + b) / 2), mix(v0, v1, (a + b) / 2)], r); }
}
/** A three-cornered sail between a (its lower fore corner), b (its peak) and c (its aft corner), full to starboard. u runs from the luff (a to b) to the aft corner, v from the peak down. */
function threeCornered(y: Yard, id: number, a: Vector3, b: Vector3, c: Vector3, deep: number): Cloth {
    const n = new Vector3().crossVectors(b.clone().sub(a), c.clone().sub(a)).normalize(); if (n.z < 0) { n.multiplyScalar(-1); }
    const spot = (u: number, v: number): Vector3 => {
        // From the peak to a line that runs from tack to clew.
        const low = lerp(a, c, u), p = lerp(b, low, v), s = u * 2 - 1; p.y += 0.35 * (1 - s * s) * Math.pow(v, 6) * -1;
        const edge = Math.sin(Math.PI * v), d = deep * v * (1 - Math.pow(Math.abs(u * 2 - 1), 2.0)) * Math.sin(2.75 * Math.pow(v, 0.9)) * 1.35 + deep * 0.12 * edge * u;
        const q = Math.hypot((1 - u) * 5, (1 - v) * 5);
        return p.addScaledVector(n, d + 0.045 * Math.sin(Math.atan2(1 - v, 1.001 - u) * 14) * Math.exp(-q * 0.6) * Math.min(1, q)).addScaledVector(c.clone().sub(a).normalize(), -0.05 * edge * u * a.distanceTo(c));
    };
    const s: Cloth = { id, wide: a.distanceTo(c), tall: b.distanceTo(lerp(a, c, 0.5)), at: spot };
    cloth(y, s, 34, 40);
    return s;
}

export function rig(y: Yard): void {
    mast(y, FOREMAST, 1.20); mast(y, MAINMAST, 1.42); mast(y, MIZZEN, 0.98);
    shrouds(y, MAINMAST, [-0.15, -0.75, -1.35, -1.95, -2.55, -3.15, -3.75], 3.22, 0.62, 1.42);
    shrouds(y, FOREMAST, [10.0, 9.4, 8.8, 8.2, 7.6, 7.0], 3.24, 0.62, 1.20);
    shrouds(y, MIZZEN, [-9.5, -10.05, -10.6, -11.15, -11.7], 5.02, 0.50, 0.98);

    const F = FOREMAST, M = MAINMAST, Z = MIZZEN;
    const f1 = yard(y, F, 11.55, 6.5, 0.62, 0.185), f2 = yard(y, F, 17.9, 4.8, 0.78, 0.135), f3 = yard(y, F, 22.3, 3.1, 0.92, 0.095, false);
    const m1 = yard(y, M, 13.5, 7.6, 0.68, 0.215), m2 = yard(y, M, 21.3, 5.6, 0.86, 0.155), m3 = yard(y, M, 26.7, 3.6, 1.0, 0.105, false);
    const z1 = yard(y, Z, 11.1, 4.7, 0.55, 0.125, false), z2 = yard(y, Z, 16.4, 3.6, 0.70, 0.10, false);
    // 1 fore course, 2 fore topsail, 3 fore topgallant, 4 main course, 5 main topsail, 6 main topgallant, 7 mizzen topsail; 8 lateen, 9 to 11 jibs, 12 staysail.
    const s1 = square(y, 1, F, f1, 6.05, 7.15, 6.15, 0.42, 1.75, 0.75, 1), s2 = square(y, 2, F, f2, 4.35, 11.95, 5.75, 0.40, 1.55, 0.55, 2), s3 = square(y, 3, F, f3, 2.75, 18.25, 4.25, 0.55, 0.95, 0.35, 0);
    const s4 = square(y, 4, M, m1, 7.1, 6.75, 7.2, 0.48, 2.05, 0.85, 1), s5 = square(y, 5, M, m2, 5.1, 13.98, 6.75, 0.45, 1.85, 0.65, 2), s6 = square(y, 6, M, m3, 3.2, 21.75, 5.0, 0.62, 1.10, 0.40, 0);
    const s7 = square(y, 7, Z, z2, 3.2, 11.45, 4.25, 0.36, 1.10, 0.45, 1);

    // The lateen yard hangs on the port side of the mizzen, low end forward.
    const low = v3(-5.7, 7.35, -0.36), peak = v3(-15.35, 15.9, -0.36); spar(y.spars, low, peak, [0.055, 0.09, 0.12, 0.135, 0.135, 0.12, 0.09, 0.05], 12, SPAR);
    const clew = v3(-15.7, 9.75, 0.75), s8 = threeCornered(y, 8, lerp(low, peak, 0.03).add(v3(0.0, -0.13, 0.05)), lerp(low, peak, 0.965).add(v3(0, -0.12, 0.05)), clew, 1.05);
    for (let i = 0; i <= 26; i++) { const p = lerp(low, peak, mix(0.04, 0.955, i / 26)), d = peak.clone().sub(low).normalize(), a = new Vector3().crossVectors(d, v3(0, 0, 1)).normalize(), loop: Vector3[] = []; for (let j = 0; j <= 8; j++) { const q = j / 8 * Math.PI * 2; loop.push(p.clone().addScaledVector(a, Math.cos(q) * 0.16).add(v3(0, 0, Math.sin(q) * 0.15))); } tube(y.ropes, loop, () => 0.012, 4, ROPE); }
    rope(y, clew, stern2(0.35), 0.018, ROPE, 0.08); rope(y, clew, stern2(-0.35), 0.018, ROPE, 0.08); pulley(y, clew.clone().add(v3(0, -0.15, 0)), 1.1);
    for (const t of [0.25, 0.5, 0.75]) { rope(y, lerp(low, peak, 0.5 + t * 0.45), onMast(Z, Z.top + 1.4, 0.1), 0.011, TARRED); }

    // Stays, and the three-cornered sails set on them.
    const stays: Vector3[][] = [
        [onMast(F, F.top - 0.05, 0.3), sprit(19.4).add(v3(0, 0.22, 0))], [onMast(F, F.cross - 0.05, 0.6), sprit(22.6).add(v3(0, 0.35, 0))], [onMast(F, F.head - 0.8, 0.75), sprit(25.35).add(v3(-0.1, 0.33, 0))],
        [onMast(M, M.top - 0.05, 0.35), v3(10.3, 6.35, 0)], [onMast(M, M.cross - 0.05, 0.6), onMast(F, F.top + 0.35, -0.45)], [onMast(M, M.head - 0.8, 0.75), onMast(F, F.cross, -0.1)],
        [onMast(Z, Z.top - 0.05, 0.3), onMast(M, 5.6, -0.4)], [onMast(Z, Z.cross - 0.05, 0.6), onMast(M, M.top + 0.35, -0.5)], [onMast(Z, Z.head - 0.5, 0.7), onMast(M, M.cross, -0.1)],
    ];
    stays.forEach((q, i) => { tube(y.ropes, slack(q[0], q[1], 0.10, 8), () => [0.040, 0.026, 0.020, 0.046, 0.028, 0.020, 0.032, 0.022, 0.016][i], 6, TARRED); });
    const jib = (id: number, k: number, a: number, b: number, clewAt: Vector3, deep: number): Vector3 => { const p = stays[k][0], q = stays[k][1]; const t = lerp(p, q, b).add(v3(0, -0.10, 0)), h = lerp(p, q, a).add(v3(0, -0.12, 0)); threeCornered(y, id, t, h, clewAt, deep); for (let i = 0; i <= 14; i++) { const c = lerp(h, t, i / 14); tube(y.ropes, [c.clone().add(v3(-0.03, 0.02, 0.03)), c.clone().add(v3(0.03, 0.16, 0)), c.clone().add(v3(-0.03, 0.02, -0.03))], () => 0.014, 4, ROPE); } return clewAt; };
    const j1 = jib(9, 0, 0.30, 0.93, v3(14.2, 7.55, 1.15), 0.50), j2 = jib(10, 1, 0.26, 0.93, v3(15.4, 9.05, 1.10), 0.75), j3 = jib(11, 2, 0.22, 0.95, v3(17.1, 11.65, 0.95), 0.80);
    for (const q of [j1, j2, j3]) { rope(y, q, v3(12.0, high(6.15, 12) - 0.05, half(12, 6.9) - 0.1), 0.014, ROPE, 0.12); rope(y, q, v3(12.4, high(6.15, 12) - 0.05, -half(12, 6.9) + 0.1), 0.013, ROPE, 0.25); }

    // Running rigging: lifts, braces, sheets, tacks, clewlines, halyards.
    const rail = (x: number, hand: number): Vector3 => { const p = side(x, top(x), -0.12, hand); p.y += 0.06; return p; };
    const lifts = (q: Yardarm, to: Vector3, r: number): void => { for (const e of [q.port, q.star]) { rope(y, lerp(e, q.o, 0.05), to, r, TARRED, 0.10); } };
    lifts(f1, onMast(F, F.top + 1.5, 0.3), 0.017); lifts(f2, onMast(F, F.cross + 1.0, 0.5), 0.014); lifts(f3, onMast(F, F.head - 0.5, 0.7), 0.011);
    lifts(m1, onMast(M, M.top + 1.5, 0.3), 0.018); lifts(m2, onMast(M, M.cross + 1.0, 0.5), 0.015); lifts(m3, onMast(M, M.head - 0.5, 0.7), 0.011); lifts(z1, onMast(Z, Z.top + 1.4, 0.3), 0.013); lifts(z2, onMast(Z, Z.cross + 1.0, 0.5), 0.011);
    const brace = (q: Yardarm, a: Vector3, b: Vector3, r: number): void => { const p = lerp(q.port, q.o, 0.03), s = lerp(q.star, q.o, 0.03); rope(y, p, a, r, ROPE, 0.22); rope(y, s, b, r, ROPE, 0.22); pulley(y, p.clone().add(v3(-0.16, -0.03, 0))); pulley(y, s.clone().add(v3(-0.16, -0.03, 0))); };
    brace(f1, onMast(M, 9.6, 0.3).add(v3(0, 0, -0.3)), onMast(M, 9.6, 0.3).add(v3(0, 0, 0.3)), 0.015); brace(f2, onMast(M, 14.3, 0.4).add(v3(0, 0, -0.35)), onMast(M, 14.3, 0.4).add(v3(0, 0, 0.35)), 0.013); brace(f3, onMast(M, 21.9, 0.4).add(v3(0, 0, -0.15)), onMast(M, 21.9, 0.4).add(v3(0, 0, 0.15)), 0.010);
    brace(m1, rail(-13.6, -1), rail(-13.6, 1), 0.016); brace(m2, onMast(Z, 11.8, 0.2).add(v3(0, 0, -0.3)), onMast(Z, 11.8, 0.2).add(v3(0, 0, 0.3)), 0.014); brace(m3, onMast(Z, 16.9, 0.3).add(v3(0, 0, -0.1)), onMast(Z, 16.9, 0.3).add(v3(0, 0, 0.1)), 0.010);
    const sheets = (c: Cloth, xAft: number, xFore: number): void => { for (const s of [0, 1]) { const p = c.at(s, 1), hand = s === 0 ? -1 : 1; rope(y, p, rail(xAft, hand), 0.020, ROPE, 0.10); rope(y, p, rail(xFore, hand), 0.018, ROPE, 0.16); pulley(y, p.clone().add(v3(0, -0.12, 0)), 1.25); } };
    sheets(s4, -7.6, 4.2); sheets(s1, 2.6, 13.6);
    const corner = (c: Cloth, q: Yardarm): void => { for (const s of [0, 1]) { const p = c.at(s, 1), e = s === 0 ? q.port : q.star; rope(y, p, lerp(e, q.o, 0.06).add(v3(0, 0.12, 0)), 0.018); pulley(y, p.clone().add(v3(0, 0.02, 0)), 0.9); } };
    corner(s2, f1); corner(s3, f2); corner(s5, m1); corner(s6, m2); corner(s7, z1);
    // Clewlines behind the sails, from the lower corners to the middle of the yard above.
    for (const q of [{ c: s1, a: f1 }, { c: s2, a: f2 }, { c: s4, a: m1 }, { c: s5, a: m2 }, { c: s7, a: z2 }]) { for (const s of [0, 1]) { rope(y, q.c.at(s, 1), q.a.o.clone().addScaledVector(ALONG, (s * 2 - 1) * 0.9).add(v3(0, -0.2, 0)).addScaledVector(AHEAD, -0.05), 0.012, ROPE, 0.0); } }
    // Bowlines from the edges of the sails to the stays ahead.
    for (const q of [{ c: s4, p: onMast(F, 8.2, -0.3) }, { c: s5, p: onMast(F, 12.4, -0.3) }, { c: s1, p: sprit(18.3).add(v3(0, 0.3, 0)) }, { c: s2, p: sprit(21.4).add(v3(0, 0.3, 0)) }]) { const e = q.c.at(0, 0.58); for (const v of [0.46, 0.70]) { rope(y, q.c.at(0, v), lerp(e, q.p, 0.13), 0.010); } rope(y, lerp(e, q.p, 0.13), q.p, 0.012, ROPE, 0.22); }
    // Halyards and falls close to the masts, down to the pins on deck.
    for (const m of [F, M, Z]) { for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 + 0.3, hh = i % 3 === 0 ? m.cross - 0.4 : m.top - 0.3, r0 = m.thick * 1.15; rope(y, onMast(m, hh, i % 3 === 0 ? 0.3 : 0.05).add(v3(Math.cos(a) * r0 * 0.8, 0, Math.sin(a) * r0 * 0.8)), onMast(m, m.deck + sheer(m.x) + 0.95).add(v3(Math.cos(a) * 0.85, 0, Math.sin(a) * 0.85)), i % 3 === 0 ? 0.013 : 0.016, ROPE, 0.0); } }

    // Flags: a black one at the main, long red pennants at the others. The wind carries them forward and to starboard; the shader makes them wave.
    const wind = v3(0.92, 0, 0.39).normalize();
    const staff = onMast(M, 28.9, 0.7), tip = staff.clone().add(v3(0, 2.35, 0)); spar(y.spars, staff, tip, [0.045, 0.035, 0.025], 8, SPAR); lathe(y.gold, [[-0.02, 0.02], [0.02, 0.06], [0.07, 0.06], [0.11, 0.0001]], 10, at(tip.x, tip.y, tip.z), GOLD);
    const cloth2 = (o: Vector3, long: number, tall: number, tip2: number, kind: number, n: number, k: number): void => { y.flag.add(net((i, j, q) => { const u = i / n, t = mix(1, tip2, u); q.copy(o).addScaledVector(wind, u * long + 0.03); q.y += tall * (j / k - 1) * t - tall * (1 - t) * 0.5; }, n, k), [long / 20, tall / 20, kind]); };
    cloth2(tip.clone().add(v3(0, -0.06, 0)), 3.5, 2.15, 1, 0, 60, 24); cloth2(onMast(F, F.head - 0.05, 0.7), 5.2, 0.42, 0.06, 0.5, 80, 4); cloth2(onMast(Z, Z.head - 0.05, 0.7), 4.2, 0.36, 0.06, 0.5, 70, 4);
    tint(0); IRON.slice(); y.sails.mark(); s3.at(0, 0); s6.at(0, 0); s8.at(0, 0);
}
const stern2 = (z: number): Vector3 => v3(-17.55, 8.75, z * 3);
