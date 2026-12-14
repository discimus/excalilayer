import React from "react";

import { reseed } from "@excalidraw/common";

import {
  PAN_MOMENTUM_TAU_MS,
  PanVelocityTracker,
  getMomentumDisplacement,
  isMomentumSpent,
} from "../components/App.panMomentum";
import { Excalidraw } from "../index";

import { act, render, unmountComponent, waitFor } from "./test-utils";

const { h } = window;

const sleep = (ms: number) =>
  act(async () => {
    await new Promise<void>((resolve) => setTimeout(resolve, ms));
  });

describe("PanVelocityTracker", () => {
  it("estimates the release velocity from recent samples", () => {
    const tracker = new PanVelocityTracker();
    tracker.record(0, 0, 0);
    tracker.record(10, 10, 0);
    tracker.record(20, 20, 0);

    expect(tracker.velocityAt(20)).toEqual({ x: 1, y: 0 });
  });

  it("carries no momentum for slow or stationary pointers", () => {
    const slow = new PanVelocityTracker();
    slow.record(0, 0, 0);
    slow.record(100, 10, 0);
    expect(slow.velocityAt(100)).toBeNull();

    const single = new PanVelocityTracker();
    single.record(0, 0, 0);
    expect(single.velocityAt(0)).toBeNull();
  });

  it("drops momentum when the pointer paused before release", () => {
    const tracker = new PanVelocityTracker();
    tracker.record(0, 0, 0);
    tracker.record(10, 50, 0);

    expect(tracker.velocityAt(10)).not.toBeNull();
    expect(tracker.velocityAt(500)).toBeNull();
  });

  it("caps very fast flicks", () => {
    const tracker = new PanVelocityTracker();
    tracker.record(0, 0, 0);
    tracker.record(10, 1000, 0);

    expect(tracker.velocityAt(10)).toEqual({ x: 4, y: 0 });
  });

  it("forgets samples when reset", () => {
    const tracker = new PanVelocityTracker();
    tracker.record(0, 0, 0);
    tracker.record(10, 50, 0);
    tracker.reset();

    expect(tracker.velocityAt(10)).toBeNull();
  });
});

describe("pan momentum decay", () => {
  it("covers velocity times the time constant in total", () => {
    expect(getMomentumDisplacement(2, 0)).toBe(0);
    expect(getMomentumDisplacement(2, 1e6)).toBeCloseTo(
      2 * PAN_MOMENTUM_TAU_MS,
    );

    const early = getMomentumDisplacement(2, 100);
    const later = getMomentumDisplacement(2, 200);
    expect(later).toBeGreaterThan(early);
  });

  it("is spent once its speed has decayed below the stop threshold", () => {
    expect(isMomentumSpent({ x: 1, y: 0 }, 0)).toBe(false);
    expect(isMomentumSpent({ x: 1, y: 0 }, 10_000)).toBe(true);
  });

  it("settles a typical glide within 600ms of release", () => {
    expect(isMomentumSpent({ x: 1, y: 0 }, 100)).toBe(false);
    expect(isMomentumSpent({ x: 1, y: 0 }, 600)).toBe(true);
  });
});

describe("pan momentum on the board", () => {
  beforeEach(() => {
    unmountComponent();
    localStorage.clear();
    reseed(7);
  });

  const dispatchPointer = (
    target: EventTarget,
    type: "pointerdown" | "pointermove" | "pointerup",
    clientX: number,
    clientY: number,
    timeStamp: number,
    button = 1,
  ) => {
    const event = new MouseEvent(type, {
      bubbles: true,
      cancelable: true,
      clientX,
      clientY,
      button,
    });
    Object.defineProperty(event, "timeStamp", { value: timeStamp });
    act(() => {
      target.dispatchEvent(event);
    });
  };

  const dragWithWheelButton = async (
    steps: number,
    pxPerStep: number,
    msPerStep: number,
  ) => {
    const canvas = h.app.interactiveCanvas!;
    let time = 1000;
    let x = 400;
    dispatchPointer(canvas, "pointerdown", x, 300, time);
    for (let i = 0; i < steps; i++) {
      time += msPerStep;
      x += pxPerStep;
      dispatchPointer(window, "pointermove", x, 300, time);
      await sleep(20);
    }
    time += msPerStep;
    dispatchPointer(window, "pointerup", x, 300, time);
    return time;
  };

  it("keeps gliding after a fast release, then settles", async () => {
    await render(<Excalidraw />);
    act(() => {
      h.app.setState({ width: 800, height: 600, offsetLeft: 0, offsetTop: 0 });
    });
    await waitFor(() => expect(h.state.width).toBe(800));

    const startScrollX = h.state.scrollX;
    await dragWithWheelButton(10, 8, 8);
    const atRelease = h.state.scrollX;

    expect(atRelease).toBeGreaterThan(startScrollX);

    await sleep(150);
    expect(h.state.scrollX).toBeGreaterThan(atRelease);

    await sleep(800);
    const settled = h.state.scrollX;
    await sleep(200);
    expect(h.state.scrollX).toBe(settled);
  });

  it("does not glide after a slow release", async () => {
    await render(<Excalidraw />);
    act(() => {
      h.app.setState({ width: 800, height: 600, offsetLeft: 0, offsetTop: 0 });
    });
    await waitFor(() => expect(h.state.width).toBe(800));

    await dragWithWheelButton(4, 1, 200);
    const atRelease = h.state.scrollX;

    await sleep(200);
    expect(h.state.scrollX).toBe(atRelease);
  });
});
