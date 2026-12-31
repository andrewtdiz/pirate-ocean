import { task } from "clay";

/**
 * The sea chart of the display. No picture was drawn for it: a height is worked out for every place (a few round hills, bent by noise), and lines are drawn where it is 0, which is the coast, and where it is a little less, which are the depth lines.
 * Units: 300 across, north up, x to the right, y down.
 */
export const WIDE = 300;
/** A hill in the sea: its middle, half its length and half its width, and how it lies, in degrees. */
export type Hill = { x: number; y: number; long: number; wide: number; turn: number };
/** Lines of one height, each closed, and how long each is. */
export type Lines = { path: string; long: number }[];

const FAR = 16, STEP = 2, N = (WIDE + 2 * FAR) / STEP + 1;
function hash(x: number, y: number): number { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }
/** Soft hills and dales between -1 and 1. */
function noise(x: number, y: number): number {
    const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * u * (u * (u * 6 - 15) + 10), b = v * v * v * (v * (v * 6 - 15) + 10);
    const top = hash(i, j) + (hash(i + 1, j) - hash(i, j)) * a, low = hash(i, j + 1) + (hash(i + 1, j + 1) - hash(i, j + 1)) * a;
    return (top + (low - top) * b) * 2 - 1;
}
function rough(x: number, y: number): number { return noise(x, y) * 0.54 + noise(x * 2.03 + 7.1, y * 2.03 - 3.4) * 0.28 + noise(x * 4.1 - 2.7, y * 4.1 + 9.2) * 0.13 + noise(x * 8.3 + 1.9, y * 8.3 + 4.4) * 0.05; }

export class Chart {
    private readonly hills: Hill[];
    private readonly high = new Float32Array(N * N);
    /** (The noise bends the chart, so a hill is put where its middle will come to lie in the right place.) */
    constructor(hills: Hill[]) { this.hills = hills.map((h: Hill): Hill => { const [x, y] = this.bent(h.x, h.y); return { ...h, x, y }; }); }
    private bent(x: number, y: number): number[] { return [x + 21 * rough(x / 38 + 3.1, y / 38) + 5 * rough(x / 9, y / 9 + 5.5), y + 21 * rough(x / 38 - 8.4, y / 38 + 2.2) + 5 * rough(x / 9 + 4.2, y / 9)]; }
    /** Roughly how many units a place is from the coast: above 0 on land, below 0 at sea. */
    height(x: number, y: number): number {
        const [p, q] = this.bent(x, y);
        let best = -99;
        for (const h of this.hills) {
            const a = h.turn * Math.PI / 180, dx = p - h.x, dy = q - h.y, u = dx * Math.cos(a) + dy * Math.sin(a), v = dy * Math.cos(a) - dx * Math.sin(a), d = Math.hypot(u / h.long, v / h.wide), one = (1 - d) * Math.min(h.long, h.wide) * (d > 1 ? 1.25 : 1);
            // Two hills that come near each other grow together, softly.
            const k = Math.max(0, 1 - Math.abs(one - best) / 9); best = Math.max(best, one) + k * k * 9 / 4;
        }
        return best + 5.5 * rough(x / 24 + 1.7, y / 24 - 6.1);
    }
    /** Works out all heights. Takes its time in small pieces. */
    async survey(): Promise<void> {
        for (let j = 0; j < N; j++) {
            for (let i = 0; i < N; i++) { this.high[j * N + i] = i === 0 || j === 0 || i === N - 1 || j === N - 1 ? -99 : this.height(i * STEP - FAR, j * STEP - FAR); }
            if (j % 24 === 23) { await task.wait(); }
        }
    }
    /** The lines along which it is `level` high. Every little square of the chart that the line crosses gives a short stroke, with land on its right; the strokes are then strung together and rounded. Shorter ones than `least` are left out; of the points only every `each`-th is kept (one drawing may not be longer than 64 KB). */
    lines(level: number, least = 14, each = 1): Lines {
        const next = new Map<number, number>(), spots = new Map<number, number[]>(), h = this.high;
        // The side of a square on which a line crosses: its number, and the place on it.
        const cross = (i: number, j: number, down: boolean): number => {
            const key = (j * N + i) * 2 + (down ? 1 : 0);
            if (!spots.has(key)) { const a = h[j * N + i], b = down ? h[(j + 1) * N + i] : h[j * N + i + 1], k = (level - a) / (b - a); spots.set(key, [(i + (down ? 0 : k)) * STEP - FAR, (j + (down ? k : 0)) * STEP - FAR]); }
            return key;
        };
        for (let j = 0; j + 1 < N; j++) {
            for (let i = 0; i + 1 < N; i++) {
                const a = h[j * N + i] > level, b = h[j * N + i + 1] > level, c = h[(j + 1) * N + i + 1] > level, d = h[(j + 1) * N + i] > level;
                const enter: number[] = [], leave: number[] = [];
                // Round the square: where one steps onto land, and where one steps off it.
                if (a !== b) { (b ? enter : leave).push(cross(i, j, false)); }
                if (b !== c) { (c ? enter : leave).push(cross(i + 1, j, true)); }
                if (c !== d) { (d ? enter : leave).push(cross(i, j + 1, false)); }
                if (d !== a) { (a ? enter : leave).push(cross(i, j, true)); }
                for (let k = 0; k < enter.length; k++) { next.set(leave[k], enter[k]); }
            }
        }
        const found: Lines = [], done = new Set<number>();
        for (const first of Array.from(next.keys())) {
            if (done.has(first)) { continue; }
            const p: number[][] = []; let at = first, count = 0;
            while (!done.has(at)) { done.add(at); if (count % each === 0) { p.push(spots.get(at)!); } count += 1; const to = next.get(at); if (to === undefined) { break; } at = to; }
            const n = p.length; let long = 0;
            for (let i = 0; i < n; i++) { const q = p[(i + 1) % n]; long += Math.hypot(q[0] - p[i][0], q[1] - p[i][1]); }
            if (n < 5 || long < least) { continue; }
            // Rounded: the line runs from the middle of each stroke to the middle of the next.
            const mid = (i: number): string => `${((p[i % n][0] + p[(i + 1) % n][0]) / 2).toFixed(1)} ${((p[i % n][1] + p[(i + 1) % n][1]) / 2).toFixed(1)}`;
            let path = "M" + mid(0);
            for (let i = 1; i <= n; i++) { path += `Q${p[i % n][0].toFixed(1)} ${p[i % n][1].toFixed(1)} ${mid(i)}`; }
            found.push({ path: path + "Z", long });
        }
        return found;
    }
}
