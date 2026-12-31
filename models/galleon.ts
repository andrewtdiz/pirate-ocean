import { BufferGeometry, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, Object3D } from "three";
import * as s from "clay/modeling";
import { aft, gallery } from "./ship/stern";
import { fore } from "./ship/bow";
import { gear } from "./ship/gear";
import { decks, keel, planking, rudder, trim, Yard } from "./ship/hull";
import { rig } from "./ship/rig";

/**
 * The galleon, in her own space: metres, +X forward, +Z starboard, y = 0 the still sea. Ten meshes, one for each stuff she is made of.
 * Every corner's colour is what the painter needs (src/ship/paint.ts): rgb the paint or the sail's size, alpha how open to the sky the corner lies.
 */
export default function bake(): Object3D {
    s.units("m");
    const y = new Yard(), root = new Group(); root.name = "galleon";
    planking(y); trim(y); decks(y); keel(y); rudder(y); console.log("hull");
    aft(y); gallery(y); fore(y); console.log("ends");
    rig(y); console.log("rig"); gear(y); console.log("gear");
    const bins = [y.hull, y.deck, y.timber, y.gold, y.iron, y.spars, y.ropes, y.sails, y.flag, y.glass];
    const meshes = bins.map((b) => b.mesh()); meshes.forEach((m) => { m.updateMatrixWorld(true); });
    let all = 0; for (const b of bins) { all += b.triangles; console.log(`${b.name}: ${b.triangles}`); } console.log(`triangles ${all}`);
    // How open every corner lies: close by (seams, corners) and farther off (under rails, in the waist). Ropes and the flag shade nobody.
    const blockers = meshes.filter((m) => m.name !== "ropes" && m.name !== "flag"), solid = meshes.filter((m) => m.name !== "ropes" && m.name !== "flag" && m.name !== "sails"), sails = meshes.filter((m) => m.name === "sails" || m.name === "ropes");
    const near = s.bakeVertexAO(solid, { blockers: solid, radius: 0.45, samples: 40, smooth: 0, bias: 0.004 }), far = s.bakeVertexAO(solid, { blockers, radius: 4.0, samples: 56, smooth: 1, bias: 0.01 }), soft = s.bakeVertexAO(sails, { blockers: solid, radius: 3.0, samples: 24, smooth: 0, bias: 0.03 });
    console.log("shaded");
    meshes.forEach((m, k) => {
        const g = m.geometry, n = bins[k].p.length / 3, c = bins[k].c, col = new Float32Array(n * 4), i = solid.indexOf(m), j = sails.indexOf(m);
        for (let q = 0; q < n; q++) {
            col[q * 4] = c[q * 3]; col[q * 4 + 1] = c[q * 3 + 1]; col[q * 4 + 2] = c[q * 3 + 2];
            col[q * 4 + 3] = i >= 0 ? Math.min(1, near[i].getX(q) * 1.02) * Math.pow(far[i].getX(q), 0.85) : j >= 0 ? soft[j].getX(q) : 1;
        }
        g.setAttribute("color", new Float32BufferAttribute(col, 4));
        const w: BufferGeometry = s.compact(g, { weld: true });
        const mesh = new Mesh(w, new MeshStandardMaterial({ vertexColors: true })); mesh.name = m.name; root.add(mesh);
        console.log(`${m.name}: ${w.getAttribute("position")!.count} corners`);
    });
    const panes = y.panes.mesh(); panes.material = new MeshStandardMaterial(); root.add(panes);
    return root;
}
