import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";

import {
  CaptureUpdateAction,
  BASE_LAYER_ID,
  LAYER_BLEND_MODES,
  createLayerMarker,
  duplicateElements,
  fixBindingsAfterDeletion,
  getLayerChildCounts,
  getLayerChildren,
  isBaseLayerId,
  isLayerElement,
  materializeBaseLayer,
  moveElementsToLayer,
  moveLayer,
  moveLayerToIndex,
  newElementWith,
} from "@excalidraw/element";

import type {
  ExcalidrawElement,
  ExcalidrawLayerElement,
  LayerBlendMode,
  LayerId,
} from "@excalidraw/element/types";

import { useAtom } from "../../editor-jotai";
import { activeLayerIdAtom } from "../../layers/activeLayer";
import { t } from "../../i18n";

import { useApp, useExcalidrawAPI, useExcalidrawAppState } from "../App";
import {
  ArrowIcon,
  ArrowRightIcon,
  DuplicateIcon,
  LockedIcon,
  PlusIcon,
  TrashIcon,
  UnlockedIcon,
  collapseDownIcon,
  collapseUpIcon,
  eyeClosedIcon,
  eyeIcon,
  layersIcon,
} from "../icons";

import "./LayersPanel.scss";

const getLayerName = (layer: ExcalidrawLayerElement) =>
  layer.name?.trim() || "Layer";

const getBlendModeLabel = (mode: LayerBlendMode) => {
  switch (mode) {
    case "multiply":
      return t("layers.blendMode_multiply");
    case "screen":
      return t("layers.blendMode_screen");
    case "overlay":
      return t("layers.blendMode_overlay");
    case "darken":
      return t("layers.blendMode_darken");
    case "lighten":
      return t("layers.blendMode_lighten");
    case "source-over":
    default:
      return t("layers.blendMode_normal");
  }
};

