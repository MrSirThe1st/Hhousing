import { Stack } from "expo-router";

export default function MaintenanceLayout(): React.ReactElement {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        gestureEnabled: true,
        animation: "slide_from_right",
        fullScreenGestureEnabled: true
      }}
    />
  );
}
