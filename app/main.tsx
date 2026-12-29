import { Component, lazy, Suspense, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import LoadError from "./error";
import "./styles";

// Keep the recovery screen in the entry bundle, so a missing game or
// library chunk can be retried without losing the room URL or seat.
const Playroom = lazy(() => import("./page"));

// Only the installed app downloads the full catalogue. In a normal browser
// tab the dictionary, workers and party screens stay on demand.
if (import.meta.env.PROD && "serviceWorker" in navigator &&
    (window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?:boolean }).standalone)) {
  window.addEventListener("load", () => {
    void navigator.serviceWorker.register(import.meta.env.BASE_URL + "offline.js", {
      scope: import.meta.env.BASE_URL,
    }).catch(() => { /* Game play still works online if storage is unavailable. */ });
  }, { once: true });
}

class LoadingBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? <LoadError /> : this.props.children;
  }
}

createRoot(document.getElementById("root")!).render(
  <LoadingBoundary>
    <Suspense fallback={<main className="waiting" role="status">Loading Playroom…</main>}>
      <Playroom />
    </Suspense>
  </LoadingBoundary>
);
