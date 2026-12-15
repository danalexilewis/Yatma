// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";

import { ChoiceMenu } from "./ChoiceMenu";

vi.mock("react-native", () => vi.importActual<typeof import("react-native")>("react-native-web"));
vi.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));

let root: Root;
let container: HTMLDivElement;

/** react-native-web reads clientWidth, which happy-dom leaves at 0. */
function wideViewport(width = 1280) {
  Object.defineProperty(document.documentElement, "clientWidth", {
    configurable: true,
    value: width,
  });
  Object.defineProperty(document.documentElement, "clientHeight", {
    configurable: true,
    value: 800,
  });
  const viewport = window.visualViewport;
  if (viewport) {
    Object.defineProperty(viewport, "width", { configurable: true, value: width });
    Object.defineProperty(viewport, "height", { configurable: true, value: 800 });
    Object.defineProperty(viewport, "scale", { configurable: true, value: 1 });
    viewport.dispatchEvent(new Event("resize"));
  } else {
    window.dispatchEvent(new Event("resize"));
  }
}

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  wideViewport();
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

function press(element: Element) {
  element.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 }));
  element.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, button: 0 }));
  element.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 }));
}

function menuPanel(): HTMLElement | null {
  let node = document.querySelector('[role="radio"]')?.parentElement ?? null;
  while (node) {
    if (getComputedStyle(node).position === "absolute") return node;
    node = node.parentElement;
  }
  return null;
}

it.each(["resize", "backdrop"])("keeps the menu anchor while closing after %s", async (reason) => {
  await act(async () => {
    root.render(
      createElement(ChoiceMenu, {
        label: "Sort",
        groups: [
          {
            options: [
              { label: "Priority", selected: true, onPress() {} },
              { label: "Title", onPress() {} },
            ],
          },
        ],
      }),
    );
  });
  const trigger = document.querySelector<HTMLElement>('[aria-label="Sort"]');
  if (!trigger) throw new Error("Sort trigger did not render");
  trigger.getBoundingClientRect = () =>
    ({
      x: 420,
      y: 80,
      left: 420,
      top: 80,
      width: 72,
      height: 36,
      right: 492,
      bottom: 116,
      toJSON() {
        return {};
      },
    }) as DOMRect;

  await act(async () => {
    press(trigger);
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

  const opened = menuPanel();
  expect(opened).toBeTruthy();
  expect(opened!.style.left).toBe("420px");
  expect(opened!.style.top).toBe("120px");

  const close = document.querySelector<HTMLElement>('[aria-label="Close menu"]');
  if (!close) throw new Error("Close menu control did not render");
  await act(async () => {
    if (reason === "resize") wideViewport(390);
    else press(close);
  });
  expect(trigger.getAttribute("aria-expanded")).toBe("false");

  const closing = menuPanel();
  expect(closing).toBeTruthy();
  expect(closing!.style.left).toBe("420px");
  expect(closing!.style.top).toBe("120px");
});
