import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, View } from "react-native";

import { focus } from "../../ui/focus";
import { useTheme } from "../../theme/theme";
import { radius, stroke } from "../../ui/geometry";

export function SelectionMark({ checked }: { checked: boolean | "mixed" }) {
  const theme = useTheme();
  return (
    <View
      {...focus.mark}
      style={[
        styles.mark,
        {
          borderColor: checked ? theme.colors.pine : theme.colors.line,
          backgroundColor: checked ? theme.colors.pine : "transparent",
        },
      ]}
    >
      {checked ? (
        <Ionicons
          name={checked === "mixed" ? "remove" : "checkmark"}
          size={12}
          color={theme.colors.onPine}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  mark: {
    width: 18,
    height: 18,
    borderRadius: radius.detail,
    borderWidth: stroke.indicator,
    alignItems: "center",
    justifyContent: "center",
  },
});
