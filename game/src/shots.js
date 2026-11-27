// The screenshot scenes behind ?shot=approach|trap|cockpit|title. Each one
// plays the real rules forward from a fresh world for a fixed number of
// steps, steered by a simple autopilot (hold the ball, hold the centreline,
// hold on-speed), so the frame is what a real game really looks like and
// the same seed always gives the same frame.
//
//   ?shot=approach — on final, ball centred, deck lit, rain falling
//   ?shot=trap     — the instant of a 3-wire trap, spray on the deck
//   ?shot=cockpit  — the cockpit view on final, panel lit
//   ?shot=title    — the title screen over the storm

import { STEP } from './config.js';
import { PHASE_FLY, PHASE_TITLE, createSim } from './sim.js';
import { clamp } from './random.js';

const SAMPLE = STEP;

/** One autopilot step: proportional steering toward the slot, so the wings
 *  stay near level and the ball stays near the datum. */
function autopilot(sim) {
  const s = sim.state;
  const err = (s.altitudeFt - ideal(s.distanceNm)) / 60;
  const pitch = err > 0.15 ? -1 : err < -0.15 ? 1 : -s.pitchDeg * 0.2;
  const bank = clamp(-s.lateralFt / 22 - s.bankDeg * 0.06, -1, 1);
  const throttle = s.airspeedKts > 138 ? -1 : s.airspeedKts < 132 ? 1 : 0;
  return { pitch, bank, throttle };
}

function ideal(distanceNm) {
  return distanceNm * 6076 * Math.tan((3.5 * Math.PI) / 180);
}

/** Run the sim forward for `seconds`, steered by the autopilot. */
function fly(sim, seconds) {
  for (let t = 0; t < seconds; t += SAMPLE) {
    if (sim.state.phase !== PHASE_FLY) break;
    sim.step(autopilot(sim));
  }
}

/**
 * Set `sim` to the named scene and return the view to draw ('chase' or
 * 'cockpit'). Any unknown name is the title scene.
 */
export function stageShot(name, sim) {
  if (name === 'approach') {
    sim.start();
    fly(sim, 24);
    return { view: 'chase', phase: PHASE_FLY };
  }
  if (name === 'trap') {
    // Fly to a breath before touchdown: the jet is at the wires, the ball
    // is centred, the deck is lit — the frame is the trap about to happen.
    sim.start();
    fly(sim, 36.9);
    return { view: 'chase', phase: PHASE_FLY };
  }
  if (name === 'cockpit') {
    sim.start();
    fly(sim, 20);
    return { view: 'cockpit', phase: PHASE_FLY };
  }
  // Title: let the storm run a while so the rain and lightning are live.
  for (let t = 0; t < 6; t += SAMPLE) sim.step({ pitch: 0, bank: 0, throttle: 0 });
  return { view: 'chase', phase: PHASE_TITLE };
}

/** The shot named in the page's query string, or null for normal play. */
export function shotFromQuery() {
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  if (!shot) return null;
  const seed = Number(params.get('seed') || '20261128');
  return { name: shot, seed: Number.isFinite(seed) ? seed : 20261128 };
}
