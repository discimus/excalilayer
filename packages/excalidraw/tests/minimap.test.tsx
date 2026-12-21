import React from "react";
import { vi } from "vitest";

import {
  COLOR_PALETTE,
  EDITOR_LS_KEYS,
  MAX_ZOOM,
  MIN_ZOOM,
  reseed,
  THEME,
  viewportCoordsToSceneCoords,
} from "@excalidraw/common";
import {
  newElement,
  newImageElement,
  newLayerElement,
} from "@excalidraw/element";

import { Excalidraw, MainMenu } from "../index";
import { getDefaultAppState } from "../appState";
import { MiniMapCenterAnimator } from "../components/MiniMap/centerAnimator";
import {
  getMiniMapBounds,
  getMiniMapDragDelta,
  getMiniMapElements,
  getMiniMapTransform,
  getMiniMapZoomUpdate,
  getScrollForSceneCenter,
  getViewportMiniMapRect,
  getViewportSceneBounds,
  miniMapToScene,
  sceneToMiniMap,
  smoothTowards,
} from "../components/MiniMap/helpers";
import { renderMiniMapElements } from "../components/MiniMap/render";
import { minimapZoomAtom } from "../components/MiniMap/state";
import { editorJotaiStore } from "../editor-jotai";
import { getNormalizedZoom } from "../scene";

import { API } from "./helpers/api";
import {
  act,
  fireEvent,
  render,
  toggleMenu,
  unmountComponent,
  waitFor,
} from "./test-utils";

import type { MiniMapTransform } from "../components/MiniMap/helpers";
import type { AppState } from "../types";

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

