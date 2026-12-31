import { BufferGeometry, Float32BufferAttribute, Matrix4, Mesh, MeshStandardMaterial, Uint32BufferAttribute, Vector2, Vector3 } from "three";
import * as s from "clay/modeling";

/**
 * Tools the ship is built with. Everything is said in the ship's own space: metres, +X forward, +Y up, +Z starboard.
 * Solids and surfaces come from clay/modeling; a `Bin` collects those that are made of the same stuff into one mesh.
 */
export const TAU = Math.PI * 2;
export const v3 = (x: number, y: number, z: number): Vector3 => new Vector3(x, y, z);
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
export const clamp = (x: number, a: number, b: number): number => Math.min(b, Math.max(a, x));
export function smooth(a: number, b: number, x: number): number { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
export function lerp(a: Vector3, b: Vector3, t: number): Vector3 { return new Vector3().lerpVectors(a, b, t); }

/** Chance that falls the same way in every bake. */
export class Dice {
    private state: number;
    constructor(seed: number) { this.state = (seed * 7919 + 13) % 2147483647; this.next(); this.next(); }
    next(): number { this.state = (this.state * 48271) % 2147483647; return this.state / 2147483647; }
    of(a: number, b: number): number { return a + (b - a) * this.next(); }
}
export const dice = new Dice(5);

/** Linear colour from an sRGB hex number. */
export function tint(hex: number): number[] {
    const f = (c: number): number => { const q = c / 255; return q <= 0.04045 ? q / 12.92 : Math.pow((q + 0.055) / 1.055, 2.4); };
    return [f((hex >> 16) & 255), f((hex >> 8) & 255), f(hex & 255)];
}

export type Stamp = { p: number[]; n: number[]; t: number[]; i: number[] };
/** The triangles of a part, in the ship's space. The part is used up. */
export function lift(part: s.Part): Stamp {
    const mesh = part.mesh;
    if (!(mesh instanceof Mesh)) { throw new Error("one mesh expected: " + part.name); }
    mesh.updateMatrixWorld(true);
    const m = mesh.matrixWorld, g = mesh.geometry, a = new Vector3(), b = new Vector3();
    const p = g.getAttribute("position")!, n = g.getAttribute("normal")!, t = g.getAttribute("uv"), index = g.getIndex();
    const out: Stamp = { p: [], n: [], t: [], i: [] };
    for (let i = 0; i < p.count; i++) {
        a.set(p.getX(i), p.getY(i), p.getZ(i)).applyMatrix4(m); b.set(n.getX(i), n.getY(i), n.getZ(i)).transformDirection(m);
        out.p.push(a.x, a.y, a.z); out.n.push(b.x, b.y, b.z);
        if (t === undefined) { out.t.push(0, 0); } else { out.t.push(t.getX(i), t.getY(i)); }
    }
    if (index === null) { for (let i = 0; i < p.count; i++) { out.i.push(i); } } else { for (let i = 0; i < index.count; i++) { out.i.push(index.getX(i)); } }
    s.remove(part);
    return out;
}

/** What a corner looks like while it is put into a bin; change it at will. */
export type Corner = { x: number; y: number; z: number; nx: number; ny: number; nz: number; u: number; v: number; r: number; g: number; b: number };
export type Touch = (c: Corner) => void;

const a3 = new Vector3(), b3 = new Vector3();
export class Bin {
    readonly name: string;
    readonly p: number[] = []; readonly n: number[] = []; readonly t: number[] = []; readonly c: number[] = []; readonly i: number[] = [];
    constructor(name: string) { this.name = name; }
    get triangles(): number { return this.i.length / 3; }
    add(q: Stamp, colour: number[], m?: Matrix4, touch?: Touch): void {
        const base = this.p.length / 3, n = q.p.length / 3;
        const k: Corner = { x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, u: 0, v: 0, r: 0, g: 0, b: 0 };
        const turned = m !== undefined && m.determinant() < 0;
        for (let i = 0; i < n; i++) {
            a3.set(q.p[i * 3], q.p[i * 3 + 1], q.p[i * 3 + 2]); b3.set(q.n[i * 3], q.n[i * 3 + 1], q.n[i * 3 + 2]);
            if (m !== undefined) { a3.applyMatrix4(m); b3.transformDirection(m); }
            k.x = a3.x; k.y = a3.y; k.z = a3.z; k.nx = b3.x; k.ny = b3.y; k.nz = b3.z; k.u = q.t[i * 2]; k.v = q.t[i * 2 + 1];
            k.r = colour[0]; k.g = colour[1]; k.b = colour[2];
            if (touch !== undefined) { touch(k); }
            this.p.push(k.x, k.y, k.z); this.n.push(k.nx, k.ny, k.nz); this.t.push(k.u, k.v); this.c.push(k.r, k.g, k.b);
        }
        for (let i = 0; i < q.i.length; i += 3) {
            const x = q.i[i] * 3, y = q.i[i + 1] * 3, z = q.i[i + 2] * 3, o = q.p;
            // Leaves out triangles without an area (where a surface runs to a point).
            const ux = o[y] - o[x], uy = o[y + 1] - o[x + 1], uz = o[y + 2] - o[x + 2], wx = o[z] - o[x], wy = o[z + 1] - o[x + 1], wz = o[z + 2] - o[x + 2];
            const cx = uy * wz - uz * wy, cy = uz * wx - ux * wz, cz = ux * wy - uy * wx;
            if (cx * cx + cy * cy + cz * cz < 1e-16) { continue; }
            if (turned) { this.i.push(base + q.i[i], base + q.i[i + 2], base + q.i[i + 1]); } else { this.i.push(base + q.i[i], base + q.i[i + 1], base + q.i[i + 2]); }
        }
    }
    /** Where the bin stands now, for `mirror`. */
    mark(): number[] { return [this.p.length / 3, this.i.length]; }
    /** Everything put in since `from` once more on the other side of the ship. */
    mirror(from: number[]): void {
        const base = this.p.length / 3, first = from[0], last = this.i.length;
        for (let i = first; i < base; i++) {
            this.p.push(this.p[i * 3], this.p[i * 3 + 1], -this.p[i * 3 + 2]); this.n.push(this.n[i * 3], this.n[i * 3 + 1], -this.n[i * 3 + 2]);
            this.t.push(this.t[i * 2], this.t[i * 2 + 1]); this.c.push(this.c[i * 3], this.c[i * 3 + 1], this.c[i * 3 + 2]);
        }
        for (let i = from[1]; i < last; i += 3) { this.i.push(this.i[i] - first + base, this.i[i + 2] - first + base, this.i[i + 1] - first + base); }
    }
    /** A mesh of it; `shade` is one number per corner (how open it lies). Its place in the array goes with the geometry's own order, so shade first and weld then. */
    mesh(): Mesh {
        const g = new BufferGeometry();
        g.setAttribute("position", new Float32BufferAttribute(this.p, 3)); g.setAttribute("normal", new Float32BufferAttribute(this.n, 3));
        g.setAttribute("uv", new Float32BufferAttribute(this.t, 2));
        g.setIndex(new Uint32BufferAttribute(this.i, 1));
        const m = new Mesh(g, new MeshStandardMaterial({ vertexColors: true })); m.name = this.name;
        return m;
    }
}

/* ---------- surfaces ---------- */

let serial = 0;
/** A surface from a net of points: `at(i, j, target)`, i along (0..n), j across (0..k). Seen from outside, i runs to the right when j runs up. Edges sharper than `crease` degrees stay sharp. */
export function net(at: (i: number, j: number, target: Vector3) => void, n: number, k: number, ring: "" | "i" | "j" = "", crease = 0): Stamp {
    serial += 1;
    const q = new Vector3();
    const part = s.surface("net" + serial, (u, v, target) => { at(Math.round(u * n), Math.round(v * k), q); target.set(q.x, -q.z, q.y); }, n, k, { closedU: ring === "i", closedV: ring === "j" });
    if (crease > 0) { s.shade(part, crease); }
    return lift(part);
}

/** A piece of wood or metal with square edges broken by `bevel`: `x` long (along the grain), `y` high, `z` wide, its middle at the origin of `m`. */
let unit: Stamp | null = null;
export function block(bin: Bin, x: number, y: number, z: number, m: Matrix4, colour: number[], bevel = 0.012, touch?: Touch): void {
    if (unit === null) { unit = lift(s.chamfer(s.box("unit", 1, 1, 1), 0.1)); for (let i = 1; i < unit.p.length; i += 3) { unit.p[i] -= 0.5; } }
    const q: Stamp = { p: [], n: unit.n, t: [], i: unit.i }, b = Math.min(bevel, x * 0.3, y * 0.3, z * 0.3);
    const fit = (c: number, size: number): number => { const w = Math.abs(c) > 0.45 ? size / 2 : size / 2 - b; return c < 0 ? -w : w; };
    const du = dice.of(0, 40), dv = dice.of(0, 40);
    for (let i = 0; i < unit.p.length; i += 3) {
        const px = fit(unit.p[i], x), py = fit(unit.p[i + 1], y), pz = fit(unit.p[i + 2], z);
        q.p.push(px, py, pz);
        const ny = Math.abs(unit.n[i + 1]), nx = Math.abs(unit.n[i]);
        if (nx > 0.8) { q.t.push(py * 0.4 + du, pz + dv); } else { q.t.push(px + du, (ny > 0.6 ? pz : py) + dv); }
    }
    bin.add(q, colour, m, touch);
}
/** A place: where, and how it is turned (degrees, about Y, then Z, then X). */
export function at(x: number, y: number, z: number, turn = 0, lift = 0, roll = 0): Matrix4 {
    const m = new Matrix4().makeRotationY(turn * TAU / 360);
    m.multiply(new Matrix4().makeRotationZ(lift * TAU / 360)); m.multiply(new Matrix4().makeRotationX(roll * TAU / 360));
    return m.setPosition(x, y, z);
}
/** A place from its axes: x along, y up (straightened), at `o`. */
export function frame(o: Vector3, along: Vector3, up: Vector3): Matrix4 {
    const x = along.clone().normalize(), z = new Vector3().crossVectors(x, up).normalize(), y = new Vector3().crossVectors(z, x);
    return new Matrix4().makeBasis(x, y, z).setPosition(o.x, o.y, o.z);
}
/** A beam from a to b, `y` thick in the direction `up`, `z` wide. */
export function beamOf(bin: Bin, a: Vector3, b: Vector3, y: number, z: number, colour: number[], up: Vector3 = new Vector3(0, 1, 0), bevel = 0.012): void {
    block(bin, a.distanceTo(b), y, z, frame(lerp(a, b, 0.5), new Vector3().subVectors(b, a), up), colour, bevel);
}

/** A round thing turned on a lathe: rows of [height, radius], standing along +Y of `m`. */
export function lathe(bin: Bin, rows: number[][], sides: number, m: Matrix4, colour: number[], crease = 32, touch?: Touch): void { bin.add(turned(rows, sides, crease), bin.name === "ropes" ? [colour[0] > 0.1 ? 1 : 0, 1, 0] : colour, m, touch); }
/** The same as triangles to be used many times. */
export function turned(rows: number[][], sides: number, crease = 32): Stamp {
    const n = rows.length - 1, du = dice.of(0, 40), dv = dice.of(0, 40);
    const q = net((i, j, o) => { const a = -i / sides * TAU, r = rows[j]; o.set(Math.cos(a) * r[1], r[0], Math.sin(a) * r[1]); }, sides, n, "i", crease);
    for (let i = 0; i < q.p.length; i += 3) { const r = Math.hypot(q.p[i], q.p[i + 2]); q.t[i / 3 * 2 + 1] = q.t[i / 3 * 2] * TAU * Math.max(0.02, r) + dv; q.t[i / 3 * 2] = q.p[i + 1] + du; }
    return q;
}
/** Leaves out triangles whose middle (in the net's own 0..1 along and across) is not wanted. */
export function punch(q: Stamp, keep: (u: number, v: number) => boolean): Stamp {
    const i: number[] = [];
    for (let k = 0; k < q.i.length; k += 3) {
        const a = q.i[k] * 2, b = q.i[k + 1] * 2, c = q.i[k + 2] * 2;
        if (keep((q.t[a] + q.t[b] + q.t[c]) / 3, (q.t[a + 1] + q.t[b + 1] + q.t[c + 1]) / 3)) { i.push(q.i[k], q.i[k + 1], q.i[k + 2]); }
    }
    return { p: q.p, n: q.n, t: q.t, i };
}
/** A straight round spar from a to b. `radii` are spread evenly over its length. */
export function spar(bin: Bin, a: Vector3, b: Vector3, radii: number[], sides: number, colour: number[]): void {
    const long = a.distanceTo(b), n = radii.length - 1, rows: number[][] = [[0, 0.0001]];
    radii.forEach((r, i) => { rows.push([long * i / n, r]); }); rows.push([long, 0.0001]);
    const y = new Vector3().subVectors(b, a).normalize(), side = Math.abs(y.y) > 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0);
    const x = new Vector3().crossVectors(side, y).normalize(), z = new Vector3().crossVectors(x, y);
    lathe(bin, rows, sides, new Matrix4().makeBasis(x, y, z).setPosition(a.x, a.y, a.z), colour);
}
/** Ropes carry other numbers than a colour: light (1) or tarred (0), and ten times their radius, so that the painter can keep them from getting too thin. */
/** A round thing along a bent line. `r(t)` is its radius. `squash` flattens it in the direction of the turn's normal. The ends are closed. */
export function tube(bin: Bin, points: Vector3[], r: (t: number) => number, sides: number, colour: number[], crease = 0, touch?: Touch): void {
    const n = points.length - 1, across: Vector3[] = [], up: Vector3[] = [], run: number[] = [0];
    const dir = (i: number): Vector3 => new Vector3().subVectors(points[Math.min(n, i + 1)], points[Math.max(0, i - 1)]).normalize();
    let x = new Vector3(0, 1, 0); if (Math.abs(dir(0).y) > 0.9) { x.set(1, 0, 0); }
    for (let i = 0; i <= n; i++) {
        const d = dir(i); x = x.clone().addScaledVector(d, -x.dot(d)).normalize();
        across.push(x); up.push(new Vector3().crossVectors(d, x)); if (i > 0) { run.push(run[i - 1] + points[i].distanceTo(points[i - 1])); }
    }
    const long = Math.max(1e-6, run[n]), du = dice.of(0, 40), dv = dice.of(0, 40);
    // Two more rows close the ends.
    const stuff = bin.name === "ropes" ? [colour[0] > 0.1 ? 1 : 0, r(0.5) * 10, 0] : colour;
    const q = net((i, j, o) => {
        const k = clamp(i - 1, 0, n), a = -j / sides * TAU, w = i === 0 || i === n + 2 ? 0.0001 : r(run[k] / long);
        o.copy(points[k]).addScaledVector(across[k], Math.cos(a) * w).addScaledVector(up[k], Math.sin(a) * w);
    }, n + 2, sides, "j", crease);
    for (let i = 0; i < q.t.length; i += 2) { const k = clamp(Math.round(q.t[i] * (n + 2)) - 1, 0, n); q.t[i] = run[k] + du; q.t[i + 1] = q.t[i + 1] * TAU * r(run[k] / long) + dv; }
    bin.add(q, stuff, undefined, touch);
}
/** A moulding: the outline `section` ([out, up] pairs, against the clock with out to the right and up above) carried along a way. */
export type Step = { p: Vector3; out: Vector3; up: Vector3 };
export function moulding(bin: Bin, way: Step[], outline: number[][], colour: number[], crease = 35, touch?: Touch): void {
    const n = way.length - 1, k = outline.length, run: number[] = [0];
    // It has to go round so that its faces look outward, whichever way the way runs.
    const m = Math.floor(n / 2), d = new Vector3().subVectors(way[Math.min(n, m + 1)].p, way[Math.max(0, m - 1)].p);
    const section = d.dot(new Vector3().crossVectors(way[m].up, way[m].out)) >= 0 ? outline : [...outline].reverse();
    for (let i = 1; i <= n; i++) { run.push(run[i - 1] + way[i].p.distanceTo(way[i - 1].p)); }
    let mx = 0, my = 0; const round: number[] = [0];
    section.forEach((q, i) => { mx += q[0] / k; my += q[1] / k; const next = section[(i + 1) % k]; round.push(round[i] + Math.hypot(next[0] - q[0], next[1] - q[1])); });
    const du = dice.of(0, 40), dv = dice.of(0, 40);
    const q = net((i, j, o) => {
        const w = way[clamp(i - 1, 0, n)], c = section[j % k], shut = i === 0 || i === n + 2;
        o.copy(w.p).addScaledVector(w.out, shut ? mix(mx, c[0], 0.001) : c[0]).addScaledVector(w.up, shut ? mix(my, c[1], 0.001) : c[1]);
    }, n + 2, k, "j", crease);
    for (let i = 0; i < q.t.length; i += 2) { q.t[i] = run[clamp(Math.round(q.t[i] * (n + 2)) - 1, 0, n)] + du; q.t[i + 1] = round[clamp(Math.round(q.t[i + 1] * k), 0, k)] + dv; }
    bin.add(q, colour, undefined, touch);
}
/** Outlines for mouldings: a rectangle `x` out and `y` high whose lower outer corner is at (0, 0) - the inner side; with broken edges. */
export function bar(x: number, y: number, b = 0.02, x0 = 0, y0 = 0): number[][] {
    return [[x0, y0], [x0 + x - b, y0], [x0 + x, y0 + b], [x0 + x, y0 + y - b], [x0 + x - b, y0 + y], [x0, y0 + y]];
}
/** A half-round moulding, `x` out and `y` high. */
export function bead(x: number, y: number, n = 6): number[][] {
    const out: number[][] = [];
    for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + Math.PI * i / n; out.push([Math.cos(a) * x, Math.sin(a) * y / 2]); }
    return out;
}
/** A smooth line through points, cut into `n` pieces. */
export function curve(points: Vector3[], n: number): Vector3[] {
    const k = points.length - 1, out: Vector3[] = [], get = (i: number): Vector3 => points[clamp(i, 0, k)];
    for (let i = 0; i <= n; i++) {
        const f = i / n * k, j = Math.min(k - 1, Math.floor(f)), t = f - j, a = get(j - 1), b = get(j), c = get(j + 1), d = get(j + 2);
        const h = (p: number, q: number, r: number, w: number): number => 0.5 * (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - w) * t * t + (3 * q - p - 3 * r + w) * t * t * t);
        out.push(new Vector3(h(a.x, b.x, c.x, d.x), h(a.y, b.y, c.y, d.y), h(a.z, b.z, c.z, d.z)));
    }
    return out;
}
/** A line that hangs through by `sag` metres in the middle. */
export function slack(a: Vector3, b: Vector3, sag: number, n: number): Vector3[] {
    const out: Vector3[] = [];
    for (let i = 0; i <= n; i++) { const t = i / n, p = lerp(a, b, t); p.y -= sag * 4 * t * (1 - t); out.push(p); }
    return out;
}
export function flat(points: Vector2[], thick: number): Stamp {
    // Drawn in x and y, `thick` in z, its middle at z = 0.
    serial += 1;
    const q = lift(s.chamfer(s.extrude("flat" + serial, points, thick), Math.min(0.03, thick * 0.2)));
    // The modeller stands on x and -z: put it upright.
    const p: number[] = [], n: number[] = [], t: number[] = [];
    for (let i = 0; i < q.p.length; i += 3) { p.push(q.p[i], -q.p[i + 2], q.p[i + 1] - thick / 2); n.push(q.n[i], -q.n[i + 2], q.n[i + 1]); t.push(q.p[i], -q.p[i + 2]); }
    return { p, n, t, i: q.i };
}
