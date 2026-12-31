# Pirate Ocean

Steer a galleon over an open sea, built entirely from code in [Clay Engine](https://clayengine.com). No Blender, no downloaded models, no hand-painted textures: water, ship, islands, sky and map all come from the scripts in this repo.

![The galleon under full sail, seen from behind, with compass and map](docs/sail.jpg)

- **Water** made of 48 waves, with foam that breaks on the crests, the sun in the ripples, and the ship mirrored in it
- **A ship that rides it**: the same waves that lift the water tilt and roll her, and she is heavy enough to crash into the next crest
- **Wake and spray** that follow from her course and from where the waves hit her hull
- **Compass and map** in HTML, CSS and SVG. The islands on the map are the islands in the sea

| | |
|---|---|
| ![The ship from the front, sails full](docs/bow.jpg) | ![The ship from the side, mirrored in the water](docs/side.jpg) |
| ![The ship leans out of a hard turn](docs/turn.jpg) | ![The ship reaches the first island](docs/island.jpg) |

## Run it

Made with Clay 0.5.11. From this folder:

```sh
clay run
```

The first start builds the ship and the islands, which takes about a minute and a half.

| Key | |
|---|---|
| A D or left and right | Steer |
| Drag | Look around |
| Wheel | Closer and farther |

It takes about 12 ms a frame at 1920 × 1080 on a Radeon RX 9060 XT. On a slower computer, set `fine` to `0.75` or `0.5` in `src/settings.ts`.

## Change a number

The project reloads when you save.

- `waterU` in `src/sea/water.ts`: how easily waves break into foam (`uFoam`), how steep the small ripples are (`uSteep`), how far you see into the water (`uClear`)
- `SWELL` in `src/sea/waves.ts`: length, height and direction of the big waves. The ship rides whatever you put there
- `LATE` in `src/sea/voyage.ts`: how heavy the ship is. At 0 she bobs like a cork
- `FAST` and `HARD` in the same file: how fast she sails and turns
- `ISLES` in `src/world.ts`: where the islands lie. Sea and map both follow

## How the water works

1. **Waves.** Each one moves every point of a flat mesh round a circle. Long waves run faster than short ones, as in deep water.
2. **Color.** Light that went down and came up again: dark in the troughs, green where the sun shines through a crest.
3. **Mirror.** Looking straight down, 2% of the light is reflected. Looking along the water, all of it is.
4. **Ripples.** Two sliding pictures of small slopes break up the reflection and scatter the sun.
5. **Foam.** Where the waves squeeze the mesh together, it turns white and fades slowly.
6. **Wake.** The ship drops a ring behind her every 0.065 seconds. Each ring grows, and together they form the V.
7. **Spray.** 80 places along the hull ask how fast water and planks are closing. Where a crest hits fast enough, drops fly and fall under gravity.

## Where things are

| | |
|---|---|
| `main.ts` | What happens in a frame, in order |
| `src/sea/` | Waves, water, wake, and the ship's course |
| `src/ship/` | How the ship is painted, shaded and put on the waves |
| `src/spray/` | The splashes |
| `src/sky/` | Sky and sunlight |
| `src/hud/` | Compass, map, speed and keys |
| `models/` | The galleon and the islands |
| `tools/` | Go programs that paint the textures |

You only need Go to change a texture. For the sky, run `go run . bake -w 4096 -s 8 -detail 0.9` in `tools/sky`, which takes about five minutes.

## License

[MIT](LICENSE)
