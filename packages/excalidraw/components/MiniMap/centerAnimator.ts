import { smoothTowards } from "./helpers";

import type { ScenePoint } from "./helpers";

/** Time constant of the drag glide, in ms. */
export const DRAG_GLIDE_TAU_MS = 100;

/** Stop gliding once the remaining distance is below this, in scene units. */
const SETTLE_DISTANCE = 0.5;
/** Caps the elapsed time per frame, so a backgrounded tab can't jump. */
const MAX_FRAME_MS = 50;
const FIRST_FRAME_MS = 16;

export type FrameScheduler = {
  request: (callback: (time: number) => void) => number;
  cancel: (id: number) => void;
};

/**
 * Owns the viewport center while a minimap drag is in progress. The pointer
 * moves `target`; each animation frame eases `current` toward it and applies
 * the result. Framework-free: timing comes from the injected scheduler.
 */
export class MiniMapCenterAnimator {
  private current: ScenePoint | null = null;
  private target: ScenePoint | null = null;
  private frameId: number | null = null;
  private lastTime: number | null = null;

  constructor(
    private scheduler: FrameScheduler,
    private apply: (point: ScenePoint) => void,
    private tauMs = DRAG_GLIDE_TAU_MS,
  ) {}

  get goal(): ScenePoint | null {
    return this.target;
  }

  /**
   * Aligns the glide with a viewport the caller has already moved to, and
   * drops any glide in progress. Does not apply anything itself.
   */
  sync(point: ScenePoint) {
    this.cancel();
    this.current = point;
    this.target = point;
  }

  /** Glides the center toward `point` over the next frames. */
  glideTo(point: ScenePoint) {
    this.target = point;
    if (this.current === null) {
      this.current = point;
    }
    if (this.frameId === null) {
      this.frameId = this.scheduler.request(this.tick);
    }
  }

  /** Stops scheduling frames. The current center is left where it is. */
  cancel() {
    if (this.frameId !== null) {
      this.scheduler.cancel(this.frameId);
      this.frameId = null;
    }
    this.lastTime = null;
  }

  dispose() {
    this.cancel();
  }

  private tick = (time: number) => {
    this.frameId = null;
    if (!this.current || !this.target) {
      return;
    }

    const elapsed =
      this.lastTime === null
        ? FIRST_FRAME_MS
        : Math.min(time - this.lastTime, MAX_FRAME_MS);
    this.lastTime = time;

    const next = smoothTowards(this.current, this.target, elapsed, this.tauMs);
    const settled =
      Math.hypot(this.target.x - next.x, this.target.y - next.y) <
      SETTLE_DISTANCE;

    this.current = settled ? this.target : next;
    this.apply(this.current);

    if (settled) {
      this.lastTime = null;
      return;
    }
    this.frameId = this.scheduler.request(this.tick);
  };
}
