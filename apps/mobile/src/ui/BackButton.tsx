import { useRouter, type Href } from "expo-router";

import { useTheme } from "../theme/theme";
import { IconButton } from "./IconButton";

/** Tab children have a fixed parent. Pushed details can also return to their opener. */
export function BackButton(props: {
  readonly parent: Href;
  readonly label: string;
  readonly useHistory?: boolean;
}) {
  const router = useRouter();
  const { colors } = useTheme();
  return (
    <IconButton
      name="chevron-back"
      accessibilityLabel={props.label}
      color={colors.pine}
      size={26}
      onPress={() => {
        if (!props.useHistory) router.navigate(props.parent);
        else if (router.canDismiss()) router.dismiss();
        else router.replace(props.parent);
      }}
    />
  );
}
