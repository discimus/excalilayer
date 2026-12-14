import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import React from "react";

import clsx from "clsx";

import { getFeatureFlag } from "@excalidraw/common";
import { clamp } from "@excalidraw/math";

import { t } from "../../i18n";
import { withBatchedUpdates } from "../../reactUtils";

import { useApp, useEditorInterface, useExcalidrawAppState } from "../App";
import { collapseDownIcon, minimapIcon } from "../icons";

import { MiniMapCenterAnimator } from "./centerAnimator";
import {
  clampScenePointToBounds,
  getMiniMapDragDelta,
  getMiniMapBounds,
  getMiniMapElements,
  getMiniMapTransform,
  getMiniMapZoomUpdate,
  getScrollForSceneCenter,
  getViewportMiniMapRect,
  getViewportRectForCenter,
  getViewportSceneCenter,
  miniMapToScene,
} from "./helpers";
import { renderMiniMapElements } from "./render";
import { useMinimapZoomPreference } from "./state";

import "./MiniMap.scss";

import type { ScenePoint } from "./helpers";

const MINIMAP_WIDTH = 220;
const MINIMAP_HEIGHT = 150;
const MINIMAP_PADDING = 8;

type DragState =
  | { pointerId: number; mode: "follow-pointer" }
  | {
      pointerId: number;
      mode: "move-viewport";
      startClientX: number;
      startClientY: number;
      startCenter: ScenePoint;
    };

