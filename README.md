# CARRIER STORM — Night Carrier Landing

[![make.fun](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/ayangg88/best-flight-game-20261126-0057-v7-carrier/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)

A naval jet lands on an aircraft carrier at night, in a storm. Three graded attempts, one pitching deck, and the Fresnel lens "meatball" is the only thing standing between a trap and the sea.

## The game

You fly the final mile to the carrier *Kestrel* in heavy weather: rain, lightning, crosswind gusts, and a deck that pitches and rolls under you. Each of the three attempts is graded on wire caught, centreline error, and sink rate. A 3-wire trap is the textbook score; a bolter costs fuel and a go-around; a ramp strike or a hard impact ends the night.

- **The meatball** — the Fresnel lens on the port side shows your glideslope: amber ball on the green datum lights is on slope, high or low and the ball climbs or drops. A repeater sits on the panel.
- **The AOA indexer** — red chevron (fast), green donut (on speed, 135 kts), amber chevron (slow). Fly the donut.
- **The deck** — it heaves with the sea state, so the touchdown point moves. The four arrestor wires are marked across the landing area.
- **Fuel is a decision** — every approach burns it, every bolter burns more. Below bingo fuel the LSO advises a divert (V); take the tanker or risk one more pass.
- **Two views** — chase camera (default) or cockpit view (C), with a lit panel in both: airspeed, altitude, heading, vertical speed, distance, throttle, fuel.

## Controls

| Key | Action |
| --- | --- |
| ↑ / ↓ | Pitch — climb / descend, hold the ball |
| ← / → | Bank — walk onto the centreline |
| Shift / Ctrl | Throttle up / down |
| C | Chase / cockpit view |
| V | Divert to the tanker |
| Space | Start / next attempt / fly again |
| P | Pause, M mute |

## Play it

Static files, no build step, no network request. Serve `game/` with any static server (`node serve.ts`, then open http://localhost:8080) or open `game/index.html` directly in desktop Chrome.

## Entry

Built for the [make.fun bounty "Make the best flight game"](https://make.fun/bounty/best-flight-game-20261126-0057) (`best-flight-game-20261126-0057`). Referral code: `ye9vf8mj`.

Original game, art, sounds and names — no assets from any existing game. All sound is synthesized in code with WebAudio; all art is drawn on canvas at runtime.
