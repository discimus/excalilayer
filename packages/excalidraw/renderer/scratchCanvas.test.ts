import { getScratchCanvas } from "./scratchCanvas";

describe("getScratchCanvas", () => {
  it("reuses the same scratch canvas for the same target", () => {
    const target = document.createElement("canvas");
    target.width = 400;
    target.height = 300;

    const createElement = vi.spyOn(document, "createElement");

    const first = getScratchCanvas(target);
    const second = getScratchCanvas(target);

    expect(second).toBe(first);
    expect(first.canvas).not.toBe(target);
    expect(first.canvas.width).toBe(400);
    expect(first.canvas.height).toBe(300);
    expect(
      createElement.mock.calls.filter(([tagName]) => tagName === "canvas"),
    ).toHaveLength(1);

    createElement.mockRestore();
  });

  it("keeps a separate scratch canvas per target", () => {
    const firstTarget = document.createElement("canvas");
    firstTarget.width = 200;
    firstTarget.height = 100;
    const secondTarget = document.createElement("canvas");
    secondTarget.width = 200;
    secondTarget.height = 100;

    expect(getScratchCanvas(firstTarget).canvas).not.toBe(
      getScratchCanvas(secondTarget).canvas,
    );
  });

  it("resizes the cached scratch when the target resizes", () => {
    const target = document.createElement("canvas");
    target.width = 400;
    target.height = 300;

    const first = getScratchCanvas(target);

    const createElement = vi.spyOn(document, "createElement");
    target.width = 800;
    target.height = 600;
    const resized = getScratchCanvas(target);

    expect(resized.canvas).toBe(first.canvas);
    expect(resized.context).toBe(first.context);
    expect(resized.canvas.width).toBe(800);
    expect(resized.canvas.height).toBe(600);
    expect(
      createElement.mock.calls.filter(([tagName]) => tagName === "canvas"),
    ).toHaveLength(0);

    createElement.mockRestore();
  });
});
