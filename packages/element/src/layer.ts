import { newLayerElement } from "./newElement";

import { isLayerElement } from "./typeChecks";

import type {
  ElementsMap,
  ElementsMapOrArray,
  ExcalidrawElement,
  ExcalidrawLayerElement,
  LayerBlendMode,
  LayerId,
  NonDeleted,
  NonDeletedExcalidrawElement,
} from "./types";

/**
 * Reserved id for the implicit base layer.
 *
 * Content created before layers existed has `layerId: null`, which resolves to
 * this layer. Using a deterministic id (instead of generating one on load)
 * means every collaborator resolves legacy content to the same layer without
 * having to rewrite/rebroadcast all elements.
 */
export const BASE_LAYER_ID = "layer:base" as LayerId;

export const LAYER_BLEND_MODES = [
  "source-over",
  "multiply",
  "screen",
  "overlay",
  "darken",
  "lighten",
] as const;

export const isLayerBlendMode = (value: unknown): value is LayerBlendMode =>
  typeof value === "string" &&
  (LAYER_BLEND_MODES as readonly string[]).includes(value);

export const normalizeLayerBlendMode = (value: unknown): LayerBlendMode =>
  isLayerBlendMode(value) ? value : "source-over";

export const normalizeLayerOpacity = (value: unknown): number =>
  typeof value === "number" && Number.isFinite(value)
    ? Math.min(1, Math.max(0, value))
    : 1;

export const isBaseLayerId = (layerId: LayerId | null | undefined) =>
  layerId === BASE_LAYER_ID;

/**
 * Layer id of an element, resolving the implicit base layer for legacy
 * content. Layer markers themselves have no layer (they *are* the layer).
 */
export const getElementLayerId = (element: ExcalidrawElement): LayerId => {
  return element.layerId ?? BASE_LAYER_ID;
};

export const getLayerMarker = (
  layerId: LayerId,
  elementsMap: ElementsMap,
): ExcalidrawLayerElement | null => {
  const element = elementsMap.get(layerId);
  return isLayerElement(element) ? element : null;
};

export const getLayerForElement = (
  element: ExcalidrawElement,
  elementsMap: ElementsMap,
) => getLayerMarker(getElementLayerId(element), elementsMap);

export const isLayerVisible = (
  layer: ExcalidrawLayerElement | null | undefined,
): boolean => !layer || layer.isDeleted || layer.visible;

/**
 * Whether an element participates in rendering/interaction for its layer.
 * Layer markers themselves never participate.
 */
export const isElementInVisibleLayer = (
  element: ExcalidrawElement,
  elementsMap: ElementsMap,
): boolean => {
  if (isLayerElement(element)) {
    return false;
  }
  return isLayerVisible(getLayerForElement(element, elementsMap));
};

export const isElementInLockedLayer = (
  element: ExcalidrawElement,
  elementsMap: ElementsMap,
): boolean => {
  if (isLayerElement(element)) {
    return false;
  }
  const layer = getLayerForElement(element, elementsMap);
  return !!layer && !layer.isDeleted && layer.locked;
};

/**
 * Effective lock state: a layer lock is an additional gate on top of the
 * element-level lock. It does not mutate the elements inside the layer.
 */
export const isElementEffectivelyLocked = (
  element: ExcalidrawElement,
  elementsMap: ElementsMap,
): boolean => {
  return element.locked || isElementInLockedLayer(element, elementsMap);
};

export const isElementInteractable = (
  element: ExcalidrawElement,
  elementsMap: ElementsMap,
): boolean => {
  return (
    !isLayerElement(element) &&
    isElementInVisibleLayer(element, elementsMap) &&
    !isElementEffectivelyLocked(element, elementsMap)
  );
};

function* iterateElements(
  elements: ElementsMapOrArray,
): Generator<ExcalidrawElement> {
  if (Array.isArray(elements)) {
    yield* elements;
    return;
  }
  yield* (elements as Readonly<ElementsMap>).values();
}

export const getLayers = (
  elements: ElementsMapOrArray,
): ExcalidrawLayerElement[] => {
  const layers: ExcalidrawLayerElement[] = [];
  for (const element of iterateElements(elements)) {
    if (isLayerElement(element) && !element.isDeleted) {
      layers.push(element as ExcalidrawLayerElement);
    }
  }
  return layers;
};

export const getNonDeletedLayers = (
  elements: ElementsMapOrArray,
): NonDeleted<ExcalidrawLayerElement>[] =>
  getLayers(elements) as NonDeleted<ExcalidrawLayerElement>[];

