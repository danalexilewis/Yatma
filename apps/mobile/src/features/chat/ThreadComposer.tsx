import {
  PLAN_TODAY_COMMAND,
  PLAN_TODAY_DESCRIPTION,
  sortedSkills,
  generateEventId,
  PRIORITISATION_METHODS,
  resolvedApprovedMethods,
} from "@yatma/core";
import { useRouter } from "expo-router";
import { useEffect, useLayoutEffect, useId, useRef, useState, type ComponentRef } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  useWindowDimensions,
  StyleSheet,
  Text,
  View,
  type TextInput,
  type TextInputProps,
} from "react-native";

import { parseComposerInput } from "./composerInput";
import {
  findMentionQuery,
  insertMention,
  selectMentionSuggestions,
  selectionAfterTextChange,
  type ComposerSelection,
  type MentionSuggestion,
} from "./mentions";
import { startPrioritisation } from "../../application/prioritisationSession";
import { useDailyPrompt } from "./dailyPrompt";
import { useAppStore } from "../../state/atoms";
import { useAssistantName, useTheme } from "../../theme/theme";
import { Composer } from "../../ui";
import { ListBox } from "../../ui/ListBox";
import { radius, stroke } from "../../ui/geometry";

type ThreadComposerProps = {
  readonly value: string;
  readonly onChangeText: (text: string) => void;
  readonly onMessage: (text: string) => Promise<void>;
  readonly onSearch: (query: string) => void;
  readonly restoreFocus?: boolean;
  readonly locked?: boolean;
  readonly onLocalReply?: () => void;
  readonly onMic?: () => void;
  readonly listening?: boolean;
  readonly busy?: boolean;
  readonly onStop?: () => void;
  readonly tabBarPad?: boolean;
  readonly submitRef?: { current: ((text: string) => Promise<void>) | null };
};

type ThreadCommand = {
  readonly name: string;
  readonly insert: string;
  readonly detail: string;
};

const BASE_COMMANDS: readonly ThreadCommand[] = [
  {
    name: "/list",
    insert: "/list",
    detail: "Open Today.",
  },
  {
    name: "/search",
    insert: "/search ",
    detail: "Search past conversations and tasks, then open a result.",
  },
  {
    name: "/list today",
    insert: "/list today",
    detail: "Open Today.",
  },
  {
    name: PLAN_TODAY_COMMAND,
    insert: PLAN_TODAY_COMMAND,
    detail: PLAN_TODAY_DESCRIPTION,
  },
  {
    name: "/create-skill",
    insert: "/create-skill ",
    detail: "Save a reusable instruction.",
  },
];

function threadCommands(approved: readonly string[]): readonly ThreadCommand[] {
  return [
    ...BASE_COMMANDS,
    ...PRIORITISATION_METHODS.filter((method) => approved.includes(method.id)).map((method) => ({
      name: method.command,
      insert: method.command,
      detail: method.intro,
    })),
  ];
}

function matchingCommands(
  value: string,
  commands: readonly ThreadCommand[],
): readonly ThreadCommand[] {
  if (value.includes("\n")) return [];
  const text = value.trim().toLowerCase();
  if (!text.startsWith("/") || (text.includes(" ") && !text.startsWith("/list "))) return [];
  if (/\s$/.test(value) && commands.some((command) => command.name === text)) return [];
  return commands.filter((command) => command.name.startsWith(text));
}

