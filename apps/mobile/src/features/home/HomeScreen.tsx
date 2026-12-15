import { selectTodayTasks } from "@yatma/core";
import { Link, usePathname } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { selectMorningSuggestions, useMorningReviewActions, type MorningReviewAction } from "../../application/morningReview";
import { useMorningReviewClock } from "../../application/morningReviewClock";
import { getSyncEngine } from "../../sync/engine";
import { useTheme } from "../../theme/theme";
import { IconButton } from "../../ui/IconButton";
import { useDictation } from "../dictation";
import { useStackPlayer } from "../player/PlayerProvider";
import { useTaskNavigation } from "../task/useTaskNavigation";
import { interpretReview } from "./reviewSpeech";

export function HomeScreen() {
  const { date, state } = useStackPlayer();
  return <HomeDay key={JSON.stringify([state.accountId, date])} />;
}

function HomeDay() {
  const { colors, touch } = useTheme();
  const insets = useSafeAreaInsets();
  const player = useStackPlayer();
  const clock = useMorningReviewClock();
  const review = useMorningReviewActions();
  const navigation = useTaskNavigation();
  const [reviewing, setReviewing] = useState(false);
  const [text, setText] = useState("");
  const [preview, setPreview] = useState<{ actions: MorningReviewAction[]; key: string } | null>(null);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const dictation = useDictation();
  const pathname = usePathname();
  const cancel = useRef(dictation.cancelRecording);
  cancel.current = dictation.cancelRecording;
  useEffect(() => {
    if (pathname !== "/") void cancel.current().catch(() => {});
  }, [pathname]);

  if (!player.state.ready || (!clock.ready && !clock.error)) return <ActivityIndicator />;
  const tasks = selectTodayTasks(player.state.folded, player.date, player.dayId);
  const suggestions = reviewing ? selectMorningSuggestions(player.state.folded, player.date) : [];
  const voiceBusy = dictation.transcribing || dictation.recording;
  const hasDraft = Boolean(text.trim() || preview);
  const date = new Intl.DateTimeFormat(undefined, {
    weekday: "long", month: "long", day: "numeric", timeZone: "UTC",
  }).format(new Date(player.date + "T12:00:00Z"));

  async function run(action: () => Promise<void>, message: string) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      await action();
      setStatus(message);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The change could not be saved. Try again.");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  async function onMic() {
    if (inFlight.current || dictation.transcribing) return;
    const engine = getSyncEngine();
    if (!engine) {
      setError("Connect transcription to use the microphone. You can type or review using the task controls.");
      return;
    }
    setError("");
    setPreview(null);
    try {
      const result = await dictation.toggle((method, payload) => engine.client.callRpc(method, payload));
      if (result) {
        if (!result.text.trim()) setError("No speech was detected. Try again or type your changes.");
        else setText((prior) => prior.trim() ? prior.trimEnd() + "; " + result.text : result.text);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not transcribe the recording.");
    }
  }

  function previewChanges() {
    setError("");
    try {
      setPreview({ actions: interpretReview(text, tasks, suggestions), key: review.reviewKey });
    } catch (cause) {
      setPreview(null);
      setError(cause instanceof Error ? cause.message : "Could not understand these changes.");
    }
  }

  function clearDraft() {
    setText("");
    setPreview(null);
    setError("");
    dictation.clearError();
  }

  function taskName(id: string) {
    return [...tasks, ...suggestions].find((task) => task.id === id)?.title ?? "Unavailable task";
  }

  function describe(action: MorningReviewAction) {
    const name = taskName(action.taskId);
    switch (action.kind) {
      case "add": return `Add ${name} to today`;
      case "remove": return `Remove ${name} from today`;
      case "first": return `Put ${name} first`;
      case "before": return `Move ${name} before ${taskName(action.beforeTaskId)}`;
      case "up": return `Move ${name} up`;
      case "down": return `Move ${name} down`;
    }
  }

  return (
    <ScrollView keyboardShouldPersistTaps="handled" style={{ backgroundColor: colors.canvas }} contentContainerStyle={{
      paddingHorizontal: 24, paddingTop: insets.top + 48, paddingBottom: insets.bottom + 36,
    }}>
      <View style={{ width: "100%", maxWidth: 650, alignSelf: "center", gap: 22 }}>
        <View style={{ gap: 6 }}>
          <Text style={{ color: colors.muted, fontSize: 15 }}>{date}</Text>
          <Text role="heading" style={{ color: colors.ink, fontSize: 38, fontWeight: "600" }}>
            {reviewing ? "Review today's tasks" : clock.due ? "Good morning" : "Today"}
          </Text>
        </View>

        {clock.error ? (
          <View>
            <Text accessibilityRole="alert" style={{ color: colors.ink }}>{clock.error}</Text>
            <HomeButton label="Retry morning review settings" onPress={() => void Promise.resolve(clock.retry()).catch(() => {})} />
          </View>
        ) : null}

        {!reviewing ? (
          <HomeButton primary={clock.due}
            label={clock.due ? "Review today's tasks" : "Review plan"}
            onPress={() => { setStatus(""); setReviewing(true); }} />
        ) : null}

        <View>
          {(reviewing || clock.due) ? (
            <Text role="heading" style={{ color: colors.ink, fontSize: 18, fontWeight: "600", marginBottom: 8 }}>Today's tasks</Text>
          ) : null}
          {tasks.length === 0 ? <Text style={{ color: colors.muted }}>No tasks planned for today.</Text> : null}
          {tasks.map((task, index) => (
            <View key={task.id} style={{ borderBottomWidth: 1, borderBottomColor: colors.line, minHeight: touch, flexDirection: "row", alignItems: "center", flexWrap: "wrap" }}>
              <Pressable accessibilityRole="button" onPress={() => navigation.openTask(task.id)} style={{ minHeight: touch, flexGrow: 1, flexBasis: 140, justifyContent: "center", paddingVertical: 8 }}>
                <Text style={{ color: colors.ink, fontSize: 17 }}>{task.title}</Text>
              </Pressable>
              {reviewing ? <View style={{ flexDirection: "row", gap: 2 }}>
                <IconButton name="arrow-up-outline" accessibilityLabel={`Move ${task.title} up`} disabled={busy || index === 0} onPress={() => void run(() => review.apply([{ kind: "up", taskId: task.id }]), "Order updated.")} />
                <IconButton name="arrow-down-outline" accessibilityLabel={`Move ${task.title} down`} disabled={busy || index === tasks.length - 1} onPress={() => void run(() => review.apply([{ kind: "down", taskId: task.id }]), "Order updated.")} />
                <IconButton name="remove-circle-outline" accessibilityLabel={`Remove ${task.title} from today`} disabled={busy} onPress={() => void run(() => review.apply([{ kind: "remove", taskId: task.id }]), "Task moved off today.")} />
              </View> : null}
            </View>
          ))}
        </View>

        {suggestions.length ? (
          <View style={{ gap: 6 }}>
            <Text role="heading" style={{ color: colors.ink, fontSize: 18, fontWeight: "600" }}>Suggested for today</Text>
            {suggestions.map((task) => (
              <View key={task.id} style={{ flexDirection: "row", gap: 8, alignItems: "center", borderBottomWidth: 1, borderBottomColor: colors.line }}>
                <View style={{ flex: 1, paddingVertical: 10 }}>
                  <Text style={{ color: colors.ink, fontSize: 17 }}>{task.title}</Text>
                  <Text style={{ color: colors.muted }}>Previously planned for {task.scheduledDate}</Text>
                </View>
                <IconButton name="add-circle-outline" accessibilityLabel={`Add ${task.title} to today`} disabled={busy} onPress={() => void run(() => review.apply([{ kind: "add", taskId: task.id }]), "Task added to today.")} />
              </View>
            ))}
          </View>
        ) : null}

        {reviewing ? (
          <View style={{ gap: 10, backgroundColor: colors.pineSoft, borderRadius: 16, padding: 16 }}>
            <Text role="heading" style={{ color: colors.ink, fontSize: 18, fontWeight: "600" }}>Talk through your list</Text>
            <Text style={{ color: colors.muted }}>The mic uses connected transcription. You can also type “Add Budget check” or “Move Payroll first”.</Text>
            <View style={{ flexDirection: "row", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <IconButton name={dictation.recording ? "stop-circle-outline" : "mic-outline"}
                accessibilityLabel={dictation.recording ? "Stop recording" : "Record review"}
                color={colors.pine} disabled={dictation.transcribing || busy} onPress={() => void onMic()} />
              {voiceBusy ? <HomeButton label="Cancel recording" onPress={() => void dictation.cancelRecording().catch(() => setError("Could not cancel recording."))} /> : null}
              <Text accessibilityLiveRegion="polite" style={{ color: colors.muted }}>
                {dictation.recording ? "Recording" : dictation.transcribing ? "Transcribing" : ""}
              </Text>
            </View>
            <TextInput accessibilityLabel="Review transcript" multiline value={text} editable={!busy}
              onChangeText={(value) => { setText(value); setPreview(null); }}
              style={{ color: colors.ink, backgroundColor: colors.canvas, padding: 12, minHeight: 68, borderRadius: 8 }} />
            {preview ? <View style={{ gap: 5 }}>
              {preview.actions.map((action, index) => <Text key={index} style={{ color: colors.ink }}>{describe(action)}</Text>)}
              {preview.key === review.reviewKey ? (
                <HomeButton primary label="Apply changes" disabled={busy || voiceBusy} onPress={() => void run(async () => {
                  await review.apply(preview.actions, preview.key);
                  clearDraft();
                }, "Changes saved.")} />
              ) : (
                <>
                  <Text accessibilityLiveRegion="polite" style={{ color: colors.muted }}>Today's plan changed.</Text>
                  <HomeButton label="Refresh preview" disabled={busy || voiceBusy} onPress={previewChanges} />
                </>
              )}
            </View> : <HomeButton label="Preview changes" disabled={!hasDraft || busy || voiceBusy} onPress={previewChanges} />}
            {hasDraft ? <HomeButton label="Discard draft" disabled={busy || voiceBusy} onPress={clearDraft} /> : null}
          </View>
        ) : null}
        {(error || dictation.error) ? <Text accessibilityRole="alert" style={{ color: colors.ink }}>{error || dictation.error}</Text> : null}
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
          {reviewing ? <HomeButton primary label="Finish review" disabled={busy || voiceBusy || hasDraft}
            onPress={() => void run(async () => { await dictation.cancelRecording(); await clock.finish(); setReviewing(false); }, "Review complete.")} /> : null}
          {review.canUndo ? <HomeButton label="Undo" disabled={busy} onPress={() => void run(review.undo, "Change undone.")} /> : null}
          <Link href="/today" style={{ color: colors.pine, paddingVertical: 12 }}>Open Today</Link>
        </View>
        <Text accessibilityLiveRegion="polite" style={{ color: colors.muted }}>{status}</Text>
      </View>
    </ScrollView>
  );
}

function HomeButton(props: { label: string; onPress: () => void; primary?: boolean; disabled?: boolean }) {
  const { colors, touch } = useTheme();
  return (
    <Pressable accessibilityRole="button" disabled={props.disabled} onPress={props.onPress}
      style={({ pressed }) => ({
        minHeight: touch, alignSelf: "flex-start", justifyContent: "center", paddingHorizontal: 14,
        borderRadius: 8, opacity: props.disabled ? 0.5 : pressed ? 0.75 : 1,
        backgroundColor: props.primary ? colors.pine : colors.wash,
      })}>
      <Text style={{ color: props.primary ? colors.onPine : colors.ink, fontWeight: "600" }}>{props.label}</Text>
    </Pressable>
  );
}
