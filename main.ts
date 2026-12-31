import { KeyboardCode, input } from "clay";
import { updateHud } from "./src/hud/hud";
import { updateIsles } from "./src/isle";
import { drawScreen, pixels } from "./src/screen";
import { drawSea } from "./src/sea/sea";
import { sail } from "./src/sea/voyage";
import { updateShip } from "./src/ship/ship";
import { updateSpray } from "./src/spray/spray";
import { camera, updateView } from "./src/view";

function held(a: KeyboardCode, b: KeyboardCode): number { return input.keyboard.isDown(a) || input.keyboard.isDown(b) ? 1 : 0; }

export function update(dt: number): void { sail(dt, held("KeyD", "ArrowRight") - held("KeyA", "ArrowLeft")); }

export function lateUpdate(dt: number): void {
    const [wide, high] = pixels();
    updateView(dt);
    updateShip(high);         // she takes her place on the waves
    updateIsles();
    updateSpray(camera, high); // where a crest hits her, the water bursts
    drawSea(camera, wide, high); // her wake, what stands in the water, what it mirrors
    updateHud();
    drawScreen(camera, dt);
}
