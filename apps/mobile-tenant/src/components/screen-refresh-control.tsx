import { RefreshControl } from "react-native";
import { useTheme } from "@/theme";

type ScreenRefreshControlProps = {
  refreshing: boolean;
  onRefresh: () => void;
};

export function ScreenRefreshControl({
  refreshing,
  onRefresh
}: ScreenRefreshControlProps): React.ReactElement {
  const { colors } = useTheme();

  return (
    <RefreshControl
      refreshing={refreshing}
      onRefresh={onRefresh}
      tintColor={colors.brand}
      colors={[colors.brand]}
      progressBackgroundColor={colors.surface}
    />
  );
}
