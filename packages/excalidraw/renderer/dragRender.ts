import { toBrandedType } from "@excalidraw/common";

import {
  getBoundTextElement,
  getContainerElement,
  getElementLayerId,
  getLayerMarker,
  isFrameLikeElement,
  isIframeLikeElement,
  isLayerElement,
  isTextElement,
} from "@excalidraw/element";

import type {
  ElementsMap,
  NonDeletedExcalidrawElement,
  NonDeletedSceneElementsMap,
} from "@excalidraw/element/types";

import type { RenderableElementsMap } from "../scene/types";
import type { StaticCanvasAppState } from "../types";

/**
 * The static canvas can stay untouched while elements are being dragged if
 * those elements are drawn on the interactive canvas instead. This snapshot
 * holds the last static render inputs so repeated drag frames reuse their
 * identities and `StaticCanvas` skips rendering.
 */
export type DragRenderFrame = {
  staticElementsMap: RenderableElementsMap;
  staticAllElementsMap: NonDeletedSceneElementsMap;
  staticVisibleElements: readonly NonDeletedExcalidrawElement[];
  staticCanvasNonce: string;
  /** null when the drag overlay optimization is not applicable */
  draggedElements: readonly NonDeletedExcalidrawElement[] | null;
};

type DragRenderSnapshot = {
  key: string;
  elementStates: Map<
    string,
    {
      element: NonDeletedExcalidrawElement;
      versionNonce: number;
      renderable: boolean;
    }
  >;
  frame: DragRenderFrame;
};

export type DragRenderInput = {
  dragging: boolean;
  selectedElements: readonly NonDeletedExcalidrawElement[];
  /** live, viewport-culled elements (with render overrides applied) */
  visibleElements: readonly NonDeletedExcalidrawElement[];
  elementsMap: RenderableElementsMap;
  allElementsMap: NonDeletedSceneElementsMap;
  canvasNonce: string;
  appState: StaticCanvasAppState;
};

const getDraggedElementIds = (
  selectedElements: readonly NonDeletedExcalidrawElement[],
  elementsMap: ElementsMap,
): Set<string> => {
  const ids = new Set<string>();
  for (const element of selectedElements) {
    ids.add(element.id);

    const boundTextElement = getBoundTextElement(element, elementsMap);
    if (boundTextElement) {
      ids.add(boundTextElement.id);
    }

    if (isTextElement(element) && element.containerId) {
      const container = getContainerElement(element, elementsMap);
      if (container) {
        ids.add(container.id);
        const containerBoundText = getBoundTextElement(container, elementsMap);
        if (containerBoundText) {
          ids.add(containerBoundText.id);
        }
      }
    }
  }
  return ids;
};

/**
 * Whether the dragged selection can be painted on the interactive canvas
 * without changing compositing semantics. Frames move their children and
 * require document ordering updates; iframe-like elements are DOM overlays;
 * layers with opacity or blend must composite as a whole.
 */
const canRenderOnInteractiveCanvas = (
  draggedElements: readonly NonDeletedExcalidrawElement[],
  elementsMap: ElementsMap,
) => {
  if (!draggedElements.length) {
    return false;
  }
  return draggedElements.every((element) => {
    if (
      isFrameLikeElement(element) ||
      isIframeLikeElement(element) ||
      isLayerElement(element)
    ) {
      return false;
    }
    const layer = getLayerMarker(getElementLayerId(element), elementsMap);
    return (
      !layer ||
      layer.isDeleted ||
      (layer.opacity >= 1 && layer.blendMode === "source-over")
    );
  });
};

const getViewportKey = (appState: StaticCanvasAppState) =>
  [
    appState.zoom.value,
    appState.scrollX,
    appState.scrollY,
    appState.width,
    appState.height,
    appState.offsetLeft,
    appState.offsetTop,
  ].join("|");

export class DragRenderCache {
  private snapshot: DragRenderSnapshot | null = null;

  public reset = () => {
    this.snapshot = null;
  };

