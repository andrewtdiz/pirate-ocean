import { BufferAttribute, BufferGeometry, Color, Group, Mesh, PerspectiveCamera, ShaderMaterial, Vector4 } from "three";
import { renderer, scene } from "clay";
import { drawWake } from "./wake";
import { FAR, MOVES, NEAR, PAINT, mirrored, sizeSunken, sunken, waterU } from "./water";

/** A sheet of `wide` x `deep` squares. The shader spreads it out before the lens. Its rows go away from the lens, so what is near is drawn first. */
function sheet(wide: number, deep: number): BufferGeometry {
    const place = new Float32Array((wide + 1) * (deep + 1) * 3), index = new Uint32Array(wide * deep * 6);
    let n = 0;
    for (let j = 0; j <= deep; j++) { for (let i = 0; i <= wide; i++) { place[n] = i / wide; place[n + 1] = 0; place[n + 2] = j / deep; n += 3; } }
    n = 0;
    for (let j = 0; j < deep; j++) {
        for (let i = 0; i < wide; i++) { const a = j * (wide + 1) + i, b = a + 1, c = a + wide + 1, d = c + 1; index[n] = a; index[n + 1] = b; index[n + 2] = c; index[n + 3] = b; index[n + 4] = d; index[n + 5] = c; n += 6; }
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(place, 3));
    g.setIndex(new BufferAttribute(index, 1));
    return g;
}

/** The sea is a fan before the lens, close-meshed near it and wide-meshed toward the horizon. */
const fanU = { uFan: { value: new Vector4(0, 0, 0, 0.9) } };
const ocean = new Mesh(sheet(1000, 760), new ShaderMaterial({
    uniforms: { ...waterU, ...fanU },
    vertexShader: `
${MOVES}
uniform vec4 uFan; // where the lens is (x, z), which way it looks, half its angle
varying vec2 vDrop;
varying vec3 vWorld;
void main() {
    // Rows ever farther out: each as deep as it is wide.
    float far = 0.6 * exp(position.z * 9.2), turn = uFan.z + (position.x * 2.0 - 1.0) * uFan.w, grain = far * 0.0123;
    vec2 drop = uFan.xy + vec2(sin(turn), -cos(turn)) * far + uHere;
    vec3 now = sea(drop, uTime, grain * 0.5); now.xz -= uHere;
    now.y = giveWay(now.xz, now.y + wake(now.xz).x);
    now.y -= dive(now, max(0.12, grain * 1.6)); // no water within the ship
    vDrop = drop; vWorld = now;
    gl_Position = projectionMatrix * viewMatrix * vec4(now, 1.0);
}`,
    fragmentShader: `
${PAINT}
varying vec2 vDrop;
varying vec3 vWorld;
void main() {
    vec2 wide = fwidth(vDrop); float grain = max(length(wide) * 0.5, 0.0001);
    vec3 c = paintWater(vDrop, vWorld, grain, shade(vWorld, vec3(0.0, 1.0, 0.0)), gl_FragCoord.xy / uView);
    if (!(c.r + c.g + c.b >= 0.0)) c = vec3(0.0);
    gl_FragColor = vec4(c, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
}`,
}));
ocean.name = "Ocean"; ocean.frustumCulled = false;
scene.add(ocean);

/** Her hull and keel are on this layer as well: what the water lets one see of them is drawn first, by a lens that sees nothing else. */
export const SUNK_LAYER = 3;
/** Her mirror image, a copy of her head down, is on this one. */
export const MIRROR_LAYER = 1;
const diver = new PerspectiveCamera(40, 16 / 9, NEAR, FAR), twin = new PerspectiveCamera(40, 16 / 9, NEAR, FAR), nothing = new Color(0, 0, 0);
diver.layers.set(SUNK_LAYER); twin.layers.set(MIRROR_LAYER); scene.add(diver, twin);
/** What stands in here is mirrored in the water. */
export const below = new Group();
scene.add(below);
function alike(one: PerspectiveCamera, lens: PerspectiveCamera): void {
    one.fov = lens.fov; one.aspect = lens.aspect; one.position.copy(lens.position); one.quaternion.copy(lens.quaternion); one.updateProjectionMatrix(); one.updateMatrixWorld(true);
}
/** Once for each picture, when lens and ship stand: works out the wake, what stands in the water, and the mirror image. `wide`, `high`: pixels of the picture. */
export function drawSea(lens: PerspectiveCamera, wide: number, high: number): void {
    drawWake();
    waterU.uView.value.set(wide, high);
    const e = lens.matrixWorld.elements, turn = Math.atan2(-e[8], e[10]);
    // The fan is as wide as the picture, and wider when the lens looks down.
    const half = Math.atan(Math.tan(lens.fov * Math.PI / 360) * lens.aspect), down = Math.min(1, Math.abs(e[9]) * 1.6);
    fanU.uFan.value.set(e[12], e[14], turn, Math.min(Math.PI, (half + 0.16) * (1 - down) + Math.PI * down));
    renderer.setClearColor(nothing, 0);
    sizeSunken(wide, high); alike(diver, lens);
    renderer.setRenderTarget(sunken.target); renderer.render(scene, diver);
    if (mirrored.width !== wide || mirrored.height !== high) { mirrored.setSize(wide, high); waterU.tMirror.value = mirrored.texture; }
    alike(twin, lens);
    renderer.setRenderTarget(mirrored); renderer.render(scene, twin);
    renderer.setRenderTarget(null); renderer.setClearColor(nothing, 1);
}
