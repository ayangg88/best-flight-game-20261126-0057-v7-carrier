// The flight model, the carrier, the storm and the score. Everything here
// is numbers in, numbers out: no drawing, no sound, so the screenshot
// scenes can run the same rules forward and land on the same frame.
//
// The approach: the jet starts 1.4 nm out on a 3.5 degree glideslope to a
// carrier steaming into the wind. Pitch sets the sink rate, throttle sets
// the speed, bank walks the jet across the centreline, and the deck itself
// pitches under it. A landing is graded on wire, centreline and sink rate.

import {
  ATTEMPTS,
  DECK_HALF_WIDTH_FT,
  DECK_LENGTH_FT,
  FT_PER_NM,
  FUEL_BURN_GOAROUND,
  FUEL_BURN_PER_SECOND,
  FUEL_DIVERT_LINE,
  FUEL_START,
  GLIDE_DEGREES,
  GUST,
  MAX_SINK_FPM,
  ON_SPEED_KTS,
  SEA,
  START_DISTANCE_NM,
  STEP,
  STORM,
  WIRES,
} from './config.js';
import { clamp, createRandom, range } from './random.js';

export const PHASE_TITLE = 'title';
export const PHASE_FLY = 'fly';
export const PHASE_DEBRIEF = 'debrief';
export const PHASE_FINAL = 'final';

export const RESULT_TRAP = 'trap';
export const RESULT_BOLTER = 'bolter';
export const RESULT_RAMP = 'ramp';
export const RESULT_CRASH = 'crash';
export const RESULT_WAVEOFF = 'waveoff';
export const RESULT_DIVERT = 'divert';

/** Ideal altitude, in feet, for a distance out in nautical miles. */
export function idealAltitude(distanceNm) {
  return distanceNm * FT_PER_NM * Math.tan((GLIDE_DEGREES * Math.PI) / 180);
}

/** The meatball: -1 (low) to +1 (high) off the glideslope datum. */
export function glideError(altitudeFt, distanceNm) {
  const span = Math.max(60, idealAltitude(Math.max(distanceNm, 0.15)) * 0.55);
  return clamp((altitudeFt - idealAltitude(distanceNm)) / span, -1.4, 1.4);
}

/** The AOA indexer: -1 fast, 0 on speed, +1 slow, from airspeed. */
export function aoaState(airspeedKts) {
  if (airspeedKts > ON_SPEED_KTS + 6) return -1;
  if (airspeedKts < ON_SPEED_KTS - 6) return 1;
  return 0;
}

