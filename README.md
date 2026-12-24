# tinycraft

**Thimblekeep** is a small voxel world you look down on, like a model on a desk, that turns out to be very large. Start on a castle rock with a thimble that remembers how to weave. Nan Bodkin will show you how it works before letting you out of sight. Then dig, craft and build, cross the viaduct, borrow a horse, befriend a dragon, and learn the five threads of an old magic that is stitched through the whole realm.

It is an original game in the dig, craft and build genre. The name, characters, blocks, creatures, sounds and music are its own.

## Run it

```sh
npm install
npm run dev      # development server
npm run build    # writes one self-contained dist/index.html
```

`dist/index.html` has everything inside it, including fonts, so it can be hosted anywhere as a single file.

## The realm

About 1,650 by 1,900 blocks of land and mist, built around you as you go. Everything can be dug and built on, and your changes are kept.

- **Six lands**: Middlemark's meadows, the Hushwood, the snowy Hoarfells, the Saffron Reach, glowing Moonfen, and Tarnwater, where it is always spring. Small islands lie in the mist between them.
- **Eleven towns and cities** besides home, each with its own houses, people, shop and sayings. Roads and rivers join them.
- **Wild places**: the Hollow Elder, Lantern Rock, Dragon's Cradle and others.
- **Ways to travel**: horses from any stable, a dragon who likes emberstone, skiffs that sail the mist, balloons, slow mossbacks, and needle's eyes, which join every town you have visited.
- **A map** that fills in as you explore. Click it to pin a place and the compass follows.

## The story

Everybody in the realm knows that Marin Selvedge sewed it together. Nobody has ever mentioned anyone else.

- **The first day** teaches one thing at a time, each of them something you will need: walking, wood, making, building, pulling a thread, weaving, and light. At the end of it the curtain comes down off the road and the whole realm is open. Tell Nan you know your way about, and it opens at once.
- **Twelve loose threads** lie about in places that remember something. Pull one and it shows what it saw, then hangs in the tapestry in your journal. They can be found in any order, or not at all, and each makes sense by itself. Someone in Candlemarch can help make sense of them together.
- **Twelve small stories** belong to the people you meet: a hive that has to be told the news, a letter ninety years late, a lighthouse nobody lit, a sheep who is an admiral. Some have more than one ending, and people remember what you did.
- **Twenty-four lost pages** turn up in old boxes, in six very short tales.
- **The journal** keeps all of it, and the needle on screen points at whichever one you choose to follow.

## The magic

Seams of light run across the land. Spools in the great places teach five threads: Ember, Dew, Gale, Root and Moon. Lay any two on the needle and weave. That makes fifteen stitches, from a bolt of fire to a bridge of vines, and each does something useful to the world: Spring ripens barley, Kiln turns sand to glass, Frostwalk lets you walk on open air. Threads grow stronger as you find more shrines, and standing on a seam refills the needle quickly.

Every stitch has its own shape, its own light and its own three beats: a gathering, a hit, and a settling.

## Controls

| Keyboard and mouse | Touch | Does |
| --- | --- | --- |
| WASD or arrows, Shift to run | Round stick | Walk, ride, fly |
| Space | Hop, or Rise on a dragon | Jump, swim up, fly up |
| Shift, on a dragon | Sink | Fly down |
| Hold left mouse | Press and hold | Dig. Click people and animals |
| Right mouse or F | Switch Dig to Build, then tap | Place what you hold, or eat it |
| 1 to 9, Shift + wheel | Tap the belt | Choose an item |
| T | Ride, Off | Get on, get off, or whistle for your mount |
| Y | Whistle | Whistle for your dragon |
| Z X C V B, then G | Tap two spools, then Weave | Cast a stitch |
| E | Tap the label | Talk to, open, pull or use whatever is in front of you |
| Tab | Pack | Pack and crafting |
| M | Map | Open the map |
| K | Stitches | See every stitch you know |
| J | Journal | What there is to do, the tapestry, and found pages |
| Q, R, or middle drag | Turn, or drag two fingers | Turn the view |
| Wheel | Pinch | Lean in or out |
| P | Photo | Photo mode |
| N, H, Esc | Settings | Sound on or off, controls, settings |

Inside the book of pages, Q and R turn to the next page, WASD moves about it, and Space chooses. Settings has larger text, slower reading, calmer motion, no camera shake and fewer sparks.

The world saves itself in the browser. Settings > This game > Start over clears it.

## How it is made

TypeScript, three.js and Vite. There are no image, model or sound files: everything is generated when the game starts, or by background workers as you travel.

| Folder | What is in it |
| --- | --- |
| `src/world` | The atlas of lands and places, terrain, town and castle builders, light volumes, and streaming |
| `src/mesh` | Turns blocks into detailed geometry: single bricks, roof tiles, leaves, grass. Also the far view |
| `src/render` | Materials, sky, and the image pipeline: ambient occlusion, tilt-shift blur, bloom, film grade |
| `src/entities` | The figures, animals, dragon and boats, and their physics |
| `src/game` | The game itself: digging, building, crafting, travel, magic, towns, errands, saving |
| `src/story` | The first day, the loose threads, the small stories, everybody in them, and how scenes are staged |
| `src/fx` | Threads, sigils, light and graphics-card particles for the magic |
| `src/audio` | Every sound effect and the music box, synthesised with Web Audio |
| `src/ui` | The heads-up display, conversation, the book of pages, map, shop, photo mode, touch controls |

On the Auto setting, detail drops by itself if frames take too long.

`docs/review.md` has the critique the interface and effects were rebuilt from, and the rules they are held to.

## Tests

These play the real game in headless Chromium and need Playwright installed globally. Start `npx vite --port 5199` first.

```sh
export NODE_PATH=$(npm root -g)
node tools/play.cjs tests/day.cjs out             # the first day from start to finish; PART=skip for the short way
node tools/play.cjs tests/story.cjs out           # loose threads, lost pages, the ending; PART=east,west,pages,end
node tools/play.cjs tests/tales.cjs out           # the twelve small stories; TALES=bees,candle picks some
node tools/play.cjs tests/play-a.cjs out          # walking, crafting, building, saving
node tools/play.cjs tests/play-b.cjs out          # caves, night, water, the ending
node tools/play.cjs tests/play-c.cjs out          # riding, gates, shops, old and new saves, all fifteen stitches
PART=horse,gate node tools/play.cjs tests/play-c.cjs out  # or only some parts of it
node tools/play.cjs tests/audio.cjs out           # every sound plays, none clip
TOUCH=1 node tools/play.cjs tests/play-touch.cjs out 390 844
npm run build && node tests/hosted.cjs out        # the built file, in a sandboxed frame
```
