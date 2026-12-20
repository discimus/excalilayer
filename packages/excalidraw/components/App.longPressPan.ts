import { EVENT } from "@excalidraw/common";

import type App from "./App";

/** How long a stationary primary-button press must be held to become a pan. */
export const LONG_PRESS_PAN_MS = 350;
/** Movement past this (screen px) before the timeout is a regular drag. */
export const LONG_PRESS_PAN_SLOP_PX = 5;

type PendingPress = {
  pointerId: number;
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  cancelInteraction: () => void;
};

/**
 * Detects a stationary primary-button press on the canvas and turns it into a
 * momentary pan, like holding the middle button. The regular pointer-down
 * interaction is torn down on activation, and the press must not move beyond
 * the slop before the timeout or it stays a normal drag/click.
 *
 * Only the press that was armed can activate: any pointerup/pointercancel,
 * blur, or another pointerdown cancels the pending timer.
 */
export class AppLongPressPan {
  private timer: number | null = null;
  private pending: PendingPress | null = null;
  private removeListeners: (() => void) | null = null;

  constructor(private app: App) {}

  start = ({
    pointerId,
    clientX,
    clientY,
    cancelInteraction,
  }: {
    pointerId: number;
    clientX: number;
    clientY: number;
    /** Tears down the regular canvas interaction armed on pointerdown. */
    cancelInteraction: () => void;
  }) => {
    this.cancel();

    const { ownerWindow } = this.app;
    const pending: PendingPress = {
      pointerId,
      startX: clientX,
      startY: clientY,
      lastX: clientX,
      lastY: clientY,
      cancelInteraction,
    };
    this.pending = pending;

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerId !== pointerId) {
        return;
      }
      pending.lastX = event.clientX;
      pending.lastY = event.clientY;
      if (
        Math.hypot(
          event.clientX - pending.startX,
          event.clientY - pending.startY,
        ) > LONG_PRESS_PAN_SLOP_PX
      ) {
        this.cancel();
      }
    };
    const onPointerEnd = (event: PointerEvent) => {
      if (event.pointerId === pointerId) {
        this.cancel();
      }
    };
    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerId !== pointerId) {
        this.cancel();
      }
    };
    const onBlur = () => this.cancel();

    ownerWindow.addEventListener(EVENT.POINTER_MOVE, onPointerMove, {
      passive: true,
    });
    ownerWindow.addEventListener(EVENT.POINTER_UP, onPointerEnd, {
      passive: true,
    });
    ownerWindow.addEventListener(EVENT.POINTER_CANCEL, onPointerEnd, {
      passive: true,
    });
    ownerWindow.addEventListener(EVENT.POINTER_DOWN, onPointerDown, {
      passive: true,
    });
    ownerWindow.addEventListener(EVENT.BLUR, onBlur);

    this.removeListeners = () => {
      ownerWindow.removeEventListener(EVENT.POINTER_MOVE, onPointerMove);
      ownerWindow.removeEventListener(EVENT.POINTER_UP, onPointerEnd);
      ownerWindow.removeEventListener(EVENT.POINTER_CANCEL, onPointerEnd);
      ownerWindow.removeEventListener(EVENT.POINTER_DOWN, onPointerDown);
      ownerWindow.removeEventListener(EVENT.BLUR, onBlur);
    };

    this.timer = ownerWindow.setTimeout(() => {
      this.timer = null;
      const active = this.pending;
      if (!active) {
        return;
      }
      this.cancel();
      active.cancelInteraction();
      this.app.pan.startTemporary(active.lastX, active.lastY);
    }, LONG_PRESS_PAN_MS);
  };

  cancel = () => {
    if (this.timer !== null) {
      this.app.ownerWindow.clearTimeout(this.timer);
      this.timer = null;
    }
    this.removeListeners?.();
    this.removeListeners = null;
    this.pending = null;
  };
}
