# DPS Varanasi Simulation

A walk-through of the DPS Varanasi campus that parents can open in a phone or computer browser. No app, no sign-in. Labels are in Hindi and English.

**Status: draft preview. The school has not approved it yet.**

## What you can do

- Walk: left thumb to move, drag to look. On a computer: `W A S D`, arrows to turn, `Shift` to go faster.
- Guided tour: from the main gate, stop by stop.
- Map: tap a number or a name to jump there.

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
| Inside every room, and which building holds which room | **Illustrative.** To be confirmed |
| Swimming pool, amphitheatre, futsal and play area positions | **Guesses.** To be confirmed |

All 3D shapes are drawn in code. No photos, map imagery or logo files are stored in this repository, and no student faces or names are used.

## Change the content

- Card text, stops and tour paths: `js/places.js`
- Buildings and furniture: `js/world.js` (metres; x is east, z is south)

## Still needed

- A campus plan or a marked-up map: which room and facility is where.
- Photos of each place, without students, to shape the rooms.
- The school's approval before the link is shared with parents.

## Check

```bash
node test/check.mjs shots/
```

Needs Playwright with Chromium. It checks for page errors, that no stop or tour path goes through a wall, and saves phone-sized screenshots.

## Credits

[three.js](https://threejs.org/) 0.180.0 (MIT), in `vendor/` with its licence.
