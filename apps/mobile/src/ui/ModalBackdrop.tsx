import { Platform, Pressable, StyleSheet, View } from "react-native";

/** RN Web's modal trap calls focus() even on tabIndex -1. Keep the backdrop pointer-only. */
export function ModalBackdrop(props: {
  readonly onPress: () => void;
  readonly backgroundColor?: string;
  readonly accessibilityLabel?: string;
}) {
  const style = [StyleSheet.absoluteFill, { backgroundColor: props.backgroundColor }];
  if (Platform.OS === "web") {
    return (
      <View
        aria-hidden
        accessibilityLabel={props.accessibilityLabel}
        {...{ onClick: props.onPress }}
        style={style}
      />
    );
  }
  return (
    <Pressable
      accessible={!!props.accessibilityLabel}
      accessibilityRole={props.accessibilityLabel ? "button" : undefined}
      accessibilityLabel={props.accessibilityLabel}
      onPress={props.onPress}
      style={style}
    />
  );
}
