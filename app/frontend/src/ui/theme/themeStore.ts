export type ThemePreference = "system" | "light" | "dark";
const STORAGE_KEY = "theme-preference";
const CHANGE_EVENT = "homelab-theme-change";

function readPreference(): ThemePreference {
  const stored = window.localStorage.getItem(STORAGE_KEY);
  return stored === "light" || stored === "dark" ? stored : "system";
}

function applyPreference(preference: ThemePreference) {
  const systemDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const effective = preference === "system" ? (systemDark ? "dark" : "light") : preference;
  document.documentElement.dataset.theme = effective;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", effective === "dark" ? "#10151d" : "#f7f8fa");
}

export function subscribeTheme(listener: () => void) {
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  const onSystemChange = () => {
    if (readPreference() === "system") applyPreference("system");
    listener();
  };
  const onStorage = () => {
    applyPreference(readPreference());
    listener();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(CHANGE_EVENT, listener);
  media.addEventListener("change", onSystemChange);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(CHANGE_EVENT, listener);
    media.removeEventListener("change", onSystemChange);
  };
}

export function getThemePreferenceSnapshot(): ThemePreference {
  return readPreference();
}

export function setThemePreference(preference: ThemePreference) {
  window.localStorage.setItem(STORAGE_KEY, preference);
  applyPreference(preference);
  window.dispatchEvent(new Event(CHANGE_EVENT));
}
