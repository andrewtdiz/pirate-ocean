import { DoubleSide, Group, Mesh, ShaderMaterial, Vector2 } from "three";
import { assets, scene } from "clay";
import { MIRROR_LAYER, SUNK_LAYER, below } from "../sea/sea";
import { lieSo } from "../sea/side";
import { ride, voyage, where } from "../sea/voyage";
import { skyU } from "../sky/sky";
import { RISE } from "./lines";
import { casts, colours, moves, Stuff } from "./paint";
import { drawShade, SHADE_LAYER, shadeU } from "./shade";

/**
 * The galleon, dressed and put on the water: +X is forward, +Z starboard, y = 0 her waterline. (The model hangs RISE metres higher in it than it was drawn.)
 * There are three of her: the one we see, one head down that only the mirror of the sea sees, and one that only the sun sees, for her shadow.
 */
const shipU = {
    uTime: { value: 0 },
    /** Where the mirror's plane lies. */
    uFlipAt: { value: 0 },
    /** Lines of the picture; ropes are never drawn thinner than half a line. */
    uHeight: { value: 1080 },
};
const model = assets.gltf("assets/models/galleon.glb");
const skull = assets.texture("assets/textures/ship/skull.png");
skull.anisotropy = 8;
const ALL: Stuff[] = ["hull", "deck", "timber", "gold", "iron", "spars", "glass", "sails", "flag", "ropes"];
function part(name: string): Mesh {
    const found = model.scene.getObjectByName(name);
    if (!(found instanceof Mesh)) { throw new Error("the ship has no " + name + ": run clay bake models/galleon.ts"); }
    return found;
}
/** `flip` 1: she hangs head down in the mirror, but is lit as if she stood upright. */
function dress(name: string, flip: number): Group {
    const group = new Group(); group.name = name;
    for (const stuff of ALL) {
        const mesh = new Mesh(part(stuff).geometry, new ShaderMaterial({ uniforms: { ...shipU, ...skyU, ...shadeU, uFlip: { value: flip }, uSkull: { value: skull } }, vertexShader: moves(stuff), fragmentShader: colours(stuff), side: DoubleSide }));
        mesh.name = stuff; mesh.frustumCulled = false; mesh.position.y = RISE; group.add(mesh);
        if (flip > 0) { mesh.layers.set(MIRROR_LAYER); }
        else if (stuff === "hull" || stuff === "timber" || stuff === "iron") { mesh.layers.enable(SUNK_LAYER); } // only these reach down into the water
    }
    return group;
}
const ship = dress("Ship", 0), image = dress("Ship in the mirror", 1), upside = new Group(), dark = new Group();
upside.scale.y = -1; upside.add(image); below.add(upside); scene.add(ship);
dark.name = "Ship seen from the sun"; scene.add(dark);
for (const stuff of ALL) {
    if (stuff === "glass") { continue; }
    const cast = new Mesh(part(stuff).geometry, new ShaderMaterial({ uniforms: shipU, vertexShader: casts(stuff), fragmentShader: "void main() { gl_FragColor = vec4(1.0); }", side: DoubleSide }));
    cast.name = stuff; cast.frustumCulled = false; cast.position.y = RISE; cast.layers.set(SHADE_LAYER); dark.add(cast);
}
/** In the mouth of every gunport stands a pane that nobody sees: spray that flies past is outside of her and not in her gun rooms. It is drawn after the sea and before the spray. */
const pane = new Mesh(part("panes").geometry, new ShaderMaterial({ transparent: true, depthWrite: true, side: DoubleSide, vertexShader: "void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }", fragmentShader: "void main() { gl_FragColor = vec4(0.0); }" }));
pane.name = "panes"; pane.position.y = RISE; pane.frustumCulled = false; pane.renderOrder = 19; ship.add(pane);

/** Once for each picture: she takes her place on the waves, and her shadow is drawn. `lines`: how many lines the picture has. */
export function updateShip(lines: number): void {
    const t = voyage.time, r = ride(t), a = where(t).a;
    for (const one of [ship, image, dark]) { one.position.set(0, r.y, 0); one.rotation.set(r.roll, -a, r.pitch, "YXZ"); }
    upside.position.y = 2 * r.y;
    ship.updateMatrixWorld(true); below.updateMatrixWorld(true); dark.updateMatrixWorld(true);
    shipU.uTime.value = t; shipU.uFlipAt.value = r.y; shipU.uHeight.value = lines;
    drawShade(ship.position.clone());
    // The water has to know how she lies (sea/side.ts).
    const m = ship.matrixWorld.elements, long = Math.max(0.0001, Math.hypot(m[0], m[2]));
    lieSo(m[13], new Vector2(m[0] / long, m[2] / long), new Vector2(-m[4] / m[5], -m[6] / m[5]));
}
