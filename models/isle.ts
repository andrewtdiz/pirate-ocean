import { BufferGeometry, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, Object3D, Vector3 } from "three";
import * as s from "clay/modeling";
import { SUN } from "../src/sky/sun";
import { FIRST_HEADING, ISLES } from "../src/world";
import { across, crowns, farIsle, groundAt, land, pillar, surf } from "./isle/land";
import type { Pillar } from "./isle/land";
import { palm } from "./isle/palm";
import { Bin, Dice } from "./ship/kit";

/**
 * The island (src/isle.ts), once for each place where it stands, because the sun comes from another side when it is turned; and a flat one for the horizon. Its own space: metres, X to the right as she sees the first one when she sets out, Y up, Z toward her, y = 0 the still sea.
 * Every corner's colour is its paint, alpha how open to the sky it lies; uv.x how much of the sun reaches it, uv.y 1 for leaves. The mesh "surf" is the white water at its foot: its red is where in the strip a corner lies, 0 outside to 1 inside.
 */
/** The peak is a bundle of pillars, the highest a little left of the middle; one stands apart on its right. */
const PEAK: Pillar[] = [
    { x: -19, z: -5, top: 51, wide: 9.5, lean: [-4.5, 0], green: 0.35 }, { x: -12.5, z: -6, top: 42, wide: 8.5, lean: [-1, 0], green: 0.5 }, { x: -26.5, z: -4, top: 35, wide: 8, lean: [-3.5, 0], green: 0.5 },
    { x: -5.5, z: -8, top: 32, wide: 8, lean: [2, 0], green: 0.6 }, { x: -17, z: 5, top: 29, wide: 8.5, lean: [-1, 2], green: 0.6 }, { x: -33, z: -4, top: 23, wide: 7, lean: [-2.5, 1], green: 0.7 },
    { x: -26, z: 7, top: 20, wide: 7, lean: [-1.5, 2], green: 0.8 }, { x: -7, z: 3, top: 23, wide: 7, lean: [1, 1], green: 0.8 }, { x: 12, z: -10, top: 31, wide: 6.5, lean: [2.5, 0], green: 0.6 }, { x: 5, z: -9, top: 22, wide: 6.5, lean: [1, 0], green: 0.8 },
];
/** They stand in the water beside it. */
const STACKS: Pillar[] = [
    { x: -72, z: 6, top: 20, wide: 5.6, lean: [-2.6, 0], green: 0.4 }, { x: -66, z: 9, top: 9, wide: 4, lean: [1, 0], green: 0.2 }, { x: -85, z: 12, top: 8, wide: 4, lean: [-1, 0], green: 0.1 },
    { x: 73, z: 8, top: 12.5, wide: 5, lean: [2, 0], green: 0.4 }, { x: 79, z: 11, top: 5.5, wide: 3.2, lean: [1, 0], green: 0 },
];
/** x, z, height of the crown, lean. */
const PALMS = [[35, 25, 14, 6, 3], [41, 21, 16, 8, 2], [46, 17, 12, 7, 3], [29, 27, 11.5, -4, 3], [52, 9, 13.5, 7, 1], [24, 26, 13, 3, 4], [38, 15, 15, 3, 1], [-46, 14, 13, -6, 2], [-51, 8, 11, -6, 2], [-41, 19, 11.5, -4, 3], [15, 28, 11.5, -3, 3], [44, 8, 14, 6, 2], [31, -4, 9.5, 3.5, 0], [37, -5, 11, 4.5, 0], [42, -5, 9, 4, 0]];

function finish(geometry: BufferGeometry, uv: number[], col: Float32Array, name: string): Mesh {
    geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2)); geometry.setAttribute("color", new Float32BufferAttribute(col, 4));
    const out = new Mesh(s.compact(geometry, { weld: true }), new MeshStandardMaterial({ vertexColors: true })); out.name = name; return out;
}

export default function bake(): Object3D {
    s.units("m");
    const isle = new Bin("isle"), foam = new Bin("surf"), away = new Bin("away"), root = new Group(), d = new Dice(9); root.name = "island";
    land(isle); const plain = isle.triangles; for (const q of PEAK) { pillar(isle, q, 1, d); } for (const q of STACKS) { pillar(isle, q, -4, d); }
    const rock = isle.triangles; crowns(isle, 130, d); const bare = isle.triangles;
    for (const [x, z, high, a, b] of PALMS) { palm(isle, x, groundAt(x, z), z, high, [a, b], d); }
    surf(foam, STACKS); farIsle(away);
    console.log(`island ${isle.triangles} (ground ${plain}, rock ${rock - plain}, crowns ${bare - rock}, palms ${isle.triangles - bare}), surf ${foam.triangles}, far island ${away.triangles}`);
    for (const b of [isle, away]) {
        const mesh = b.mesh(); mesh.updateMatrixWorld(true);
        const n = b.p.length / 3, col = new Float32Array(n * 4), open = s.bakeVertexAO([mesh], { blockers: [mesh], radius: b === isle ? 14 : 30, samples: 48, smooth: 1, bias: 0.05 })[0];
        for (let i = 0; i < n; i++) { col[i * 4] = b.c[i * 3]; col[i * 4 + 1] = b.c[i * 3 + 1]; col[i * 4 + 2] = b.c[i * 3 + 2]; col[i * 4 + 3] = open.getX(i); }
        const turns = b === isle ? ISLES.map((one): number => one.turn) : [0];
        for (let v = 0; v < turns.length; v++) {
            // The sun in the island's own axes: unturned, Z points to where she sets out from.
            const a = (FIRST_HEADING - turns[v]) * Math.PI / 180, sun = new Vector3(-Math.sin(a) * SUN.x + Math.cos(a) * SUN.z, SUN.y, -Math.cos(a) * SUN.x - Math.sin(a) * SUN.z).normalize();
            const rays: s.VisibilityRay[] = [], every = 5;
            for (let i = 0; i < n; i++) {
                const from = new Vector3(b.p[i * 3] + b.n[i * 3] * 0.5, b.p[i * 3 + 1] + b.n[i * 3 + 1] * 0.5, b.p[i * 3 + 2] + b.n[i * 3 + 2] * 0.5);
                for (let k = 0; k < every; k++) { rays.push({ origin: from, direction: new Vector3(sun.x + d.of(-0.05, 0.05), sun.y + d.of(-0.05, 0.05), sun.z + d.of(-0.05, 0.05)).normalize(), near: 0.05, far: 300 }); }
            }
            const hit = s.raycastBatch([mesh], rays); let lit = 0;
            for (let i = 0; i < n; i++) {
                let sees = 0; for (let k = 0; k < every; k++) { if (hit[i * every + k] === null) { sees += 1 / every; } }
                lit += sees / n; b.t[i * 2] = sees;
            }
            const name = b === isle ? `isle${v}` : "away"; console.log(`${name}: the sun reaches ${(lit * 100).toFixed(0)} % of its corners`);
            root.add(finish(mesh.geometry.clone(), b.t, col, name));
        }
    }
    const n = foam.p.length / 3, col = new Float32Array(n * 4); for (let i = 0; i < n; i++) { col[i * 4] = across(foam.p[i * 3 + 1]); col[i * 4 + 3] = 1; }
    root.add(finish(foam.mesh().geometry, foam.t, col, "surf"));
    return root;
}
