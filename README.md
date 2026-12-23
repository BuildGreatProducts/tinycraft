# tinycraft

**Thimblekeep** is a small voxel world you look down on, like a model on a desk. Walk a tiny figure around a castle on a cliff, dig, craft, build, keep the night creatures away with lanterns, and relight the beacon on the tall tower.

It is an original game in the dig, craft and build genre. The name, characters, blocks, creatures, sounds and music are its own.

## Run it

```sh
npm install
npm run dev      # development server
npm run build    # writes one self-contained dist/index.html
```

`dist/index.html` has everything inside it, including fonts, so it can be hosted anywhere as a single file.

## Controls

| Keyboard and mouse | Touch | Does |
| --- | --- | --- |
| WASD or arrows, Shift to run | Round stick | Walk |
| Space | Hop | Jump, or swim up |
| Hold left mouse | Press and hold | Dig. Click people to talk |
| Right mouse or F | Switch Dig to Build, then tap | Place what you hold, or eat it |
| 1 to 9, Shift + wheel | Tap the belt | Choose an item |
| E or Tab | Pack | Pack and crafting |
| Q, R, or middle drag | Turn, or drag two fingers | Turn the view |
| Wheel | Pinch | Lean in or out |
| P | Photo | Photo mode |
| M, H, Esc | Menu | Mute, controls, menu |

The world saves itself in the browser. Menu > Start over clears it.

## How it is made

TypeScript, three.js and Vite. There are no image, model or sound files: everything is generated when the game starts.

| Folder | What is in it |
| --- | --- |
| `src/world` | Block types, the island and castle generator, light volumes |
| `src/mesh` | Turns blocks into detailed geometry: single bricks, roof tiles, leaves, grass |
| `src/render` | Materials, sky, and the image pipeline: ambient occlusion, tilt-shift blur, bloom, film grade |
| `src/entities` | The figures, animals and gloams, and their physics |
| `src/game` | The game itself: digging, building, crafting, water, errands, saving |
| `src/audio` | Every sound effect and the music box, synthesised with Web Audio |
| `src/ui` | Belt, pack, menu, photo mode, touch controls |

On the Auto setting, detail drops by itself if frames take too long.

## Tests

These play the real game in headless Chromium and need Playwright installed globally. Start `npx vite --port 5199` first.

```sh
export NODE_PATH=$(npm root -g)
node tools/play.cjs tests/play-a.cjs out          # first steps, crafting, building, saving
node tools/play.cjs tests/play-b.cjs out          # caves, night, water, the ending
node tools/play.cjs tests/audio.cjs out           # every sound plays, none clip
TOUCH=1 node tools/play.cjs tests/play-touch.cjs out 390 844
npm run build && node tests/hosted.cjs out        # the built file, in a sandboxed frame
```
