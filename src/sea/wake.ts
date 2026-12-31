import { HalfFloatType, LinearFilter, NoColorSpace, ShaderMaterial, Vector4, WebGLRenderTarget } from "three";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";
import { renderer } from "clay";
import { LINES } from "../ship/lines";
import { SPLASH, splashU } from "../spray/foam";
import { lace } from "./lace";
import { SIDE, sideU } from "./side";
import { GAP, RINGS, STERN, VOYAGE, tellCourse, trailU, voyageU } from "./voyage";

/**
 * What the ship does to the water, in a picture that lies on the sea round her and turns with her: how high the water stands (r), how steep it is (g along her, b across her), and how much foam lies there (a).
 * It remembers nothing. On her way she has dropped one ring after the other, as a row of stones would; each has grown since, and all of them together are her wake. The rings follow the law of deep water, where long waves run faster, so they add up to the feathered V that every ship draws.
 */
/** The piece of sea that it covers, in her own measure: from x, to x, from z, to z. */
const FIELD = new Vector4(-168, 36, -84, 84);
const target = new WebGLRenderTarget(560, 460, { type: HalfFloatType, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter });
target.texture.colorSpace = NoColorSpace;

export const wakeU = { tWake: { value: target.texture }, uField: { value: FIELD }, ...sideU };
/** GLSL. `wake(p)`, p beside the ship in the scene's axes: height, slope along x, slope along z, foam. */
export const WAKE = `
${SIDE}
uniform sampler2D tWake;
uniform vec4 uField;
vec4 wake(vec2 p) {
    vec2 q = (aboard(p) - uField.xz) / (uField.yw - uField.xz), rim = smoothstep(vec2(0.0), vec2(0.06), min(q, 1.0 - q));
    vec4 w = textureLod(tWake, clamp(q, 0.0, 1.0), 0.0) * rim.x * rim.y;
    // Its slopes are along her and across her: turned to the axes of the scene.
    return vec4(w.x, w.y * uBow.x - w.z * uBow.y, w.y * uBow.y + w.z * uBow.x, w.a);
}
`;
const paint = new ShaderMaterial({
    uniforms: { ...voyageU, ...trailU, ...splashU, uField: wakeU.uField, uBow: sideU.uBow, tLace: { value: lace } }, depthTest: false, depthWrite: false,
    vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: `
varying vec2 vUv;
uniform vec4 uField;
uniform vec4 uBow;
uniform vec4 uTrail[${RINGS}]; // where her stern was, and her heading then
uniform sampler2D tLace;
${VOYAGE}
${LINES}
${SPLASH}
/** A ring that was dropped \`age\` seconds ago, at the place p beside its middle: how high the water stands there, and how steep. */
vec3 ring(vec2 p, float age) {
    float r = max(length(p), 1.8), close = 9.81 * age * age / (4.0 * r * r);
    float high = pow(close, 1.5) / r * exp(-1.1 * close * close);
    return high * vec3(sin(close * r), -close * cos(close * r) * p / r);
}
void main() {
    vec2 p = mix(uField.xz, uField.yw, vUv), beside = vec2(p.x * uBow.x - p.y * uBow.y, p.x * uBow.y + p.y * uBow.x), place = beside + uHere;
    // Slow patches of chance that lead the lines of foam a little astray.
    float slow = texture2D(tLace, place * 0.021).z - 0.5, slow2 = texture2D(tLace, place.yx * 0.0113 + 0.37).z - 0.5;
    vec3 water = vec3(0.0); float road = 0.0, arms = 0.0, lines = 0.0, run = 0.0; vec2 before = vec2(-${STERN.toFixed(1)}, 0.0);
    for (int i = 0; i < ${RINGS}; i++) {
        vec4 was = uTrail[i]; vec2 ahead = was.zw, d = p - was.xy;
        float age = ${GAP} * (float(i) + 0.5), old = exp(-age / 26.0); run += distance(was.xy, before); before = was.xy;
        // Her bow pushes the water up, her stern lets it fall.
        water += ring(d - ahead * 25.0, age) * old;
        water -= ring(d, age) * old * 0.8;
        // The white road behind her: the older it is, the wider and the thinner.
        float along = dot(d, ahead), across = abs(dot(d, vec2(-ahead.y, ahead.x)) + 1.3 * slow), wide = 3.0 + 1.1 * sqrt(age) + 1.6 * slow2, behind = smoothstep(1.5, -1.0, along);
        road = max(road, exp(-age / 9.0) * behind * smoothstep(wide, wide * 0.45, length(vec2(along, across))));
        // The foam along both arms of the V: they part by a third of the way she has gone since (19.5 degrees to each side), grow wider and fray.
        float astray = (0.4 + 0.09 * age) * (2.6 * slow + 1.8 * slow2); wide = 1.35 + 0.17 * age; across = abs(dot(d, vec2(-ahead.y, ahead.x)));
        arms = max(arms, exp(-age / 14.0) * behind * smoothstep(0.0, 3.0, run) * smoothstep(wide, wide * 0.15, length(vec2(along, across - 1.2 - 0.354 * run + astray))));
        // The two white lines that part from her bow and run along her sides.
        float side = beam(clamp(13.5 - run, -15.5, 15.0)) + 0.35 + 0.115 * run + 0.8 * slow;
        lines = max(lines, exp(-age / 5.5) * smoothstep(-0.8, 0.6, run) * smoothstep(1.3 + 0.20 * age, 0.1, length(vec2(along - 26.5, across - side))));
    }
    water *= 0.66;
    // Right at her sides the water has nowhere to go: it stands up along the bow and is drawn down amidships.
    float side = max(0.0, abs(p.y) - beam(clamp(p.x, -15.5, 15.0))), off = length(vec2(side, max(0.0, abs(p.x + 0.25) - 15.25)));
    float bump = 0.62 * smoothstep(3.0, 13.5, p.x) - 0.16 * smoothstep(9.0, 0.0, abs(p.x)) + 0.22 * smoothstep(-9.0, -15.0, p.x), hill = exp(-off * off / 2.2);
    water.x += bump * hill; water.z += bump * hill * -2.0 * side / 2.2 * sign(p.y);
    float skirt = 0.72 * smoothstep(1.5 + 1.1 * slow, 0.0, off);
    gl_FragColor = vec4(water, max(max(max(road * 1.05, arms), max(lines * 0.95, skirt)), 0.75 * splashed(beside)));
}`,
});
const quad = new FullScreenQuad(paint);
/** Once for each picture, before the sea is drawn. */
export function drawWake(): void {
    tellCourse();
    renderer.setRenderTarget(target); quad.render(renderer); renderer.setRenderTarget(null);
}