  /**
   * Returns the static render inputs for this frame. While dragging, dragged
   * elements are withheld from the static scene and returned separately for
   * the interactive canvas. The snapshot identities are reused as long as no
   * other scene/viewport input changed.
   */
  public resolve = ({
    dragging,
    selectedElements,
    visibleElements,
    elementsMap,
    allElementsMap,
    canvasNonce,
    appState,
  }: DragRenderInput): DragRenderFrame => {
    const liveFrame: DragRenderFrame = {
      staticElementsMap: elementsMap,
      staticAllElementsMap: allElementsMap,
      staticVisibleElements: visibleElements,
      staticCanvasNonce: canvasNonce,
      draggedElements: null,
    };

    if (!dragging || !selectedElements.length) {
      this.snapshot = null;
      return liveFrame;
    }

    const draggedIds = getDraggedElementIds(selectedElements, allElementsMap);
    const draggedElements: NonDeletedExcalidrawElement[] = [];
    for (const element of elementsMap.values()) {
      if (draggedIds.has(element.id)) {
        draggedElements.push(element);
      }
    }

    if (!canRenderOnInteractiveCanvas(draggedElements, allElementsMap)) {
      this.snapshot = null;
      return liveFrame;
    }

    const key = [
      getViewportKey(appState),
      [...draggedIds].sort().join(","),
    ].join("|");

    const snapshot = this.snapshot;
    if (
      snapshot &&
      snapshot.key === key &&
      snapshot.frame.draggedElements?.length === draggedElements.length &&
      this.matchesStaticVisible(
        snapshot.frame.staticVisibleElements,
        visibleElements,
        draggedIds,
      ) &&
      this.isSnapshotFresh(snapshot, draggedIds, elementsMap, allElementsMap)
    ) {
      const cachedDragged = snapshot.frame.draggedElements;
      if (
        cachedDragged &&
        cachedDragged.some(
          (element, index) => element !== draggedElements[index],
        )
      ) {
        // The scene replaced a dragged element object without changing the
        // static inputs; keep the static snapshot and refresh the live list.
        snapshot.frame = { ...snapshot.frame, draggedElements };
      }
      return snapshot.frame;
    }

    const staticElementsMap = toBrandedType<RenderableElementsMap>(
      new Map(elementsMap),
    );
    const staticAllElementsMap = toBrandedType<NonDeletedSceneElementsMap>(
      new Map(allElementsMap),
    );
    for (const id of draggedIds) {
      staticElementsMap.delete(id as never);
      staticAllElementsMap.delete(id as never);
    }

    const frame: DragRenderFrame = {
      staticElementsMap,
      staticAllElementsMap,
      staticVisibleElements: visibleElements.filter(
        (element) => !draggedIds.has(element.id),
      ),
      staticCanvasNonce: canvasNonce,
      draggedElements,
    };

    const elementStates: DragRenderSnapshot["elementStates"] = new Map();
    for (const element of allElementsMap.values()) {
      if (draggedIds.has(element.id)) {
        continue;
      }
      elementStates.set(element.id, {
        element,
        versionNonce: element.versionNonce,
        renderable: elementsMap.has(element.id),
      });
    }

    this.snapshot = { key, elementStates, frame };
    return frame;
  };

  private isSnapshotFresh(
    snapshot: DragRenderSnapshot,
    draggedIds: ReadonlySet<string>,
    elementsMap: RenderableElementsMap,
    allElementsMap: NonDeletedSceneElementsMap,
  ) {
    let nonDraggedCount = 0;
    for (const element of allElementsMap.values()) {
      if (draggedIds.has(element.id)) {
        continue;
      }
      nonDraggedCount++;
      const state = snapshot.elementStates.get(element.id);
      if (
        !state ||
        state.element !== element ||
        state.versionNonce !== element.versionNonce ||
        state.renderable !== elementsMap.has(element.id)
      ) {
        return false;
      }
    }
    return nonDraggedCount === snapshot.elementStates.size;
  }

  private matchesStaticVisible(
    snapshotVisible: readonly NonDeletedExcalidrawElement[],
    liveVisible: readonly NonDeletedExcalidrawElement[],
    draggedIds: ReadonlySet<string>,
  ) {
    let index = 0;
    for (const element of liveVisible) {
      if (draggedIds.has(element.id)) {
        continue;
      }
      if (snapshotVisible[index] !== element) {
        return false;
      }
      index++;
    }
    return index === snapshotVisible.length;
  }
}
