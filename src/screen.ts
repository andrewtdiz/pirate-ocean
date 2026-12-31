import { HalfFloatType, NeutralToneMapping, PerspectiveCamera, ShaderMaterial, Vector2, WebGLRenderTarget } from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { renderer, scene } from "clay";
import { settings } from "./settings";

/** The way from the drawing to the picture: a soft glow round what is brighter than white, darker corners, the tone curve, and blended down to the window's own pixels if it was drawn finer. */
renderer.toneMapping = NeutralToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.pixelRatio = 1;

/** Where the scene is drawn first. */
const drawn = new WebGLRenderTarget(16, 16, { type: HalfFloatType, samples: 4 });
const vertexShader = "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
/** Lets no single pixel outshine its neighbours, or the glow makes a star of it that blinks. */
const calm = new ShaderMaterial({
    uniforms: { tScene: { value: drawn.texture }, uPixel: { value: new Vector2(1, 1) } }, vertexShader, depthTest: false, depthWrite: false,
    fragmentShader: `
varying vec2 vUv;
uniform sampler2D tScene;
uniform vec2 uPixel;
vec3 safe(vec2 at) { vec3 c = texture2D(tScene, at).rgb; return c.r + c.g + c.b >= 0.0 && c.r + c.g + c.b < 1000.0 ? c : vec3(0.0); }
float bright(vec3 c) { return max(c.r, max(c.g, c.b)); }
void main() {
    vec3 c = safe(vUv); float b = bright(c);
    if (b > 1.0) {
        float near = 1.0;
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) if (x != 0 || y != 0) near = max(near, bright(safe(vUv + vec2(float(x), float(y)) * uPixel)));
        c *= min(1.0, min(6.0, near * 1.25) / b);
    }
    gl_FragColor = vec4(c, 1.0);
}`,
});
const lens = new ShaderMaterial({
    uniforms: { tDiffuse: { value: drawn.texture } }, vertexShader, depthTest: false, depthWrite: false,
    fragmentShader: `
varying vec2 vUv;
uniform sampler2D tDiffuse;
void main() {
    vec3 c = texture2D(tDiffuse, vUv).rgb; vec2 mid = vUv - 0.5;
    // What is very bright rolls off softly, by its brightness and not by its channels, so that it keeps its colour.
    float peak = max(c.r, max(c.g, c.b));
    if (peak > 0.65) c *= (0.65 + 0.50 * (1.0 - exp((0.65 - peak) / 0.90))) / peak;
    gl_FragColor = vec4(c * (1.0 - dot(mid, mid) * 0.55), 1.0);
}`,
});
const reduce = new ShaderMaterial({
    uniforms: { tDiffuse: { value: drawn.texture }, uFrom: { value: new Vector2(1, 1) }, uTo: { value: new Vector2(1, 1) } }, vertexShader, depthTest: false, depthWrite: false,
    fragmentShader: `
varying vec2 vUv;
uniform sampler2D tDiffuse;
uniform vec2 uFrom;
uniform vec2 uTo;
void main() {
    vec2 at = vUv * uFrom, corner = floor(at - 0.5) + 0.5, reach = 0.9 * max(vec2(1.0), uFrom / uTo);
    vec3 sum = vec3(0.0); float total = 0.0;
    for (int y = -1; y <= 2; y++) for (int x = -1; x <= 2; x++) {
        vec2 spot = corner + vec2(float(x), float(y)), near = max(vec2(0.0), 1.0 - abs(spot - at) / reach); near = near * near * (3.0 - 2.0 * near);
        float w = near.x * near.y; sum += texture2D(tDiffuse, spot / uFrom).rgb * w; total += w;
    }
    gl_FragColor = vec4(sum / max(total, 0.0001), 1.0);
}`,
});
const composer = new EffectComposer(renderer, new WebGLRenderTarget(16, 16, { type: HalfFloatType, depthBuffer: false })), blend = new ShaderPass(reduce);
composer.addPass(new ShaderPass(calm)); composer.addPass(new UnrealBloomPass(new Vector2(16, 16), 0.30, 0.55, 0.95)); composer.addPass(new ShaderPass(lens)); composer.addPass(new OutputPass()); composer.addPass(blend);

let width = 0, height = 0, fine = 0;
/** The drawing's own size in pixels. */
export function pixels(): number[] { return [Math.max(1, Math.round(window.innerWidth * settings.fine)), Math.max(1, Math.round(window.innerHeight * settings.fine))]; }
export function drawScreen(camera: PerspectiveCamera, dt: number): void {
    if (width !== window.innerWidth || height !== window.innerHeight || fine !== settings.fine) {
        width = window.innerWidth; height = window.innerHeight; fine = settings.fine; const [w, h] = pixels();
        composer.setPixelRatio(fine); composer.setSize(width, height); drawn.setSize(w, h); blend.enabled = fine !== 1;
        reduce.uniforms.uFrom.value.set(w, h); reduce.uniforms.uTo.value.set(width, height); calm.uniforms.uPixel.value.set(1 / w, 1 / h); calm.uniforms.tScene.value = drawn.texture;
    }
    renderer.setRenderTarget(drawn); renderer.render(scene, camera); renderer.setRenderTarget(null);
    composer.render(dt);
}