describe("minimap drag motion", () => {
  const transform: MiniMapTransform = {
    scale: 0.5,
    offsetX: 0,
    offsetY: 0,
    bounds: [0, 0, 1000, 1000],
  };

  const createFrameScheduler = () => {
    let nextId = 1;
    let pending: { id: number; callback: (time: number) => void } | null = null;
    return {
      scheduler: {
        request: (callback: (time: number) => void) => {
          pending = { id: nextId++, callback };
          return pending.id;
        },
        cancel: (id: number) => {
          if (pending?.id === id) {
            pending = null;
          }
        },
      },
      hasPending: () => pending !== null,
      flush: (time: number) => {
        const current = pending;
        pending = null;
        current?.callback(time);
      },
    };
  };

  it("maps the pointer to the scene point under it, with no gain", () => {
    const point = miniMapToScene({ x: 110, y: 75 }, transform);
    expect(point).toEqual({ x: 220, y: 150 });
    expect(sceneToMiniMap(point, transform)).toEqual({ x: 110, y: 75 });
  });

  it("converts minimap drag deltas into scene deltas", () => {
    expect(getMiniMapDragDelta({ dx: 10, dy: -5, transform })).toEqual({
      x: 20,
      y: -10,
    });
  });

  it("settles on the pointer position after the glide", () => {
    const frames = createFrameScheduler();
    const applied: { x: number; y: number }[] = [];
    const animator = new MiniMapCenterAnimator(frames.scheduler, (point) =>
      applied.push(point),
    );
    const release = { x: 400, y: 300 };

    animator.sync({ x: 0, y: 0 });
    animator.glideTo({ x: 200, y: 100 });
    animator.glideTo(release);

    let time = 0;
    while (frames.hasPending()) {
      time += 16;
      frames.flush(time);
    }

    expect(applied[applied.length - 1]).toEqual(release);
  });

  it("eases toward the target without overshooting", () => {
    const target = { x: 100, y: 0 };
    let point = { x: 0, y: 0 };
    for (let i = 0; i < 100; i++) {
      const next = smoothTowards(point, target, 16, 100);
      expect(next.x).toBeGreaterThanOrEqual(point.x);
      expect(next.x).toBeLessThanOrEqual(target.x);
      point = next;
    }
    expect(point.x).toBeGreaterThan(99);
  });

  it("does not depend on the frame rate", () => {
    const start = { x: 0, y: 0 };
    const target = { x: 100, y: 0 };
    const twoSmall = smoothTowards(
      smoothTowards(start, target, 16, 100),
      target,
      16,
      100,
    );
    const oneLarge = smoothTowards(start, target, 32, 100);
    expect(twoSmall.x).toBeCloseTo(oneLarge.x);
  });

  it("keeps the point at the canvas center", () => {
    const appState = {
      ...getDefaultAppState(),
      width: 800,
      height: 600,
      offsetLeft: 40,
      offsetTop: 20,
      scrollX: 0,
      scrollY: 0,
      zoom: { value: getNormalizedZoom(2) },
    } as AppState;
    const point = { x: 123, y: -45 };

    const scroll = getScrollForSceneCenter(point, appState);
    const centered = viewportCoordsToSceneCoords(
      { clientX: 40 + 800 / 2, clientY: 20 + 600 / 2 },
      { ...appState, ...scroll },
    );

    expect(centered.x).toBeCloseTo(point.x);
    expect(centered.y).toBeCloseTo(point.y);
  });

  it("glides to the goal over frames and settles exactly on it", () => {
    const frames = createFrameScheduler();
    const applied: { x: number; y: number }[] = [];
    const animator = new MiniMapCenterAnimator(frames.scheduler, (point) =>
      applied.push(point),
    );

    animator.sync({ x: 0, y: 0 });
    expect(applied).toHaveLength(0);

    animator.glideTo({ x: 100, y: 0 });
    expect(frames.hasPending()).toBe(true);

    let time = 0;
    let steps = 0;
    while (frames.hasPending() && steps < 1000) {
      time += 16;
      frames.flush(time);
      steps++;
    }

    expect(frames.hasPending()).toBe(false);
    expect(applied.length).toBeGreaterThan(1);
    expect(applied[0].x).toBeGreaterThan(0);
    expect(applied[0].x).toBeLessThan(100);
    expect(applied[applied.length - 1]).toEqual({ x: 100, y: 0 });
    for (let i = 1; i < applied.length; i++) {
      expect(applied[i].x).toBeGreaterThanOrEqual(applied[i - 1].x);
    }
  });

  it("stops scheduling frames when cancelled or disposed", () => {
    const frames = createFrameScheduler();
    const applied: { x: number; y: number }[] = [];
    const animator = new MiniMapCenterAnimator(frames.scheduler, (point) =>
      applied.push(point),
    );

    animator.sync({ x: 0, y: 0 });
    animator.glideTo({ x: 100, y: 0 });
    animator.cancel();
    expect(frames.hasPending()).toBe(false);

    animator.glideTo({ x: 100, y: 0 });
    animator.dispose();
    expect(frames.hasPending()).toBe(false);
    expect(applied).toHaveLength(0);
  });
});

