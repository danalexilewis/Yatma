import { useEffect } from "react";
import { Text, View } from "react-native";

import { IconButton } from "../../ui";
import { useTheme } from "../../theme/theme";
import { getSyncEngine } from "../../sync/engine";
import { useDictation, useVoiceReady } from "./index";

/** Microphone for a new-task title. The title waits for Save. */
export function TitleDictation(props: {
  readonly value: string;
  readonly onChangeText: (text: string) => void;
  readonly disabled?: boolean;
}) {
  const theme = useTheme();
  const dictation = useDictation();
  const voiceReady = useVoiceReady();

  useEffect(() => {
    if (!dictation.recording || !dictation.partial) return;
    props.onChangeText(dictation.partial);
  }, [dictation.partial, dictation.recording, props.onChangeText]);

  if (!voiceReady && !dictation.recording) return null;

  async function onMic() {
    if (props.disabled || dictation.transcribing) return;
    dictation.clearError();
    const engine = getSyncEngine();
    const result = await dictation.toggle(
      engine ? (method, payload) => engine.client.callRpc(method, payload) : undefined,
    );
    if (result?.text.trim()) props.onChangeText(result.text.trim());
  }

  return (
    <View>
      <IconButton
        name={dictation.recording ? "stop-circle-outline" : "mic-outline"}
        accessibilityLabel={dictation.recording ? "Stop dictation" : "Dictate task name"}
        disabled={props.disabled || dictation.transcribing}
        color={theme.colors.pine}
        onPress={() => void onMic()}
      />
      {dictation.error ? (
        <Text accessibilityRole="alert" style={{ color: theme.colors.danger, fontSize: 12 }}>
          {dictation.error}
        </Text>
      ) : null}
    </View>
  );
}
