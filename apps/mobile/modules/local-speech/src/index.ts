import { requireNativeModule, type EventSubscription } from "expo";

export type NativeSpeechEvent = {
  readonly type: "partial" | "final" | "error";
  readonly text?: string;
  readonly message?: string;
};

type LocalSpeechNative = {
  probeSpeech(): Promise<unknown>;
  downloadSpeech(): Promise<void>;
  startListening(): Promise<void>;
  stopListening(): Promise<void>;
  cancelListening(): Promise<void>;
  probeLanguage(): Promise<unknown>;
  downloadLanguage(): Promise<void>;
  interpret(phrases: readonly string[], today: string): Promise<unknown>;
  suggestReview(input: Record<string, unknown>): Promise<unknown>;
  addListener(event: "onSpeechEvent", listener: (event: NativeSpeechEvent) => void): EventSubscription;
};

/** Native speech and language calls. Throws when the module is not in this binary. */
export function loadLocalSpeechNative(): LocalSpeechNative {
  return requireNativeModule<LocalSpeechNative>("LocalSpeech");
}