export const getLayerChildren = (
  elements: ElementsMapOrArray,
  layerId: LayerId,
  opts?: { includeDeleted?: boolean },
): ExcalidrawElement[] => {
  const children: ExcalidrawElement[] = [];
  for (const element of iterateElements(elements)) {
    if (isLayerElement(element)) {
      continue;
    }
    if (getElementLayerId(element) !== layerId) {
      continue;
    }
    if (!opts?.includeDeleted && element.isDeleted) {
      continue;
    }
    children.push(element);
  }
  return children;
};

/**
 * Counts non-deleted (by default) children per layer in a single pass over the
 * scene, avoiding a full scan per layer when rendering layer lists.
 */
export const getLayerChildCounts = (
  elements: ElementsMapOrArray,
  opts?: { includeDeleted?: boolean },
): Map<LayerId, number> => {
  const counts = new Map<LayerId, number>();
  for (const element of iterateElements(elements)) {
    if (isLayerElement(element)) {
      continue;
    }
    if (!opts?.includeDeleted && element.isDeleted) {
      continue;
    }
    const layerId = getElementLayerId(element);
    counts.set(layerId, (counts.get(layerId) ?? 0) + 1);
  }
  return counts;
};

export const getLayerChildrenInsertionIndex = (
  elements: readonly ExcalidrawElement[],
  layerId: LayerId,
): number | null => {
  if (isBaseLayerId(layerId)) {
    const marker = elements.find(
      (element) => isLayerElement(element) && element.id === BASE_LAYER_ID,
    );
    return marker ? elements.indexOf(marker) : null;
  }

  const markerIndex = elements.findIndex(
    (element) => isLayerElement(element) && element.id === layerId,
  );
  return markerIndex === -1 ? null : markerIndex;
};

export type LayerBlockRange = {
  /** index of the first child of the layer */
  start: number;
  /** index of the layer marker */
  marker: number;
};

/**
 * Contiguous range of a layer block. Layer markers are rendered/serialized
 * after their children, matching the frames ordering invariant.
 */
export const getLayerBlockRange = (
  elements: readonly ExcalidrawElement[],
  layerId: LayerId,
): LayerBlockRange | null => {
  const marker = elements.findIndex(
    (element) => isLayerElement(element) && element.id === layerId,
  );
  if (marker === -1) {
    return null;
  }

  let start = marker;
  for (let index = marker - 1; index >= 0; index--) {
    const element = elements[index];
    if (isLayerElement(element)) {
      break;
    }
    if (getElementLayerId(element) !== layerId) {
      break;
    }
    start = index;
  }

  return { start, marker };
};

export const getLayerBlock = (
  elements: readonly ExcalidrawElement[],
  layerId: LayerId,
): ExcalidrawElement[] => {
  const range = getLayerBlockRange(elements, layerId);
  return range ? elements.slice(range.start, range.marker + 1) : [];
};

const getLayerNumber = (name: string | null | undefined): number | null => {
  if (!name) {
    return null;
  }
  const match = name.match(/(\d+)\s*$/);
  return match ? Number(match[1]) : null;
};

export const getNextLayerName = (elements: ElementsMapOrArray): string => {
  let max = 0;
  for (const layer of getLayers(elements)) {
    max = Math.max(max, getLayerNumber(layer.name) ?? 0);
  }
  return `Layer ${max + 1}`;
};

export const createLayerMarker = (
  elements: ElementsMapOrArray,
  opts?: { name?: string; id?: string },
): ExcalidrawLayerElement => {
  const layer = newLayerElement({
    name: opts?.name ?? getNextLayerName(elements),
  });
  return opts?.id ? { ...layer, id: opts.id } : layer;
};

/**
 * Makes the implicit base layer explicit.
 *
 * Legacy elements have `layerId: null`. They are assigned the reserved
 * `BASE_LAYER_ID` (without bumping versions, so this is not treated as a user
 * edit / rebroadcast) and a base marker is inserted after the last legacy
 * element. This keeps the base layer below layers created later.
 */
export const materializeBaseLayer = (
  elements: readonly ExcalidrawElement[],
): {
  elements: readonly ExcalidrawElement[];
  marker: ExcalidrawLayerElement | null;
} => {
  const existingMarker = elements.find(
    (element) => isLayerElement(element) && element.id === BASE_LAYER_ID,
  ) as ExcalidrawLayerElement | undefined;

  if (existingMarker) {
    return { elements, marker: existingMarker };
  }

  const lastBaseIndex = elements.reduce((last, element, index) => {
    if (isLayerElement(element)) {
      return last;
    }
    return element.layerId == null ? index : last;
  }, -1);

  if (lastBaseIndex === -1) {
    return { elements, marker: null };
  }

  const marker = createLayerMarker(elements, {
    id: BASE_LAYER_ID,
    name: "Base",
  });

  const nextElements = elements.map((element) => {
    if (isLayerElement(element) || element.layerId != null) {
      return element;
    }
    return { ...element, layerId: BASE_LAYER_ID };
  });

  nextElements.splice(lastBaseIndex + 1, 0, marker);

  return { elements: nextElements, marker };
};