describe("getMiniMapZoomUpdate", () => {
  const createZoomState = (overrides: Partial<AppState> = {}) =>
    ({
      ...getDefaultAppState(),
      width: 800,
      height: 600,
      offsetLeft: 0,
      offsetTop: 0,
      scrollX: -100,
      scrollY: -50,
      zoom: { value: getNormalizedZoom(1) },
      ...overrides,
    } as AppState);

  it("zooms in and out anchored on the viewport center", () => {
    const before = createZoomState();
    const centerScene = viewportCoordsToSceneCoords(
      { clientX: 400, clientY: 300 },
      before,
    );

    const zoomIn = getMiniMapZoomUpdate({ deltaY: -100, appState: before });
    expect(zoomIn).not.toBeNull();
    expect(zoomIn!.zoom.value).toBeGreaterThan(before.zoom.value);

    const after = { ...before, ...zoomIn };
    const centerAfter = viewportCoordsToSceneCoords(
      { clientX: 400, clientY: 300 },
      after,
    );
    expect(centerAfter.x).toBeCloseTo(centerScene.x);
    expect(centerAfter.y).toBeCloseTo(centerScene.y);

    const zoomOut = getMiniMapZoomUpdate({ deltaY: 100, appState: before });
    expect(zoomOut!.zoom.value).toBeLessThan(before.zoom.value);
  });

  it("returns null at the zoom limits and for empty deltas", () => {
    expect(
      getMiniMapZoomUpdate({
        deltaY: 100,
        appState: createZoomState({
          zoom: { value: getNormalizedZoom(MIN_ZOOM) },
        }),
      }),
    ).toBeNull();

    expect(
      getMiniMapZoomUpdate({
        deltaY: -100,
        appState: createZoomState({
          zoom: { value: getNormalizedZoom(MAX_ZOOM) },
        }),
      }),
    ).toBeNull();

    expect(
      getMiniMapZoomUpdate({ deltaY: 0, appState: createZoomState() }),
    ).toBeNull();
  });

  it("respects the zoom lock", () => {
    const scrollConstraints = {
      x: 0,
      y: 0,
      width: 1000,
      height: 1000,
      lockScroll: false,
      lockZoom: true,
      zoom: 2,
      overscroll: 0,
    };

    expect(
      getMiniMapZoomUpdate({
        deltaY: 100,
        appState: createZoomState({
          zoom: { value: getNormalizedZoom(2) },
          scrollConstraints,
        }),
      }),
    ).toBeNull();

    const zoomIn = getMiniMapZoomUpdate({
      deltaY: -100,
      appState: createZoomState({
        zoom: { value: getNormalizedZoom(2) },
        scrollConstraints,
      }),
    });
    expect(zoomIn!.zoom.value).toBeGreaterThan(2);
  });
});

describe("renderMiniMapElements", () => {
  type RecordedCall = {
    op: "fillRect" | "strokeRect";
    args: [number, number, number, number];
    fillStyle: string;
    globalAlpha: number;
  };

  const createRecordingContext = () => {
    const calls: RecordedCall[] = [];
    const ctx = {
      fillStyle: "",
      strokeStyle: "",
      globalAlpha: 1,
      lineWidth: 1,
      setLineDash: () => {},
      save: () => {},
      restore: () => {},
      beginPath: () => {},
      closePath: () => {},
      moveTo: () => {},
      lineTo: () => {},
      ellipse: () => {},
      fill: () => {},
      stroke: () => {},
      fillRect: (x: number, y: number, width: number, height: number) => {
        calls.push({
          op: "fillRect",
          args: [x, y, width, height],
          fillStyle: String(ctx.fillStyle),
          globalAlpha: ctx.globalAlpha,
        });
      },
      strokeRect: (x: number, y: number, width: number, height: number) => {
        calls.push({
          op: "strokeRect",
          args: [x, y, width, height],
          fillStyle: String(ctx.fillStyle),
          globalAlpha: ctx.globalAlpha,
        });
      },
    };

    return { ctx: ctx as unknown as CanvasRenderingContext2D, calls };
  };

  const renderImage = (theme: typeof THEME.LIGHT | typeof THEME.DARK) => {
    const image = newImageElement({
      type: "image",
      x: 10,
      y: 20,
      width: 40,
      height: 30,
    });
    const elementsMap = new Map([[image.id, image]]);
    const bounds = getMiniMapBounds([image], elementsMap as any)!;
    const transform = getMiniMapTransform({
      bounds,
      width: 220,
      height: 150,
      padding: 8,
    });
    const { ctx, calls } = createRecordingContext();

    renderMiniMapElements({
      ctx,
      elements: [image],
      elementsMap: elementsMap as any,
      transform,
      theme,
    });

    return { calls, transform };
  };

  it("draws images as a visible placeholder sized to their bounds", () => {
    const { calls, transform } = renderImage(THEME.LIGHT);

    const fill = calls.find((call) => call.op === "fillRect");
    expect(fill).toBeDefined();
    expect(fill!.args[0]).toBeCloseTo(transform.offsetX);
    expect(fill!.args[1]).toBeCloseTo(transform.offsetY);
    expect(fill!.args[2]).toBeCloseTo(40 * transform.scale);
    expect(fill!.args[3]).toBeCloseTo(30 * transform.scale);
    expect(fill!.fillStyle).toBe(COLOR_PALETTE.gray[3]);
    expect(fill!.globalAlpha).toBeGreaterThan(0);

    const outline = calls.find((call) => call.op === "strokeRect");
    expect(outline).toBeDefined();
    expect(outline!.globalAlpha).toBeGreaterThan(fill!.globalAlpha);
  });

  it("keeps an image placeholder visible in dark mode", () => {
    const { calls } = renderImage(THEME.DARK);

    const fill = calls.find((call) => call.op === "fillRect");
    expect(fill).toBeDefined();
    expect(fill!.fillStyle).not.toBe("transparent");
    expect(fill!.fillStyle).not.toBe("rgba(0,0,0,0)");
  });

  it("keeps element colors when a fill is defined", () => {
    const rectangle = newElement({
      type: "rectangle",
      x: 0,
      y: 0,
      width: 10,
      height: 10,
      backgroundColor: "#ff0000",
    });
    const elementsMap = new Map([[rectangle.id, rectangle]]);
    const transform = getMiniMapTransform({
      bounds: getMiniMapBounds([rectangle], elementsMap as any)!,
      width: 220,
      height: 150,
      padding: 8,
    });
    const { ctx, calls } = createRecordingContext();

    renderMiniMapElements({
      ctx,
      elements: [rectangle],
      elementsMap: elementsMap as any,
      transform,
      theme: THEME.LIGHT,
    });

    expect(calls[0]?.fillStyle).toBe("#ff0000");
  });
});