export const LayersPanel = () => {
  const app = useApp();
  const excalidrawAPI = useExcalidrawAPI();
  const appState = useExcalidrawAppState();
  const [activeLayerId, setActiveLayerId] = useAtom(activeLayerIdAtom);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [draggingLayerId, setDraggingLayerId] = useState<string | null>(null);
  const [, forceRender] = useState(0);
  const renameInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const unsubscribe = app.scene.onUpdate(() => {
      forceRender((value) => value + 1);
    });
    return () => {
      try {
        unsubscribe();
      } catch {
        // Scene may have been destroyed before React cleanup runs.
      }
    };
  }, [app]);

  useEffect(() => {
    const selectedIds = Object.keys(appState.selectedElementIds);
    if (selectedIds.length !== 1) {
      return;
    }
    const element = app.scene.getNonDeletedElement(selectedIds[0]);
    if (element && !isLayerElement(element) && element.layerId) {
      setActiveLayerId(element.layerId);
    }
  }, [app, appState.selectedElementIds, setActiveLayerId]);

  useEffect(() => {
    if (renamingId && renameInputRef.current) {
      renameInputRef.current.focus();
      renameInputRef.current.select();
    }
  }, [renamingId]);

  const elements = app.scene.getElementsIncludingDeleted();
  const layers = useMemo(
    () => [...app.scene.getNonDeletedLayers()].reverse(),
    // sceneNonce changes on every scene update
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [app, app.scene.getSceneNonce()],
  );

  const baseElements = useMemo(
    () =>
      app.scene
        .getNonDeletedElements()
        .filter((element) => !isLayerElement(element) && !element.layerId),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [app, app.scene.getSceneNonce()],
  );

  const layerChildCounts = useMemo(
    () => getLayerChildCounts(app.scene.getElementsIncludingDeleted()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [app, app.scene.getSceneNonce()],
  );

  const selectedElements = app.scene.getSelectedElements({
    selectedElementIds: appState.selectedElementIds,
    includeBoundTextElement: true,
    includeElementsInFrames: true,
  });
  const hasSelection = selectedElements.length > 0;

  const captureElements = useCallback(
    (
      nextElements: readonly ExcalidrawElement[],
      captureUpdate: typeof CaptureUpdateAction[keyof typeof CaptureUpdateAction] = CaptureUpdateAction.IMMEDIATELY,
    ) => {
      if (!excalidrawAPI) {
        return;
      }
      excalidrawAPI.updateScene({
        elements: nextElements,
        captureUpdate,
      });
    },
    [excalidrawAPI],
  );

  const updateLayer = useCallback(
    (
      layer: ExcalidrawLayerElement,
      updates: Partial<
        Pick<
          ExcalidrawLayerElement,
          "name" | "visible" | "locked" | "opacity" | "blendMode"
        >
      >,
      captureUpdate: typeof CaptureUpdateAction[keyof typeof CaptureUpdateAction] = CaptureUpdateAction.IMMEDIATELY,
    ) => {
      const nextElements = app.scene
        .getElementsIncludingDeleted()
        .map((element) =>
          element.id === layer.id ? newElementWith(layer, updates) : element,
        );
      captureElements(nextElements, captureUpdate);
    },
    [app, captureElements],
  );

  const addLayer = useCallback(() => {
    const marker = createLayerMarker(app.scene.getElementsIncludingDeleted());
    captureElements([...app.scene.getElementsIncludingDeleted(), marker]);
    setActiveLayerId(marker.id as LayerId);
  }, [app, captureElements, setActiveLayerId]);

  const deleteLayer = useCallback(
    (layer: ExcalidrawLayerElement) => {
      const idsToDelete = new Set<ExcalidrawElement["id"]>([layer.id]);
      for (const child of getLayerChildren(elements, layer.id as LayerId, {
        includeDeleted: true,
      })) {
        idsToDelete.add(child.id);
      }

      const hasContent = [...idsToDelete].some((id) => {
        const element = elements.find((candidate) => candidate.id === id);
        return element && !element.isDeleted && element.id !== layer.id;
      });

      if (hasContent && !app.ownerWindow.confirm(t("layers.deleteConfirm"))) {
        return;
      }

      const nextElements = elements.map((element) =>
        idsToDelete.has(element.id)
          ? newElementWith(element, { isDeleted: true })
          : element,
      );

      fixBindingsAfterDeletion(
        nextElements,
        nextElements.filter((element) => idsToDelete.has(element.id)),
      );

      captureElements(nextElements);

      if (activeLayerId === layer.id) {
        setActiveLayerId(null);
      }
    },
    [
      activeLayerId,
      app.ownerWindow,
      captureElements,
      elements,
      setActiveLayerId,
    ],
  );

  const moveLayerBy = useCallback(
    (layer: ExcalidrawLayerElement, direction: "up" | "down") => {
      captureElements(
        moveLayer(
          elements,
          layer.id as LayerId,
          direction,
        ) as ExcalidrawElement[],
      );
    },
    [captureElements, elements],
  );

  const moveSelectionToLayer = useCallback(
    (layerId: LayerId) => {
      if (!hasSelection) {
        return;
      }
      const movingIds = new Set(selectedElements.map((element) => element.id));
      const withLayer = elements.map((element) =>
        movingIds.has(element.id) && !isLayerElement(element)
          ? newElementWith(element, { layerId })
          : element,
      );
      const reordered = moveElementsToLayer(withLayer, movingIds, layerId);
      if (reordered) {
        captureElements(reordered as ExcalidrawElement[]);
        setActiveLayerId(layerId);
      }
    },
    [
      captureElements,
      elements,
      hasSelection,
      selectedElements,
      setActiveLayerId,
    ],
  );

  const duplicateLayer = useCallback(
    (layer: ExcalidrawLayerElement) => {
      const layerId = layer.id as LayerId;
      const children = getLayerChildren(elements, layerId, {
        includeDeleted: false,
      });
      const ids = new Map<string, ExcalidrawElement>([
        [layer.id, layer],
        ...children.map((child) => [child.id, child] as const),
      ]);

      const result = duplicateElements({
        elements,
        type: "in-place",
        idsOfElementsToDuplicate: ids,
        appState: { editingGroupId: null, selectedGroupIds: {} },
        overrides: ({ origElement, origIdToDuplicateId }) => {
          const newLayerId = origIdToDuplicateId.get(layer.id);
          if (origElement.id === layer.id) {
            return { name: `${getLayerName(layer)} copy` };
          }
          return newLayerId ? { layerId: newLayerId as LayerId } : {};
        },
      });

      captureElements(result.elementsWithDuplicates);
      const duplicatedMarker = result.duplicatedElements.find(
        (element) => isLayerElement(element) && element.id !== layer.id,
      );
      if (duplicatedMarker) {
        setActiveLayerId(duplicatedMarker.id as LayerId);
      }
    },
    [captureElements, elements, setActiveLayerId],
  );

  const mergeLayerDown = useCallback(
    (layer: ExcalidrawLayerElement) => {
      const allLayers = app.scene.getNonDeletedLayers();
      const sourceIndex = allLayers.findIndex(
        (candidate) => candidate.id === layer.id,
      );
      const target = sourceIndex > 0 ? allLayers[sourceIndex - 1] : null;
      if (
        !target ||
        layer.opacity !== 1 ||
        layer.blendMode !== "source-over" ||
        target.opacity !== 1 ||
        target.blendMode !== "source-over"
      ) {
        return;
      }

      const layerId = layer.id as LayerId;
      const targetLayerId = target.id as LayerId;
      const children = getLayerChildren(elements, layerId, {
        includeDeleted: true,
      });
      const movingIds = new Set(children.map((child) => child.id));

      const withTarget = elements.map((element) =>
        movingIds.has(element.id) && !isLayerElement(element)
          ? newElementWith(element, { layerId: targetLayerId })
          : element,
      );
      const reordered = moveElementsToLayer(
        withTarget,
        movingIds,
        targetLayerId,
      );
      if (!reordered) {
        return;
      }

      const nextElements = reordered.map((element) =>
        element.id === layer.id
          ? newElementWith(element, { isDeleted: true })
          : element,
      );

      captureElements(nextElements);
      setActiveLayerId(targetLayerId);
    },
    [app, captureElements, elements, setActiveLayerId],
  );

  const activateBaseLayer = useCallback(() => {
    const { elements: nextElements, marker } = materializeBaseLayer(elements);
    if (marker) {
      if (nextElements !== elements) {
        captureElements(nextElements);
      }
      setActiveLayerId(marker.id as LayerId);
    }
  }, [captureElements, elements, setActiveLayerId]);

  const startRename = (layer: ExcalidrawLayerElement) => {
    setRenamingId(layer.id);
    setRenameValue(getLayerName(layer));
  };

  const commitRename = (layer: ExcalidrawLayerElement) => {
    const name = renameValue.trim();
    setRenamingId(null);
    if (name && name !== getLayerName(layer)) {
      updateLayer(layer, { name });
    }
  };

  const hasBaseContent = baseElements.length > 0;
  const isEmpty = layers.length === 0 && !hasBaseContent;
  const activeLayer =
    (activeLayerId
      ? layers.find((layer) => layer.id === activeLayerId)
      : null) ?? null;

  return (
    <div className="layers-panel">
      <div className="layers-panel__header">
        <div className="layers-panel__title">
          {layersIcon}
          <span>{t("layers.title")}</span>
        </div>
        <button
          type="button"
          className="layers-panel__icon-button layers-panel__add"
          onClick={addLayer}
          title={t("layers.add")}
          aria-label={t("layers.add")}
        >
          {PlusIcon}
        </button>
      </div>

      {isEmpty ? (
        <div className="layers-panel__empty">
          <p>{t("layers.empty")}</p>
          <p>{t("layers.emptyHint")}</p>
          <button type="button" onClick={addLayer}>
            {t("layers.add")}
          </button>
        </div>
      ) : (
        <div className="layers-panel__list" role="list">
          {layers.map((layer, index) => {
            const isActive = activeLayerId === layer.id;
            const childrenCount =
              layerChildCounts.get(layer.id as LayerId) ?? 0;
            return (
              <div
                key={layer.id}
                role="listitem"
                tabIndex={0}
                aria-current={isActive ? "true" : undefined}
                draggable={renamingId !== layer.id}
                onDragStart={(event) => {
                  setDraggingLayerId(layer.id);
                  event.dataTransfer.effectAllowed = "move";
                  event.dataTransfer.setData("text/plain", layer.id);
                }}
                onDragEnd={() => setDraggingLayerId(null)}
                onDragOver={(event) => {
                  if (draggingLayerId) {
                    event.preventDefault();
                    event.dataTransfer.dropEffect = "move";
                  }
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  const sourceId =
                    event.dataTransfer.getData("text/plain") || draggingLayerId;
                  if (!sourceId || sourceId === layer.id) {
                    setDraggingLayerId(null);
                    return;
                  }
                  const currentLayers = app.scene.getNonDeletedLayers();
                  const targetIndex = currentLayers.findIndex(
                    (candidate) => candidate.id === layer.id,
                  );
                  if (targetIndex === -1) {
                    setDraggingLayerId(null);
                    return;
                  }
                  captureElements(
                    moveLayerToIndex(
                      app.scene.getElementsIncludingDeleted(),
                      sourceId as LayerId,
                      targetIndex,
                    ) as ExcalidrawElement[],
                  );
                  setDraggingLayerId(null);
                }}
                className={clsx("layers-panel__row", {
                  "layers-panel__row--active": isActive,
                  "layers-panel__row--hidden": !layer.visible,
                  "layers-panel__row--dragging": draggingLayerId === layer.id,
                })}
                onClick={() => setActiveLayerId(layer.id as LayerId)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    setActiveLayerId(layer.id as LayerId);
                  } else if (
                    event.altKey &&
                    (event.key === "ArrowUp" || event.key === "ArrowDown")
                  ) {
                    event.preventDefault();
                    moveLayerBy(layer, event.key === "ArrowUp" ? "up" : "down");
                  }
                }}
              >
                <button
                  type="button"
                  className="layers-panel__icon-button"
                  onClick={(event) => {
                    event.stopPropagation();
                    const nextVisible = !layer.visible;
                    updateLayer(layer, { visible: nextVisible });
                    if (!nextVisible && activeLayerId === layer.id) {
                      setActiveLayerId(null);
                    }
                  }}
                  title={layer.visible ? t("layers.hide") : t("layers.show")}
                  aria-label={
                    layer.visible ? t("layers.hide") : t("layers.show")
                  }
                  aria-pressed={!layer.visible}
                >
                  {layer.visible ? eyeIcon : eyeClosedIcon}
                </button>

                <button
                  type="button"
                  className="layers-panel__icon-button"
                  onClick={(event) => {
                    event.stopPropagation();
                    const nextLocked = !layer.locked;
                    updateLayer(layer, { locked: nextLocked });
                    if (nextLocked && activeLayerId === layer.id) {
                      setActiveLayerId(null);
                    }
                  }}
                  title={layer.locked ? t("layers.unlock") : t("layers.lock")}
                  aria-label={
                    layer.locked ? t("layers.unlock") : t("layers.lock")
                  }
                  aria-pressed={layer.locked}
                >
                  {layer.locked ? LockedIcon : UnlockedIcon}
                </button>

                <div className="layers-panel__name">
                  {renamingId === layer.id ? (
                    <input
                      ref={renameInputRef}
                      className="layers-panel__rename-input"
                      value={renameValue}
                      onChange={(event) => setRenameValue(event.target.value)}
                      onBlur={() => commitRename(layer)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          commitRename(layer);
                        } else if (event.key === "Escape") {
                          setRenamingId(null);
                        }
                      }}
                      onClick={(event) => event.stopPropagation()}
                    />
                  ) : (
                    <span
                      className="layers-panel__name-label"
                      onDoubleClick={(event) => {
                        event.stopPropagation();
                        startRename(layer);
                      }}
                      title={t("layers.rename")}
                    >
                      {getLayerName(layer)}
                    </span>
                  )}
                  <span className="layers-panel__count">{childrenCount}</span>
                </div>

                <div className="layers-panel__actions">
                  <button
                    type="button"
                    className="layers-panel__icon-button"
                    onClick={(event) => {
                      event.stopPropagation();
                      moveSelectionToLayer(layer.id as LayerId);
                    }}
                    title={t("layers.moveSelectionHere")}
                    aria-label={t("layers.moveSelectionHere")}
                    disabled={!hasSelection || !layer.visible || layer.locked}
                  >
                    {ArrowIcon}
                  </button>
                  <button
                    type="button"
                    className="layers-panel__icon-button"
                    onClick={(event) => {
                      event.stopPropagation();
                      moveLayerBy(layer, "up");
                    }}
                    title={t("layers.moveUp")}
                    aria-label={t("layers.moveUp")}
                    disabled={index === 0}
                  >
                    {collapseUpIcon}
                  </button>
                  <button
                    type="button"
                    className="layers-panel__icon-button"
                    onClick={(event) => {
                      event.stopPropagation();
                      moveLayerBy(layer, "down");
                    }}
                    title={t("layers.moveDown")}
                    aria-label={t("layers.moveDown")}
                    disabled={index === layers.length - 1}
                  >
                    {collapseDownIcon}
                  </button>
                  <button
                    type="button"
                    className="layers-panel__icon-button"
                    onClick={(event) => {
                      event.stopPropagation();
                      duplicateLayer(layer);
                    }}
                    title={t("layers.duplicate")}
                    aria-label={t("layers.duplicate")}
                  >
                    {DuplicateIcon}
                  </button>
                  <button
                    type="button"
                    className="layers-panel__icon-button"
                    onClick={(event) => {
                      event.stopPropagation();
                      mergeLayerDown(layer);
                    }}
                    title={
                      layer.opacity === 1 &&
                      layer.blendMode === "source-over" &&
                      index < layers.length - 1 &&
                      layers[index + 1].opacity === 1 &&
                      layers[index + 1].blendMode === "source-over"
                        ? t("layers.mergeDown")
                        : t("layers.mergeDownUnavailable")
                    }
                    aria-label={t("layers.mergeDown")}
                    disabled={
                      layer.opacity !== 1 ||
                      layer.blendMode !== "source-over" ||
                      index === layers.length - 1 ||
                      layers[index + 1].opacity !== 1 ||
                      layers[index + 1].blendMode !== "source-over"
                    }
                  >
                    {ArrowRightIcon}
                  </button>
                  <button
                    type="button"
                    className="layers-panel__icon-button layers-panel__delete"
                    onClick={(event) => {
                      event.stopPropagation();
                      deleteLayer(layer);
                    }}
                    title={t("layers.delete")}
                    aria-label={t("layers.delete")}
                  >
                    {TrashIcon}
                  </button>
                </div>
              </div>
            );
          })}

          {hasBaseContent && (
            <div
              role="listitem"
              className={clsx("layers-panel__row layers-panel__row--base", {
                "layers-panel__row--active": activeLayerId === BASE_LAYER_ID,
              })}
              onClick={activateBaseLayer}
            >
              <span className="layers-panel__base-label">
                {t("layers.legacyBase")}
              </span>
              <span className="layers-panel__count">{baseElements.length}</span>
            </div>
          )}
        </div>
      )}

      {activeLayer && (
        <div className="layers-panel__properties">
          <label className="layers-panel__property">
            <span>{t("layers.opacity")}</span>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={Math.round(activeLayer.opacity * 100)}
              onChange={(event) => {
                updateLayer(
                  activeLayer,
                  { opacity: Number(event.target.value) / 100 },
                  CaptureUpdateAction.EVENTUALLY,
                );
              }}
              onPointerUp={() => {
                captureElements(app.scene.getElementsIncludingDeleted());
              }}
              onKeyUp={() => {
                captureElements(app.scene.getElementsIncludingDeleted());
              }}
            />
            <span className="layers-panel__property-value">
              {Math.round(activeLayer.opacity * 100)}%
            </span>
          </label>

          <label className="layers-panel__property">
            <span>{t("layers.blendMode")}</span>
            <select
              value={activeLayer.blendMode}
              onChange={(event) => {
                updateLayer(activeLayer, {
                  blendMode: event.target.value as LayerBlendMode,
                });
              }}
            >
              {LAYER_BLEND_MODES.map((mode) => (
                <option key={mode} value={mode}>
                  {getBlendModeLabel(mode)}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      <div className="layers-panel__hint">
        {isBaseLayerId(activeLayerId) && t("layers.active")}
      </div>
    </div>
  );
};
