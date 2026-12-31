/**
 * The lines of the ship that the sea has to know. The model (models/galleon.ts) is built to them, and water, wake and spray measure from them.
 * Metres. +X is forward, +Z is starboard, y = 0 is the still sea.
 */
/** Where the hull cuts the still water: aft and forward end, and half its greatest width. */
export const STERN = -15.5, STEM = 15.0, HALF = 4.2;
/** Half the width of the hull at the waterline, at `x` along the ship; 0 outside it. */
export function beam(x: number): number {
    const u = (x - STERN) / (STEM - STERN);
    if (u < 0 || u > 1) { return 0; }
    return u > 0.52 ? HALF * (1 - Math.pow((u - 0.52) / 0.48, 2.5)) : HALF * (1 - 0.46 * Math.pow((0.52 - u) / 0.52, 2.3));
}
/** The same in GLSL. */
export const LINES = `
float beam(float x) {
    float u = clamp((x - (${STERN.toFixed(2)})) / ${(STEM - STERN).toFixed(2)}, 0.0, 1.0);
    return u > 0.52 ? ${HALF.toFixed(2)} * (1.0 - pow((u - 0.52) / 0.48, 2.5)) : ${HALF.toFixed(2)} * (1.0 - 0.46 * pow(max(0.0, 0.52 - u) / 0.52, 2.3));
}
`;
/** How much higher she rides than the lines she is drawn to (models/ship/form.ts, whose y = 0 is the waterline above): so many metres. `ship` holds the model that much higher; her waterline stays y = 0 of `ship`. */
export const RISE = 0.35;
/** The true shape of her hull in GLSL, as models/ship/form.ts has it (`half`, `xStem`, `xStern`): y in metres over the zero of the model, from the keel (-4.7) to the deck. */
export const HULL_FORM = `
float hullAft(float y) { return -15.5 - 0.13 * min(y, 2.4) - 1.05 * max(0.0, smoothstep(1.9, 3.7, y) - ${((): string => { const t = (2.4 - 1.9) / 1.8; return (t * t * (3 - 2 * t)).toFixed(6); })()}) - 0.2 * max(0.0, y - 3.0); }
float hullHalf(float x, float y) {
    float aft = hullAft(y), fore = 15.0 + 0.42 * y - (y > 0.0 ? 0.028 : 0.13) * y * y, u = clamp((x - aft) / (fore - aft), 0.0, 1.0), t = clamp(-y / 4.7, 0.0, 1.0);
    float full = y > 0.0 ? 2.5 + 1.5 * smoothstep(0.0, 6.0, y) : 2.5 - 0.95 * t, slim = y > 0.0 ? 2.3 : 2.3 - 0.9 * t, tuck = y > 0.0 ? 0.46 - 0.17 * smoothstep(0.0, 3.6, y) : 0.46 + 0.50 * pow(t, 0.8);
    float along = u > 0.52 ? 1.0 - pow((u - 0.52) / 0.48, full) : 1.0 - tuck * pow(max(0.0, 0.52 - u) / 0.52, slim);
    float up = y > 0.0 ? 1.0 + 0.045 * y - 0.016 * y * y + 0.0008 * y * y * y : pow(max(0.0, 1.0 - pow(t, 2.6)), 0.6);
    return max(0.0, ${HALF.toFixed(2)} * along * up);
}
`;