/**
 * Reorders a layer block to the given index in the layer stack (bottom-to-top).
 * Returns the same array when the layer is unknown or the target is invalid.
 */
export const moveLayerToIndex = (
  elements: readonly ExcalidrawElement[],
  layerId: LayerId,
  targetIndex: number,
): readonly ExcalidrawElement[] => {
  const layers = getLayers(elements);
  const index = layers.findIndex((layer) => layer.id === layerId);

  if (
    index === -1 ||
    targetIndex < 0 ||
    targetIndex >= layers.length ||
    targetIndex === index
  ) {
    return elements;
  }

  const range = getLayerBlockRange(elements, layerId);
  if (!range) {
    return elements;
  }

  const block = elements.slice(range.start, range.marker + 1);
  const rest = [
    ...elements.slice(0, range.start),
    ...elements.slice(range.marker + 1),
  ];

  const targetLayerId = layers[targetIndex].id as LayerId;
  const targetRange = getLayerBlockRange(rest, targetLayerId);
  if (!targetRange) {
    return elements;
  }

  const insertionIndex =
    targetIndex > index ? targetRange.marker + 1 : targetRange.start;

  return [
    ...rest.slice(0, insertionIndex),
    ...block,
    ...rest.slice(insertionIndex),
  ];
};

/**
 * Reorders a layer block one step up (later in the array = on top) or down.
 * Returns the same array when the layer is unknown or already at the edge.
 */
export const moveLayer = (
  elements: readonly ExcalidrawElement[],
  layerId: LayerId,
  direction: "up" | "down",
): readonly ExcalidrawElement[] => {
  const layers = getLayers(elements);
  const index = layers.findIndex((layer) => layer.id === layerId);
  const targetIndex = index + (direction === "up" ? 1 : -1);

  return moveLayerToIndex(elements, layerId, targetIndex);
};

/**
 * Reorders selected elements into the target layer block, preserving their
 * relative order. Elements that are already in the target layer keep their
 * position. Returns `null` when there is no explicit target block.
 */
export const moveElementsToLayer = <T extends ExcalidrawElement>(
  elements: readonly T[],
  movingElementIds: ReadonlySet<T["id"]>,
  targetLayerId: LayerId,
): readonly T[] | null => {
  const targetRange = getLayerBlockRange(elements, targetLayerId);
  if (!targetRange) {
    return null;
  }

  const moving = elements.filter((element) => movingElementIds.has(element.id));
  if (!moving.length) {
    return elements;
  }

  const rest = elements.filter((element) => !movingElementIds.has(element.id));
  const targetRangeInRest = getLayerBlockRange(rest, targetLayerId);
  if (!targetRangeInRest) {
    return null;
  }

  // insert at the top of the target layer (just before its marker)
  const insertionIndex = targetRangeInRest.marker;
  const moved = moving.map((element) => ({
    ...element,
    layerId: targetLayerId,
  })) as T[];

  return [
    ...rest.slice(0, insertionIndex),
    ...moved,
    ...rest.slice(insertionIndex),
  ];
};

export const isLayerElementEmpty = (
  elements: ElementsMapOrArray,
  layerId: LayerId,
) =>
  getLayerChildren(elements, layerId, { includeDeleted: false }).length === 0;

/**
 * Items that should participate in selection/visibility checks but not be
 * treated as content.
 */
export const isLayerMarker = (element: ExcalidrawElement) =>
  isLayerElement(element);

export const getVisibleLayerElements = (
  elements: readonly NonDeletedExcalidrawElement[],
  elementsMap: ElementsMap,
): NonDeletedExcalidrawElement[] =>
  elements.filter(
    (element) =>
      !isLayerElement(element) && isElementInVisibleLayer(element, elementsMap),
  );

/**
 * Elements that should participate in interaction (rendering, hit-testing,
 * snapping, binding, selection). Layer markers and content of hidden layers
 * are excluded.
 */
export const filterInteractableElements = <T extends ExcalidrawElement>(
  elements: readonly T[],
  elementsMap: ElementsMap,
): T[] =>
  elements.filter(
    (element) =>
      !isLayerElement(element) && isElementInVisibleLayer(element, elementsMap),
  );
