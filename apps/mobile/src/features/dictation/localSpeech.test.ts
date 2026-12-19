import { expect, it, vi } from "vite-plus/test";

vi.mock("react-native", () => ({ Platform: { OS: "web" } }));
vi.mock("../../../modules/local-speech/src/index", () => ({
  loadLocalSpeechNative: () => {
    throw new Error("missing");
  },
}));

import { probeLocalLanguage, probeLocalSpeech } from "./localSpeech";

it("reports speech and the language model unavailable on web", async () => {
  expect(await probeLocalSpeech()).toEqual({
    state: "unavailable",
    reason: "This build has no on-device speech engine.",
  });
  expect(await probeLocalLanguage()).toEqual({
    state: "unavailable",
    reason: "This build has no on-device language model.",
  });
});
