import { useState } from "react";
import { Platform, TextInput, useWindowDimensions, type TextInputProps } from "react-native";

/** Grow with wrapped lines until eight lines, then scroll inside the editor. */
export function DescriptionInput(props: TextInputProps) {
  const [height, setHeight] = useState(0);
  const { fontScale } = useWindowDimensions();
  const autoSize =
    Platform.OS === "web" &&
    typeof CSS !== "undefined" &&
    CSS.supports?.("field-sizing", "content");
  const line = 24 * fontScale;
  return (
    <TextInput
      {...props}
      multiline
      onContentSizeChange={
        autoSize ? undefined : ({ nativeEvent }) => setHeight(nativeEvent.contentSize.height)
      }
      style={[
        props.style,
        {
          width: "100%",
          textAlignVertical: "top",
          lineHeight: 24,
          paddingVertical: 10,
          minHeight: line * 4 + 22,
          maxHeight: line * 8 + 22,
          ...(autoSize ? { fieldSizing: "content" } : { height: height || undefined }),
        },
      ]}
    />
  );
}
