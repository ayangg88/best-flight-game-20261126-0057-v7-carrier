// Keyboard and pointer input. Held keys give a control direction; one-shot
// presses (start, view change, divert, pause, mute) are queued as bit flags
// and taken once by the loop, so a press between two frames is never lost
// and never counted twice.

import { KEYS } from './config.js';

export const ACT_CONFIRM = 1;
export const ACT_VIEW = 2;
export const ACT_DIVERT = 4;
export const ACT_PAUSE = 8;
export const ACT_MUTE = 16;

export function createInput(canvas) {
  const held = new Set();
  let actions = 0;

  function press(event) {
    if (KEYS.confirm.has(event.code)) actions |= ACT_CONFIRM;
    else if (KEYS.view.has(event.code)) actions |= ACT_VIEW;
    else if (KEYS.divert.has(event.code)) actions |= ACT_DIVERT;
    else if (KEYS.pause.has(event.code)) actions |= ACT_PAUSE;
    else if (KEYS.mute.has(event.code)) actions |= ACT_MUTE;
    else return;
    event.preventDefault();
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    held.add(event.code);
    press(event);
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
  });
  // A key released while the tab is hidden never sends keyup: let go of
  // everything on blur.
  window.addEventListener('blur', () => held.clear());
  canvas.addEventListener('pointerdown', () => {
    actions |= ACT_CONFIRM;
  });

  function hasAny(codes) {
    for (const code of codes) if (held.has(code)) return true;
    return false;
  }

  return {
    /** -1 / 0 / 1 for pitch: up is climb, down is descend. */
    pitch() {
      return (hasAny(KEYS.pitchUp) ? 1 : 0) - (hasAny(KEYS.pitchDown) ? 1 : 0);
    },
    /** -1 / 0 / 1 for bank: left is port, right is starboard. */
    bank() {
      return (hasAny(KEYS.bankRight) ? 1 : 0) - (hasAny(KEYS.bankLeft) ? 1 : 0);
    },
    /** -1 / 0 / 1 for throttle: up adds power, down takes it away. */
    throttle() {
      return (hasAny(KEYS.throttleUp) ? 1 : 0) - (hasAny(KEYS.throttleDown) ? 1 : 0);
    },
    /** The one-shot presses since the last call, as ACT_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
