import { Platform } from "react-native";
import { spokenPatchFromModel, type SpokenTaskPatch } from "@yatma/core";

import type { NativeSpeechEvent } from "../../../modules/local-speech/src/index";

export type LocalSpeechStatus =
  | { readonly state: "ready"; readonly locale: string }
  | { readonly state: "needs_download"; readonly locale: string; readonly reason: string }
  | { readonly state: "unavailable"; readonly reason: string };

export type LocalSpeechEvent =
  | { readonly type: "partial"; readonly text: string }
  | { readonly type: "final"; readonly text: string }
  | { readonly type: "error"; readonly message: string };

export type LocalSpeechListen = {
  readonly stop: () => Promise<string>;
  readonly cancel: () => Promise<void>;
};

const unavailable = (reason: string): LocalSpeechStatus => ({ state: "unavailable", reason });

async function nativeOrNull() {
  if (Platform.OS === "web") return null;
  try {
    const loaded = await import("../../../modules/local-speech/src/index");
    return loaded.loadLocalSpeechNative();
  } catch {
    return null;
  }
}

function readStatus(value: unknown, fallback: string): LocalSpeechStatus {
  if (typeof value !== "object" || value === null) return unavailable(fallback);
  const record = value as Record<string, unknown>;
  const locale = typeof record.locale === "string" && record.locale ? record.locale : "und";
  const reason = typeof record.reason === "string" && record.reason ? record.reason : fallback;
  if (record.state === "ready") return { state: "ready", locale };
  if (record.state === "needs_download") return { state: "needs_download", locale, reason };
  return unavailable(reason);
}

/** Whether the phone's free speech model can transcribe without a network. */
export async function probeLocalSpeech(): Promise<LocalSpeechStatus> {
  const native = await nativeOrNull();
  if (!native) return unavailable("This build has no on-device speech engine.");
  try {
    return readStatus(await native.probeSpeech(), "On-device speech is unavailable.");
  } catch (cause) {
    return unavailable(cause instanceof Error ? cause.message : "On-device speech is unavailable.");
  }
}

/** Ask the platform to install the speech language pack. */
export async function downloadLocalSpeech(): Promise<void> {
  const native = await nativeOrNull();
  if (!native) throw new Error("This build has no on-device speech engine.");
  await native.downloadSpeech();
}

/** Start an on-device listen. Stop finishes the utterance. Cancel drops it. */
export async function listenLocalSpeech(
  onEvent: (event: LocalSpeechEvent) => void,
): Promise<LocalSpeechListen> {
  const native = await nativeOrNull();
  if (!native) throw new Error("This build has no on-device speech engine.");
  let latest = "";
  let settle: ((text: string) => void) | null = null;
  const subscription = native.addListener("onSpeechEvent", (event: NativeSpeechEvent) => {
    if (event.type === "partial" || event.type === "final") {
      latest = event.text ?? "";
      onEvent({ type: event.type, text: latest });
      if (event.type === "final") settle?.(latest);
      return;
    }
    onEvent({ type: "error", message: event.message ?? "On-device speech failed." });
    settle?.(latest);
  });
  try {
    await native.startListening();
  } catch (cause) {
    subscription.remove();
    throw cause instanceof Error ? cause : new Error("On-device speech failed to start.");
  }
  return {
    async stop() {
      const finished = new Promise<string>((resolve) => {
        settle = resolve;
      });
      await native.stopListening();
      const text = await Promise.race([
        finished,
        new Promise<string>((resolve) => {
          setTimeout(() => resolve(latest), 2000);
        }),
      ]);
      subscription.remove();
      return text;
    },
    async cancel() {
      await native.cancelListening();
      subscription.remove();
    },
  };
}

/** Whether the phone's free language model can map a spoken task update. */
export async function probeLocalLanguage(): Promise<LocalSpeechStatus> {
  const native = await nativeOrNull();
  if (!native) return unavailable("This build has no on-device language model.");
  try {
    return readStatus(await native.probeLanguage(), "The on-device language model is unavailable.");
  } catch (cause) {
    return unavailable(cause instanceof Error ? cause.message : "The on-device language model is unavailable.");
  }
}

/** Download Gemini Nano when the phone reports it as downloadable. */
export async function downloadLocalLanguage(): Promise<void> {
  const native = await nativeOrNull();
  if (!native) throw new Error("This build has no on-device language model.");
  await native.downloadLanguage();
}

/** Map phrases the parser left unmatched. Invalid model output stays unmatched. */
export async function interpretUnmatched(
  phrases: readonly string[],
  today: string,
): Promise<SpokenTaskPatch> {
  if (phrases.length === 0) return { unmatched: [], commit: false };
  const native = await nativeOrNull();
  if (!native) return { unmatched: phrases, commit: false };
  try {
    const raw = await native.interpret([...phrases], today);
    return spokenPatchFromModel(raw, phrases, today);
  } catch {
    return { unmatched: phrases, commit: false };
  }
}

export type TaskReviewSuggestion = {
  readonly title?: string;
  readonly notes?: string;
  readonly estimateMinutes?: number | null;
  readonly note: string;
};

/** Ask the local language model for one task suggestion. Null when it cannot run. */
export async function suggestLocalReview(input: {
  readonly title: string;
  readonly notes: string;
  readonly estimateMinutes: number | null;
}): Promise<TaskReviewSuggestion | null> {
  const native = await nativeOrNull();
  if (!native) return null;
  try {
    const raw = await native.suggestReview({
      title: input.title,
      notes: input.notes,
      estimateMinutes: input.estimateMinutes,
    });
    if (typeof raw !== "object" || raw === null) return null;
    const record = raw as Record<string, unknown>;
    const note = typeof record.note === "string" ? record.note.trim() : "";
    if (!note) return null;
    return {
      ...(typeof record.title === "string" && record.title.trim() ? { title: record.title.trim() } : {}),
      ...(typeof record.notes === "string" ? { notes: record.notes } : {}),
      ...(record.estimateMinutes === null || typeof record.estimateMinutes === "number"
        ? { estimateMinutes: record.estimateMinutes }
        : {}),
      note,
    };
  } catch {
    return null;
  }
}
