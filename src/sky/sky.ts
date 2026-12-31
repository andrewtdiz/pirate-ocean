import { ClampToEdgeWrapping, LinearFilter, LinearMipmapLinearFilter, Mesh, NoColorSpace, PlaneGeometry, RepeatWrapping, ShaderMaterial } from "three";
import { assets, scene } from "clay";
import { LIGHT } from "./light";
import { SUN_GLSL } from "./sun";

/**
 * The sky: clear air, clouds and high ice clouds, worked out once by the Go program in tools/sky (light that wanders through the clouds is too much for every start) and kept as a picture.
 *   SKY          GLSL. `vec3 sky(vec3 dir)`: the light that comes from a direction (unit, world), linear, without the sun's disc; below the horizon the colour of the haze there. Only in fragment shaders.
 *                `vec3 skySoft(vec3 dir)`: the same, very blurred (rough mirrors), with the sea below the horizon. `vec3 skyAmbient(vec3 n)`: light on a white surface with this normal, from the sky and the sea. `vec3 skyRim(vec3 dir)`: the air at the horizon in this direction, what a far piece of sea fades into.
 *   SKY_LIGHT    the same without `sky`: works in vertex shaders too.
 *   skyU         the uniforms (two textures): spread them into the material's.
 *   background   the sky itself behind everything, with the sun.
 */
/** The point overhead in the middle, the horizon a circle: no seam and no pinch. */
const far = assets.texture("assets/textures/sky.png");
far.colorSpace = NoColorSpace; far.wrapS = ClampToEdgeWrapping; far.wrapT = ClampToEdgeWrapping; far.minFilter = LinearMipmapLinearFilter; far.magFilter = LinearFilter; far.anisotropy = 4;
/** All round once from left to right; the upper half holds the coarse steps, the lower half the fine ones. */
const soft = assets.texture("assets/textures/sky-soft.png");
soft.colorSpace = NoColorSpace; soft.wrapS = RepeatWrapping; soft.wrapT = ClampToEdgeWrapping; soft.minFilter = LinearFilter; soft.magFilter = LinearFilter;

export const skyU = { skyFar: { value: far }, skyRound: { value: soft } };
export const SKY_LIGHT = `
${SUN_GLSL}
uniform sampler2D skyRound;
${LIGHT}
vec3 skySoft(vec3 dir) {
    vec2 at = vec2(atan(dir.z, dir.x) / 6.2831853, clamp(asin(clamp(dir.y, -1.0, 1.0)) / 6.2831853 + 0.25, 0.0045, 0.4955));
    return (textureLod(skyRound, at + vec2(0.0, 0.5), 0.0).rgb * 65280.0 + textureLod(skyRound, at, 0.0).rgb * 255.0) * (8.0 / 65535.0);
}
`;
export const SKY = `
${SKY_LIGHT}
uniform sampler2D skyFar;
vec3 sky(vec3 dir) {
    vec2 at = dir.xz / max(max(1.0 + dir.y, length(dir.xz)), 1e-4);
    vec3 t = texture2D(skyFar, at * 0.498 + 0.5).rgb;
    return t * t / (1.0 - t * t);
}
`;

const background = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
    uniforms: skyU, depthWrite: false, depthTest: true,
    vertexShader: `varying vec3 vWay; void main() { vec4 far = inverse(projectionMatrix * mat4(mat3(viewMatrix))) * vec4(position.xy, 0.5, 1.0); vWay = far.xyz / far.w; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: `varying vec3 vWay; ${SKY}
void main() {
    vec3 d = normalize(vWay);
    vec3 c = sky(d);
    // The sun: its disc is a quarter of a degree in radius.
    float off = length(d - SUN);
    c += vec3(2.30, 2.12, 1.88) * (24.0 * (1.0 - smoothstep(0.0036, 0.0066, off)) + 5.0 * exp(-off * 330.0) + 1.0 * exp(-off * 60.0));
    gl_FragColor = vec4(c, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
}));
background.name = "Sky"; background.frustumCulled = false; background.renderOrder = -11;
scene.add(background);
