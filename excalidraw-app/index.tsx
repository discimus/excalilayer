import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { registerSW } from "virtual:pwa-register";

import ExcalidrawApp from "./App";

window.__EXCALIDRAW_SHA__ = import.meta.env.VITE_APP_GIT_SHA;

// Load Sentry (and its SDK chunk) only where error tracking is configured.
// This keeps the SDK out of the initial bundle for local/self-hosted usage.
const loadSentry =
  import.meta.env.VITE_APP_DISABLE_SENTRY !== "true" &&
  ["excalidraw.com", "staging.excalidraw.com", "vercel.app"].some((host) =>
    window.location.hostname.includes(host),
  );

if (loadSentry) {
  import("./sentry");
}

const rootElement = document.getElementById("root")!;
const root = createRoot(rootElement);
registerSW();
root.render(
  <StrictMode>
    <ExcalidrawApp />
  </StrictMode>,
);
