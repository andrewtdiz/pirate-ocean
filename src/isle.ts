import { DoubleSide, Group, Mesh, ShaderMaterial } from "three";
import { assets, scene } from "clay";
import { voyage, voyageU, where } from "./sea/voyage";
import { SKY_LIGHT, skyU } from "./sky/sky";
import { FIRST_HEADING, ISLES, toWorld } from "./world";

/** The islands of the map (world.ts), and a flat one on the horizon that she never reaches. They are built in code (models/isle.ts), with the sun's shade in them. */
const model = assets.gltf("assets/models/isle.glb");
const vertexShader = `
varying vec3 vWorld;
varying vec3 vTurned;
varying vec3 vPlace;
varying vec4 vPaint;
varying vec2 vSunny;
void main() {
    vec4 there = modelMatrix * vec4(position, 1.0);
    vWorld = there.xyz; vPlace = position; vPaint = color; vSunny = uv;
    vTurned = mat3(modelMatrix) * normal;
    gl_Position = projectionMatrix * viewMatrix * there;
}`;
const HEAD = `
uniform float uTime;
varying vec3 vWorld;
varying vec3 vTurned;
varying vec3 vPlace;
varying vec4 vPaint;
varying vec2 vSunny;
${SKY_LIGHT}
float dice2(vec2 p) { return fract(sin(dot(p, vec2(12.71, 31.17))) * 4375.85); }
float cloudy(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(dice2(i), dice2(i + vec2(1.0, 0.0)), f.x), mix(dice2(i + vec2(0.0, 1.0)), dice2(i + vec2(1.0, 1.0)), f.x), f.y); }
/** What lies far off fades into the light of the horizon, more over the water than round the peak; \`more\`: how much more. */
void leave(vec3 c, float more, float alpha) {
    vec3 way = vWorld - cameraPosition; float far = max(length(way), 0.001), haze = 1.0 - exp(-pow(far / 1412.0, 1.25));
    gl_FragColor = vec4(mix(c, skyRim(way / far), clamp(haze + more * (1.0 - haze), 0.0, 1.0)), alpha);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}
`;
/** Stone, sand and leaves. The shadow side has the blue of the sky; leaves let the sun through. */
const LAND = `${HEAD}
void main() {
    vec3 n = vTurned / max(length(vTurned), 0.001);
    float leaf = clamp(vSunny.y, 0.0, 1.0), d = dot(n, SUN), nl = mix(max(d, 0.0), clamp(d * 0.92 + 0.06, 0.0, 1.0), leaf), open = clamp(vPaint.a, 0.0, 1.0);
    // Seen from the ship it is a wall: x and z run along it, y up it. Leaves in clumps, cracks down the stone.
    vec2 wall = vec2(vPlace.x + vPlace.z * 0.6, vPlace.y + vPlace.z * 0.35); float crack = smoothstep(0.0, 0.11, abs(cloudy(wall * vec2(0.42, 0.10)) - 0.5));
    float stone = mix(0.50, 1.0, mix(1.0, crack, smoothstep(3.0, 9.0, vPlace.y))) * (0.80 + 0.40 * cloudy(wall * vec2(0.9, 1.6)));
    vec3 paint = max(vPaint.rgb, vec3(0.0)) * mix(stone, 0.45 + 1.10 * cloudy(wall * 0.95), leaf);
    // Woods seen from far off are olive and dark: no leaf is lighter than this, and the blue of the sky counts for less in them.
    float light = dot(paint, vec3(0.25, 0.60, 0.15)); paint *= mix(vec3(1.0), vec3(1.16, 1.0, 0.66) * 0.085 / max(light, 0.085), leaf);
    // The sun turns the stone warm where it strikes; what lies away from it has only the blue of the sky.
    vec3 c = paint * (SUNLIGHT * mix(vec3(1.50, 1.32, 1.10), vec3(1.15, 1.10, 1.0), leaf) * nl * vSunny.x + skyAmbient(n) * mix(vec3(0.72, 0.86, 1.08), vec3(0.80, 0.88, 0.78), leaf) * open * open);
    leave(c, 0.05 * (1.0 - smoothstep(0.0, 26.0, vPlace.y)), 1.0);
}`;
/** The surf: it breathes slowly up the shore, in every place at its own time, and is torn at its upper edge. */
const SURF = `${HEAD}
void main() {
    float u = vPaint.r, own = cloudy(vPlace.xz * 0.05) * 9.0, torn = 0.6 * cloudy(vPlace.xz * 0.36 + vec2(uTime * 0.15, 0.0)) + 0.4 * cloudy(vPlace.xz * 1.1), reach = 0.50 + 0.16 * sin(uTime * 1.1 + own) + 0.60 * (torn - 0.5);
    float a = smoothstep(0.05, 0.32, u) * (1.0 - smoothstep(reach, reach + 0.14, u)) * smoothstep(0.26, 0.60, torn);
    leave((SUNLIGHT * 0.34 + skyAmbient(vec3(0.0, 1.0, 0.0))) * 0.92, 0.0, clamp(a, 0.0, 1.0));
}`;

type Place = { group: Group; x: number; z: number };
const places: Place[] = [], FACES = -Math.PI / 2 - FIRST_HEADING * Math.PI / 180;
/** Hangs a part of the model into `parent`. */
function dress(parent: Group, name: string, fragmentShader: string): void {
    const found = model.scene.getObjectByName(name); if (!(found instanceof Mesh)) { throw new Error("the islands have no " + name + ": run clay bake models/isle.ts"); }
    const wet = name === "surf", mesh = new Mesh(found.geometry, new ShaderMaterial({ uniforms: { ...skyU, uTime: voyageU.uTime }, transparent: wet, depthWrite: !wet, side: DoubleSide, vertexShader, fragmentShader }));
    mesh.name = name; parent.add(mesh);
}
for (let i = 0; i < ISLES.length; i++) {
    const one = ISLES[i], group = new Group(), [x, z] = toWorld(one.east, one.south);
    group.name = `Island ${i}`; group.rotation.y = FACES + one.turn * Math.PI / 180; group.scale.setScalar(one.size); scene.add(group);
    dress(group, `isle${i}`, LAND); dress(group, "surf", SURF); places.push({ group, x, z });
}
const far = new Group(); far.name = "Far island"; far.rotation.y = FACES; far.position.set(1450, 0, -770); scene.add(far); dress(far, "away", LAND);

/** The ship stays where she is, so the islands come toward her. */
export function updateIsles(): void { const s = where(voyage.time); for (const p of places) { p.group.position.set(p.x - s.x, 0, p.z - s.z); } }