export function createSim(seed = 20261128) {
  const random = createRandom(seed);
  const state = {
    phase: PHASE_TITLE,
    time: 0,
    attempt: 1,
    score: 0,
    best: 0,
    fuel: FUEL_START,
    // Flight state, reset each approach.
    distanceNm: START_DISTANCE_NM,
    altitudeFt: idealAltitude(START_DISTANCE_NM),
    lateralFt: 0,
    airspeedKts: ON_SPEED_KTS,
    verticalFpm: -720,
    throttle: 0.62,
    pitchDeg: 0,
    bankDeg: 0,
    headingDeg: 0,
    // Storm and deck motion.
    gustKts: 0,
    gustTimer: range(random, 2, 5),
    flashTimer: range(random, 2, 6),
    flash: 0,
    thunderPending: false,
    rainDrops: [],
    // Landing outcome, filled at touchdown.
    result: null,
    resultDetail: '',
    wire: 0,
    landingScore: 0,
    landings: [],
    diverted: false,
    message: '',
    messageTimer: 0,
    waveoffCalled: false,
    callBall: false,
  };

  for (let i = 0; i < 260; i += 1) {
    state.rainDrops.push({
      x: random() * 1280,
      y: random() * 720,
      speed: range(random, 620, 980),
      length: range(random, 12, 26),
    });
  }

  /** Height of the deck surface at the ramp, in feet, right now. */
  function deckHeightFt() {
    return Math.sin((state.time / SEA.pitchPeriod) * Math.PI * 2) * SEA.pitchFeet;
  }

  /** Deck pitch, in degrees, right now (bow up is positive). */
  function deckPitchDeg() {
    return Math.sin((state.time / SEA.pitchPeriod) * Math.PI * 2 + 1.1) * SEA.rollDegrees;
  }

  function say(text, seconds = 3) {
    state.message = text;
    state.messageTimer = seconds;
  }

  function resetApproach() {
    state.distanceNm = START_DISTANCE_NM;
    state.altitudeFt = idealAltitude(START_DISTANCE_NM);
    state.lateralFt = range(random, -18, 18);
    state.airspeedKts = ON_SPEED_KTS + range(random, -4, 4);
    state.verticalFpm = -720;
    state.throttle = 0.62;
    state.pitchDeg = 0;
    state.bankDeg = 0;
    state.headingDeg = 0;
    state.result = null;
    state.resultDetail = '';
    state.wire = 0;
    state.landingScore = 0;
    state.waveoffCalled = false;
    state.callBall = false;
    say('CALL THE BALL', 2.5);
  }

  function gradeLanding() {
    const sink = -state.verticalFpm;
    const centre = Math.abs(state.lateralFt);
    const glide = Math.abs(glideError(state.altitudeFt, 0.02));
    const deck = deckHeightFt();
    // Touchdown point past the ramp, in feet: the jet aims for the middle
    // of the wires. A gentle sink and a touch of flare float it long toward
    // the 3-wire; a hard sink or extra speed plants it short or long.
    const floatFt =
      (state.airspeedKts - ON_SPEED_KTS) * 9 +
      (800 - sink) * 0.4 +
      state.pitchDeg * 8;
    const touchdownFt = clamp(175 + floatFt, 20, DECK_LENGTH_FT + 120);
    // The hook trails the wheels by about 15 ft: the wire caught is the
    // first one the hook meets after touchdown. Past the last wire, the
    // jet has nothing to catch — a bolter.
    const hookFt = touchdownFt - 15;
    let wire = 0;
    for (let i = 0; i < WIRES.length; i += 1) {
      if (WIRES[i] >= hookFt) {
        wire = i + 1;
        break;
      }
    }

    let points = 0;
    let result = RESULT_TRAP;
    let detail = '';
    if (state.altitudeFt < deck - 6) {
      result = RESULT_RAMP;
      detail = 'RAMP STRIKE — caught the stern. The jet is gone.';
    } else if (sink > MAX_SINK_FPM + 250 || state.altitudeFt < deck - 4) {
      result = RESULT_CRASH;
      detail = `HARD IMPACT — ${Math.round(sink)} fpm down. The airframe broke up.`;
    } else if (centre > DECK_HALF_WIDTH_FT) {
      result = RESULT_CRASH;
      detail = 'OFF THE DECK EDGE — the jet went into the sea.';
    } else if (wire === 0 || touchdownFt > WIRES[WIRES.length - 1] + 45) {
      result = RESULT_BOLTER;
      detail = `BOLTER — long past the wires at ${Math.round(touchdownFt)} ft. Full power, go around.`;
    } else {
      const wireBonus = wire === 3 ? 300 : wire === 2 ? 180 : wire === 4 ? 150 : 80;
      points =
        650 +
        wireBonus -
        Math.round(centre * 6) -
        Math.round(Math.abs(sink - 800) * 0.35) -
        Math.round(glide * 120);
      points = Math.max(120, points);
      const grade = points >= 900 ? 'OK 3-WIRE — textbook.' : points >= 700 ? 'Fair pass.' : 'Rough, but aboard.';
      detail = `TRAP! ${wire}-WIRE — ${grade} Centreline ${Math.round(centre)} ft, sink ${Math.round(sink)} fpm.`;
    }
    if (result === RESULT_BOLTER) points = 200;
    if (result === RESULT_CRASH || result === RESULT_RAMP) points = 0;
    return { result, detail, wire, points, touchdownFt, sink, centre };
  }

  function finishAttempt(outcome) {
    state.result = outcome.result;
    state.resultDetail = outcome.detail;
    state.wire = outcome.wire;
    state.landingScore = outcome.points;
    state.score += outcome.points;
    state.landings.push({
      attempt: state.attempt,
      result: outcome.result,
      wire: outcome.wire,
      points: outcome.points,
      centreFt: Math.round(outcome.centre),
      sinkFpm: Math.round(outcome.sink),
    });
    state.fuel = Math.max(0, state.fuel - (outcome.result === RESULT_BOLTER ? FUEL_BURN_GOAROUND : 0));
    state.phase = PHASE_DEBRIEF;
    state.messageTimer = 0;
  }

  function nextAttempt() {
    if (state.attempt >= ATTEMPTS || state.fuel <= 0) {
      state.phase = PHASE_FINAL;
      return;
    }
    state.attempt += 1;
    resetApproach();
    state.phase = PHASE_FLY;
    if (state.fuel < FUEL_DIVERT_LINE) {
      say('LSO: FUEL LOW — V TO DIVERT TO THE TANKER', 4);
    }
  }

  return {
    state,

    deckHeightFt,
    deckPitchDeg,

    /** Start a fresh game from the title screen. */
    start() {
      state.score = 0;
      state.fuel = FUEL_START;
      state.attempt = 1;
      state.landings = [];
      state.diverted = false;
      resetApproach();
      state.phase = PHASE_FLY;
    },

    /** The player chose to divert to the tanker: the night is over. */
    divert() {
      state.diverted = true;
      state.result = RESULT_DIVERT;
      state.resultDetail = 'DIVERTED — bingo fuel. The tanker takes you home; the carrier keeps its deck.';
      state.landingScore = 0;
      state.landings.push({ attempt: state.attempt, result: RESULT_DIVERT, wire: 0, points: 0, centreFt: 0, sinkFpm: 0 });
      state.phase = PHASE_FINAL;
      state.messageTimer = 0;
    },

    /** Advance from a debrief to the next approach (or the final screen). */
    advance() {
      if (state.phase === PHASE_DEBRIEF) nextAttempt();
    },

    /** One fixed step of the world. `ctl` is { pitch, bank, throttle }. */
    step(ctl) {
      state.time += STEP;

      // --- storm: lightning, thunder, rain ---
      state.flashTimer -= STEP;
      if (state.flashTimer <= 0) {
        state.flash = STORM.flashLength;
        state.flashTimer = range(random, STORM.flashMin, STORM.flashMax);
        state.thunderPending = true;
      }
      if (state.flash > 0) state.flash -= STEP;
      for (const drop of state.rainDrops) {
        drop.y += drop.speed * STEP;
        drop.x += drop.speed * 0.35 * STEP;
        if (drop.y > 720) {
          drop.y = -20;
          drop.x = random() * 1280;
        }
        if (drop.x > 1300) drop.x = -20;
      }

      // --- gusts: a crosswind that shoves the jet sideways ---
      state.gustTimer -= STEP;
      if (state.gustTimer <= 0) {
        state.gustKts = range(random, -GUST.maxKnots, GUST.maxKnots);
        state.gustTimer = range(random, GUST.minSeconds, GUST.maxSeconds);
        if (Math.abs(state.gustKts) > 9) {
          say(state.gustKts > 0 ? 'LSO: GUST FROM STARBOARD — HOLD CENTRELINE' : 'LSO: GUST FROM PORT — HOLD CENTRELINE', 2.5);
        }
      }

      if (state.messageTimer > 0) state.messageTimer -= STEP;
      if (state.phase !== PHASE_FLY) return;

      // --- flight model ---
      state.throttle = clamp(state.throttle + ctl.throttle * STEP * 0.45, 0, 1);
      const targetSpeed = 95 + state.throttle * 75;
      state.airspeedKts += (targetSpeed - state.airspeedKts) * STEP * 0.55;
      state.pitchDeg = clamp(state.pitchDeg + ctl.pitch * STEP * 14, -8, 8);
      state.bankDeg = clamp(state.bankDeg + ctl.bank * STEP * 26, -28, 28);
      state.bankDeg += (0 - state.bankDeg) * STEP * 0.5;
      state.headingDeg = clamp(state.headingDeg + state.bankDeg * STEP * 0.9, -14, 14);

      // Sink rate follows pitch and power: on-speed, level pitch holds about
      // 700 fpm down the slope; more power flattens it, less steepens it.
      const powerSink = (state.throttle - 0.62) * 900;
      const pitchSink = state.pitchDeg * 55;
      const targetSink = 720 - powerSink - pitchSink + (state.airspeedKts - ON_SPEED_KTS) * 4;
      state.verticalFpm += (0 - targetSink - state.verticalFpm) * STEP * 1.4;
      state.altitudeFt += (state.verticalFpm / 60) * STEP;
      state.lateralFt += (state.bankDeg * 1.6 + state.gustKts * 1.1 + state.headingDeg * 0.4) * STEP;
      state.distanceNm -= (state.airspeedKts / 3600) * STEP;
      state.fuel = Math.max(0, state.fuel - FUEL_BURN_PER_SECOND * STEP);

      // The ball call: once the jet is inside half a mile, the LSO expects
      // the pilot to call the ball; a wild glide gets a wave-off.
      if (state.distanceNm < 0.5 && !state.callBall) {
        state.callBall = true;
        say('LSO: CALL THE BALL', 2);
      }
      if (state.distanceNm < 0.35 && !state.waveoffCalled) {
        const err = glideError(state.altitudeFt, state.distanceNm);
        if (Math.abs(err) > 0.95 || Math.abs(state.lateralFt) > 38) {
          state.waveoffCalled = true;
          say('LSO: WAVE OFF! WAVE OFF! POWER — GO AROUND', 3);
        }
      }

      // --- the deck ---
      if (state.distanceNm <= 0) {
        finishAttempt(gradeLanding());
        return;
      }
      if (state.altitudeFt <= 4) {
        finishAttempt({
          result: RESULT_CRASH,
          detail: 'INTO THE SEA — short of the carrier. The night swallows the jet.',
          wire: 0,
          points: 0,
          touchdownFt: 0,
          sink: -state.verticalFpm,
          centre: Math.abs(state.lateralFt),
        });
        return;
      }
      if (state.fuel <= 0) {
        finishAttempt({
          result: RESULT_CRASH,
          detail: 'FLAMEOUT — out of fuel on final. No power, no trap.',
          wire: 0,
          points: 0,
          touchdownFt: 0,
          sink: -state.verticalFpm,
          centre: Math.abs(state.lateralFt),
        });
      }
    },

    /** Thunder is due once, right after a flash; main.js asks and clears it. */
    takeThunder() {
      const due = state.thunderPending;
      state.thunderPending = false;
      return due;
    },
  };
}
