import React from "react";
import { fireEvent } from "@testing-library/react";
import { vi } from "vitest";

import { CURSOR_TYPE, POINTER_BUTTON } from "@excalidraw/common";

import { LONG_PRESS_PAN_MS } from "../components/App.longPressPan";
import { Excalidraw } from "../index";

import { API } from "./helpers/api";
import { GlobalTestState, act, render } from "./test-utils";

const { h } = window;

const primaryButton = {
  pointerId: 1,
  pointerType: "mouse",
  button: POINTER_BUTTON.MAIN,
  buttons: 1,
};

const at = (clientX: number, clientY: number) => ({
  ...primaryButton,
  clientX,
  clientY,
});

const canvas = () => GlobalTestState.interactiveCanvas;

const getViewport = () => ({
  scrollX: h.state.scrollX,
  scrollY: h.state.scrollY,
  zoom: h.state.zoom.value,
});

describe("long-press pan", () => {
  beforeEach(async () => {
    await render(<Excalidraw />);
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("turns a stationary primary-button press on empty canvas into a pan", () => {
    const start = getViewport();

    fireEvent.pointerDown(canvas(), at(100, 100));
    expect(canvas().style.cursor).not.toBe(CURSOR_TYPE.GRABBING);

    act(() => {
      vi.advanceTimersByTime(LONG_PRESS_PAN_MS);
    });
    expect(canvas().style.cursor).toBe(CURSOR_TYPE.GRABBING);

    fireEvent.pointerMove(canvas(), at(110, 120));
    expect(getViewport()).toEqual({
      ...start,
      scrollX: start.scrollX + 10 / start.zoom,
      scrollY: start.scrollY + 20 / start.zoom,
    });

    fireEvent.pointerUp(window, { ...at(110, 120), buttons: 0 });
    expect(getViewport()).not.toEqual(start);
    expect(canvas().style.cursor).not.toBe(CURSOR_TYPE.GRABBING);
  });

  it("does not activate when the pointer moves before the timeout", () => {
    const start = getViewport();

    fireEvent.pointerDown(canvas(), at(100, 100));
    act(() => {
      vi.advanceTimersByTime(LONG_PRESS_PAN_MS / 2);
    });
    fireEvent.pointerMove(canvas(), at(160, 140));
    act(() => {
      vi.advanceTimersByTime(LONG_PRESS_PAN_MS * 2);
    });

    expect(getViewport()).toEqual(start);
    expect(canvas().style.cursor).not.toBe(CURSOR_TYPE.GRABBING);

    fireEvent.pointerUp(window, { ...at(160, 140), buttons: 0 });
  });

  it("does not activate on a release before the timeout", () => {
    const start = getViewport();

    fireEvent.pointerDown(canvas(), at(100, 100));
    act(() => {
      vi.advanceTimersByTime(LONG_PRESS_PAN_MS - 1);
    });
    fireEvent.pointerUp(window, { ...at(100, 100), buttons: 0 });
    act(() => {
      vi.advanceTimersByTime(LONG_PRESS_PAN_MS * 2);
    });

    expect(getViewport()).toEqual(start);
    expect(canvas().style.cursor).not.toBe(CURSOR_TYPE.GRABBING);
  });

  it("allows small jitter while holding and pans from the latest position", () => {
    const start = getViewport();

    fireEvent.pointerDown(canvas(), at(100, 100));
    fireEvent.pointerMove(canvas(), at(103, 102));
    act(() => {
      vi.advanceTimersByTime(LONG_PRESS_PAN_MS);
    });
    expect(canvas().style.cursor).toBe(CURSOR_TYPE.GRABBING);

    fireEvent.pointerMove(canvas(), at(113, 112));
    expect(getViewport()).toEqual({
      ...start,
      scrollX: start.scrollX + 10 / start.zoom,
      scrollY: start.scrollY + 10 / start.zoom,
    });

    fireEvent.pointerUp(window, { ...at(113, 112), buttons: 0 });
  });

  it("does not activate on an element", () => {
    const rectangle = API.createElement({
      type: "rectangle",
      x: 10,
      y: 10,
      width: 100,
      height: 100,
      backgroundColor: "#ffc9c9",
      fillStyle: "solid",
    });
    API.setElements([rectangle]);
    const start = getViewport();

    fireEvent.pointerDown(canvas(), at(30, 30));
    act(() => {
      vi.advanceTimersByTime(LONG_PRESS_PAN_MS * 2);
    });
    expect(canvas().style.cursor).not.toBe(CURSOR_TYPE.GRABBING);
    expect(getViewport()).toEqual(start);

    fireEvent.pointerUp(window, { ...at(30, 30), buttons: 0 });
  });

  it("cancels the pending press on blur", () => {
    const start = getViewport();

    fireEvent.pointerDown(canvas(), at(100, 100));
    act(() => {
      vi.advanceTimersByTime(LONG_PRESS_PAN_MS / 2);
    });
    fireEvent.blur(window);
    act(() => {
      vi.advanceTimersByTime(LONG_PRESS_PAN_MS * 2);
    });

    expect(getViewport()).toEqual(start);
    expect(canvas().style.cursor).not.toBe(CURSOR_TYPE.GRABBING);

    fireEvent.pointerUp(window, { ...at(100, 100), buttons: 0 });
  });
});