export const MiniMap = () => {
  const app = useApp();
  const appState = useExcalidrawAppState();
  const editorInterface = useEditorInterface();
  const [minimapZoomEnabled] = useMinimapZoomPreference();
  const [collapsed, setCollapsed] = useState(false);
  const [snapshotUrl, setSnapshotUrl] = useState<string | null>(null);
  const mapRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragState | null>(null);

  const centerAnimator = useMemo(
    () =>
      new MiniMapCenterAnimator(
        {
          request: (callback) =>
            app.ownerWindow.requestAnimationFrame(callback),
          cancel: (id) => app.ownerWindow.cancelAnimationFrame(id),
        },
        (point) =>
          app.viewport.translate((state) =>
            state.width && state.height
              ? getScrollForSceneCenter(point, state)
              : null,
          ),
      ),
    [app],
  );

  useEffect(() => () => centerAnimator.dispose(), [centerAnimator]);

  const sceneNonce = app.scene.getSceneNonce();
  const elementsMap = app.scene.getNonDeletedElementsMap();
  const isActivelyEditing = !!(
    appState.newElement ||
    appState.multiElement ||
    appState.selectedElementsAreBeingDragged ||
    appState.resizingElement
  );

  const elements = useMemo(
    () =>
      getMiniMapElements(
        app.scene.getNonDeletedElements(),
        app.scene.getNonDeletedElementsMap(),
      ),
    // `sceneNonce` is the invalidation key for element content.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [app, sceneNonce],
  );

  const bounds = useMemo(
    () => getMiniMapBounds(elements, elementsMap),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [elements, elementsMap, sceneNonce],
  );

  const transform = useMemo(
    () =>
      bounds
        ? getMiniMapTransform({
            bounds,
            width: MINIMAP_WIDTH,
            height: MINIMAP_HEIGHT,
            padding: MINIMAP_PADDING,
          })
        : null,
    [bounds],
  );

  useEffect(() => {
    if (collapsed) {
      return;
    }

    if (!bounds || !transform) {
      setSnapshotUrl(null);
      return;
    }

    if (isActivelyEditing) {
      return;
    }

    const canvas = app.ownerDocument.createElement("canvas");
    const dpr = app.ownerWindow.devicePixelRatio || 1;
    canvas.width = Math.round(MINIMAP_WIDTH * dpr);
    canvas.height = Math.round(MINIMAP_HEIGHT * dpr);

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return;
    }

    ctx.scale(dpr, dpr);
    renderMiniMapElements({
      ctx,
      elements,
      elementsMap,
      transform,
      theme: appState.theme,
    });

    try {
      setSnapshotUrl(canvas.toDataURL());
    } catch {
      // Canvas serialization can fail in restricted environments; keep the
      // previous snapshot rather than breaking the editor.
    }
  }, [
    app,
    appState.theme,
    bounds,
    collapsed,
    elements,
    elementsMap,
    isActivelyEditing,
    transform,
  ]);

  const getScenePointAt = useCallback(
    (clientX: number, clientY: number): ScenePoint | null => {
      const map = mapRef.current;
      if (!map || !transform) {
        return null;
      }

      const rect = map.getBoundingClientRect();
      if (!rect.width || !rect.height) {
        return null;
      }

      const miniPoint = {
        x: clamp(
          ((clientX - rect.left) / rect.width) * MINIMAP_WIDTH,
          0,
          MINIMAP_WIDTH,
        ),
        y: clamp(
          ((clientY - rect.top) / rect.height) * MINIMAP_HEIGHT,
          0,
          MINIMAP_HEIGHT,
        ),
      };

      return clampScenePointToBounds(
        miniMapToScene(miniPoint, transform),
        transform.bounds,
      );
    },
    [transform],
  );

  const centerViewportAt = useCallback(
    (scenePoint: ScenePoint) => {
      if (!appState.width || !appState.height) {
        return;
      }

      app.viewport.setViewport({
        target: getViewportRectForCenter(scenePoint, appState),
        fit: "none",
        animation: false,
      });
    },
    [app.viewport, appState],
  );

  const handlePointerDown = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (event.button !== 0) {
        return;
      }
      event.preventDefault();

      const scenePoint = getScenePointAt(event.clientX, event.clientY);
      if (!scenePoint) {
        return;
      }

      const pointerId = event.pointerId;
      const target = event.target as {
        closest?: (selector: string) => Element | null;
      } | null;
      const grabbedViewport = !!target?.closest?.(".minimap__viewport");

      if (grabbedViewport) {
        // Grabbing the viewport rectangle drags it relative to the pointer
        // without jumping it first.
        const center = getViewportSceneCenter(appState);
        dragRef.current = {
          pointerId,
          mode: "move-viewport",
          startClientX: event.clientX,
          startClientY: event.clientY,
          startCenter: center,
        };
        centerAnimator.sync(center);
      } else {
        dragRef.current = { pointerId, mode: "follow-pointer" };
        centerViewportAt(scenePoint);
        centerAnimator.sync(scenePoint);
      }

      try {
        if (event.currentTarget.setPointerCapture) {
          event.currentTarget.setPointerCapture(pointerId);
        }
      } catch {
        // Pointer capture can fail for a pointer that already ended.
      }
    },
    [appState, centerAnimator, centerViewportAt, getScenePointAt],
  );

  const handlePointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;
      if (!drag) {
        return;
      }
      event.preventDefault();

      if (drag.mode === "move-viewport") {
        const map = mapRef.current;
        if (!map || !transform) {
          return;
        }
        const rect = map.getBoundingClientRect();
        if (!rect.width || !rect.height) {
          return;
        }
        const delta = getMiniMapDragDelta({
          dx:
            ((event.clientX - drag.startClientX) * MINIMAP_WIDTH) / rect.width,
          dy:
            ((event.clientY - drag.startClientY) * MINIMAP_HEIGHT) /
            rect.height,
          transform,
        });
        centerAnimator.glideTo(
          clampScenePointToBounds(
            {
              x: drag.startCenter.x + delta.x,
              y: drag.startCenter.y + delta.y,
            },
            transform.bounds,
          ),
        );
        return;
      }

      // Absolute: the goal is the scene point under the pointer, so the glide
      // ends where the pointer is, just lagging it by the smoothing time.
      const scenePoint = getScenePointAt(event.clientX, event.clientY);
      if (scenePoint) {
        centerAnimator.glideTo(scenePoint);
      }
    },
    [centerAnimator, getScenePointAt, transform],
  );

  // The glide keeps settling after release; only the pointer ends here.
  const stopDragging = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;
      if (!drag) {
        return;
      }
      dragRef.current = null;
      if (event.currentTarget.hasPointerCapture?.(drag.pointerId)) {
        event.currentTarget.releasePointerCapture(drag.pointerId);
      }
    },
    [],
  );

  useEffect(() => {
    const map = mapRef.current;
    if (!map) {
      return;
    }

    // React registers `onWheel` as a passive root listener, so
    // `preventDefault()` there is a no-op. The minimap consumes the gesture,
    // so the listener has to be native and non-passive.
    const handleWheel = withBatchedUpdates((event: WheelEvent) => {
      const deltaY = event.deltaY;
      if (!app.isNavigationEnabled() || !minimapZoomEnabled || !deltaY) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();

      // A minimap drag or a canvas pan owns the viewport meanwhile.
      if (dragRef.current || app.pan.isActive()) {
        return;
      }

      app.viewport.translate((state) =>
        getMiniMapZoomUpdate({ deltaY, appState: state }),
      );
      app.resetShouldCacheIgnoreZoomDebounced();
    });

    map.addEventListener("wheel", handleWheel, { passive: false });

    return () => map.removeEventListener("wheel", handleWheel);
  }, [app, collapsed, minimapZoomEnabled]);

  if (!getFeatureFlag("MINIMAP") || editorInterface.formFactor === "phone") {
    return null;
  }

  const viewport = transform
    ? getViewportMiniMapRect({
        appState,
        transform,
        width: MINIMAP_WIDTH,
        height: MINIMAP_HEIGHT,
      })
    : null;

  const percentX = (value: number) => `${(value / MINIMAP_WIDTH) * 100}%`;
  const percentY = (value: number) => `${(value / MINIMAP_HEIGHT) * 100}%`;

  const getOutsideIndicatorStyle = () => {
    if (!viewport?.outside) {
      return null;
    }
    const centerX = percentX(
      clamp(viewport.left + viewport.width / 2, 0, MINIMAP_WIDTH),
    );
    const centerY = percentY(
      clamp(viewport.top + viewport.height / 2, 0, MINIMAP_HEIGHT),
    );

    switch (viewport.outside) {
      case "left":
        return { left: "5%", top: centerY };
      case "right":
        return { left: "95%", top: centerY };
      case "up":
        return { left: centerX, top: "5%" };
      case "down":
        return { left: centerX, top: "95%" };
      default:
        return null;
    }
  };

  const outsideIndicatorStyle = getOutsideIndicatorStyle();

  if (collapsed) {
    return (
      <div className="minimap minimap--collapsed">
        <button
          type="button"
          className="minimap__expand"
          onClick={() => setCollapsed(false)}
          title={t("minimap.expand")}
          aria-label={t("minimap.expand")}
          aria-expanded={false}
        >
          {minimapIcon}
        </button>
      </div>
    );
  }

  return (
    <div
      className="minimap"
      data-testid="minimap"
      role="region"
      aria-label={t("minimap.title")}
    >
      <div className="minimap__header">
        <span className="minimap__title">{t("minimap.title")}</span>
        <button
          type="button"
          className="minimap__collapse"
          onClick={() => setCollapsed(true)}
          title={t("minimap.collapse")}
          aria-label={t("minimap.collapse")}
          aria-expanded={true}
        >
          {collapseDownIcon}
        </button>
      </div>

      <div
        ref={mapRef}
        className="minimap__map"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={stopDragging}
        onPointerCancel={stopDragging}
      >
        {snapshotUrl && (
          <img
            className="minimap__canvas"
            src={snapshotUrl}
            alt=""
            aria-hidden="true"
            draggable={false}
          />
        )}

        {!bounds && <div className="minimap__empty">{t("minimap.empty")}</div>}

        {viewport && (
          <>
            <div
              className={clsx("minimap__viewport", {
                "minimap__viewport--outside": viewport.outside,
              })}
              style={{
                left: percentX(viewport.left),
                top: percentY(viewport.top),
                width: percentX(viewport.width),
                height: percentY(viewport.height),
              }}
              title={viewport.outside ? t("minimap.outside") : undefined}
            />
            {viewport.outside && outsideIndicatorStyle && (
              <span
                className={clsx(
                  "minimap__outside",
                  `minimap__outside--${viewport.outside}`,
                )}
                style={outsideIndicatorStyle}
                aria-hidden="true"
              />
            )}
          </>
        )}
      </div>
    </div>
  );
};
