export const PAN_MOMENTUM_ANIMATION_KEY = "animatePanMomentum";

/** Time constant of the decay after release, in ms. */
export const PAN_MOMENTUM_TAU_MS = 150;

/** Releasing slower than this (screen px/ms) ends the pan without glide. */
const MIN_START_SPEED = 0.3;
/** The glide stops once its speed decays below this (screen px/ms). */
const STOP_SPEED = 0.02;
/** Caps very fast flicks, so a single gesture can't fling the board away. */
const MAX_SPEED = 4;
/** Only pointer samples from this window before release count. */
const SAMPLE_WINDOW_MS = 100;
/** A pointer that stopped moving before release doesn't carry momentum. */
const MAX_SAMPLE_AGE_MS = 60;

export type PanVelocity = { x: number; y: number };

type PanSample = { time: number; x: number; y: number };

/**
 * Estimates the pointer velocity of a pan session from its recent samples,
 * in screen px per ms.
 */
export class PanVelocityTracker {
  private samples: PanSample[] = [];

  reset() {
    this.samples = [];
  }

  record(time: number, x: number, y: number) {
    this.samples.push({ time, x, y });
    const cutoff = time - SAMPLE_WINDOW_MS;
    while (this.samples.length > 2 && this.samples[0].time < cutoff) {
      this.samples.shift();
    }
  }

  /** The release velocity at `now`, or `null` when there is no glide to carry. */
  velocityAt(now: number): PanVelocity | null {
    const first = this.samples[0];
    const last = this.samples[this.samples.length - 1];
    if (
      !first ||
      this.samples.length < 2 ||
      now - last.time > MAX_SAMPLE_AGE_MS
    ) {
      return null;
    }

    const span = last.time - first.time;
    if (span <= 0) {
      return null;
    }

    const velocity = {
      x: (last.x - first.x) / span,
      y: (last.y - first.y) / span,
    };
    const speed = Math.hypot(velocity.x, velocity.y);
    if (speed < MIN_START_SPEED) {
      return null;
    }

    const scale = speed > MAX_SPEED ? MAX_SPEED / speed : 1;
    return { x: velocity.x * scale, y: velocity.y * scale };
  }
}

/**
 * Distance (screen px) covered by a glide that starts at `velocity` px/ms,
 * decays exponentially, and has run for `elapsedMs`. Its total distance is
 * `velocity * PAN_MOMENTUM_TAU_MS`.
 */
export const getMomentumDisplacement = (velocity: number, elapsedMs: number) =>
  velocity *
  PAN_MOMENTUM_TAU_MS *
  (1 - Math.exp(-elapsedMs / PAN_MOMENTUM_TAU_MS));

export const isMomentumSpent = (velocity: PanVelocity, elapsedMs: number) =>
  Math.hypot(velocity.x, velocity.y) *
    Math.exp(-elapsedMs / PAN_MOMENTUM_TAU_MS) <
  STOP_SPEED;
