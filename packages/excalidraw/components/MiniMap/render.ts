import { applyDarkModeFilter, COLOR_PALETTE, THEME } from "@excalidraw/common";
import {
  getElementBounds,
  getLayerForElement,
  isFrameLikeElement,
  isFreeDrawElement,
  isImageElement,
  isLinearElement,
  isTextElement,
} from "@excalidraw/element";

import type { ElementsMap, ExcalidrawElement } from "@excalidraw/element/types";
import type { Theme } from "@excalidraw/element/types";

import type { MiniMapTransform } from "./helpers";

const MAX_LINEAR_POINTS = 64;

const isTransparent = (color: string | undefined) =>
  !color || color === "transparent" || color === "rgba(0,0,0,0)";

// Images (and other elements with no usable color) have both stroke and
// background set to `transparent`. Painting with that color draws nothing, so
// fall back to a neutral gray to keep their bounds visible in the minimap.
const PLACEHOLDER_COLOR = COLOR_PALETTE.gray[3];

const getElementColor = (element: ExcalidrawElement, theme: Theme) => {
  const hasFill = !isTransparent(element.backgroundColor);
  const color = hasFill ? element.backgroundColor : element.strokeColor;
  return applyDarkModeFilter(
    isTransparent(color) ? PLACEHOLDER_COLOR : color,
    theme === THEME.DARK,
  );
};

const getElementAlpha = (
  element: ExcalidrawElement,
  elementsMap: ElementsMap,
) => {
  const layer = getLayerForElement(element, elementsMap);
  const layerOpacity = layer && !layer.isDeleted ? layer.opacity : 1;
  return Math.max(0.08, Math.min(1, (element.opacity / 100) * layerOpacity));
};

export const renderMiniMapElements = ({
  ctx,
  elements,
  elementsMap,
  transform,
  theme,
}: {
  ctx: CanvasRenderingContext2D;
  elements: readonly ExcalidrawElement[];
  elementsMap: ElementsMap;
  transform: MiniMapTransform;
  theme: Theme;
}) => {
  for (const element of elements) {
    if (element.isDeleted) {
      continue;
    }

    const [x1, y1, x2, y2] = getElementBounds(element, elementsMap);
    const left =
      transform.offsetX + (x1 - transform.bounds[0]) * transform.scale;
    const top =
      transform.offsetY + (y1 - transform.bounds[1]) * transform.scale;
    const width = Math.max((x2 - x1) * transform.scale, 0.6);
    const height = Math.max((y2 - y1) * transform.scale, 0.6);
    const color = getElementColor(element, theme);
    const alpha = getElementAlpha(element, elementsMap);

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;

    if (isFrameLikeElement(element)) {
      ctx.setLineDash([3, 3]);
      ctx.strokeRect(left, top, width, height);
      ctx.restore();
      continue;
    }

    if (isLinearElement(element)) {
      const points =
        "points" in element && element.points.length ? element.points : null;

      if (points && points.length >= 2) {
        const step = Math.max(1, Math.ceil(points.length / MAX_LINEAR_POINTS));
        ctx.beginPath();
        for (let index = 0; index < points.length; index += step) {
          const point = points[index];
          const px =
            transform.offsetX +
            (element.x + point[0] - transform.bounds[0]) * transform.scale;
          const py =
            transform.offsetY +
            (element.y + point[1] - transform.bounds[1]) * transform.scale;
          if (index === 0) {
            ctx.moveTo(px, py);
          } else {
            ctx.lineTo(px, py);
          }
        }
        const lastPoint = points[points.length - 1];
        ctx.lineTo(
          transform.offsetX +
            (element.x + lastPoint[0] - transform.bounds[0]) * transform.scale,
          transform.offsetY +
            (element.y + lastPoint[1] - transform.bounds[1]) * transform.scale,
        );
        ctx.stroke();
        ctx.restore();
        continue;
      }
    }

    if (isFreeDrawElement(element)) {
      ctx.globalAlpha = Math.min(alpha, 0.6);
      ctx.fillRect(left, top, width, height);
      ctx.restore();
      continue;
    }

    if (isTextElement(element)) {
      ctx.globalAlpha = Math.min(alpha, 0.7);
      ctx.fillRect(left, top, width, height);
      ctx.restore();
      continue;
    }

    if (isImageElement(element)) {
      // Images are not loaded into the minimap; draw a placeholder rectangle
      // with the image's bounds (cropped size included) plus an outline, so it
      // reads as an image instead of an empty area.
      ctx.globalAlpha = Math.min(alpha, 0.45);
      ctx.fillRect(left, top, width, height);
      ctx.globalAlpha = Math.min(alpha, 0.85);
      ctx.strokeRect(
        left + 0.5,
        top + 0.5,
        Math.max(width - 1, 0),
        Math.max(height - 1, 0),
      );
      ctx.restore();
      continue;
    }

    switch (element.type) {
      case "ellipse": {
        ctx.beginPath();
        ctx.ellipse(
          left + width / 2,
          top + height / 2,
          width / 2,
          height / 2,
          0,
          0,
          Math.PI * 2,
        );
        ctx.fill();
        break;
      }
      case "diamond": {
        ctx.beginPath();
        ctx.moveTo(left + width / 2, top);
        ctx.lineTo(left + width, top + height / 2);
        ctx.lineTo(left + width / 2, top + height);
        ctx.lineTo(left, top + height / 2);
        ctx.closePath();
        ctx.fill();
        break;
      }
      case "stickynote":
      case "embeddable":
      case "iframe": {
        ctx.fillRect(left, top, width, height);
        break;
      }
      default: {
        ctx.fillRect(left, top, width, height);
        break;
      }
    }

    ctx.restore();
  }
};
