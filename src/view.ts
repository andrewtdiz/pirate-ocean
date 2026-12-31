import { MathUtils, PerspectiveCamera, Vector3 } from "three";
import { input, renderer, scene } from "clay";
import { FAR, NEAR } from "./sea/water";
import { voyage, where } from "./sea/voyage";

/** The game's lens: behind and above her, looking a little past her so that her masts do not hide what she steers for. A drag swings it round her, the wheel brings it closer. */
const BEHIND = { far: 66, up: 23.2, aside: 11.5, fov: 54 };
/** It follows her turns late: it goes by where she headed on the average of the last so many seconds. */
const LATE = 2.4;
/** How far below the middle of the picture she is, in halves of its height. */
const LOW = 0.272;

export const camera = new PerspectiveCamera(BEHIND.fov, 16 / 9, NEAR, FAR);
scene.add(camera);
renderer.camera = camera;

/** What the player has turned: round her, up and down (degrees), and how far off (1 as it is). */
const own = { turn: 0, up: 0, far: 1 }, goal = { turn: 0, up: 0, far: 1 };
const DEG = Math.PI / 180, UP = new Vector3(0, 1, 0), at = new Vector3(0, 5, 0);
/** Looks at her from somewhere else at once. turn: degrees round her from behind; up: degrees over the water; far: metres. For the tests. */
export function lookFrom(turn: number, up: number, far: number): void { own.turn = goal.turn = turn - BEHIND.aside; own.up = goal.up = up - BEHIND.up; own.far = goal.far = far / BEHIND.far; }

export function updateView(dt: number): void {
    if (input.pointer.isDown(0) || input.pointer.isDown(2)) {
        const k = 130 / Math.max(300, window.innerHeight);
        goal.turn += input.pointer.movementX * k; goal.up += input.pointer.movementY * k;
    }
    goal.up = MathUtils.clamp(goal.up, 5 - BEHIND.up, 80 - BEHIND.up);
    goal.far = MathUtils.clamp(goal.far * Math.exp(input.pointer.wheelDeltaY * 0.001), 0.42, 2.4);
    own.turn = MathUtils.damp(own.turn, goal.turn, 9, dt); own.up = MathUtils.damp(own.up, goal.up, 9, dt); own.far = MathUtils.damp(own.far, goal.far, 7, dt);

    let a = 0; for (let i = 0; i < 12; i++) { a += where(voyage.time - LATE * (i + 0.5) / 12).a / 12; }
    const turn = a + (90 + BEHIND.aside + own.turn) * DEG, up = (BEHIND.up + own.up) * DEG, far = BEHIND.far * own.far, half = Math.tan(BEHIND.fov * DEG / 2);
    camera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
    camera.position.set(at.x - Math.sin(turn) * Math.cos(up) * far, at.y + Math.sin(up) * far, at.z + Math.cos(turn) * Math.cos(up) * far);
    camera.lookAt(at);
    camera.rotateOnWorldAxis(UP, Math.atan(0.04 * half * camera.aspect));
    camera.rotateX(Math.atan(LOW * half));
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
}
