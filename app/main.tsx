import { Component, lazy, Suspense, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import LoadError from "./error";
import "./styles";

// Keep the recovery screen in the entry bundle, so a missing game or
// library chunk can be retried without losing the room URL or seat.
const Playroom = lazy(() => import("./page"));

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
