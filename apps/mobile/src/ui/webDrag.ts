import type { ComponentRef } from "react";
import { Platform, type View } from "react-native";

/** Pointer capture keeps mouse and touch drags active outside the original web element. */
export function webDrag(
  start: () => void,
  move: (x: number, y: number, dy: number, dx: number) => void,
  end: (x: number, y: number, dy: number, dx: number) => void,
  cancel: () => void,
  followScroll = false,
) {
  return (node: ComponentRef<typeof View> | null) => {
    if (Platform.OS !== "web" || !(node instanceof HTMLElement)) return;
    if (followScroll) {
      node.style.cursor = node.onpointerup ? "grabbing" : "grab";
      node.style.userSelect = "none";
    }
    node.onpointerdown = (e) => {
      if (!e.isPrimary || e.button !== 0 || node.onpointerup) return;
      const { clientX: x, clientY: y, pointerId } = e;
      const listeners = new AbortController();
      const options = { capture: true, signal: listeners.signal };
      node.setPointerCapture(pointerId);
      if (followScroll) node.style.cursor = "grabbing";
      start();
      const anchor = followScroll ? node.parentElement : null;
      const origin = anchor?.getBoundingClientRect();
      let last = e;
      function update() {
        const rect = anchor?.getBoundingClientRect();
        move(
          last.clientX,
          last.clientY,
          last.clientY - y + (origin && rect ? origin.top - rect.top : 0),
          last.clientX - x + (origin && rect ? origin.left - rect.left : 0),
        );
      }
      if (followScroll) {
        document.addEventListener("scroll", update, options);
        window.addEventListener("resize", update, options);
      }
      node.onpointermove = (event) => {
        if (event.pointerId !== pointerId) return;
        last = event;
        update();
      };
      const clear = () => {
        if (followScroll) node.style.cursor = "grab";
        listeners.abort();
        node.onpointerup = null;
        node.onpointermove = null;
        node.onpointercancel = null;
        if (node.hasPointerCapture(pointerId)) node.releasePointerCapture(pointerId);
      };
      const interrupt = (event: PointerEvent) => {
        if (event.pointerId !== pointerId) return;
        clear();
        cancel();
      };
      node.onpointerup = (event) => {
        if (event.pointerId !== pointerId) return;
        clear();
        end(event.clientX, event.clientY, event.clientY - y, event.clientX - x);
      };
      node.onpointercancel = interrupt;
      document.addEventListener("lostpointercapture", interrupt, options);
      window.addEventListener(
        "keyup",
        (event) => {
          if (event.key !== "Escape") return;
          event.preventDefault();
          event.stopPropagation();
          clear();
          cancel();
        },
        options,
      );
      window.addEventListener(
        "blur",
        () => {
          clear();
          cancel();
        },
        { signal: listeners.signal },
      );
    };
  };
}
