// CARRIER STORM — tuning, palette and fixed geometry in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to
// whatever window the browser gives it, so no rule below depends on pixels
// on screen.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second. */
export const STEP = 1 / 60;

/** An approach starts this far out, in nautical miles. */
export const START_DISTANCE_NM = 1.4;

/** The carrier's glideslope, in degrees: the ball is centred on this line. */
export const GLIDE_DEGREES = 3.5;

/** Feet in a nautical mile, for the ideal-altitude line. */
export const FT_PER_NM = 6076;

/** On-speed approach speed, in knots: the AOA donut lights at this speed. */
export const ON_SPEED_KTS = 135;

/** Sink rate, in feet per minute, that the deck can take without a hard landing. */
export const MAX_SINK_FPM = 750;

/** Sink rate, in feet per minute, past which the panel's vertical-speed readout turns red. */
export const SINK_WARN_FPM = 1000;

/** Lateral error, in feet, past which the jet misses the landing area. */
export const DECK_HALF_WIDTH_FT = 45;

/** How far past the ramp the four arrestor wires sit, in feet. */
export const WIRES = [150, 200, 250, 300];

/** Deck length, in feet, from ramp to bow. */
export const DECK_LENGTH_FT = 1000;

/** Fuel the jet launches with, in percent, and what one approach burns. */
export const FUEL_START = 100;
export const FUEL_BURN_PER_SECOND = 0.32;
export const FUEL_BURN_GOAROUND = 9;

/** Below this fuel the LSO advises a divert instead of another approach. */
export const FUEL_DIVERT_LINE = 14;

/** Three graded attempts, then the debrief. */
export const ATTEMPTS = 3;

/** Sea state: how hard the deck pitches and rolls, in feet and degrees. */
export const SEA = {
  pitchFeet: 4,
  pitchPeriod: 9.5,
  rollDegrees: 2.4,
  rollPeriod: 7.3,
};

/** Crosswind gusts: a new gust every few seconds, up to this strength in knots. */
export const GUST = { minSeconds: 3.5, maxSeconds: 8, maxKnots: 14 };

/** Lightning: a flash every few seconds, thunder a beat later. */
export const STORM = { flashMin: 4, flashMax: 11, flashLength: 0.22 };

/** Rain streaks on screen, and how hard the wind slants them. */
export const RAIN = { count: 260, slant: 0.35, speedMin: 620, speedMax: 980 };

export const PALETTE = {
  skyTop: '#05070f',
  skyMid: '#0a1224',
  skyHorizon: '#1b2a44',
  seaDeep: '#04070d',
  seaMid: '#0a1626',
  seaFoam: '#9fc4d8',
  cloudDark: '#0d1526',
  cloudEdge: '#23344f',
  deck: '#232a36',
  deckLine: '#d8c25a',
  deckEdge: '#7dffb0',
  deckLight: '#ffd166',
  island: '#1a2230',
  islandLight: '#ffe9a8',
  jetBody: '#8b98ab',
  jetDark: '#3a4557',
  jetGlow: '#ff9a3c',
  meatballAmber: '#ffb02e',
  meatballGreen: '#39e75f',
  meatballRed: '#ff4b3e',
  panel: '#0b0f16',
  panelEdge: '#2b3648',
  text: '#e8eef7',
  muted: '#8fa0b8',
  warn: '#ffb02e',
  bad: '#ff5a4e',
  good: '#39e75f',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'carrier-storm.best';

/** Key bindings, by event.code. */
export const KEYS = {
  pitchUp: new Set(['ArrowUp', 'KeyW']),
  pitchDown: new Set(['ArrowDown', 'KeyS']),
  bankLeft: new Set(['ArrowLeft', 'KeyA']),
  bankRight: new Set(['ArrowRight', 'KeyD']),
  throttleUp: new Set(['ShiftLeft', 'ShiftRight', 'KeyE']),
  throttleDown: new Set(['ControlLeft', 'ControlRight', 'KeyQ']),
  confirm: new Set(['Space', 'Enter']),
  view: new Set(['KeyC']),
  divert: new Set(['KeyV']),
  pause: new Set(['KeyP', 'Escape']),
  mute: new Set(['KeyM']),
};
