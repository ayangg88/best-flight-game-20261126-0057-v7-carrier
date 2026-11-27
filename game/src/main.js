// CARRIER STORM — the loop, the screens and the wiring. A fixed-step
// simulation (60 updates a second whatever the display's rate) drives one
// canvas; the renderer draws the storm, the carrier and the panel, and the
// audio module keeps the engine and the rain alive. A ?shot= name in the
// URL stages a deterministic screenshot scene instead of normal play.

import { BEST_KEY, FIELD, STEP } from './config.js';
import { ACT_CONFIRM, ACT_DIVERT, ACT_MUTE, ACT_PAUSE, ACT_VIEW, createInput } from './input.js';
import { render } from './render.js';
import { createAudio } from './audio.js';
import { PHASE_DEBRIEF, PHASE_FINAL, PHASE_FLY, PHASE_TITLE, createSim } from './sim.js';
import { shotFromQuery, stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');

const input = createInput(canvas);
const audio = createAudio();
const sim = createSim(20261128);

let view = 'chase';
let paused = false;
let shot = shotFromQuery();
let lastResultSound = null;

function loadBest() {
  try {
    return Number(window.localStorage.getItem(BEST_KEY) || '0') || 0;
  } catch {
    return 0;
  }
}

function saveBest(score) {
  try {
    window.localStorage.setItem(BEST_KEY, String(score));
  } catch {
    // Private browsing or a blocked store: the score just does not persist.
  }
}

sim.state.best = loadBest();

function resize() {
  const scale = Math.min(window.innerWidth / FIELD.width, window.innerHeight / FIELD.height);
  canvas.width = Math.round(FIELD.width * scale);
  canvas.height = Math.round(FIELD.height * scale);
  canvas.style.width = `${canvas.width}px`;
  canvas.style.height = `${canvas.height}px`;
}
window.addEventListener('resize', resize);
resize();

function announce(text) {
  status.textContent = text;
}

/** One frame: read the controls, step the sim, draw, and mind the sound. */
function frame() {
  const actions = input.takeActions();
  const s = sim.state;

  if (actions & ACT_MUTE) {
    audio.toggleMute();
  }
  if (actions & ACT_VIEW) {
    view = view === 'chase' ? 'cockpit' : 'chase';
  }
  if (actions & ACT_PAUSE && s.phase === PHASE_FLY) {
    paused = !paused;
  }
  if (actions & ACT_CONFIRM) {
    audio.unlock();
    audio.blip();
    if (s.phase === PHASE_TITLE) {
      sim.start();
      announce('Flying the approach. Hold the ball centred.');
    } else if (s.phase === PHASE_DEBRIEF) {
      sim.advance();
    } else if (s.phase === PHASE_FINAL) {
      if (s.score > s.best) {
        s.best = s.score;
        saveBest(s.score);
      }
      sim.start();
      announce('Flying the approach. Hold the ball centred.');
    }
  }
  if (actions & ACT_DIVERT && s.phase === PHASE_FLY) {
    audio.unlock();
    sim.divert();
    announce('Diverted to the tanker.');
  }

  if (!paused && !shot) {
    let accumulator = frame.accumulator + 1 / 60;
    frame.accumulator = 0;
    // Fixed steps, capped so a slow frame never spirals into many steps.
    let steps = 0;
    while (accumulator >= STEP && steps < 4) {
      sim.step({
        pitch: input.pitch(),
        bank: input.bank(),
        throttle: input.throttle(),
      });
      accumulator -= STEP;
      steps += 1;
    }
    frame.accumulator = accumulator;
    if (sim.takeThunder()) audio.thunder();
    // Each landing outcome sounds exactly once, when the debrief opens.
    if (s.phase === PHASE_DEBRIEF && s.result !== lastResultSound) {
      lastResultSound = s.result;
      if (s.result === 'trap') audio.trap();
      else if (s.result === 'bolter') audio.bolter();
      else if (s.result === 'crash' || s.result === 'ramp') audio.crash();
      else if (s.result === 'waveoff') audio.waveoff();
    }
    if (s.phase !== PHASE_DEBRIEF) lastResultSound = null;
    if (s.phase === PHASE_FINAL && s.score > s.best) {
      s.best = s.score;
      saveBest(s.score);
    }
  }

  audio.update({ throttle: s.throttle, flying: s.phase === PHASE_FLY, raining: true });

  // The canvas is the logical field scaled to the window; the renderer
  // always draws in logical coordinates.
  ctx.setTransform(canvas.width / FIELD.width, 0, 0, canvas.height / FIELD.height, 0, 0);
  render(ctx, sim, view, paused);
  requestAnimationFrame(frame);
}
frame.accumulator = 0;

// A screenshot scene replaces play: stage it once, then keep painting it
// through the normal frame loop (without stepping the sim) so the browser
// actually presents the canvas.
if (shot) {
  const staged = stageShot(shot.name, sim);
  view = staged.view;
  announce(`CARRIER STORM screenshot: ${shot.name}.`);
  requestAnimationFrame(frame);
} else {
  announce('CARRIER STORM: night carrier landing. Press Space to fly.');
  requestAnimationFrame(frame);
}
