// A small seeded random source (xorshift32): the same seed always gives the
// same weather, gusts and lightning, which is what makes the screenshot
// scenes repeatable frame for frame.

export function createRandom(seed) {
  let state = (seed | 0) || 0x9e3779b9;
  return function random() {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return ((state >>> 0) / 4294967296);
  };
}

/** A value in [min, max) from a seeded source. */
export function range(random, min, max) {
  return min + random() * (max - min);
}

/** Pick one entry from a list with a seeded source. */
export function pick(random, list) {
  return list[Math.floor(random() * list.length) % list.length];
}

/** Clamp a number into [min, max]. */
export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

/** Move `value` toward `target` by at most `step`. */
export function approach(value, target, step) {
  if (value < target) return Math.min(target, value + step);
  if (value > target) return Math.max(target, value - step);
  return value;
}

/** Smoothstep-style easing for deck motion and camera moves. */
export function smooth(t) {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}
