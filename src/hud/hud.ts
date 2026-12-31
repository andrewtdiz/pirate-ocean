import { task } from "clay";
import { voyage, where } from "../sea/voyage";
import { ISLES, onCompass, toMap } from "../world";
import { Chart, WIDE } from "./chart";
import "./hud.css";

/** The display, in HTML, CSS and SVG over the picture: a compass along the top, a chart of the sea at the lower right, her speed and the two keys she is steered with at the lower left. Pixels in here are those of a picture 1080 high. */
const IVORY = "#f6efdd", BRASS = "#ffbf6b", INK = "#06222b";

/** Units of the chart to a metre, and where on it she sets out. It shows 970 m of the sea; `CHART`: pixels to a unit (300 across, see hud.css). */
const SCALE = 0.31, START = [97.7, 195.2], CHART = 1.1;
const isleAt = ISLES.map((one): number[] => [START[0] + one.east * SCALE, START[1] + one.south * SCALE]), goal = isleAt[0];

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const soft = (a: number, b: number, v: number): number => { const k = clamp01((v - a) / (b - a)); return k * k * (3 - 2 * k); };
function make(parent: HTMLElement, name: string, html = ""): HTMLElement { const e = document.createElement("div"); e.className = name; if (html !== "") { e.innerHTML = html; } parent.appendChild(e); return e; }
function see(e: HTMLElement, k: number): void { e.style.visibility = k > 0.004 ? "inherit" : "hidden"; if (k > 0.004) { e.style.opacity = k.toFixed(3); } }
function put(e: HTMLElement, x: number, y: number, more = ""): void { e.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)${more}`; }
/** Degrees from `a` to `b` the short way round, -180 to 180. */
function turnTo(a: number, b: number): number { return ((b - a + 540) % 360 + 360) % 360 - 180; }
/** A cross, as on an old chart: where she is bound for. The same sign on the compass. */
const CROSS = `<svg class="goal" viewBox="-11 -11 22 22"><path d="M-6 -6L6 6M6 -6L-6 6" stroke="${INK}" stroke-opacity="0.8" stroke-width="7" stroke-linecap="round" fill="none"/><path d="M-6 -6L6 6M6 -6L-6 6" stroke="${BRASS}" stroke-width="3.8" stroke-linecap="round" fill="none"/></svg>`;


const root = document.createElement("div"); root.className = "hud"; document.body.appendChild(root);

/** The compass: `WIDTH` pixels to a degree, seen to `HALF` pixels on both sides. The degrees stand in the row of the points, which step back where they would run into them. */
const WIDTH = 5.6, HALF = 380, NAMES = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
const compass = make(root, "compass"); make(compass, "dusk"); make(compass, "line");
type Tick = { deg: number; e: HTMLElement };
const ticks: Tick[] = [], names: Tick[] = [];
for (let deg = 0; deg < 360; deg += 5) { ticks.push({ deg, e: make(compass, deg % 15 === 0 ? "tick long" : "tick") }); }
for (let i = 0; i < 8; i++) { const e = make(compass, i % 2 === 0 ? "name main ink" : "name ink"); e.textContent = NAMES[i]; names.push({ deg: i * 45, e }); }
const target = make(compass, "", CROSS);
make(compass, "", `<svg class="mark" viewBox="-9 -7 18 13"><path d="M-6.5 -5L6.5 -5L0 5Z" fill="${BRASS}" stroke="${INK}" stroke-opacity="0.5" stroke-width="1.6" stroke-linejoin="round"/></svg>`);
const heading = make(compass, "heading ink"), digits: HTMLElement[] = [];
for (let i = 0; i < 4; i++) { const e = make(heading, ""); e.style.left = `${(5.4 + i * 2.4 - (i === 3 ? 0.45 : 0)).toFixed(2)}rem`; digits.push(e); }
digits[3].textContent = "°";

const map = make(root, "map"); make(map, "glass");
const sea = make(map, ""), coast = make(map, ""), trail = make(map, ""), rim = make(map, "");
const north = make(map, "north ink"), cross = make(map, "", CROSS); north.textContent = "N";
const ship = make(map, "", `<svg class="ship" viewBox="-14 -14 28 28"><path d="M0 -11C5 -4 5.4 3 3.6 9L0 7.2L-3.6 9C-5.4 3 -5 -4 0 -11Z" fill="${INK}" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/><path d="M0 -11C5 -4 5.4 3 3.6 9L0 7.2L-3.6 9C-5.4 3 -5 -4 0 -11Z" fill="${BRASS}"/></svg>`);

const speed = make(root, "speed"); make(speed, "dusk");
const SAIL = `<path d="M24 3C36 12 41 26 39 38L24 38Z"/><path d="M20 10C19 22 15 31 7 38L20 38Z"/><path d="M5 43L43 43C40 49 35 52 29 52L18 52C11 52 7 49 5 43Z"/>`;
make(speed, "", `<svg viewBox="0 0 50 54"><g fill="${INK}" stroke="${INK}" stroke-opacity="0.45" fill-opacity="0.45" stroke-width="3.6" stroke-linejoin="round">${SAIL}</g><g fill="${IVORY}">${SAIL}</g></svg>`);
make(speed, "says ink", `<span class="knots">0</span><span class="unit">kn</span>`);
const knots = speed.querySelector(".knots")!;
const keys = make(root, "keys"); make(keys, "rail"); make(keys, "middle");
const knob = make(keys, "knob");
type Cap = { e: HTMLElement; down: HTMLElement };
function cap(letter: string, left: number): Cap { const e = make(keys, "key"); e.style.left = `${left}rem`; const up = make(e, "up ink"), down = make(e, "down"); up.textContent = letter; down.textContent = letter; return { e, down }; }
const port = cap("A", 0), starboard = cap("D", 19.6);


/** Where she has been: a dot every GAP units of the chart. The oldest one moves to the front. */
type Dot = { e: HTMLElement; x: number; y: number; gone: number };
const GAP = 7.4, dots: Dot[] = [], dashes: HTMLElement[] = [];
let sailed = 0, lastX = 0, lastY = 0, since = 0, oldest = 0;
for (let i = 0; i < 28; i++) { dots.push({ e: make(trail, "dot"), x: 0, y: 0, gone: -999 }); }
for (let i = 0; i < 30; i++) { dashes.push(make(trail, "dash")); }
/** Her place on the chart at second `t`. */
function onChart(t: number): number[] { const s = where(t), [east, south] = toMap(s.x, s.z); return [START[0] + east * SCALE, START[1] + south * SCALE]; }
function goOn(x: number, y: number): void {
    const step = Math.hypot(x - lastX, y - lastY); sailed += step; since += step; lastX = x; lastY = y;
    if (since >= GAP) { since -= GAP; const d = dots[oldest]; d.x = x; d.y = y; d.gone = sailed; oldest = (oldest + 1) % dots.length; }
}
const from = onChart(voyage.time - 40); lastX = from[0]; lastY = from[1];
for (let back = 40; back >= 0; back -= 0.25) { const [x, y] = onChart(voyage.time - back); goOn(x, y); }

async function drawChart(): Promise<void> {
    // The long side of an island lies across the way that she comes from, turned as it stands in the sea.
    const chart = new Chart(ISLES.map((one, i) => ({ x: isleAt[i][0], y: isleAt[i][1], long: 21 * one.size, wide: 12 * one.size, turn: 55 - one.turn })));
    await chart.survey();
    // One drawing may hold 64 KB, so the chart lies in four sheets, one over the other: the shallows, the net with the depth lines, the land, the coasts.
    const sheet = (id: string, inside: string): string => `<svg viewBox="0 0 300 300"><defs><clipPath id="${id}"><circle cx="150" cy="150" r="148"/></clipPath></defs><g clip-path="url(#${id})">${inside}</g></svg>`;
    const area = (level: number, fill: string, k: number, each = 1): string => `<path d="${chart.lines(level, 14, each).map((l): string => l.path).join("")}" fill="${fill}" fill-opacity="${k}" fill-rule="evenodd"/>`;
    const depth = (level: number, k: number): string => `<path d="${chart.lines(level, 40, 2).map((l): string => l.path).join("")}" fill="none" stroke="${IVORY}" stroke-opacity="${k}" stroke-width="1.2"/>`;
    let net = ""; for (let i = 1; i < 5; i++) { net += `M${i * 60} 0V${WIDE}M0 ${i * 60}H${WIDE}`; }
    make(sea, "", sheet("hud-shallow", area(-19, "#168c95", 0.40, 2) + area(-8, "#3cc4bf", 0.52, 2))); await task.wait();
    make(sea, "", sheet("hud-depth", `<path d="${net}" stroke="${IVORY}" stroke-opacity="0.12" stroke-width="1" fill="none"/>` + depth(-30, 0.14) + depth(-19, 0.26) + depth(-8, 0.38))); await task.wait();
    make(sea, "", sheet("hud-land", area(0, "#f5ebd0", 1) + area(8, "#e3cf9f", 0.8) + area(15, "#cfb47d", 0.75))); await task.wait();
    coast.innerHTML = sheet("hud-shore", `<path fill="none" stroke="#fffaf0" stroke-width="2.1" stroke-linejoin="round" d="${chart.lines(0).map((l): string => l.path).join("")}"/>`);
    let marks = ""; for (let i = 0; i < 72; i++) { const a = i * 5 * Math.PI / 180, r = i === 0 ? 144 : i % 18 === 0 ? 138 : i % 6 === 0 ? 141 : 144; marks += `M${(150 + 147 * Math.sin(a)).toFixed(2)} ${(150 - 147 * Math.cos(a)).toFixed(2)}L${(150 + r * Math.sin(a)).toFixed(2)} ${(150 - r * Math.cos(a)).toFixed(2)}`; }
    rim.innerHTML = `<svg viewBox="0 0 300 300"><path d="${marks}" stroke="${IVORY}" stroke-opacity="0.75" stroke-width="1.4" fill="none"/><circle cx="150" cy="150" r="148.6" stroke="${IVORY}" stroke-width="2.1" fill="none"/></svg>`;
}
void drawChart();

let shownHeading = 999, shownHigh = 0;
function drawCompass(deg: number, u: number): void {
    if (Math.abs(deg - shownHeading) < 0.01 && shownHigh === window.innerHeight) { return; }
    shownHeading = deg; shownHigh = window.innerHeight;
    const place = (one: Tick, k: number): void => { const x = turnTo(deg, one.deg) * WIDTH, edge = 1 - soft(0.6, 1, Math.abs(x) / HALF); see(one.e, edge * k); if (edge * k > 0.004) { put(one.e, x * u, 0); } };
    for (const one of ticks) { place(one, one.deg % 15 === 0 ? 1 : 0.9); }
    for (const one of names) { place(one, soft(58, 92, Math.abs(turnTo(deg, one.deg) * WIDTH))); }
    const said = String(Math.round(deg) % 360).padStart(3, "0");
    for (let i = 0; i < 3; i++) { const d = said.charAt(i); if (digits[i].textContent !== d) { digits[i].textContent = d; } }
}
export function updateHud(): void {
    const u = window.innerHeight / 1080, m = u * CHART, deg = onCompass(where(voyage.time).a), [x, y] = onChart(voyage.time);
    drawCompass(deg, u); goOn(x, y);
    // Off the chart she stays at its rim.
    const out = Math.max(1, Math.hypot(x - 150, y - 150) / 139), px = 150 + (x - 150) / out, py = 150 + (y - 150) / out;
    const bound = Math.atan2(goal[0] - x, y - goal[1]) * 180 / Math.PI;
    put(target, Math.max(-HALF * 0.86, Math.min(HALF * 0.86, turnTo(deg, bound) * WIDTH)) * u, 0);
    for (const d of dots) { const old = sailed - d.gone; see(d.e, soft(12, 16, old) * (1 - 0.55 * clamp01(old / 150)) * (1 - soft(170, 200, old)) * (Math.hypot(d.x - 150, d.y - 150) < 144 ? 1 : 0)); put(d.e, d.x * m, d.y * m); }
    put(ship, px * m, py * m, ` rotate(${deg.toFixed(2)}deg)`);
    const dx = px - goal[0], dy = py - goal[1], far = Math.max(0.001, Math.hypot(dx, dy)), lean = Math.atan2(dy, dx) * 180 / Math.PI;
    for (let i = 0; i < dashes.length; i++) { const d = 20 + i * 9.6, k = soft(0, 5, far - 21 - d) * 0.9; see(dashes[i], k); if (k > 0.004) { put(dashes[i], (goal[0] + dx / far * d) * m, (goal[1] + dy / far * d) * m, ` rotate(${lean.toFixed(2)}deg)`); } }
    put(cross, goal[0] * m, goal[1] * m);

    const fast = String(Math.round(voyage.speed * 1.944)); if (knots.textContent !== fast) { knots.textContent = fast; }
    put(knob, voyage.rudder * 48 * u, 0);
    const press = (one: Cap, k: number): void => { see(one.down, k); put(one.e, 0, k * 2 * u); };
    press(port, soft(0.18, 0.30, -voyage.rudder)); press(starboard, soft(0.18, 0.30, voyage.rudder));
}
