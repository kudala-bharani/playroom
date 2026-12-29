import { useEffect, type RefObject } from "react";

// Some mobile browsers shrink only the visual viewport when a keyboard
// opens. Let each game fit its form into that space, preserving pinch zoom.
export function useKeyboardViewport(target: RefObject<HTMLElement | null>, active = true) {
  useEffect(() => {
    const game = target.current;
    const viewport = window.visualViewport;
    if (!game || !viewport || !active) return;
    const reset = () => {
      game.removeAttribute("data-keyboard");
      game.style.removeProperty("--visible-top");
      game.style.removeProperty("--visible-height");
    };
    const resize = () => {
      if (viewport.scale !== 1 || window.innerHeight - viewport.height < 100) return reset();
      if (!game.hasAttribute("data-keyboard") && !game.querySelector("input:focus, textarea:focus")) return;
      game.setAttribute("data-keyboard", "");
      game.style.setProperty("--visible-top", viewport.offsetTop + "px");
      game.style.setProperty("--visible-height", viewport.height + "px");
    };
    resize();
    viewport.addEventListener("resize", resize);
    viewport.addEventListener("scroll", resize);
    game.addEventListener("focusin", resize);
    return () => {
      reset();
      viewport.removeEventListener("resize", resize);
      viewport.removeEventListener("scroll", resize);
      game.removeEventListener("focusin", resize);
    };
  }, [target, active]);
}
