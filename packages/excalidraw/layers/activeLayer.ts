import type { LayerId } from "@excalidraw/element/types";

import { atom } from "../editor-jotai";

/**
 * Layer newly-created elements are inserted into.
 *
 * This is local view state: it is not exported, not synced to collaborators,
 * and not part of undo/redo. `null` means "no active explicit layer" (legacy
 * behavior: content belongs to the implicit base layer).
 */
export const activeLayerIdAtom = atom<LayerId | null>(null);
