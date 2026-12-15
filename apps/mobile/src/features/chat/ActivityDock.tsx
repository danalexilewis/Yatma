import { type ComponentRef, useEffect, useRef, useState } from "react";
import { Animated, BackHandler, Modal, Platform, Pressable, Text, View } from "react-native";
import { useTheme } from "../../theme/theme";
import { useReducedMotion } from "../../ui/useReducedMotion";
import type { useConversationActivity } from "./useConversationActivity";
import { radius } from "../../ui/geometry";

export function ActivityDock({
  activity: a,
}: {
  activity: ReturnType<typeof useConversationActivity>;
}) {
  const { colors: c } = useTheme();
  const reduced = useReducedMotion();
  const [ask, setAsk] = useState(false);
  const progress = useRef(new Animated.Value(0)).current;
  const keep = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => {
    if (reduced) {
      progress.setValue(1);
      return;
    }
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: 180,
      useNativeDriver: false,
    });
    animation.start();
    return () => animation.stop();
  }, [reduced]);
  useEffect(() => {
    function back() {
      if (!a.saving) setAsk(!ask);
      return true;
    }
    const sub =
      Platform.OS === "android" ? BackHandler.addEventListener("hardwareBackPress", back) : null;
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape" && !e.repeat && !e.defaultPrevented) {
        e.preventDefault();
        e.stopPropagation();
        back();
      }
    }
    if (Platform.OS === "web") document.addEventListener("keyup", escape, true);
    return () => {
      sub?.remove();
      if (Platform.OS === "web") document.removeEventListener("keyup", escape, true);
    };
  }, [ask, a.saving]);
  const button = {
    minHeight: 48,
    minWidth: 48,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: radius.control,
    paddingHorizontal: 16,
  } as const;
  const cardPick = a.active?.session?.method === "cards";
  const dockButton = { ...button, borderRadius: radius.round };
  return (
    <View style={{ alignItems: "center", padding: 8, gap: 8 }}>
      {a.error ? (
        <Text accessibilityRole="alert" style={{ color: c.danger }}>
          {a.error}
        </Text>
      ) : null}
      <Animated.View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: progress.interpolate({ inputRange: [0, 1], outputRange: [32, 8] }),
          opacity: progress,
          maxWidth: "100%",
          flexWrap: "wrap",
          borderRadius: radius.card,
          padding: 4,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cancel activity"
          disabled={a.saving}
          onPress={() => setAsk(true)}
          style={[dockButton, { width: 48, paddingHorizontal: 0, backgroundColor: c.wash }]}
        >
          <Text style={{ color: c.ink, fontSize: 24, lineHeight: 26 }}>×</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          disabled={a.saving || a.stale}
          onPress={() => void a.finish(false)}
          style={[
            dockButton,
            {
              minWidth: cardPick ? 88 : 164,
              maxWidth: "100%",
              backgroundColor: cardPick ? "transparent" : c.pine,
              borderWidth: cardPick ? 1 : 0,
              borderColor: c.pine,
              opacity: a.stale ? 0.5 : 1,
            },
          ]}
        >
          <Text style={{ color: cardPick ? c.pine : c.onPine, fontWeight: "700" }}>
            {a.saving ? "Saving…" : a.changed ? "Confirm changes" : "Finish"}
          </Text>
        </Pressable>
      </Animated.View>
      <Modal
        transparent
        visible={ask}
        onShow={() => keep.current?.focus()}
        onRequestClose={() => setAsk(false)}
      >
        <View
          style={{ flex: 1, backgroundColor: c.overlay, justifyContent: "center", padding: 24 }}
        >
          <View
            accessibilityViewIsModal
            style={{
              alignSelf: "center",
              backgroundColor: c.surface,
              padding: 24,
              gap: 16,
              borderRadius: radius.overlay,
            }}
          >
            <Text
              accessibilityRole="header"
              style={{ color: c.ink, fontSize: 20, fontWeight: "600" }}
            >
              Discard this activity?
            </Text>
            <Pressable
              ref={keep}
              accessibilityRole="button"
              onPress={() => setAsk(false)}
              style={[button, { backgroundColor: c.pine }]}
            >
              <Text style={{ color: c.onPine }}>Keep editing</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setAsk(false);
                void a.finish(true);
              }}
              style={button}
            >
              <Text style={{ color: c.danger }}>Discard changes</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}
