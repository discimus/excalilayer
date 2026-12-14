import { clamp } from "@excalidraw/math";
import { MIN_ZOOM, viewportCoordsToSceneCoords } from "@excalidraw/common";
import {
  getCommonBounds,
  isElementInVisibleLayer,
  isLayerElement,
} from "@excalidraw/element";

import type { Bounds } from "@excalidraw/common";
import type {
  ElementsMap,
  ExcalidrawElement,
  NonDeletedExcalidrawElement,
} from "@excalidraw/element/types";

import {
  getViewportForZoomWithScrollConstraints,
  getZoomForWheelDelta,
} from "../../viewport";

import type { AppState } from "../../types";

export type ScenePoint = { x: number; y: number };

export type MiniMapTransform = {
  scale: number;
  offsetX: number;
  offsetY: number;
  bounds: Bounds;
};

export type MiniMapViewportRect = {
  left: number;
  top: number;
  width: number;
  height: number;
  outside: "left" | "right" | "up" | "down" | null;
  raw: {
    left: number;
    top: number;
    right: number;
    bottom: number;
  };
};

/**
 * Elements that participate in the minimap. Hidden layers (and, in the
 * future, inactive boards) are excluded, just like on the main canvas.
 */
export const getMiniMapElements = (
  elements: readonly NonDeletedExcalidrawElement[],
  elementsMap: ElementsMap,
): NonDeletedExcalidrawElement[] =>
  elements.filter(
    (element) =>
      !isLayerElement(element) && isElementInVisibleLayer(element, elementsMap),
  );

export const getMiniMapBounds = (
  elements: readonly ExcalidrawElement[],
  elementsMap: ElementsMap,
): Bounds | null => {
  if (!elements.length) {
    return null;
  }

  const bounds = getCommonBounds(elements, elementsMap);
  const width = bounds[2] - bounds[0];
  const height = bounds[3] - bounds[1];

  if (!Number.isFinite(width) || !Number.isFinite(height)) {
    return null;
  }

  if (width <= 0 && height <= 0) {
    return null;
  }

  return bounds;
};

export const getMiniMapTransform = ({
  bounds,
  width,
  height,
  padding,
}: {
  bounds: Bounds;
  width: number;
  height: number;
  padding: number;
}): MiniMapTransform => {
  const contentWidth = Math.max(bounds[2] - bounds[0], 0.0001);
  const contentHeight = Math.max(bounds[3] - bounds[1], 0.0001);
  const availableWidth = Math.max(width - padding * 2, 1);
  const availableHeight = Math.max(height - padding * 2, 1);
  const scale = Math.min(
    availableWidth / contentWidth,
    availableHeight / contentHeight,
  );
  const safeScale = Number.isFinite(scale) && scale > 0 ? scale : 1;

  return {
    scale: safeScale,
    offsetX: (width - contentWidth * safeScale) / 2,
    offsetY: (height - contentHeight * safeScale) / 2,
    bounds,
  };
};

export const sceneToMiniMap = (
  point: { x: number; y: number },
  transform: MiniMapTransform,
) => ({
  x: transform.offsetX + (point.x - transform.bounds[0]) * transform.scale,
  y: transform.offsetY + (point.y - transform.bounds[1]) * transform.scale,
});

export const sceneBoundsToMiniMap = (
  bounds: Bounds,
  transform: MiniMapTransform,
) => {
  const topLeft = sceneToMiniMap({ x: bounds[0], y: bounds[1] }, transform);
  const bottomRight = sceneToMiniMap({ x: bounds[2], y: bounds[3] }, transform);
  return {
    left: Math.min(topLeft.x, bottomRight.x),
    top: Math.min(topLeft.y, bottomRight.y),
    right: Math.max(topLeft.x, bottomRight.x),
    bottom: Math.max(topLeft.y, bottomRight.y),
  };
};

export const miniMapToScene = (
  point: { x: number; y: number },
  transform: MiniMapTransform,
) => ({
  x: (point.x - transform.offsetX) / transform.scale + transform.bounds[0],
  y: (point.y - transform.offsetY) / transform.scale + transform.bounds[1],
});

export const getViewportSceneBounds = (
  appState: Pick<
    AppState,
    | "width"
    | "height"
    | "offsetLeft"
    | "offsetTop"
    | "scrollX"
    | "scrollY"
    | "zoom"
  >,
): Bounds => {
  const topLeft = viewportCoordsToSceneCoords(
    {
      clientX: appState.offsetLeft,
      clientY: appState.offsetTop,
    },
    appState,
  );
  const bottomRight = viewportCoordsToSceneCoords(
    {
      clientX: appState.offsetLeft + appState.width,
      clientY: appState.offsetTop + appState.height,
    },
    appState,
  );

  return [topLeft.x, topLeft.y, bottomRight.x, bottomRight.y];
};

