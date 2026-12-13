import { useCallback, useEffect } from "react";

import { EDITOR_LS_KEYS } from "@excalidraw/common";

import { EditorLocalStorage } from "../../data/EditorLocalStorage";
import { atom, useAtom } from "../../editor-jotai";

/**
 * Whether scrolling over the minimap zooms the board.
 *
 * This is a local view preference: it is not exported, not synced to
 * collaborators, and not part of undo/redo.
 */
export const minimapZoomAtom = atom(true);

const readStoredPreference = () => {
  const stored = EditorLocalStorage.get<boolean>(EDITOR_LS_KEYS.MINIMAP_ZOOM);
  return typeof stored === "boolean" ? stored : null;
};

/** Minimap wheel-zoom preference, persisted in the editor's localStorage. */
export const useMinimapZoomPreference = () => {
  const [enabled, setAtom] = useAtom(minimapZoomAtom);

  useEffect(() => {
    const stored = readStoredPreference();
    if (stored !== null) {
      setAtom(stored);
    }
  }, [setAtom]);

  const setEnabled = useCallback(
    (value: boolean) => {
      setAtom(value);
      EditorLocalStorage.set(EDITOR_LS_KEYS.MINIMAP_ZOOM, value);
    },
    [setAtom],
  );

  return [enabled, setEnabled] as const;
};
