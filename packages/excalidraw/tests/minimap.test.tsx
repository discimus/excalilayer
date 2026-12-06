import React from "react";
import { vi } from "vitest";

import { reseed } from "@excalidraw/common";
import { newElement, newLayerElement } from "@excalidraw/element";

import { Excalidraw } from "../index";
import { getDefaultAppState } from "../appState";
import {
  getMiniMapBounds,
  getMiniMapElements,
  getMiniMapTransform,
  getViewportMiniMapRect,
  getViewportSceneBounds,
  miniMapToScene,
  sceneToMiniMap,
} from "../components/MiniMap/helpers";

import { API } from "./helpers/api";
import {
  act,
  fireEvent,
  render,
  unmountComponent,
  waitFor,
} from "./test-utils";

const { h } = window;

describe("minimap helpers", () => {
  const bounds = [0, 0, 100, 50] as const;

  it("fits content into the minimap and round-trips coordinates", () => {
    const transform = getMiniMapTransform({
      bounds: bounds as unknown as [number, number, number, number],
      width: 220,
      height: 150,
      padding: 8,
    });

    expect(transform.scale).toBeGreaterThan(0);

    const center = sceneToMiniMap({ x: 50, y: 25 }, transform);
    expect(center.x).toBeCloseTo(110);
    expect(center.y).toBeCloseTo(75);

    const back = miniMapToScene(center, transform);
    expect(back.x).toBeCloseTo(50);
    expect(back.y).toBeCloseTo(25);
  });

  it("computes the viewport scene bounds and clamps the minimap rect", () => {
    const appState = {
      ...getDefaultAppState(),
      width: 800,
      height: 600,
      offsetLeft: 0,
      offsetTop: 0,
      scrollX: 0,
      scrollY: 0,
    };

    expect(getViewportSceneBounds(appState)).toEqual([0, 0, 800, 600]);

    const transform = getMiniMapTransform({
      bounds: [0, 0, 800, 600] as [number, number, number, number],
      width: 220,
      height: 150,
      padding: 8,
    });

    const rect = getViewportMiniMapRect({
      appState,
      transform,
      width: 220,
      height: 150,
    });

    expect(rect.outside).toBe(null);
    expect(rect.left).toBeCloseTo(20.6667);
    expect(rect.top).toBeCloseTo(8);
  });

  it("excludes hidden layers and markers from minimap content", () => {
    const layer = newLayerElement({ name: "Layer 1" });
    const hiddenLayer = { ...layer, visible: false, id: "hidden-layer" };
    const visible = newElement({
      type: "rectangle",
      x: 0,
      y: 0,
      width: 10,
      height: 10,
      layerId: layer.id as any,
    });
    const hidden = newElement({
      type: "rectangle",
      x: 20,
      y: 20,
      width: 10,
      height: 10,
      layerId: hiddenLayer.id as any,
    });

    const elements = [visible, hidden, layer, hiddenLayer] as const;
    const elementsMap = new Map(
      elements.map((element) => [element.id, element]),
    );

    const miniMapElements = getMiniMapElements(
      elements as any,
      elementsMap as any,
    );

    expect(miniMapElements.map((element) => element.id)).toEqual([visible.id]);
    expect(getMiniMapBounds(miniMapElements, elementsMap as any)).toEqual([
      0, 0, 10, 10,
    ]);
  });

  it("clamps the viewport rectangle and reports when it is outside", () => {
    const appState = {
      ...getDefaultAppState(),
      width: 800,
      height: 600,
      offsetLeft: 0,
      offsetTop: 0,
      scrollX: -10000,
      scrollY: -10000,
    };

    const transform = getMiniMapTransform({
      bounds: [0, 0, 100, 100] as [number, number, number, number],
      width: 220,
      height: 150,
      padding: 8,
    });

    const rect = getViewportMiniMapRect({
      appState,
      transform,
      width: 220,
      height: 150,
    });

    expect(rect.outside).toBe("right");
    expect(rect.left).toBe(220);
    expect(rect.top).toBe(150);
  });
});

describe("minimap UI", () => {
  beforeEach(() => {
    unmountComponent();
    localStorage.clear();
    reseed(7);
  });

  it("renders, collapses and expands", async () => {
    await render(<Excalidraw />);

    const minimap = document.querySelector(".minimap");
    expect(minimap).not.toBeNull();
    expect(document.querySelector(".minimap__empty")).not.toBeNull();

    act(() => {
      document.querySelector<HTMLButtonElement>(".minimap__collapse")!.click();
    });

    expect(document.querySelector(".minimap--collapsed")).not.toBeNull();

    act(() => {
      document.querySelector<HTMLButtonElement>(".minimap__expand")!.click();
    });

    expect(document.querySelector(".minimap--collapsed")).toBeNull();
  });

  it("centers the viewport when clicking the map", async () => {
    await render(<Excalidraw />);

    const rectangle = API.createElement({
      type: "rectangle",
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      backgroundColor: "#ffffff",
    });
    act(() => {
      h.app.updateScene({ elements: [rectangle] });
      h.app.setState({
        width: 800,
        height: 600,
        offsetLeft: 0,
        offsetTop: 0,
      });
    });

    await waitFor(() => {
      expect(document.querySelector(".minimap__map")).not.toBeNull();
    });

    const map = document.querySelector<HTMLDivElement>(".minimap__map")!;

    vi.spyOn(map, "getBoundingClientRect").mockReturnValue({
      left: 0,
      top: 0,
      width: 220,
      height: 150,
      right: 220,
      bottom: 150,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect);

    const setViewport = vi.spyOn(h.app.viewport, "setViewport");

    fireEvent.pointerDown(map, { clientX: 110, clientY: 75, button: 0 });

    expect(setViewport).toHaveBeenCalled();
    const call = setViewport.mock.calls[0]?.[0];
    expect(call).toMatchObject({ fit: "none", animation: false });
  });
});
