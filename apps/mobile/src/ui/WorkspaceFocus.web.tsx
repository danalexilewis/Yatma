import { useIsFocused } from "expo-router";
import { useEffect, useRef, type ReactElement } from "react";

import { useTheme } from "../theme/theme";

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
  const { colors, scheme } = useTheme();
  const ring = scheme === "dark" ? "#7BE7B5" : "#146B40";
  const previous = useRef<string | undefined>(undefined);
  useEffect(() => {
    const from = previous.current;
    previous.current = pathname;
    if (pathname.startsWith("/task/")) return;
    const frame = requestAnimationFrame(() => {
      // Closing task details restores the exact invoking control.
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
          outline: 3px solid ${ring} !important;
          outline-offset: -3px !important;
          box-shadow: inset 0 0 0 5px ${colors.canvas} !important;
          scroll-margin: 8px;
        }
        :is(input, textarea, h1):focus-visible {
          outline-offset: 2px !important;
          box-shadow: none !important;
        }
        #workspace-search:focus-visible {
          outline: 2px solid transparent !important;
          box-shadow: inset 0 -2px ${ring} !important;
        }
        [role="option"][aria-selected="true"] {
          outline: 2px solid ${ring};
          outline-offset: -3px;
        }
        .workspace-skip {
          position: absolute;
          z-index: 100;
          top: 8px;
          left: 8px;
          padding: 16px;
          border-radius: 12px;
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
