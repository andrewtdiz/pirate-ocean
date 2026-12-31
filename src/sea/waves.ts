import { Vector4 } from "three";

/**
 * The waves. The shader that lifts the water and `seaHeight`, which carries the ship, read the same table, so she always rides the waves one sees.
 * Every wave moves a drop of water round a circle (a Gerstner wave); 48 of them together are the sea.
 */
export const MANY = 48;

/** The swell: length in metres, height in metres, and which way it runs, in degrees. The directions differ widely, so crests are short, meet and leave gaps. Two long waves that run almost the same way would lie in even rows. */
const SWELL = [
    [63.0, 0.38, 188], [52.0, 0.34, 231], [44.5, 0.36, 163], [41.0, 0.325, 200], [38.0, 0.33, 214], [33.0, 0.31, 249], [29.0, 0.175, 207], [28.3, 0.29, 178],
    [24.6, 0.27, 205], [21.7, 0.25, 152], [19.5, 0.36, 254], [19.1, 0.22, 238], [17.2, 0.20, 192], [15.4, 0.17, 222], [14.1, 0.15, 171], [13.2, 0.24, 221],
];

let seed = 7;
/** Random numbers, the same ones every time. */
function chance(): number { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }

function wave(length: number, height: number, way: number): Vector4 {
    const a = way * Math.PI / 180;
    return new Vector4(Math.cos(a), Math.sin(a), 2 * Math.PI / length, height);
}
/** From the longest to the shortest. Each: which way it runs (x, z), its wave number (radians a metre), its height. */
export const WAVES: Vector4[] = SWELL.map((s: number[]): Vector4 => wave(s[0], s[1], s[2]));
for (let length = 12.0; WAVES.length < MANY; length *= 0.925) {
    WAVES.push(wave(length, length * 0.0075 * (0.6 + 0.8 * chance()), 226 + 130 * (chance() - 0.5)));
}
/** How many of them, counted from the longest, matter for what. Waves under 10 metres slap at the ship but do not lift her. */
export const LIFTING = 19, SPLASHING = 22, FOAMING = 38;

export const wavesU = { uWaves: { value: WAVES } };
/** GLSL. `sea(p, t, grain)`: where the drop that rests at `p` is at second `t`. `grain`: how far apart two points of the picture are there, in metres; waves too short for that are left out. */
export const SEA = `
uniform vec4 uWaves[${MANY}]; // which way it runs (x, z), wave number, height

/** How much of wave i is there: all of it, or less where it is too short to be seen from here. */
float there(int i, float grain) { return 1.0 - smoothstep(0.9, 2.6, uWaves[i].z * grain); }

vec3 sea(vec2 p, float t, float grain) {
    vec3 drop = vec3(p.x, 0.0, p.y);
    for (int i = 0; i < ${MANY}; i++) {
        vec4 wave = uWaves[i];
        float height = wave.w * there(i, grain);
        float phase = dot(wave.xy, p) * wave.z - sqrt(9.81 * wave.z) * t; // in deep water long waves run faster
        drop.y += height * sin(phase);
        drop.xz += height * wave.xy * cos(phase);
    }
    return drop;
}
`;

/** How high the sea stands at a place. The waves also carry the water to and fro, so this first looks for the drop that is just there. `many`: only the longest so many. */
export function seaHeight(x: number, z: number, t: number, many = MANY): number {
    let px = x, pz = z, y = 0;
    for (let k = 0; k < 5; k++) {
        let dx = 0, dz = 0; y = 0;
        for (let i = 0; i < many; i++) {
            const w = WAVES[i], phase = (w.x * px + w.y * pz) * w.z - Math.sqrt(9.81 * w.z) * t, c = w.w * Math.cos(phase);
            y += w.w * Math.sin(phase); dx += w.x * c; dz += w.y * c;
        }
        px += (x - px - dx) * 0.85; pz += (z - pz - dz) * 0.85;
    }
    return y;
}
