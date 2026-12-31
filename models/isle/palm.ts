import { Vector3 } from "three";
import { Bin, curve, Dice, mix, net, tint, tube, v3 } from "../ship/kit";
import type { Corner } from "../ship/kit";

/**
 * A coconut palm for the far view: a bent trunk and a crown of folded fronds, about 300 triangles. x, y, z: its foot. high: how high its crown hangs. lean: how far the crown stands beside the foot (x, z).
 */
const BARK = tint(0x75634d), YOUNG = tint(0x5f7a33), OLD = tint(0x25431f);
export function palm(bin: Bin, x: number, y: number, z: number, high: number, lean: number[], d: Dice): void {
    const top = v3(x + lean[0], y + high, z + lean[1]);
    const trunk = curve([v3(x, y - 1.5, z), v3(x + lean[0] * 0.12, y + high * 0.32, z + lean[1] * 0.12), v3(x + lean[0] * 0.48, y + high * 0.70, z + lean[1] * 0.48), top], 6);
    tube(bin, trunk, (t: number): number => mix(0.62, 0.36, t), 5, BARK, 0, (c: Corner): void => { c.u = 1; c.v = 0; });
    const many = 11, first = d.of(0, 6);
    for (let i = 0; i < many; i++) {
        const a = first + i / many * Math.PI * 2 + d.of(-0.2, 0.2), long = high * d.of(0.36, 0.46), rise = d.of(0.15, 0.75), young = rise < 0.4 ? 0.3 : 0.9, ca = Math.cos(a), sa = Math.sin(a), wide = long * 0.17;
        bin.add(net((n: number, m: number, o: Vector3): void => {
            const u = n / 5, w = (m - 1) * wide * Math.sin(Math.PI * Math.min(1, u * 0.86 + 0.14)), out = long * (u - 0.22 * u * u * u), up = long * (rise * u - (0.62 + rise * 0.55) * u * u) - Math.abs(m - 1) * wide * 0.42;
            o.set(top.x + ca * out - sa * w, top.y + up, top.z + sa * out + ca * w);
        }, 5, 2), OLD, undefined, (c: Corner): void => {
            const k = young + d.of(-0.12, 0.10); c.r = mix(OLD[0], YOUNG[0], k); c.g = mix(OLD[1], YOUNG[1], k); c.b = mix(OLD[2], YOUNG[2], k); c.u = 1; c.v = 1;
            if (c.ny < 0) { c.nx = -c.nx; c.ny = -c.ny; c.nz = -c.nz; }
        });
    }
}
