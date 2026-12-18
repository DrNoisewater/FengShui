# FengShui

An interactive 3D model of our home: a 2-bed apartment with an attached 2-car garage. You can view it as a dollhouse, a floor plan or a first-person walkthrough. You can drag furniture around, switch between feng shui layouts, show a bagua overlay and get a live feng shui score.

It's one self-contained page (`index.html`) with no build step. Three.js r128 loads from cdnjs.

## Run it

Open `index.html` in a browser, or serve the folder (`python3 -m http.server`) and go to http://localhost:8000.

## Controls

| Mode | Mouse / keyboard | Touch |
|---|---|---|
| 3D (dollhouse) | drag to orbit, right-drag or shift-drag to pan, scroll to zoom | drag to orbit, two fingers to pan and pinch |
| Plan | drag to pan, scroll to zoom | drag to pan, pinch |
| Walk | drag to look, WASD or arrow keys | joystick bottom-left, drag to look |

Tap or click a piece of furniture to select it, then drag it. The selection bar can rotate (15° or 90°), copy or remove it, and turn lamps on and off. `R` / `Shift+R` rotates and `Delete` removes. Undo keeps the last 60 changes.

## How the code is organised (index.html)

- **Units:** 1 unit = 1 foot. `x` runs across the home (0 is the left party wall, 25.5 is the right wall). `z` runs from the patio wall (0) to the garage (42 is the garage wall, and the garage runs to 63.5).
- **Shell:** `wall(x1,z1,x2,z2,thickness,openings,isExterior)` builds axis-aligned walls. Opening kinds are `d` door, `o` cased opening, `w` window, `s` slider and `g` garage door. Solid spans feed `solids` (walk collision) and `segs` (feng shui wall distance).
- **Fixtures:** the kitchen, baths, laundry, pantry shelves and ceiling fans are fixed and can't be selected.
- **Catalog:** `T` holds every furniture type. Each has `w`/`d` footprint, a builder `b(g)` and flags:
  - `surf`: top height that other items can sit on
  - `stack`: sits on a surface automatically
  - `light`: light height (emits light at night)
  - `plant`: counts as wood in the checks
  - `flat`: rugs
  - Local front is +z, and `r` is degrees around Y (0 faces the garage, 180 faces the patio).
- **Layouts:** `LAYOUTS` holds `now` (from the walkthrough video), `command`, `flow` and `elements`. Items are `{t,x,z,r}`.
- **Feng shui:** `checks()` scores:
  - bed command position, bed not in line with the door, headboard on a wall
  - desk facing the entry
  - sofa backed by a wall
  - door clearance (`DOORS`)
  - bagua elements by zone (`zoneOf`, a 3×3 grid with the entry side at the bottom)
  - no mirror facing the bed
  - clutter
- **Persistence:** saves go to `localStorage` (`home3d.saves`). The layout code is JSON of `{t,x,z,r}` items.

The dimensions are approximate and come from the community floor plan image (`reference/floorplan.jpg`). Furniture positions come from the walkthrough video.

## Backlog for agents

1. **Measure and correct dimensions:** check room sizes against real measurements and fix door, window and closet positions (master entry, closet, mech room, bedroom 2 closet).
2. **Better models:** add door leaves, trim and baseboards, kitchen detail, a real chaise sectional, a wire playpen and the pets (dog and cats).
3. **More furniture:** a Bagua or Lo Pan compass and true-north setting (the compass-school bagua uses the facing direction), plus curtains, art and wall-mounted TVs.
4. **Smarter feng shui:**
   - flying stars or compass method as an option
   - more checks: beams over the bed, a desk in line with the door, the stove facing the sink, sharp corners ("poison arrows") pointing at seats
   - per-room tips
5. **Auto-arrange:** a "suggest best spot" button for the selected item that searches positions to maximise the score.
6. **Wall and floor paint:** pick wall colour per room to match the bagua element colours.
7. **Export:** a screenshot or PNG of the plan view (it needs a download capability where the page is hosted), and shareable layout links.
8. **Performance:** use instanced books and ornaments and lower shadow resolution on phones.
