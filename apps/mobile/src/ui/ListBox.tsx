import type { ReactNode } from "react";
import { Platform, View } from "react-native";

/** React Native's role type omits the web listbox used by combobox inputs. */
export function ListBox(props: { id: string; label: string; children: ReactNode }) {
  if (Platform.OS === "web") {
    return (
      <div role="listbox" id={props.id} aria-label={props.label}>
        {props.children}
      </div>
    );
  }
  return (
    <View nativeID={props.id} accessibilityLabel={props.label}>
      {props.children}
    </View>
  );
}
