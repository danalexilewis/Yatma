// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";

import { useDictation } from "./index";

const audio = vi.hoisted(() => ({
  permission: vi.fn(),
  recorder: { prepareToRecordAsync: vi.fn(), record: vi.fn(), stop: vi.fn() },
}));
vi.mock("expo-audio", () => ({
  AudioModule: { requestRecordingPermissionsAsync: audio.permission },
  RecordingPresets: { HIGH_QUALITY: {} },
  useAudioRecorder: () => audio.recorder,
  useAudioRecorderState: () => ({ isRecording: false }),
}));
vi.mock("expo-file-system", () => ({ File: vi.fn() }));
vi.mock("react-native", () => ({
  AppState: { addEventListener: () => ({ remove: vi.fn() }) },
  Platform: { OS: "ios" },
}));
vi.mock("../../application/audioMode", () => ({ configureAudioSession: async () => {} }));
vi.mock("./localSpeech", () => ({
  probeLocalSpeech: async () => ({ state: "unavailable", reason: "test" }),
  listenLocalSpeech: vi.fn(),
}));
vi.mock("../settings/voicePreferences", () => ({
  getConnectedTranscription: async () => true,
}));

it("requires a transcription client before asking to record", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const root = createRoot(document.createElement("div"));
  let dictation: ReturnType<typeof useDictation>;
  function Harness() {
    dictation = useDictation();
    return null;
  }
  try {
    await act(async () => root.render(createElement(Harness)));
    await act(async () => { await dictation.toggle(); });
    expect(audio.permission).not.toHaveBeenCalled();
    expect(audio.recorder.record).not.toHaveBeenCalled();
    audio.permission.mockResolvedValue({ granted: true });
    await act(async () => { await dictation.toggle(vi.fn()); });
    expect(audio.permission).toHaveBeenCalledTimes(1);
    expect(audio.recorder.record).toHaveBeenCalledTimes(1);
    await act(async () => { await dictation.toggle(); });
    expect(audio.recorder.stop).toHaveBeenCalledTimes(1);
  } finally {
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  }
});
