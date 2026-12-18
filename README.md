# FengShui

An interactive 3D model of our home: a 2-bed apartment with an attached 2-car garage. You can view it as a dollhouse, a floor plan or a first-person walkthrough. You can drag furniture around, switch between feng shui layouts, show a bagua overlay and get a live feng shui score.

It's a static page with no build step: `index.html` plus ES modules in `src/`. Three.js r187, three-mesh-bvh 0.9.17 and three-gpu-pathtracer 0.0.28 are vendored in `vendor/` (MIT, see their LICENSE files), so nothing loads from a CDN except the font.

## Run it

Serve the folder (`python3 -m http.server`) and go to http://localhost:8000. Opening the file directly won't work, because ES modules need http.

## Controls

Press `?` in the app for the full list.

| Mode | Mouse / keyboard | Touch |
|---|---|---|
| 3D (dollhouse) | drag to orbit, right-drag to pan, scroll to zoom towards the cursor, WASD to pan, Q/E to spin, double-click to fly there | drag to orbit, two fingers to pan and pinch |
| Plan | drag to pan, scroll to zoom | drag to pan, pinch |
| Walk | WASD or arrows (Shift to run), Q/E to turn, drag to look, double-click the floor to walk there, **Tour** glides through every room | joystick, drag to look |

- **Rooms:** "Go to room" flies the camera (or walks you) to any room.
- **Editing:** furniture never moves on a stray drag. Click or tap it to select it first. Then you can:
  - drag it along the floor (it snaps to 3 in; hold Alt for no snapping)
  - use the gizmo arrows to move it along one axis, or switch to Rotate and use the ring
  - pick a finish colour, turn it 15° or 90°, copy, remove or focus it
- **Walk mode:** editing works the same way there.
- **Collisions:** the ring turns orange when the item overlaps a wall or other furniture.
- **Wall items:** the mirror, art and wall TV cling to the nearest wall.
- **Adding:** Add item opens a searchable catalog with thumbnails. Pick an item, then click the floor to place it (R turns it, Esc cancels). On touch it drops in front of you, selected.
- **History:** undo/redo (Ctrl+Z / Ctrl+Shift+Z) keeps the last 80 changes.

## How the code is organised

- `src/kit.js`: procedural textures (oak planks, carpet, tile, concrete, fabric, wood grain, grass, each with normal maps), PBR materials and geometry helpers (rounded boxes, lathe, tubes, cushions). Geometry and materials are cached.
- `src/house.js`: the fixed shell and fixtures.
  - **Units:** 1 unit = 1 foot. `x` runs across the home (0 is the left party wall, 25.5 the right wall); `z` runs from the patio wall (0) to the garage (42; the garage runs to 63.5).
  - **Walls:** `wall(x1,z1,x2,z2,thickness,openings,isExterior)` builds them. Opening kinds are `d` door (with a leaf; optional swing side and hinge end), `o` cased opening, `w` window, `s` slider and `g` garage door. It also adds baseboards and casings.
  - **Collision data:** solid spans feed `solids` (walk collision) and `segs` (feng shui wall distance and wall snapping).
  - **Fixed parts:** the kitchen, baths, laundry, closets, fans, yard and trees.
  - **Rooms:** `ROOMS` holds the labels, the camera focus and the walk/tour spots.
  - **Low walls:** `setCut(h)` trims walls and fixtures for the dollhouse view.
- `src/catalog.js`: `T` holds every furniture type. Each has a `w`/`d` footprint, `finishes` (colour options; the first is the default) and a builder `b(g, finishColour)`. Flags:
  - `surf`: top height other items can sit on
  - `stack`: sits on a surface
  - `light`: light height
  - `plant`, `flat` (rugs), `wall` (wall-mounted)
  - Local front is +z; `r` is degrees around Y (0 faces the garage, 180 faces the patio).
  - Lamp shades use `glowMat` + `glow()` so they light up at night.
- `src/layouts.js`: `LAYOUTS` holds `now`, `command`, `flow` and `elements`. Items are `{t,x,z,r,f?}`.
- `src/fengshui.js`: `checks(items, T, segs)` scores the bed command position, the desk facing the entry, a backed sofa, door clearance, bagua elements by zone, mirrors and clutter.
- `src/main.js`: the renderer (ACES tone mapping, room-environment reflections, soft sun shadows, GTAO ambient occlusion, night bloom), the cameras (OrbitControls, plan and walk), flights and the tour, picking, the TransformControls gizmo, the catalog, panels and persistence.
- **Quality:** the `?` panel cycles fast / high / ultra. Desktop defaults to ultra and phones to fast. The choice is saved, and texture and curve detail change on the next reload.
  - **Ultra:** double-resolution procedural textures, smoother curves, 8× MSAA, supersampling on 1× screens, stronger AO and lamp shadows at night.
  - **Fast:** no AO and lower shadow resolution.
- **Photo mode:** the Photo button path traces the current view progressively with three-gpu-pathtracer, sharpening while the camera is still. You get real bounce light, reflections, refraction through glass and soft lamp light at night. You can still orbit or walk to reframe, but editing is paused. Save image downloads a PNG.
  - **Lighting:** the equirectangular sky (`SKY` in `main.js`) plus the sun light it.
  - **Workarounds:** while it runs, shared geometries are cloned and multi-material walls use one material, because the tracer's material ids need that. Everything is restored on exit.
- **Persistence:** saves go to `localStorage` (`home3d.saves`). The layout code is JSON of `{t,x,z,r,f}` items.

The dimensions are approximate and come from the community floor plan image (`reference/floorplan.jpg`). Furniture positions come from the walkthrough video.

## Backlog for agents

1. **Measure and correct dimensions:** check room sizes against real measurements and fix door, window and closet positions (master entry, closet, mech room, bedroom 2 closet).
2. **Better models:** a wire playpen; real photo textures; curtains.
3. **More furniture:** a Bagua or Lo Pan compass and true-north setting (the compass-school bagua uses the facing direction), plus curtains, art and wall-mounted TVs.
4. **Smarter feng shui:**
   - flying stars or compass method as an option
   - more checks: beams over the bed, a desk in line with the door, the stove facing the sink, sharp corners ("poison arrows") pointing at seats
   - per-room tips
5. **Auto-arrange:** a "suggest best spot" button for the selected item that searches positions to maximise the score.
6. **Wall and floor paint:** pick wall colour per room to match the bagua element colours.
7. **Export:** a screenshot or PNG of the plan view (it needs a download capability where the page is hosted), and shareable layout links.
8. **Performance:** use instanced books and ornaments and lower shadow resolution on phones.
