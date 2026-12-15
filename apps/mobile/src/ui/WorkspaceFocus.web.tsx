import { useIsFocused } from "expo-router";
import { useEffect, useRef, type ReactElement } from "react";

import { restoreTaskFocus } from "../features/task/useTaskNavigation";
import { useTheme } from "../theme/theme";
import { radius, stroke } from "./geometry";

/** Expo keeps visited screens mounted. aria-hidden by itself still allows Tab into them. */
function Scene({ children }: { children: ReactElement }) {
  const focused = useIsFocused();
  return (
    <div inert={!focused} style={{ display: "contents" }}>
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
    firstVisible(root, 'h1, [role="heading"][aria-level="1"]') ??
    firstVisible(
      root,
      'button:enabled, a[href], [tabindex="0"], input:enabled, textarea:enabled',
    ) ??
    root;
  if (target.matches('h1,[role="heading"]')) target.tabIndex = -1;
  target.focus();
}

/** Keep keyboard focus visible in both the workspace and portalled dialogs. */
export function WorkspaceFocus({ pathname }: { pathname: string }) {
  const { colors } = useTheme();
  const ring = colors.pine;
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
        :focus-visible {
          outline: ${stroke.focus}px solid ${ring} !important;
          outline-offset: -${stroke.focus}px !important;
          box-shadow: inset 0 0 0 ${stroke.focus + stroke.selected}px ${colors.canvas} !important;
          scroll-margin: 8px;
        }
        :is(input, textarea, h1):focus-visible {
          outline-offset: ${stroke.selected}px !important;
          box-shadow: none !important;
        }
        #workspace-search:focus-visible {
          outline: ${stroke.selected}px solid transparent !important;
          box-shadow: inset 0 -${stroke.selected}px ${ring} !important;
        }
        [role="option"][aria-selected="true"] {
          outline: ${stroke.selected}px solid ${ring};
          outline-offset: -${stroke.selected}px;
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
