import { useIsFocused } from "expo-router";
import { useEffect, useRef, type KeyboardEvent, type ReactElement } from "react";

import { restoreTaskFocus } from "../features/task/useTaskNavigation";
import { useTheme, withAlpha } from "../theme/theme";
import { radius, stroke } from "./geometry";

// RN Web assumes every link is an anchor. Imperative navigation renders a div instead.
function activateLink(event: KeyboardEvent<HTMLDivElement>) {
  if (
    event.key !== "Enter" ||
    event.repeat ||
    event.nativeEvent.isComposing ||
    event.defaultPrevented
  )
    return;
  const target = event.target;
  if (!(target instanceof HTMLElement) || !target.matches('div[role="link"][tabindex="0"]')) return;
  event.preventDefault();
  event.stopPropagation();
  target.click();
}

/** Expo keeps visited screens mounted. aria-hidden by itself still allows Tab into them. */
function Scene({ children }: { children: ReactElement }) {
  const focused = useIsFocused();
  return (
    <div inert={!focused} onKeyDownCapture={activateLink} style={{ display: "contents" }}>
      {children}
    </div>
  );
}

export function workspaceScene({ children }: { children: ReactElement }) {
  return <Scene>{children}</Scene>;
}

function firstVisible(root: HTMLElement, selector: string) {
  return Array.from(root.querySelectorAll<HTMLElement>(selector)).find(
    (element) =>
      !element.closest('[inert], [aria-hidden="true"]') && element.getClientRects().length > 0,
  );
}

/** Enter the primary field on keyboard workspaces, or the page title before its actions. */
export function focusWorkspace() {
  const root = document.getElementById("workspace-content");
  if (!root || document.querySelector('[aria-modal="true"]')) return;
  const field = window.matchMedia("(pointer: fine)").matches
    ? firstVisible(root, '[data-workspace-input="true"]')
    : undefined;
  const target =
    field ??
    firstVisible(root, '[data-workspace-title="true"]') ??
    firstVisible(root, ':is(h1, [role="heading"][aria-level="1"]):not([tabindex])') ??
    root;
  if (target.matches('h1, [role="heading"]')) {
    target.dataset.workspaceTitle = "true";
    target.tabIndex = -1;
  }
  target.focus({ preventScroll: true });
}

/** Keep keyboard focus visible in both the workspace and portalled dialogs. */
export function WorkspaceFocus({ pathname }: { pathname: string }) {
  const { colors } = useTheme();
  const ring = `var(--focus-color, ${colors.pine})`;
  const previous = useRef<string | undefined>(undefined);
  useEffect(() => {
    const from = previous.current;
    previous.current = pathname;
    if (pathname.startsWith("/task/")) return;
    const frame = requestAnimationFrame(() => {
      if (from?.startsWith("/task/") && restoreTaskFocus()) return;
      if (
        from?.startsWith("/task/") &&
        document.activeElement !== document.body &&
        !document.activeElement?.closest('[inert], [aria-hidden="true"]')
      )
        return;
      focusWorkspace();
    });
    return () => cancelAnimationFrame(frame);
  }, [pathname]);

  return (
    <>
      <style>{`
        /* Let each control's own radius win, including circular icons and segmented buttons. */
        :where(:focus-visible) { border-radius: ${radius.tile}px; }
        :focus-visible {
          outline: ${stroke.focus}px solid ${ring};
          outline-offset: ${stroke.outline}px;
          scroll-margin: 8px;
        }
        /* These landmarks establish reading and Tab order on entry. */
        #workspace-content:focus, [data-workspace-title="true"]:focus {
          outline: none;
        }

        /* Only the text field lights up the frame. Its sibling actions have their own rings. */
        [data-focus="frame"]:has(> :is(input, textarea):focus) {
          outline: ${stroke.outline}px solid ${ring};
          outline-offset: -${stroke.outline}px;
          box-shadow: 0 0 0 ${stroke.focus}px ${withAlpha(colors.pine, 0.16)};
        }
        [data-focus="frame"]:has(> :is(input, textarea)[aria-invalid="true"]:focus) {
          outline-color: ${colors.danger};
          box-shadow: 0 0 0 ${stroke.focus}px ${withAlpha(colors.danger, 0.16)};
        }
        @media (prefers-reduced-motion: no-preference) {
          [data-focus="frame"] { transition: box-shadow 120ms ease-out; }
        }
        [data-focus="frame"] > :is(input, textarea):focus,
        :focus-visible:has(> :is([data-focus="mark"], [data-focus="label"])) {
          outline: none;
        }
        :is(input, textarea):focus-visible {
          outline-offset: -${stroke.outline}px;
        }
        input[role="switch"]:focus-visible {
          border-radius: ${radius.round}px;
          outline-offset: ${stroke.selected}px;
        }
        [data-focus="underline"]:focus-visible {
          border-radius: 0;
          outline-color: transparent;
          box-shadow: inset 0 -${stroke.focus}px ${ring};
        }

        @media (forced-colors: active) {
          [data-focus="underline"]:focus-visible { outline-color: Highlight; }
        }

        /* Put the ring around the mark or text, leaving the full touch target available. */
        [data-focus="label"] { width: fit-content; max-width: 100%; }
        :focus-visible > :is([data-focus="mark"], [data-focus="label"]) {
          outline: ${stroke.focus}px solid ${ring};
          outline-offset: ${stroke.selected}px;
        }
        :focus-visible > [data-focus="label"] { border-radius: ${radius.detail}px; }

        [data-focus="chrome"], a[role="tab"] { --focus-color: ${colors.chromeInk}; }
        [data-focus="primary"] { --focus-color: ${colors.onPine}; }
        [data-focus="scene"] { --focus-color: #fff; }
        [data-focus="chrome"] :focus-visible,
        a[role="tab"]:focus-visible,
        [data-focus="inset"]:focus-visible {
          outline-offset: -${stroke.focus + stroke.selected}px;
        }
        [role="option"][aria-selected="true"] {
          outline: ${stroke.focus}px solid ${ring};
          outline-offset: -${stroke.focus}px;
        }
        .workspace-skip {
          position: absolute;
          z-index: 100;
          top: 8px;
          left: 8px;
          padding: 16px;
          border-radius: ${radius.control}px;
          background: ${colors.surface};
          color: ${colors.ink};
          transform: translateY(-150%);
        }
        .workspace-skip:focus { transform: none; }
      `}</style>
      <button className="workspace-skip" onClick={focusWorkspace}>
        Skip to content
      </button>
    </>
  );
}
