import { router, type Href } from "expo-router";

const HOME_HREF = "/(tabs)" as Href;

/**
 * Pop the current stack entry when history exists.
 * Direct entry and deep links have no previous screen, so fall back to Home
 * instead of inventing a feature-specific return destination.
 */
export function goBackOrHome(): void {
  if (router.canGoBack()) {
    router.back();
    return;
  }
  router.replace(HOME_HREF);
}
