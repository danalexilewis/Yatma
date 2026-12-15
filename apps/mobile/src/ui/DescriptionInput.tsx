import { useState } from "react";
import { Platform, TextInput, useWindowDimensions, type TextInputProps } from "react-native";

/** Grow with wrapped lines until eight lines, then scroll inside the editor. */
export function DescriptionInput({
  minLines = 4,
  lineHeight = 24,
  ...props
}: TextInputProps & { minLines?: number; lineHeight?: number }) {
  const [height, setHeight] = useState(0);
  const { fontScale } = useWindowDimensions();
  const autoSize =
    Platform.OS === "web" &&
    typeof CSS !== "undefined" &&
    CSS.supports?.("field-sizing", "content");
  const line = lineHeight * fontScale;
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
          lineHeight,
          paddingVertical: 10,
          minHeight: line * minLines + 22,
          maxHeight: line * 8 + 22,
          ...(autoSize ? { fieldSizing: "content" } : { height: height || undefined }),
        },
      ]}
    />
  );
}
