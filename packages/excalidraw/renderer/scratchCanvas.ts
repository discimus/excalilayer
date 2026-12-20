import rough from "roughjs/bin/rough";

import type { RoughCanvas } from "roughjs/bin/canvas";

export type ScratchCanvas = {
  canvas: HTMLCanvasElement;
  context: CanvasRenderingContext2D;
  rc: RoughCanvas;
};

/**
 * Reusable transparent bitmaps, one per target canvas.
 *
 * Keyed by the target so separate surfaces (the on-screen canvas and an export
 * canvas) never share pixels, and weak so a discarded target releases its
 * scratch bitmap. The scratch matches the target's backing-store size, which
 * on fullscreen HiDPI displays can be tens of megabytes; allocating it every
 * frame while dragging causes heavy GC/GPU churn.
 */
const scratchCanvases = new WeakMap<HTMLCanvasElement, ScratchCanvas>();

/**
 * Returns the cached scratch canvas for `target`, resizing it when the target
 * backing store changed. Callers own resetting the context state and clearing
 * the region they paint before each use.
 */
export const getScratchCanvas = (target: HTMLCanvasElement): ScratchCanvas => {
  let scratch = scratchCanvases.get(target);

  if (!scratch) {
    const canvas = target.ownerDocument.createElement("canvas");
    scratch = {
      canvas,
      context: canvas.getContext("2d")!,
      rc: rough.canvas(canvas),
    };
    scratchCanvases.set(target, scratch);
  }

  if (
    scratch.canvas.width !== target.width ||
    scratch.canvas.height !== target.height
  ) {
    // Resizing clears the backing store and resets the context state.
    scratch.canvas.width = target.width;
    scratch.canvas.height = target.height;
  }

  return scratch;
};
