import { File } from "expo-file-system";
import { AppState, Platform } from "react-native";
import { useEffect, useRef, useState } from "react";
import {
  AudioModule,
  RecordingPresets,
  useAudioRecorder,
  useAudioRecorderState,
  type RecordingStatus,
} from "expo-audio";

import { transcribeWithWhisperRpc } from "./whisper";
import {
  listenLocalSpeech,
  probeLocalSpeech,
  type LocalSpeechListen,
} from "./localSpeech";

export {
  probeLocalSpeech,
  downloadLocalSpeech,
  probeLocalLanguage,
  downloadLocalLanguage,
  type LocalSpeechStatus,
} from "./localSpeech";
import { audioSession } from "../../application/audioSession";
import { configureAudioSession } from "../../application/audioMode";
import { createRecordingLifecycle } from "../../application/recordingLifecycle";
import { getConnectedTranscription } from "../settings/voicePreferences";

export type DictationResult = {
  readonly text: string;
  readonly source: "whisper_rpc" | "on_device";
};

type Rpc = (method: string, payload: unknown) => Promise<unknown>;

function discardAudio(uri: string) {
  try {
    if (Platform.OS === "web") URL.revokeObjectURL(uri);
    else new File(uri).delete();
  } catch {
    // The recorder cache may already have reclaimed the file.
  }
}

async function readAudio(uri: string) {
  if (Platform.OS !== "web") {
    return { audioBase64: await new File(uri).base64(), mimeType: "audio/m4a" };
  }
  const blob = await (await fetch(uri)).blob();
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
  return { audioBase64: dataUrl.slice(dataUrl.indexOf(",") + 1), mimeType: blob.type.split(";")[0] || "audio/webm" };
}

