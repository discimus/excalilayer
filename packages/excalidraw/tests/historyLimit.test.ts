import { describe, expect, it } from "vitest";

import {
  AppStateDelta,
  Delta,
  ElementsDelta,
  StoreDelta,
} from "@excalidraw/element";

import { HISTORY_LIMIT, History } from "../history";

/**
 * Builds a minimal non-empty store delta representing a single element
 * addition, sufficient to be recorded into the undo stack.
 */
const makeDelta = (i: number) =>
  StoreDelta.create(
    ElementsDelta.create(
      {
        [`id-${i}`]: Delta.create(
          { isDeleted: true, version: 0 },
          { isDeleted: false, version: 1 },
        ),
      },
      {},
      {},
    ),
    AppStateDelta.empty(),
  );

describe("history stack limits", () => {
  it("caps the undo stack at HISTORY_LIMIT, dropping the oldest entries", () => {
    const history = new History(undefined as never);

    for (let i = 0; i < HISTORY_LIMIT + 10; i++) {
      history.record(makeDelta(i));
    }

    expect(history.undoStack.length).toBe(HISTORY_LIMIT);
  });

  it("does not cap the undo stack below HISTORY_LIMIT", () => {
    const history = new History(undefined as never);

    for (let i = 0; i < 100; i++) {
      history.record(makeDelta(i));
    }

    expect(history.undoStack.length).toBe(100);
  });
});