/** Ordinary conversation input with local /list, /search, prioritisation methods, and mention selection. */
export function ThreadComposer(props: ThreadComposerProps) {
  const router = useRouter();
  const theme = useTheme();
  const assistantName = useAssistantName();
  const prompt = useDailyPrompt();
  const store = useAppStore();
  const suggestionsId = useId();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const pendingCaret = useRef<{
    readonly text: string;
    readonly selection: ComposerSelection;
  } | null>(null);
  const suggestionScroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const suggestionLayouts = useRef(new Map<string, number>());
  const { height: viewportHeight } = useWindowDimensions();
  const suggestionHeight = Math.min(360, Math.max(144, viewportHeight * 0.38));
  const [selection, setSelection] = useState<ComposerSelection>({
    start: props.value.length,
    end: props.value.length,
  });
  const [activeIndex, setActiveIndex] = useState(0);
  const [dismissedQuery, setDismissedQuery] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const savingRef = useRef(false);
  const prioritiseIdentity = useRef<string | null>(null);
  const locallyEditedValue = useRef(props.value);
  const latestValue = useRef(props.value);
  latestValue.current = props.value;
  const account = useRef({ id: store.state.accountId, generation: 0 });
  if (account.current.id !== store.state.accountId)
    account.current = { id: store.state.accountId, generation: account.current.generation + 1 };
  const mention = findMentionQuery(props.value, selection);
  const queryKey = mention ? JSON.stringify([props.value, mention.start, mention.end]) : null;
  const candidates = mention ? selectMentionSuggestions(store.state.folded, mention) : [];
  const suggestions = candidates.slice(0, 8);
  const showMentions = mention !== null && dismissedQuery !== queryKey;
  const builtIns = threadCommands(
    resolvedApprovedMethods(store.state.folded.stackPreferences.get("default")),
  );
  const catalog = [
    ...builtIns,
    ...sortedSkills(store.state.folded.skills)
      .filter((skill) => !builtIns.some((item) => item.name === "/" + skill.name))
      .map((skill) => ({
        name: "/" + skill.name,
        insert: "/" + skill.name + " ",
        detail: skill.description,
      })),
  ];
  const commands = showMentions ? [] : matchingCommands(props.value, catalog);
  const showCommands = commands.length > 0 && dismissedQuery !== props.value;
  const menuCount = showMentions ? suggestions.length : commands.length;
  const selectedIndex = Math.min(activeIndex, Math.max(0, menuCount - 1));
  const disabled = saving || props.busy || props.locked;
  useEffect(() => {
    if (props.restoreFocus && Platform.OS === "web" && window.matchMedia("(pointer:fine)").matches)
      input.current?.focus();
  }, []);

  useEffect(() => {
    savingRef.current = false;
    prioritiseIdentity.current = null;
    setSaving(false);
    setError(null);
    setDismissedQuery(null);
  }, [store.state.accountId]);

  useEffect(() => {
    const selected = suggestions[selectedIndex];
    const offset = selected
      ? suggestionLayouts.current.get(`${selected.kind}:${selected.id}`)
      : undefined;
    if (showMentions && offset !== undefined)
      suggestionScroll.current?.scrollTo({ y: Math.max(0, offset - 4), animated: false });
  }, [selectedIndex, queryKey, showMentions]);

  useEffect(() => {
    if (props.value !== locallyEditedValue.current) {
      locallyEditedValue.current = props.value;
      setSelection({ start: props.value.length, end: props.value.length });
    }
  }, [props.value]);

  useLayoutEffect(() => {
    const pending = pendingCaret.current;
    if (!pending || pending.text !== props.value) return;
    let settleFrame: number | undefined;
    function applyCaret() {
      if (!pending) return;
      if (pendingCaret.current !== pending || latestValue.current !== pending.text) return;
      input.current?.focus();
      const node: unknown = input.current;
      if (
        Platform.OS === "web" &&
        (node instanceof HTMLTextAreaElement || node instanceof HTMLInputElement)
      ) {
        node.setSelectionRange(pending.selection.start, pending.selection.end);
      } else if (Platform.OS !== "web")
        input.current?.setSelection(pending.selection.start, pending.selection.end);
      setSelection({ ...pending.selection });
      settleFrame = requestAnimationFrame(() => {
        if (pendingCaret.current === pending) pendingCaret.current = null;
      });
    }
    // Apply before the next keyboard event so a later Tab cannot have its focus stolen.
    const applyFrame = Platform.OS === "web" ? undefined : requestAnimationFrame(applyCaret);
    if (Platform.OS === "web") applyCaret();
    return () => {
      if (applyFrame !== undefined) cancelAnimationFrame(applyFrame);
      if (settleFrame !== undefined) cancelAnimationFrame(settleFrame);
    };
  }, [props.value]);

  function changeText(text: string) {
    pendingCaret.current = null;
    setActiveIndex(0);
    setDismissedQuery(null);
    locallyEditedValue.current = text;
    setSelection(selectionAfterTextChange(props.value, text, selection));
    props.onChangeText(text);
  }
  function chooseMention(suggestion: MentionSuggestion) {
    if (!mention || disabled) return;
    const result = insertMention(props.value, mention, suggestion, store.state.folded);
    if (!result) {
      setError("That item changed or is unavailable. Search for it again.");
      return;
    }
    setError(null);
    setActiveIndex(0);
    pendingCaret.current = { text: result.text, selection: result.selection };
    locallyEditedValue.current = result.text;
    props.onChangeText(result.text);
    setSelection(result.selection);
    input.current?.focus();
  }
  function chooseCommand(command: ThreadCommand) {
    const text = command.insert;
    setDismissedQuery(text);
    pendingCaret.current = { text, selection: { start: text.length, end: text.length } };
    locallyEditedValue.current = text;
    props.onChangeText(text);
    setSelection({ start: text.length, end: text.length });
    setActiveIndex(0);
    input.current?.focus();
  }
  async function send(textOverride?: string) {
    if (props.locked) return;
    const submitted = textOverride ?? props.value;
    const request = parseComposerInput(submitted);
    if ((request.kind === "message" && !request.text) || savingRef.current || props.busy) return;
    if (request.kind === "search" && !request.query) {
      setError("Add a few words after /search to look through past conversations and tasks.");
      return;
    }
    const generation = account.current.generation;
    savingRef.current = true;
    setSaving(true);
    setError(null);
    setDismissedQuery(queryKey);
    try {
      if (request.kind === "list") {
        router.navigate("/today");
      } else if (request.kind === "prioritise") {
        prioritiseIdentity.current ??= `prioritise_${generateEventId()}`;
        await startPrioritisation(store, {
          method: request.method,
          messageId: prioritiseIdentity.current,
        });
        if (generation !== account.current.generation) return;
        prioritiseIdentity.current = null;
        props.onLocalReply?.();
      } else if (request.kind === "search") props.onSearch(request.query);
      else await props.onMessage(request.text);
      if (
        generation === account.current.generation &&
        textOverride === undefined &&
        latestValue.current === submitted
      ) {
        props.onChangeText("");
        setSelection({ start: 0, end: 0 });
      }
    } catch (cause) {
      if (generation !== account.current.generation) return;
      setError(cause instanceof Error ? cause.message : "Could not save your message. Try again.");
      if (textOverride !== undefined && !latestValue.current.trim()) props.onChangeText(submitted);
    } finally {
      if (generation === account.current.generation) {
        savingRef.current = false;
        setSaving(false);
      }
    }
  }
  const onKeyPress: TextInputProps["onKeyPress"] = (event) => {
    const key = event.nativeEvent.key;
    if ("isComposing" in event.nativeEvent && event.nativeEvent.isComposing) return;
    if (key === "Tab" && "shiftKey" in event.nativeEvent && event.nativeEvent.shiftKey) return;
    if ((showMentions || showCommands) && menuCount && (key === "ArrowDown" || key === "ArrowUp")) {
      event.preventDefault();
      setActiveIndex((index) => (index + (key === "ArrowDown" ? 1 : -1) + menuCount) % menuCount);
      return;
    }
    if (showMentions && suggestions.length && (key === "Enter" || key === "Tab")) {
      event.preventDefault();
      chooseMention(suggestions[selectedIndex]!);
      return;
    }
    if ((showMentions || showCommands) && key === "Escape") {
      event.preventDefault();
      setDismissedQuery(showMentions ? queryKey : props.value);
      return;
    }
    if (showCommands && (key === "Tab" || key === "Enter")) {
      const command = commands[selectedIndex];
      const complete =
        key === "Tab" ||
        !command ||
        props.value.trim().toLowerCase() !== command.name ||
        command.name === "/search";
      if (complete && command) {
        event.preventDefault();
        chooseCommand(command);
        return;
      }
    }
    if (
      Platform.OS === "web" &&
      key === "Enter" &&
      !("shiftKey" in event.nativeEvent && event.nativeEvent.shiftKey)
    ) {
      event.preventDefault();
      void send();
    }
  };
  if (props.submitRef) props.submitRef.current = send;

  return (
    <View style={[styles.dock, { backgroundColor: theme.colors.canvas }]}>
      <View style={styles.column}>
        {error ? (
          <Text accessibilityRole="alert" style={[styles.help, { color: theme.colors.danger }]}>
            {error}
          </Text>
        ) : null}
        {showMentions ? (
          <View
            style={[
              styles.suggestions,
              { backgroundColor: theme.colors.surface, borderColor: theme.colors.line },
            ]}
          >
            <Text style={[styles.help, { color: theme.colors.muted }]}>
              {candidates.length
                ? `${suggestions.length} of ${candidates.length} matches · ↑↓ select · Enter or Tab inserts`
                : "No matching items. Try another title, project, or ID."}
            </Text>
            <ScrollView
              ref={suggestionScroll}
              style={{ maxHeight: suggestionHeight }}
              keyboardShouldPersistTaps="always"
            >
              <ListBox id={suggestionsId} label="Entity mention suggestions">
                {suggestions.map((suggestion, index) => (
                  <Pressable
                    key={`${suggestion.kind}:${suggestion.id}`}
                    nativeID={`${suggestionsId}-${index}`}
                    onLayout={(event) => {
                      const offset = event.nativeEvent.layout.y;
                      suggestionLayouts.current.set(`${suggestion.kind}:${suggestion.id}`, offset);
                      if (index === selectedIndex)
                        suggestionScroll.current?.scrollTo({
                          y: Math.max(0, offset - 4),
                          animated: false,
                        });
                    }}
                    role={Platform.OS === "web" ? "option" : "button"}
                    tabIndex={Platform.OS === "web" ? -1 : undefined}
                    aria-selected={selectedIndex === index}
                    accessibilityLabel={`${suggestion.label} · ${suggestion.context}`}
                    accessibilityState={{ selected: selectedIndex === index, disabled }}
                    disabled={disabled}
                    onPress={() => chooseMention(suggestion)}
                    style={[
                      styles.suggestion,
                      {
                        backgroundColor:
                          selectedIndex === index ? theme.colors.pineSoft : "transparent",
                      },
                    ]}
                  >
                    <Text
                      numberOfLines={1}
                      style={{
                        color: theme.colors.ink,
                        fontSize: theme.type.row,
                        fontWeight: "600",
                      }}
                    >
                      {suggestion.label}
                    </Text>
                    <Text
                      numberOfLines={2}
                      style={{ color: theme.colors.muted, fontSize: theme.type.meta }}
                    >
                      {suggestion.context}
                    </Text>
                  </Pressable>
                ))}
              </ListBox>
            </ScrollView>
            {candidates.length > suggestions.length ? (
              <Text style={[styles.help, { color: theme.colors.muted }]}>
                Keep typing to narrow the results.
              </Text>
            ) : null}
          </View>
        ) : showCommands ? (
          <View
            style={[
              styles.suggestions,
              { backgroundColor: theme.colors.surface, borderColor: theme.colors.line },
            ]}
          >
            <ListBox id={suggestionsId} label="Command suggestions">
              {commands.map((command, index) => (
                <Pressable
                  key={command.name}
                  nativeID={`${suggestionsId}-${index}`}
                  role={Platform.OS === "web" ? "option" : "button"}
                  tabIndex={Platform.OS === "web" ? -1 : undefined}
                  aria-selected={selectedIndex === index}
                  accessibilityLabel={`${command.name}. ${command.detail}`}
                  accessibilityState={{ selected: selectedIndex === index, disabled }}
                  disabled={disabled}
                  onPress={() => chooseCommand(command)}
                  style={[
                    styles.suggestion,
                    {
                      backgroundColor:
                        selectedIndex === index ? theme.colors.pineSoft : "transparent",
                    },
                  ]}
                >
                  <Text style={{ color: theme.colors.pine, fontWeight: "600" }}>
                    {command.name}
                  </Text>
                  <Text style={{ color: theme.colors.muted }}>{command.detail}</Text>
                </Pressable>
              ))}
            </ListBox>
          </View>
        ) : null}
        <Composer
          value={props.value}
          onChangeText={changeText}
          inputLabel={`Message ${assistantName}`}
          inputRef={input}
          selection={selection}
          onSelectionChange={(event) => {
            // A selection event queued before the committed replacement must not restore the old caret.
            if (!pendingCaret.current) setSelection(event.nativeEvent.selection);
          }}
          onKeyPress={onKeyPress}
          inputAccessibility={{
            role: "combobox",
            "aria-expanded": showMentions || showCommands,
            "aria-controls": showMentions || showCommands ? suggestionsId : undefined,
            "aria-activedescendant":
              (showMentions || showCommands) && menuCount
                ? `${suggestionsId}-${selectedIndex}`
                : undefined,
            "aria-autocomplete": "list",
          }}
          placeholder={prompt}
          conversation
          onSend={() => void send()}
          onMic={props.onMic}
          listening={props.listening}
          busy={disabled}
          onStop={props.busy ? props.onStop : undefined}
          tabBarPad={props.tabBarPad}
        />
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  dock: { width: "100%" },
  column: { width: "100%", maxWidth: 760, alignSelf: "center", zIndex: 1 },
  help: { fontSize: 12, lineHeight: 18, paddingHorizontal: 12, paddingVertical: 6 },
  suggestions: {
    borderWidth: stroke.outline,
    borderRadius: radius.overlay,
    marginHorizontal: 16,
    marginBottom: 4,
    padding: 3,
    overflow: "hidden",
  },
  suggestion: {
    borderRadius: radius.card,
    minHeight: 48,
    paddingHorizontal: 9,
    paddingVertical: 7,
    gap: 3,
  },
});
