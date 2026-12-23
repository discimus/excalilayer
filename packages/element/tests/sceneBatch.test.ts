import { describe, expect, it, vi } from "vitest";

import { API } from "@excalidraw/excalidraw/tests/helpers/api";

import { Scene } from "../src/Scene";
import { syncInvalidIndices } from "../src/fractionalIndex";

describe("Scene.batchUpdates", () => {
  it("coalesces multiple mutations into a single triggerUpdate", () => {
    const elements = [API.createElement({}), API.createElement({ x: 200 })];
    const scene = new Scene(syncInvalidIndices(elements));
    const onUpdate = vi.fn();
    scene.onUpdate(onUpdate);

    scene.batchUpdates(() => {
      scene.mutateElement(elements[0], { x: 10 });
      scene.mutateElement(elements[1], { x: 210 });
    });

    expect(onUpdate).toHaveBeenCalledTimes(1);
    expect(elements[0].x).toBe(10);
    expect(elements[1].x).toBe(210);
  });

  it("fires one triggerUpdate per mutation outside a batch", () => {
    const elements = [API.createElement({}), API.createElement({ x: 200 })];
    const scene = new Scene(syncInvalidIndices(elements));
    const onUpdate = vi.fn();
    scene.onUpdate(onUpdate);

    scene.mutateElement(elements[0], { x: 10 });
    scene.mutateElement(elements[1], { x: 210 });

    expect(onUpdate).toHaveBeenCalledTimes(2);
  });

  it("does not fire an update when no mutation changed inside the batch", () => {
    const elements = [API.createElement({})];
    const scene = new Scene(syncInvalidIndices(elements));
    const onUpdate = vi.fn();
    scene.onUpdate(onUpdate);

    scene.batchUpdates(() => {
      scene.mutateElement(elements[0], { x: elements[0].x });
    });

    expect(onUpdate).not.toHaveBeenCalled();
  });

  it("supports nested batches, emitting a single update at the outermost end", () => {
    const elements = [API.createElement({})];
    const scene = new Scene(syncInvalidIndices(elements));
    const onUpdate = vi.fn();
    scene.onUpdate(onUpdate);

    scene.batchUpdates(() => {
      scene.mutateElement(elements[0], { x: 10 });
      scene.batchUpdates(() => {
        scene.mutateElement(elements[0], { x: 20 });
      });
    });

    expect(onUpdate).toHaveBeenCalledTimes(1);
    expect(elements[0].x).toBe(20);
  });
});
