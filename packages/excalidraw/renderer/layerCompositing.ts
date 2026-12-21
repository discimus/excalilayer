import { getCanvasPadding, getElementBounds } from "@excalidraw/element";

import type {
  ElementsMap,
  NonDeletedExcalidrawElement,
} from "@excalidraw/element/types";

/** Extra scene units around element bounds for link icons and other overlays. */
const COMPOSITE_RECT_EXTRA_PADDING = 20;

export type LayerCompositeRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

/**
 * Device-pixel rectangle a compositing layer needs on the target bitmap,
 * derived from its elements' bounds and clamped to the canvas/viewport.
 *
 * Keeping the scratch clear/composite in this region instead of the whole
 * canvas avoids full-screen pixel work on every frame, which dominates large
 * HiDPI windows.
 */
export const getLayerCompositeRect = ({
  elements,
  elementsMap,
  scrollX,
  scrollY,
  zoom,
  scale,
  canvasWidth,
  canvasHeight,
}: {
  elements: readonly NonDeletedExcalidrawElement[];
  elementsMap: ElementsMap;
  scrollX: number;
  scrollY: number;
  zoom: number;
  scale: number;
  canvasWidth: number;
  canvasHeight: number;
}): LayerCompositeRect | null => {
  if (!elements.length || !(zoom > 0) || !(scale > 0)) {
    return null;
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const element of elements) {
    const padding = getCanvasPadding(element) + COMPOSITE_RECT_EXTRA_PADDING;
    const [x1, y1, x2, y2] = getElementBounds(element, elementsMap);
    minX = Math.min(minX, x1 - padding);
    minY = Math.min(minY, y1 - padding);
    maxX = Math.max(maxX, x2 + padding);
    maxY = Math.max(maxY, y2 + padding);
  }

  if (!Number.isFinite(minX) || !Number.isFinite(minY)) {
    return null;
  }

  const deviceScale = zoom * scale;
  const left = Math.max(0, Math.floor((minX + scrollX) * deviceScale));
  const top = Math.max(0, Math.floor((minY + scrollY) * deviceScale));
  const right = Math.min(
    canvasWidth,
    Math.ceil((maxX + scrollX) * deviceScale),
  );
  const bottom = Math.min(
    canvasHeight,
    Math.ceil((maxY + scrollY) * deviceScale),
  );

  if (right <= left || bottom <= top) {
    return null;
  }

  return {
    x: left,
    y: top,
    width: right - left,
    height: bottom - top,
  };
};
