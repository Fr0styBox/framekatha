/**
 * Frame timing helpers.
 *
 * The whole point of framekatha: frame N is always rendered at exactly
 * t = N / fps, no matter how long the machine takes to draw it.
 * There is no wall clock anywhere in the render loop.
 */

/** Number of frames in a clip of `duration` seconds at `fps`. */
export function frameCount(duration, fps) {
  if (!(duration > 0)) throw new RangeError(`duration must be > 0, got ${duration}`);
  if (!(fps > 0)) throw new RangeError(`fps must be > 0, got ${fps}`);
  return Math.max(1, Math.round(duration * fps));
}

/** Timestamp (seconds) of frame `index` at `fps`. Frame 0 is t=0. */
export function frameTime(index, fps) {
  if (!(fps > 0)) throw new RangeError(`fps must be > 0, got ${fps}`);
  if (!Number.isInteger(index) || index < 0) {
    throw new RangeError(`frame index must be a non-negative integer, got ${index}`);
  }
  return index / fps;
}

/** All frame timestamps for a clip, e.g. frameTimes(2, 30) -> [0, 1/30, ...]. */
export function frameTimes(duration, fps) {
  const n = frameCount(duration, fps);
  return Array.from({ length: n }, (_, i) => frameTime(i, fps));
}
