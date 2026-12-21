import { pointFrom } from "@excalidraw/math";

import { areSnapLinesEqual, type SnapLine } from "../snapping";

const pointerLine = (
  x: number,
  y: number,
  direction: "horizontal" | "vertical" = "horizontal",
): SnapLine => ({
  type: "pointer",
  direction,
  points: [pointFrom(x, y), pointFrom(x + 100, y)],
});

describe("areSnapLinesEqual", () => {
  it("compares snap lines structurally instead of by reference", () => {
    const lineA = pointerLine(10, 20);
    const lineB = pointerLine(10, 20);
    expect(lineA).not.toBe(lineB);
    expect(areSnapLinesEqual([lineA], [lineB])).toBe(true);
  });

  it("detects changed points, types, directions and lengths", () => {
    expect(
      areSnapLinesEqual([pointerLine(10, 20)], [pointerLine(11, 20)]),
    ).toBe(false);
    expect(areSnapLinesEqual([pointerLine(10, 20)], [])).toBe(false);
    expect(
      areSnapLinesEqual(
        [pointerLine(10, 20)],
        [pointerLine(10, 20, "vertical")],
      ),
    ).toBe(false);
    expect(
      areSnapLinesEqual(
        [pointerLine(10, 20)],
        [
          {
            type: "points",
            points: pointerLine(10, 20).points,
          },
        ],
      ),
    ).toBe(false);
  });
});
