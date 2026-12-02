import type { SaveModelSettings } from "@yatma/core";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

import {
  getLocalModelSettings,
  readLocalOpenRouterCredentials,
  removeLocalModelSettings,
  saveLocalModelSettings,
} from "./localModelSettings";

const store = new Map<string, string>();
vi.mock("../../db/database", () => ({
  getSyncMeta: async (key: string) => store.get(key) ?? null,
  setSyncMeta: async (key: string, value: string) => {
    store.set(key, value);
  },
}));

const input: SaveModelSettings = {
  apiKey: "sk-or-v1-local-dev-secret",
  model: "openai/gpt-4o-mini",
};

describe("local development model settings", () => {
  beforeEach(() => {
    store.clear();
  });

  it("saves and reads a key for the unsigned workspace without a worker", async () => {
    expect(await getLocalModelSettings(null)).toEqual({
      provider: "openrouter",
      model: "openai/gpt-4o-mini",
      source: "missing",
      canSaveKey: true,
    });
    expect(await saveLocalModelSettings(null, input)).toEqual({
      provider: "openrouter",
      model: input.model,
      source: "personal",
      canSaveKey: true,
    });
    expect(await getLocalModelSettings(null)).toMatchObject({ source: "personal" });
    expect(await getLocalModelSettings("user-a")).toMatchObject({ source: "missing" });
  });

  it("removes the on-device key", async () => {
    await saveLocalModelSettings(null, input);
    expect(await removeLocalModelSettings(null)).toMatchObject({ source: "missing" });
    expect(await getLocalModelSettings(null)).toMatchObject({ source: "missing" });
  });

  it("falls back to the unsigned store when promoting a key onto another account id", async () => {
    await saveLocalModelSettings(null, input);
    expect(await readLocalOpenRouterCredentials("user_test")).toEqual(input);
    expect(await readLocalOpenRouterCredentials(null)).toEqual(input);
  });
});
