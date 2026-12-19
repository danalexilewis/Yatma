import {
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type Ref,
  type ComponentRef,
} from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { focus } from "./focus";
import { SpringMark } from "./Motion";
import { useTheme } from "../theme/theme";
import { IconButton } from "./IconButton";
import { radius, stroke } from "./geometry";

type ComposerProps = {
  readonly value: string;
  readonly onChangeText: (text: string) => void;
  readonly placeholder: string;
  readonly conversation?: boolean;
  readonly onSend: () => void;
  readonly onMic?: () => void;
  /** True while the microphone is listening. The round button stops the listen. */
  readonly listening?: boolean;
  readonly busy?: boolean;
  readonly onStop?: () => void;
  /** Extra inset when docked above a tab bar (home indicator already in tab bar). */
  readonly tabBarPad?: boolean;
  readonly autoFocus?: boolean;
  readonly modeControl?: ReactNode;
  readonly inputLabel?: string;
  /** Controlled caret and keyboard hooks support entity mentions without owning the caller's draft. */
  readonly inputRef?: Ref<ComponentRef<typeof TextInput>>;
  readonly selection?: TextInputProps["selection"];
  readonly onSelectionChange?: TextInputProps["onSelectionChange"];
  readonly onKeyPress?: TextInputProps["onKeyPress"];
  readonly inputAccessibility?: {
    readonly role?: TextInputProps["role"];
    readonly "aria-expanded"?: boolean;
    /** React Native Web supports these ARIA links although native TextInput's generated types omit them. */
    readonly "aria-controls"?: string;
    readonly "aria-activedescendant"?: string;
    readonly "aria-autocomplete"?: "list";
  };
};

/** Docked composer with an optional mode menu and trailing dictation/send actions. */
export function Composer(props: ComposerProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const localInput = useRef<ComponentRef<typeof TextInput>>(null);
  const [focused, setFocused] = useState(false);
  const [nativeHeight, setNativeHeight] = useState(44);
  const canSend = props.value.trim().length > 0 && !props.busy;
  const bottomPad = props.tabBarPad ? 8 : Math.max(insets.bottom, 8);

  function setInput(node: ComponentRef<typeof TextInput> | null) {
    localInput.current = node;
    const forwarded = props.inputRef;
    if (!forwarded) return;
    if (typeof forwarded === "function") {
      forwarded(node);
      return;
    }
    forwarded.current = node;
  }
  useLayoutEffect(() => {
    const node: unknown = localInput.current;
    if (Platform.OS !== "web" || !(node instanceof HTMLTextAreaElement)) return;
    node.style.height = "0px";
    const next = Math.min(148, Math.max(44, node.scrollHeight));
    node.style.height = `${next}px`;
  }, [props.value]);

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={0}
    >
      <View
        style={[
          styles.dock,
          {
            paddingBottom: bottomPad,
            paddingTop: 8,
            paddingHorizontal: theme.space.screenX,
            borderTopColor: "transparent",
            backgroundColor: theme.colors.canvas,
          },
        ]}
      >
        <View
          {...focus.frame}
          style={[
            styles.frame,
            props.conversation ? { alignItems: "center", paddingLeft: 12 } : undefined,
            props.modeControl ? styles.withToolbar : undefined,
            {
              backgroundColor: theme.colors.wash,
              borderColor: focused ? theme.colors.pine : theme.colors.inputBorder,
              minHeight: theme.touch,
            },
          ]}
        >
          <TextInput
            {...props.inputAccessibility}
            {...{ dataSet: { workspaceInput: "true" } }}
            ref={setInput}
            accessibilityLabel={props.inputLabel}
            selection={props.selection}
            onSelectionChange={props.onSelectionChange}
            onKeyPress={props.onKeyPress}
            value={props.value}
            onChangeText={props.onChangeText}
            onContentSizeChange={(event) => {
              if (Platform.OS === "web") return;
              const next = Math.min(
                148,
                Math.max(44, Math.ceil(event.nativeEvent.contentSize.height)),
              );
              setNativeHeight((current) => (current === next ? current : next));
            }}
            placeholder={props.placeholder}
            placeholderTextColor={theme.colors.muted}
            multiline
            autoFocus={props.autoFocus}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            style={[
              styles.input,
              props.conversation ? { paddingVertical: 11 } : undefined,
              {
                color: theme.colors.ink,
                fontSize: theme.type.composer,
                height: Platform.OS === "web" ? undefined : nativeHeight,
              },
            ]}
            returnKeyType="default"
          />
          <View style={[styles.actions, props.modeControl ? styles.toolbar : undefined]}>
            {props.modeControl}
            {props.modeControl ? <View style={{ flex: 1 }} /> : null}
            {props.onMic && canSend && !props.listening ? (
              <IconButton
                name="mic-outline"
                accessibilityLabel="Dictate"
                color={theme.colors.pine}
                onPress={props.onMic}
              />
            ) : null}
            {props.listening && props.onMic ? (
              <Pressable
                onPress={props.onMic}
                accessibilityLabel="Stop dictation"
                accessibilityRole="button"
                hitSlop={6}
                style={[styles.send, { backgroundColor: theme.colors.pine }]}
              >
                <Text style={{ color: theme.colors.onPine, fontWeight: "700", fontSize: 13 }}>
                  Stop
                </Text>
              </Pressable>
            ) : props.onMic && !canSend && !(props.busy && props.onStop) ? (
              <Pressable
                onPress={props.onMic}
                accessibilityLabel="Dictate"
                accessibilityRole="button"
                hitSlop={6}
                style={[styles.send, { backgroundColor: theme.colors.pine }]}
              >
                <Text style={{ color: theme.colors.onPine, fontWeight: "700", fontSize: 13 }}>
                  Mic
                </Text>
              </Pressable>
            ) : props.busy && props.onStop ? (
              <Pressable
                onPress={props.onStop}
                accessibilityLabel="Stop"
                accessibilityRole="button"
                hitSlop={6}
                style={[styles.send, { backgroundColor: theme.colors.muted }]}
              >
                <Text style={{ color: theme.colors.onPine, fontWeight: "700", fontSize: 13 }}>
                  Stop
                </Text>
              </Pressable>
            ) : (
              <Pressable
                onPress={props.onSend}
                accessibilityLabel="Send"
                accessibilityRole="button"
                accessibilityState={{ disabled: !canSend }}
                disabled={!canSend}
                hitSlop={6}
                style={[
                  styles.send,
                  { backgroundColor: canSend ? theme.colors.pine : theme.colors.line },
                ]}
              >
                <SpringMark active={canSend}>
                  <Text
                    style={{
                      color: canSend ? theme.colors.onPine : theme.colors.muted,
                      fontWeight: "700",
                      fontSize: 18,
                    }}
                  >
                    ↑
                  </Text>
                </SpringMark>
              </Pressable>
            )}
          </View>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  dock: {},
  frame: {
    flexDirection: "row",
    alignItems: "flex-end",
    borderRadius: radius.card,
    borderWidth: stroke.outline,
    paddingLeft: 4,
    paddingRight: 6,
    paddingVertical: 4,
  },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 148,
    paddingHorizontal: 4,
    paddingVertical: Platform.OS === "ios" ? 10 : 8,
    lineHeight: 22,
    textAlignVertical: "top",
  },
  withToolbar: { flexDirection: "column", alignItems: "stretch", paddingHorizontal: 8 },
  actions: { flexDirection: "row", alignItems: "center" },
  toolbar: { width: "100%", paddingLeft: 2, paddingRight: 2 },
  send: {
    width: 36,
    height: 36,
    borderRadius: radius.round,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 2,
  },
});
