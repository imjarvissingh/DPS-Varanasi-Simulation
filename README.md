# DPS Varanasi Simulation

A walk-through of the DPS Varanasi campus that parents can open in a phone or computer browser. No app, no sign-in. Labels are in English first, followed by Hindi.

**Status: draft preview. The school has not checked or approved it yet.** The site on Vercel asks search engines not to list it.

## What you can do

- Walk on your own, like a game: move with the round pad, drag to look. On a computer: `W A S D` or arrow keys (left and right arrows turn), `Shift` to go faster, or drag the pad with the mouse. Walls stop you.
- Guided tour: from the main gate, stop by stop.
- Reception and Help link to the admissions page on the school's website. No fees or dates are copied into the app.
- The mini map shows your position and heading. Tap a dot to jump to an existing stop. Taps between nearby stops open the larger map. Choose a number or use the bilingual list there.
- Open **?** to reread the instructions. Press Escape to close Help or Map. Use R and F to look up and down. The system reduced-motion setting skips automatic walks and fades.
- Moving manually interrupts a guided walk. To recover your bearings, choose a stop from Map.

## Real 360° photos

A drawn room is never as convincing as a photo. Any stop can also offer a real one:

1. Take a 360° photo of the empty room (a 360 camera, or a phone's "photo sphere" mode). No students or staff in it.
2. Save it as an equirectangular JPG or WebP, 4096×2048 or smaller, in `photos/360/`.
3. Add `pano: 'photos/360/library.jpg',` to that stop in `js/places.js`.

The stop's card then shows a button that opens the photo, with drag to look round. No photos have been added yet.

## Run it

It is plain HTML and JavaScript with no build step, but it must be served over HTTP:

```bash
npx serve .          # or: python3 -m http.server
```

## What is real and what is not

| Part | Where it comes from |
| --- | --- |
| Gate, main building front with its two round towers, entrance porch | Drawn from public map photos of the school |
| Positions of blocks, courtyard, playground, sports hall, courts, bus yard | Estimated from the public satellite view. Heights and sizes are approximate |
| Names of facilities and wings, card text | [dpsvaranasi.com](https://dpsvaranasi.com/), its e-brochure and public disclosure; the April 2003 date is from Wikipedia |
| Room furniture, colours and boards; the pool canopy and mural | Drawn after the school's tour video. Sizes and positions are guesses; what the video does not show is left plain |
| Forecourt canopy, planters, porch roof, auditorium front, trophy cabinet, goals wall, peace pole, palms, room colours | Drawn after watching the school's own [tour video](https://www.youtube.com/watch?v=N0kLgf3xGmY) and footage |
| `photos/aerial.webp`, `photos/front.webp` | Aerial frames from the school's own footage |
| Amphitheatre steps, play equipment, basketball court colours, dining tables, green library racks, computer desks, stage floor | Photos on the school website's facility pages. Positions on campus are still estimates or guesses |
| Smart classroom, library and Chromebooks | [School academic facilities](https://www.dpsvaranasi.com/facilities/academic_facilities) lists all three. The west wing placement, frames, signs, lights, device design, choice of desks and typing gestures are guesses. |
| Students | Invented figures, not real children. Some walk or run round set loops that stay clear of walls and the tour path, and wait for the visitor; the rest move in place (writing, reading, eating, rallying). Winter wear, house T-shirts and track pants, white skirts and lab coats after photos on the school website; junior uniform, the blue house's track pants and when each set is worn are approximate |
| Inside every room, and which building holds which room | **Illustrative.** To be confirmed |
| Swimming pool, amphitheatre, futsal and play area positions | **Guesses.** To be confirmed |

All 3D shapes and surface textures are drawn in code (`js/textures.js`), so nothing is downloaded or licensed from anyone. Lighting is a painted sky, one sun and shadows that are redrawn only as the visitor walks. Surfaces have normal maps worked out from the same drawings. Grass is instanced, a few leaves fall under the trees, the pool has its own water shader, and lamps glow (bloom on computers, painted haloes on phones). Water, grass and leaves stop indoors; they and the students stop when reduced motion is set. Only students near the visitor and in view are moved (`js/crowd.js`). A slow device drops bloom first, then pixels, then leaves and water, then the students, then shadows. The only pictures stored here are the two aerial frames above; no map imagery or logo files, and no recognisable student faces or names. Card links open the school's public video (which does show students) or its website.

## Change the content

- Card text, stops and tour paths: `js/places.js`
- Buildings and furniture: `js/world.js` (metres; x is east, z is south)
- Surfaces, light and how shapes are merged: `js/textures.js`, `js/lighting.js`, `js/builder.js`

## Still needed

- A campus plan or a marked-up map: which room and facility is where.
- Photos of each room without students, so the tour can show the real room beside the drawing.
- The school's approval before the link is shared with parents.

## Check

```bash
node test/movement.mjs
node test/check.mjs shots/
```

Use Node 22.12+ for the movement checks. The browser suite needs Playwright with Chromium. It checks the stops, paths, walking, map, keyboard focus, reduced motion, small viewport controls and WebGL fallback. The screenshot directory is optional.

On a phone, compare a cold start and the same guided walk from the gate to the entrance with the same network and battery settings. Check frame timing while moving, legibility of signs, simultaneous walking and looking, and TalkBack navigation of the map list. Desktop browser emulation cannot measure phone GPU performance.

## Credits

[three.js](https://threejs.org/) 0.180.0 (MIT), with its rounded box geometry, in `vendor/` with its licence.
