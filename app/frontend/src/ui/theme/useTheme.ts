import { useSyncExternalStore } from "react";

import {
  getThemePreferenceSnapshot,
  setThemePreference,
  subscribeTheme,
  type ThemePreference,
} from "./themeStore";

export function useTheme() {
  const preference = useSyncExternalStore(
    subscribeTheme,
    getThemePreferenceSnapshot,
    () => "system",
  );
  function cycleTheme() {
    const next: ThemePreference =
      preference === "system" ? "dark" : preference === "dark" ? "light" : "system";
    setThemePreference(next);
  }
  return { preference, setPreference: setThemePreference, cycleTheme };
}
