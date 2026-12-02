import type { ModelSettings, SaveModelSettings } from "@yatma/core";

import { getSyncMeta, setSyncMeta } from "../../db/database";
import { DEFAULT_CHAT_MODEL } from "./chatModels";

const META_PREFIX = "local.modelSettings:";
const DEFAULT_MODEL = DEFAULT_CHAT_MODEL;

type StoredKey = {
  readonly apiKey: string;
  readonly model: string;
};

function storageKey(accountId: string | null) {
  return `${META_PREFIX}${accountId ?? "local"}`;
}

async function readStored(accountId: string | null): Promise<StoredKey | null> {
  const raw = await getSyncMeta(storageKey(accountId));
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<StoredKey>;
    if (typeof parsed.apiKey !== "string" || parsed.apiKey.trim().length < 16) return null;
    return {
      apiKey: parsed.apiKey,
      model:
        typeof parsed.model === "string" && parsed.model.includes("/")
          ? parsed.model
          : DEFAULT_MODEL,
    };
  } catch {
    return null;
  }
}

function status(stored: StoredKey | null): ModelSettings {
  return {
    provider: "openrouter",
    model: stored?.model ?? DEFAULT_MODEL,
    source: stored ? "personal" : "missing",
    canSaveKey: true,
  };
}

/** Raw on-device key for promoting onto a STAGE=dev Worker after connect. */
export async function readLocalOpenRouterCredentials(
  accountId: string | null,
): Promise<StoredKey | null> {
  const primary = await readStored(accountId);
  if (primary) return primary;
  if (accountId !== null) return readStored(null);
  return null;
}

/** Unsigned local development stores the OpenRouter key on-device, never in the event log. */
export async function getLocalModelSettings(accountId: string | null): Promise<ModelSettings> {
  return status(await readStored(accountId));
}

/** Persist a development OpenRouter key for this local workspace. */
export async function saveLocalModelSettings(
  accountId: string | null,
  input: SaveModelSettings,
): Promise<ModelSettings> {
  await setSyncMeta(
    storageKey(accountId),
    JSON.stringify({ apiKey: input.apiKey, model: input.model } satisfies StoredKey),
  );
  return status({ apiKey: input.apiKey, model: input.model });
}

/** Drop the on-device development key. */
export async function removeLocalModelSettings(accountId: string | null): Promise<ModelSettings> {
  await setSyncMeta(storageKey(accountId), "");
  return status(null);
}
