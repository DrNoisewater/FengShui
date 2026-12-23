# FengShui

Try a new furniture layout without lifting anything. The app is a 3D model of our home (a 2-bed apartment with a 2-car garage), seen from above, as a floor plan or by walking through it. Drag furniture around, see the gaps, get a live feng shui score, then get a list of what to move. You can also load a house from a listing and see your own furniture in it before you pack.

It's a static page with no build step: `index.html` plus ES modules in `src/`. Three.js r187, three-mesh-bvh 0.9.17 and three-gpu-pathtracer 0.0.28 are vendored in `vendor/` (MIT, see their LICENSE files), so nothing loads from a CDN except the font.

## Run it

Serve the folder (`python3 -m http.server`) and go to http://localhost:8000. Opening the file directly won't work, because ES modules need http.

## Controls

Press `?` in the app for the full list.

| View | Mouse / keyboard | Touch |
|---|---|---|
| 3D | drag to orbit, right-drag to pan, scroll to zoom, WASD, Q/E to spin, double-click to fly there | drag to orbit, two fingers to pan and pinch |
| Plan | drag to pan, scroll to zoom | drag to pan, pinch |
| Walk | WASD or arrows (Shift to run), Q/E to turn, drag to look, double-click the floor to walk there, **Tour** | joystick, drag to look |

- **Moving:** click or tap a piece to select it, then drag it. It lines up with walls and neighbours. Shift keeps a straight line, Alt turns snapping off. The round button turns it. Gaps to the nearest things show in feet and inches.
- **Selected piece:** Best spot, turn, finish colour, real size, copy, remove. Lamps and TVs travel with the table they stand on.
- **Layouts:** ready-made ones, your saved ones, "Arrange it for me", and the list of what to move compared with how the home really is.
- **Homes:** load a listing, trace a floor plan, switch between homes. Pieces that don't fit wait "on the truck".
- **History:** undo/redo (Ctrl+Z / Ctrl+Shift+Z). Work saves itself, per home.

## Loading a house

Listing sites block other pages from reading them, so a link alone gives only the address. The rest comes from one of these:

1. The listing's text, pasted in (room names and sizes).
2. A floor plan picture or screenshot, traced in the plan editor.
3. The bookmarklet offered in the dialog, which reads the listing page you have open.
4. On Android, once the app is on the home screen: Share, then this app.

Room positions worked out from text are a guess, because listings give sizes and not a plan. "Fix the plan" lets you correct them. "Find rooms for me" works on flat line drawings, not on 3D-rendered plans like `reference/floorplan.jpg`; draw rooms over those by hand.

## How the code is organised

Units: 1 unit = 1 foot. In our home `x` runs from the left party wall (0) to the right wall (25.5) and `z` from the patio wall (0) to the garage (42 to 63.5).

- `src/home.js`: what a home is. Plain data (`rooms` as rectangles, `openings`), from which `geometry(home)` works out walls, solids, doors and floors. No DOM, no three.js.
- `src/ourhome.js`: our apartment, with hand-placed walls and doors.
- `src/house.js`: `buildHouse(scene, home)` builds any home and returns its handle (`setCut`, `night`, `solids`, `segs`, `dispose`). Our own kitchen and baths are in `ourFixtures`.
- `src/fixtures.js`: `autoFixtures(home)` puts kitchens, baths and laundry into other homes (items marked `fix`).
- `src/bake.js`: merges meshes that share a material.
- `src/view.js`: renderer, light, quality, drawing on demand.
- `src/photo.js`: path-traced photo mode.
- `src/listing.js`: reads links and text, lays out rooms, encodes share links. `src/import.js` is its dialog.
- `src/planedit.js`, `src/planscan.js`: the floor plan editor and room finder.
- `src/movein.js`: finds spots: `suggest` (Best spot), `moveIn` (all your furniture into a home), `widthCheck`.
- `src/moves.js`: the "What to move" list.
- `src/kit.js`: procedural textures (oak planks, carpet, tile, concrete, fabric, wood grain, grass, each with normal maps), PBR materials and geometry helpers (rounded boxes, lathe, tubes, cushions). Geometry and materials are cached.
- `src/catalog.js`: `T` holds every furniture type. Each has a `w`/`d` footprint, `finishes` (colour options; the first is the default) and a builder `b(g, finishColour)`. Flags:
  - `surf`: top height other items can sit on
  - `stack`: sits on a surface
  - `light`: light height
  - `plant`, `flat` (rugs), `wall` (wall-mounted)
  - Local front is +z; `r` is degrees around Y (0 faces the garage, 180 faces the patio).
  - Lamp shades use `glowMat` + `glow()` so they light up at night.
- `src/layouts.js`: `LAYOUTS` holds `now`, `command`, `flow` and `elements`. Items are `{t,x,z,r,f?}`.
- `src/fengshui.js`: `checks(items, T, home)` returns `{p,t,s,w,ids}` per check; `score` turns them into 0 to 100.
- `src/main.js`: cameras, picking, dragging, panels, homes, history and saving. `window.__home` is a handle for testing.

### Keeping it smooth

- Nothing is drawn unless something changed (`invalidate()`; pass `true` when shadows must be redrawn too).
- If a device can't keep up, the picture eases down while things move and sharpens when they stop. Don't add per-frame work outside the loop in `main.js`.
- New house parts go through `bake()`. New furniture is baked when it is made.
- Quality (fast / high / ultra) is picked in Help. Phones start on fast, computers on ultra.

### Saved in the browser (`localStorage`)

`home3d.work` (furniture per home), `home3d.homes` (loaded homes), `home3d.real` (how the home really is), `home3d.saves` (named layouts), `home3d.active`, `home3d.quality`. Saves from the first version still open: an entry without `home` belongs to our apartment.

The dimensions are approximate and come from the community floor plan image (`reference/floorplan.jpg`). Furniture positions come from the walkthrough video.

## Backlog for agents

1. **Measure and correct dimensions** of our home (master entry, closet, mech room, bedroom 2 closet).
2. **Not tried on real devices or pages yet:** the bookmarklet on live listing sites, Android share, pinch in the plan editor.
3. **Room finder** for 3D-rendered floor plans.
4. **Two-storey homes:** floors are laid side by side for now.
5. **Better models:** a wire playpen, curtains.
6. **Smarter feng shui:** true-north setting, beams over the bed, stove facing the sink, per-room tips.
7. **Wall and floor paint** per room.