/** Records a local audio file, then sends it to the configured transcription RPC. */
export function useDictation() {
  const [error, setError] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [partial, setPartial] = useState("");
  const partialRef = useRef("");
  const localListen = useRef<LocalSpeechListen | null>(null);
  const releaseLocal = useRef<(() => void) | null>(null);
  const mounted = useRef(false);
  const generation = useRef(0);
  const preparing = useRef(false);
  const transcribingRef = useRef(false);
  const lifecycleRef = useRef<ReturnType<typeof createRecordingLifecycle> | null>(null);
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY, (status: RecordingStatus) => {
    if (!mounted.current || (!status.hasError && !status.mediaServicesDidReset)) return;
    generation.current += 1;
    preparing.current = false;
    setRecording(false);
    setError(status.error ?? "Audio was interrupted by the system. Please record again.");
    void lifecycleRef.current?.stop().catch(() => {});
  });
  const recorderState = useAudioRecorderState(recorder);

  useEffect(() => {
    mounted.current = true;
    const lifecycle = createRecordingLifecycle({
      requestPermission: async () => (await AudioModule.requestRecordingPermissionsAsync()).granted,
      configure: configureAudioSession,
      prepare: () => recorder.prepareToRecordAsync(),
      record: () => recorder.record(),
      stop: () => recorder.stop(),
      acquireSession: audioSession.acquireRecording,
    });
    lifecycleRef.current = lifecycle;
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active" || (!lifecycle.isRecording() && !preparing.current && !localListen.current)) return;
      generation.current += 1;
      preparing.current = false;
      setRecording(false);
      setError("Recording stopped because the app was interrupted.");
      void cancelRecording().catch(() => {});
    });
    return () => {
      mounted.current = false;
      generation.current += 1;
      subscription.remove();
      if (lifecycleRef.current === lifecycle) lifecycleRef.current = null;
      void lifecycle.dispose().then(() => { if (recorder.uri) discardAudio(recorder.uri); }).catch(() => {});
    };
  }, [recorder]);

  async function toggle(callRpc?: Rpc): Promise<DictationResult | null> {
    const lifecycle = lifecycleRef.current;
    if (!lifecycle || transcribingRef.current) return null;
    setError(null);
    if (preparing.current) {
      await cancelRecording();
      return null;
    }
    const ownGeneration = generation.current;
    function current() {
      return mounted.current && ownGeneration === generation.current;
    }
    const speech = await probeLocalSpeech();
    if (speech.state === "ready") {
      if (!localListen.current) {
        setPartial("");
        partialRef.current = "";
        const release = audioSession.acquireRecording();
        releaseLocal.current = release;
        try {
          await configureAudioSession();
          localListen.current = await listenLocalSpeech((event) => {
            if (event.type === "error") {
              setError(event.message);
              return;
            }
            partialRef.current = event.text;
            setPartial(event.text);
          });
          if (current()) setRecording(true);
        } catch (cause) {
          release();
          releaseLocal.current = null;
          localListen.current = null;
          await configureAudioSession().catch(() => {});
          if (current()) {
            setError(cause instanceof Error ? cause.message : "On-device speech failed to start.");
          }
        }
        return null;
      }
      setRecording(false);
      transcribingRef.current = true;
      setTranscribing(true);
      try {
        const text = await localListen.current.stop();
        localListen.current = null;
        releaseLocal.current?.();
        releaseLocal.current = null;
        await configureAudioSession().catch(() => {});
        return current() ? { text, source: "on_device" } : null;
      } catch (cause) {
        if (!current()) return null;
        const message = cause instanceof Error ? cause.message : "On-device speech failed.";
        setError(message);
        throw new Error(message);
      } finally {
        transcribingRef.current = false;
        if (mounted.current) setTranscribing(false);
      }
    }
    const connected = await getConnectedTranscription().catch(() => false);
    if (!connected || !callRpc) {
      await cancelRecording();
      if (current()) {
        setError(
          speech.state === "needs_download"
            ? speech.reason
            : "On-device speech is unavailable. Turn on connected transcription to send audio, or type instead.",
        );
      }
      return null;
    }
    if (!lifecycle.isRecording()) {
      preparing.current = true;
      try {
        const started = await lifecycle.start();
        if (current() && started) setRecording(true);
      } finally {
        if (current()) preparing.current = false;
      }
      return null;
    }

    setRecording(false);
    transcribingRef.current = true;
    setTranscribing(true);
    let uri: string | null = null;
    try {
      await lifecycle.stop();
      uri = recorder.uri;
      if (!current()) return null;
      if (!uri) throw new Error("No audio was saved. Please record again.");
      const audio = await readAudio(uri);
      if (!current()) return null;
      if (!audio.audioBase64) throw new Error("The recording was empty. Please try again.");
      const text = await transcribeWithWhisperRpc({ ...audio, callRpc });
      return current() ? { text, source: "whisper_rpc" } : null;
    } catch (cause) {
      if (!current()) return null;
      const message =
        cause instanceof Error ? cause.message : "Transcription failed. Please try again.";
      setError(message);
      throw new Error(message);
    } finally {
      if (uri) discardAudio(uri);
      transcribingRef.current = false;
      if (mounted.current) setTranscribing(false);
    }
  }

  async function cancelRecording() {
    if (
      !preparing.current &&
      !transcribingRef.current &&
      !lifecycleRef.current?.isRecording() &&
      !localListen.current
    )
      return;
    generation.current += 1;
    preparing.current = false;
    setRecording(false);
    setPartial("");
    partialRef.current = "";
    if (localListen.current) {
      const listen = localListen.current;
      localListen.current = null;
      await listen.cancel().catch(() => {});
      releaseLocal.current?.();
      releaseLocal.current = null;
      await configureAudioSession().catch(() => {});
    }
    await lifecycleRef.current?.stop();
    if (recorder.uri) discardAudio(recorder.uri);
  }

  function clearError() {
    setError(null);
  }

  return {
    error,
    recording: recording || recorderState.isRecording,
    durationMillis: recorderState.durationMillis,
    transcribing,
    partial,
    toggle,
    cancelRecording,
    clearError,
  };
}

export { transcribeWithWhisperRpc };

/** True when the mic can start: local speech is ready or needs a download, or connected transcription is on. */
export function useVoiceReady() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let active = true;
    void Promise.all([probeLocalSpeech(), getConnectedTranscription()])
      .then(([speech, connected]) => {
        if (!active) return;
        setReady(speech.state === "ready" || speech.state === "needs_download" || connected);
      })
      .catch(() => {
        if (active) setReady(false);
      });
    return () => {
      active = false;
    };
  }, []);
  return ready;
}