describe("minimap UI", () => {
  beforeEach(() => {
    unmountComponent();
    localStorage.clear();
    editorJotaiStore.set(minimapZoomAtom, true);
    reseed(7);
  });

  it("draws the snapshot into an in-DOM canvas and defers redraws while dragging", async () => {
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
      expect(document.querySelector("canvas.minimap__canvas")).not.toBeNull();
    });

    const canvas = document.querySelector<HTMLCanvasElement>(
      "canvas.minimap__canvas",
    )!;
    expect(document.querySelector("img.minimap__canvas")).toBeNull();

    const getContext = vi.spyOn(canvas, "getContext");
    act(() => {
      h.app.setState({ selectedElementsAreBeingDragged: true });
      h.app.updateScene({ elements: [{ ...rectangle, x: 100 }] });
    });
    expect(getContext).not.toHaveBeenCalled();

    act(() => {
      h.app.setState({ selectedElementsAreBeingDragged: false });
    });
    await waitFor(() => {
      expect(getContext).toHaveBeenCalled();
    });
  });

  it("redraws the snapshot when the theme changes", async () => {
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
    });

    await waitFor(() => {
      expect(document.querySelector(".minimap__canvas")).not.toBeNull();
    });
    const canvas =
      document.querySelector<HTMLCanvasElement>(".minimap__canvas")!;
    const getContext = vi.spyOn(canvas, "getContext");

    act(() => {
      h.app.setState({ theme: THEME.DARK });
    });
    await waitFor(() => {
      expect(getContext).toHaveBeenCalledTimes(1);
    });

    getContext.mockClear();
    act(() => {
      h.app.setState({ theme: THEME.LIGHT });
    });
    await waitFor(() => {
      expect(getContext).toHaveBeenCalledTimes(1);
    });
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

  it("drags the viewport rectangle without jumping when grabbed inside it", async () => {
    await render(<Excalidraw />);

    const rectangle = API.createElement({
      type: "rectangle",
      x: 0,
      y: 0,
      width: 2000,
      height: 2000,
      backgroundColor: "#ffffff",
    });
    act(() => {
      h.app.updateScene({ elements: [rectangle] });
      h.app.setState({
        width: 800,
        height: 600,
        offsetLeft: 0,
        offsetTop: 0,
        scrollX: 0,
        scrollY: 0,
        zoom: { value: getNormalizedZoom(1) },
      });
    });

    await waitFor(() => {
      expect(document.querySelector(".minimap__viewport")).not.toBeNull();
    });

    const map = document.querySelector<HTMLDivElement>(".minimap__map")!;
    const viewport =
      document.querySelector<HTMLDivElement>(".minimap__viewport")!;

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

    const bounds = getMiniMapBounds(
      h.app.scene.getNonDeletedElements(),
      h.app.scene.getNonDeletedElementsMap(),
    )!;
    const transform = getMiniMapTransform({
      bounds,
      width: 220,
      height: 150,
      padding: 8,
    });
    const delta = getMiniMapDragDelta({ dx: 10, dy: 10, transform });

    const setViewport = vi.spyOn(h.app.viewport, "setViewport");

    fireEvent.pointerDown(viewport, {
      clientX: 100,
      clientY: 75,
      button: 0,
      pointerId: 1,
    });

    expect(setViewport).not.toHaveBeenCalled();
    expect(h.state.scrollX).toBe(0);
    expect(h.state.scrollY).toBe(0);

    fireEvent.pointerMove(map, {
      clientX: 110,
      clientY: 85,
      pointerId: 1,
    });
    fireEvent.pointerUp(map, { pointerId: 1 });

    await waitFor(() => {
      expect(h.state.scrollX).toBeCloseTo(-delta.x, 1);
      expect(h.state.scrollY).toBeCloseTo(-delta.y, 1);
    });
  });

  it("zooms the board with the wheel over the map", async () => {
    await render(<Excalidraw />);

    act(() => {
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
    const zoomBefore = h.state.zoom.value;

    // `fireEvent` returns false when the event was `preventDefault`ed.
    const notPrevented = fireEvent.wheel(map, { deltaY: -100 });
    expect(notPrevented).toBe(false);

    await waitFor(() => {
      expect(h.state.zoom.value).toBeGreaterThan(zoomBefore);
    });
  });

  it("leaves the wheel alone when navigation is disabled", async () => {
    await render(
      <Excalidraw interaction={{ enabled: { navigation: false } }} />,
    );

    act(() => {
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
    const zoomBefore = h.state.zoom.value;

    const notPrevented = fireEvent.wheel(map, { deltaY: -100 });
    expect(notPrevented).toBe(true);
    expect(h.state.zoom.value).toBe(zoomBefore);
  });

  it("does not zoom when the scroll-zoom preference is off", async () => {
    editorJotaiStore.set(minimapZoomAtom, false);

    await render(<Excalidraw />);

    act(() => {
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
    const zoomBefore = h.state.zoom.value;

    const notPrevented = fireEvent.wheel(map, { deltaY: -100 });
    expect(notPrevented).toBe(true);
    expect(h.state.zoom.value).toBe(zoomBefore);
  });

  it("restores the scroll-zoom preference from storage", async () => {
    localStorage.setItem(EDITOR_LS_KEYS.MINIMAP_ZOOM, JSON.stringify(false));

    await render(<Excalidraw />);

    await waitFor(() => {
      expect(editorJotaiStore.get(minimapZoomAtom)).toBe(false);
    });
  });

  it("toggles and persists the preference from the main menu", async () => {
    const { container } = await render(
      <Excalidraw>
        <MainMenu>
          <MainMenu.DefaultItems.PreferencesToggleMinimapZoomItem />
        </MainMenu>
      </Excalidraw>,
    );

    toggleMenu(container);

    const item = container.querySelector<HTMLButtonElement>(
      '[data-testid="toggle-minimap-zoom"]',
    );
    expect(item).not.toBeNull();

    fireEvent.click(item!);

    expect(editorJotaiStore.get(minimapZoomAtom)).toBe(false);
    expect(localStorage.getItem(EDITOR_LS_KEYS.MINIMAP_ZOOM)).toBe("false");
  });
});
