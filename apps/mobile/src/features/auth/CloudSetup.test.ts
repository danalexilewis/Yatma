// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vite-plus/test";

import { WorkspaceContext } from "./workspaceContext";
import { generateSetupCode } from "./personalWorkspace";
import { writeClipboard } from "../../ui/clipboard";
import SignInScreen from "../../../app/(auth)/sign-in";

vi.mock("react-native", () => vi.importActual<typeof import("react-native")>("react-native-web"));
vi.mock("expo-router", () => ({
  Link: "a",
  Redirect: ({ href }: { href: string }) => href,
  useRouter: () => ({}),
}));
vi.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
vi.mock("@clerk/expo", () => ({ useSignIn: () => ({}), useSignUp: () => ({}) }));
vi.mock("@clerk/expo/apple", () => ({ useSignInWithApple: () => ({}) }));
vi.mock("../settings/ModelSettingsPanel", () => ({ ModelSettingsPanel: () => "Model settings" }));
vi.mock("./personalWorkspace", () => ({ generateSetupCode: vi.fn() }));
vi.mock("../../ui/clipboard", () => ({ writeClipboard: vi.fn() }));
vi.mock("../../ui", () => ({ Screen: "main", IconButton: () => null }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function setupText(address: string, clerkKey: string) {
  vi.stubEnv("EXPO_PUBLIC_SYNC_URL", address);
  vi.stubEnv("EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY", clerkKey);
  const container = document.createElement("div");
  container.innerHTML = renderToStaticMarkup(createElement(SignInScreen));
  return container.textContent;
}

it("signs in through Yatma regardless of the development server setting", () => {
  const text = setupText("wss://workspace.example/rpc?secret=hidden", "pk_test_private");
  expect(text).toContain("Sign in to Yatma");
  expect(text).toContain("Send code");
  expect(text).toContain("Create an account");
  expect(text).toContain("stay separate");
  expect(text).not.toMatch(/workspace.example|hidden|pk_test_private|Deploy Yatma/);
});

it("never asks an end user to configure Clerk or rebuild the app", () => {
  const text = setupText("", "");
  expect(text).toBe("/settings?section=account");
  expect(text).not.toMatch(/Send code|publishable|terminal|rebuild/i);
});

it("opens the storage guide only after sign-in", () => {
  vi.stubEnv("EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY", "pk_test_private");
  vi.stubEnv("EXPO_PUBLIC_WORKER_TEMPLATE_URL", "https://github.com/example/personal");
  const value = {
    owner: "user_a",
    origin: null,
    loading: false,
    loadFailed: false,
    connect: vi.fn(),
  };
  const html = renderToStaticMarkup(
    createElement(WorkspaceContext.Provider, { value }, createElement(SignInScreen)),
  );
  expect(html).toContain("Copy private setup code");
  expect(html).toContain("Connect another device");
  expect(html).not.toContain("Send code");
});

it("keeps the code out of the deployment link and reuses it when pairing is retried", async () => {
  const template = "https://github.com/example/personal";
  const origin = "https://yatma.example.workers.dev";
  const code = "private-test-code";
  vi.stubEnv("EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY", "pk_test_private");
  vi.stubEnv("EXPO_PUBLIC_WORKER_TEMPLATE_URL", template);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.mocked(generateSetupCode).mockResolvedValue(code);
  const connect = vi
    .fn()
    .mockRejectedValueOnce(new Error("unavailable"))
    .mockResolvedValue(undefined);
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  async function render(address: string | null) {
    const value = { owner: "user_a", origin: address, loading: false, loadFailed: false, connect };
    await act(async () =>
      root.render(createElement(WorkspaceContext.Provider, { value }, createElement(SignInScreen))),
    );
  }
  async function press(text: string) {
    const button = Array.from(container.querySelectorAll<HTMLElement>('[role="button"]')).find(
      (node) => node.textContent === text,
    )!;
    await act(async () => button.click());
  }
  try {
    await render(null);
    expect(container.querySelector('a[href*="deploy.workers"]')).toBeNull();
    await press("Copy private setup code");
    await press("Copy the same code again");
    expect(generateSetupCode).toHaveBeenCalledExactlyOnceWith("user_a");
    expect(writeClipboard).toHaveBeenLastCalledWith(code);
    expect(container.innerHTML).not.toContain(code);
    expect(container.querySelector<HTMLAnchorElement>('a[href*="deploy.workers"]')?.href).toBe(
      "https://deploy.workers.cloudflare.com/?url=" + encodeURIComponent(template),
    );
    const input = container.querySelector<HTMLInputElement>('input[aria-label="Worker URL"]')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
        input,
        origin,
      );
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await press("Verify and connect");
    expect(container.textContent).toContain("Couldn’t verify");
    expect(container.textContent).not.toContain("Model settings");
    await press("Verify and connect");
    expect(connect.mock.calls).toEqual([
      [origin, code],
      [origin, code],
    ]);
    await render(origin);
    expect(container.textContent).toContain("Model settings");
    expect(container.textContent).not.toContain("Couldn’t verify");
  } finally {
    await act(async () => root.unmount());
    container.remove();
  }
});
