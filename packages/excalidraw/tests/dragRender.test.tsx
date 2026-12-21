import React from "react";
import { vi } from "vitest";

import { newLayerElement } from "@excalidraw/element";

import type { NonDeletedExcalidrawElement } from "@excalidraw/element/types";

import { Excalidraw } from "../index";
import * as InteractiveScene from "../renderer/interactiveScene";
import * as StaticScene from "../renderer/staticScene";

import { API } from "./helpers/api";
import {
  act,
  fireEvent,
  mockBoundingClientRect,
  render,
  restoreOriginalGetBoundingClientRect,
  waitFor,
} from "./test-utils";

const renderStaticScene = vi.spyOn(StaticScene, "renderStaticScene");
const renderInteractiveScene = vi.spyOn(
  InteractiveScene,
  "renderInteractiveScene",
);
const paintCanvasElements = vi.spyOn(StaticScene, "paintCanvasElements");

const { h } = window;

afterEach(() => {
  restoreOriginalGetBoundingClientRect();
});

describe("drag render overlay", () => {
  beforeEach(() => {
    mockBoundingClientRect({
      width: 1200,
      height: 1000,
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      right: 1200,
      bottom: 1000,
    });
    renderStaticScene.mockClear();
    renderInteractiveScene.mockClear();
    paintCanvasElements.mockClear();
  });

  const setup = async (count = 2) => {
    const dragged = API.createElement({
      type: "rectangle",
      x: 100,
      y: 100,
      width: 50,
      height: 50,
      backgroundColor: "#ffffff",
    });
    const others = Array.from({ length: count - 1 }, (_, index) =>
      API.createElement({
        type: "rectangle",
        x: 200 + (index % 10) * 80,
        y: 100 + Math.floor(index / 10) * 80,
        width: 50,
        height: 50,
      }),
    );
    const mounted = await render(
      <Excalidraw initialData={{ elements: [dragged, ...others] }} />,
    );
    await waitFor(() => expect(h.state.width).toBe(1200));
    act(() => {
      API.setSelectedElements([h.elements[0] as NonDeletedExcalidrawElement]);
    });
    const canvas = mounted.container.querySelector("canvas.interactive")!;
    renderStaticScene.mockClear();
    renderInteractiveScene.mockClear();
    paintCanvasElements.mockClear();
    return { ...mounted, canvas, dragged: h.elements[0], others };
  };

  it("keeps the static canvas untouched during drag frames and paints dragged elements on the interactive canvas", async () => {
    const { canvas, dragged } = await setup(20);

    fireEvent.pointerDown(canvas, { clientX: 110, clientY: 110 });
    fireEvent.pointerMove(canvas, { clientX: 130, clientY: 120 });

    const staticCallsAfterDragStart = renderStaticScene.mock.calls.length;
    expect(staticCallsAfterDragStart).toBeGreaterThan(0);
    const staticDragStart = renderStaticScene.mock.lastCall![0].visibleElements;
    expect(staticDragStart.some((el) => el.id === dragged.id)).toBe(false);

    const interactiveDragRender =
      renderInteractiveScene.mock.lastCall![0].dragRender;
    expect(
      interactiveDragRender?.elements.some((el) => el.id === dragged.id),
    ).toBe(true);
    expect(paintCanvasElements).toHaveBeenCalled();

    renderStaticScene.mockClear();
    paintCanvasElements.mockClear();

    fireEvent.pointerMove(canvas, { clientX: 160, clientY: 140 });
    expect(renderStaticScene).not.toHaveBeenCalled();
    expect(
      renderInteractiveScene.mock.lastCall![0].dragRender?.elements.some(
        (el) => el.id === dragged.id,
      ),
    ).toBe(true);
    expect(paintCanvasElements).toHaveBeenCalled();

    renderStaticScene.mockClear();
    fireEvent.pointerUp(canvas);

    expect(renderStaticScene).toHaveBeenCalledTimes(1);
    const staticAfterDrop = renderStaticScene.mock.lastCall![0].visibleElements;
    expect(staticAfterDrop.some((el) => el.id === dragged.id)).toBe(true);
    expect(renderInteractiveScene.mock.lastCall![0].dragRender).toBeNull();
  });

  it("falls back to regular static rendering for elements in a composited layer", async () => {
    const layer = newLayerElement({ name: "Layer", opacity: 0.5 });
    const rect = API.createElement({
      type: "rectangle",
      x: 100,
      y: 100,
      width: 50,
      height: 50,
      layerId: layer.id as any,
    });
    const { container } = await render(
      <Excalidraw initialData={{ elements: [rect, layer] }} />,
    );
    await waitFor(() => expect(h.state.width).toBe(1200));
    const dragged = h.elements.find(
      (el) => el.type === "rectangle",
    ) as NonDeletedExcalidrawElement;
    act(() => {
      API.setSelectedElements([dragged]);
    });
    const canvas = container.querySelector("canvas.interactive")!;
    renderStaticScene.mockClear();
    renderInteractiveScene.mockClear();

    fireEvent.pointerDown(canvas, { clientX: 110, clientY: 110 });
    fireEvent.pointerMove(canvas, { clientX: 150, clientY: 130 });

    expect(renderInteractiveScene.mock.lastCall![0].dragRender).toBeNull();
    expect(
      renderStaticScene.mock.lastCall![0].visibleElements.some(
        (el) => el.id === dragged.id,
      ),
    ).toBe(true);
  });
});