export const getViewportMiniMapRect = ({
  appState,
  transform,
  width,
  height,
}: {
  appState: Parameters<typeof getViewportSceneBounds>[0];
  transform: MiniMapTransform;
  width: number;
  height: number;
}): MiniMapViewportRect => {
  const raw = sceneBoundsToMiniMap(getViewportSceneBounds(appState), transform);
  const left = clamp(raw.left, 0, width);
  const top = clamp(raw.top, 0, height);
  const right = clamp(raw.right, 0, width);
  const bottom = clamp(raw.bottom, 0, height);

  const outside =
    raw.right < 0
      ? "left"
      : raw.left > width
      ? "right"
      : raw.bottom < 0
      ? "up"
      : raw.top > height
      ? "down"
      : null;

  return {
    left,
    top,
    // Keep the viewport visible even when it is tiny at the current zoom.
    width: Math.max(right - left, 2),
    height: Math.max(bottom - top, 2),
    outside,
    raw,
  };
};

/** Scene point at the center of the current viewport. */
export const getViewportSceneCenter = (
  appState: Parameters<typeof getViewportSceneBounds>[0],
): ScenePoint => {
  const [left, top, right, bottom] = getViewportSceneBounds(appState);
  return {
    x: (left + right) / 2,
    y: (top + bottom) / 2,
  };
};

/** Clamps a scene point to the content bounds before centering the viewport. */
export const clampScenePointToBounds = (
  point: { x: number; y: number },
  bounds: Bounds,
) => ({
  x: clamp(point.x, bounds[0], bounds[2]),
  y: clamp(point.y, bounds[1], bounds[3]),
});

/**
 * Converts a pointer delta on the minimap (minimap px) into a scene delta.
 */
export const getMiniMapDragDelta = ({
  dx,
  dy,
  transform,
}: {
  dx: number;
  dy: number;
  transform: MiniMapTransform;
}): ScenePoint => ({
  x: dx / transform.scale,
  y: dy / transform.scale,
});

/**
 * Moves `current` toward `target` by an exponential ease whose strength
 * depends on the elapsed time, so the motion is independent of frame rate.
 * After `tauMs` the remaining distance is about 37% of the starting one.
 */
export const smoothTowards = (
  current: ScenePoint,
  target: ScenePoint,
  elapsedMs: number,
  tauMs: number,
): ScenePoint => {
  if (elapsedMs <= 0) {
    return current;
  }
  const t = 1 - Math.exp(-elapsedMs / tauMs);
  return {
    x: current.x + (target.x - current.x) * t,
    y: current.y + (target.y - current.y) * t,
  };
};

/** Scroll that places the given scene point at the center of the canvas. */
export const getScrollForSceneCenter = (
  point: ScenePoint,
  appState: Pick<AppState, "width" | "height" | "zoom">,
) => ({
  scrollX: appState.width / appState.zoom.value / 2 - point.x,
  scrollY: appState.height / appState.zoom.value / 2 - point.y,
});

/**
 * Wheel zoom over the minimap: keeps the current viewport center anchored
 * while zooming, reusing the canvas wheel curve and respecting any zoom lock.
 * Returns `null` when the delta doesn't change the zoom.
 */
export const getMiniMapZoomUpdate = ({
  deltaY,
  appState,
}: {
  deltaY: number;
  appState: AppState;
}) => {
  if (!deltaY) {
    return null;
  }

  const minZoom = appState.scrollConstraints?.lockZoom
    ? appState.scrollConstraints.zoom
    : MIN_ZOOM;
  const nextZoom = getZoomForWheelDelta({
    deltaY,
    zoom: appState.zoom.value,
    minZoom,
  });

  if (nextZoom === appState.zoom.value) {
    return null;
  }

  return {
    ...getViewportForZoomWithScrollConstraints(
      {
        viewportX: appState.offsetLeft + appState.width / 2,
        viewportY: appState.offsetTop + appState.height / 2,
        nextZoom,
      },
      appState,
    ),
    shouldCacheIgnoreZoom: true,
  };
};

export const getViewportRectForCenter = (
  point: { x: number; y: number },
  appState: Pick<AppState, "width" | "height" | "zoom">,
) => {
  const width = appState.width / appState.zoom.value;
  const height = appState.height / appState.zoom.value;

  return {
    x: point.x - width / 2,
    y: point.y - height / 2,
    width,
    height,
  };
};
