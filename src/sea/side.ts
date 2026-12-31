import { Vector2, Vector4 } from "three";
import { HULL_FORM, LINES, RISE } from "../ship/lines";

/**
 * Where ship and water meet. Two things are true there, for the water that is seen and for everything that asks how high it stands:
 * - A crest that comes to her side does not climb it: her hull pushes it down, softly, and the nearer to her planks the more. So green water never stands at the sills of her gunports (2.03 m over her waterline).
 * - There is no water within her: the sheet of the sea dives under her keel where her hull is.
 * All of it is reckoned in her own space (`aboard`), taken from the place where the ship really stands (ship.ts, `updateShip`), so it holds however she lies and wherever her bow points.
 */
/** Metres over her waterline: up to FREE the water rises as it likes; from there on it rises ever less, and never as high as FREE + REST. */
const FREE = 0.70, REST = 0.92;
/** From so many metres beside her on the sea does not know of her. */
const REACH = 10;
export const sideU = {
    /** Her waterline: how high its middle stands, how it rises along her and across her (metres a metre). */
    uHer: { value: new Vector4(0, 0, 0, 0) },
    /** Which way her bow points (x, z of the world). */
    uBow: { value: new Vector4(1, 0, 0, 0) },
};
/** How far over her waterline the water stands at her planks, where the sea would stand `high` over it. */
export function held(high: number): number { return high < FREE ? high : FREE + REST * (1 - Math.exp((FREE - high) / REST)); }
/** Before every picture (ship.ts). `middle`: height of the middle of her waterline; `bow`: which way it points; `slope`: how the plane of her waterline rises along x and z of the world. */
export function lieSo(middle: number, bow: Vector2, slope: Vector2): void {
    sideU.uHer.value.set(middle, slope.x * bow.x + slope.y * bow.y, slope.y * bow.x - slope.x * bow.y, 0);
    sideU.uBow.value.set(bow.x, bow.y, 0, 0);
}

/** GLSL; comes with WAKE (wake.ts). */
export const SIDE = `
${LINES}
${HULL_FORM}
uniform vec4 uHer;
uniform vec4 uBow;
/** A place beside the ship as she has it: x along her (bow ahead), y across her (starboard over 0). */
vec2 aboard(vec2 p) { return vec2(dot(p, uBow.xy), dot(p, vec2(-uBow.y, uBow.x))); }
/** How near her planks a place is (as she has it): 1 there and within her, 0 far off. */
float nearHer(vec2 q) { return 1.0 - smoothstep(1.5, ${REACH.toFixed(1)}, length(vec2(max(0.0, abs(q.y) - beam(clamp(q.x, -15.5, 15.0))), max(0.0, abs(q.x + 0.25) - 15.25)))); }
float pressed(float high) { return high < ${FREE.toFixed(2)} ? high : ${FREE.toFixed(2)} + ${REST.toFixed(2)} * (1.0 - exp((${FREE.toFixed(2)} - high) / ${REST.toFixed(2)})); }
/** How high the water stands beside her, where the sea alone would stand at y: her hull pushes the crests down. */
float giveWay(vec2 p, float y) {
    vec2 q = aboard(p); if (abs(q.x) > 26.0 || abs(q.y) > 15.0) return y;
    float high = y - uHer.x - dot(uHer.yz, q);
    return y + nearHer(q) * (1.0 - smoothstep(5.0, 7.5, high)) * (pressed(high) - high);
}
/** The same for the two directions along the sheet (bend, water.ts): what is pushed down is less steep, and slopes toward her. world: where the water stands now. */
void leanAway(vec3 world, inout vec3 along, inout vec3 across) {
    vec2 q = aboard(world.xz); if (abs(q.x) > 26.0 || abs(q.y) > 15.0) return;
    float now = world.y - uHer.x - dot(uHer.yz, q), near = nearHer(q); if (now <= ${FREE.toFixed(2)} || near < 0.002) return;
    // How high would it stand without her? Found in a few steps.
    float high = now, kept = 1.0;
    for (int i = 0; i < 6; i++) { kept = exp((${FREE.toFixed(2)} - high) / ${REST.toFixed(2)}); high = min(high + (now - high - near * (pressed(high) - high)) / max(1.0 - near * (1.0 - kept), 0.03), 7.0); }
    float less = near * (1.0 - exp((${FREE.toFixed(2)} - high) / ${REST.toFixed(2)}));
    vec2 hers = less * uHer.yz + (pressed(high) - high) * vec2(nearHer(q + vec2(0.2, 0.0)) - near, nearHer(q + vec2(0.0, 0.2)) - near) / 0.2, slope = hers.x * uBow.xy + hers.y * vec2(-uBow.y, uBow.x);
    along.y = along.y * (1.0 - less) + dot(slope, along.xz); across.y = across.y * (1.0 - less) + dot(slope, across.xz);
}
/** By how many metres the sheet of the sea has to dive so that it is not within her. rim: so far inside her planks it begins (no less than a mesh of the sheet, or a gap would show beside her). */
float dive(vec3 p, float rim) {
    vec2 q = aboard(p.xz); if (abs(q.x) > 17.5 || abs(q.y) > 4.6) return 0.0;
    float y = p.y - uHer.x - dot(uHer.yz, q) - ${RISE.toFixed(2)}; if (y < -4.7 || y > 4.6) return 0.0;
    return 3.0 * step(abs(q.y) + rim, hullHalf(q.x, y)) * step(hullAft(y) + rim, q.x);
}
`;
