import { useSyncExternalStore, type ReactNode } from "react";

import { getThemePreferenceSnapshot, subscribeTheme } from "./themeStore";

export function ThemeProvider({ children }: { children: ReactNode }) {
  useSyncExternalStore(subscribeTheme, getThemePreferenceSnapshot, () => "system");
  return children;
}
