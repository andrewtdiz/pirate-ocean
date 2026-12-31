import type { Page } from "clay/test";
import "../main";
import { begin } from "../src/sea/voyage";
import { lookFrom } from "../src/view";
import { ISLES, toWorld } from "../src/world";

/** Pictures: how it starts, a hard turn, her side, and every island as she sails toward it. */
export default async function run(page: Page): Promise<void> {
    await page.step(20); await page.screenshot({ path: "start.png" });
    await page.keyboard.down("KeyA");
    for (let i = 1; i <= 3; i++) { await page.step(200); await page.screenshot({ path: `turn-${i}.png` }); }
    await page.keyboard.up("KeyA");
    begin(0, 0, -29); lookFrom(-62, 9, 46); await page.step(20); await page.screenshot({ path: "side.png" });
    begin(0, 0, -29); lookFrom(140, 7, 34); await page.step(20); await page.screenshot({ path: "bow.png" });
    for (let i = 0; i < ISLES.length; i++) {
        const [x, z] = toWorld(ISLES[i].east, ISLES[i].south), a = (i * 100 + 40) * Math.PI / 180;
        begin(x - 210 * Math.cos(a), z - 210 * Math.sin(a), i * 100 + 40 + 6); lookFrom(11.5, 14, 60); await page.step(20); await page.screenshot({ path: `isle-${i}.png` });
    }
}
