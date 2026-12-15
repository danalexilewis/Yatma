import type { ReactNode } from "react";
import { StyleSheet, Text, View, useWindowDimensions } from "react-native";

import { BackButton } from "./BackButton";
import { workspaceLayout } from "./workspaceLayout";
import { useTheme } from "../theme/theme";

type ScreenHeaderProps = {
  readonly backToMore?: boolean;
  readonly tabTitle?: boolean;
  readonly title: string;
  readonly trailing?: ReactNode;
  readonly subtitle?: string;
};

/** Large left-aligned screen title with optional trailing actions. */
export function ScreenHeader(props: ScreenHeaderProps) {
  const theme = useTheme();
  const { width, height } = useWindowDimensions();
  const tabs = workspaceLayout(width, height) === "tabs";
  const hidden = props.tabTitle && tabs;
  const back = props.backToMore && tabs;

  return (
    <View
      style={[
        styles.header,
        hidden
          ? styles.hidden
          : {
              paddingRight: theme.space.screenX,
              paddingLeft: back ? 4 : theme.space.screenX,
              paddingTop: 8,
              paddingBottom: 12,
            },
      ]}
    >
      {back ? <BackButton parent="/more" label="Back to More" /> : null}
      <View style={styles.textCol}>
        <Text
          role="heading"
          aria-level={1}
          {...{ dataSet: { workspaceTitle: "true" } }}
          style={{
            color: theme.colors.ink,
            fontSize: theme.type.title,
            fontWeight: "700",
            letterSpacing: -0.8,
            lineHeight: 36,
          }}
        >
          {props.title}
        </Text>
        {props.subtitle ? (
          <Text
            style={{
              color: theme.colors.muted,
              fontSize: 14,
              marginTop: 2,
            }}
          >
            {props.subtitle}
          </Text>
        ) : null}
      </View>
      {props.trailing ? <View style={styles.trailing}>{props.trailing}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  hidden: { position: "absolute", width: 1, height: 1, opacity: 0, overflow: "hidden" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  textCol: {
    flex: 1,
    minWidth: 0,
  },
  trailing: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
});
