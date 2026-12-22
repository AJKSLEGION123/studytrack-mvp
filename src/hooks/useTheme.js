import { useSyncExternalStore } from "react";
import { writeJsonStorage } from "../utils/storage.js";

const THEME_KEY = "studytrack_theme_v1";
const listeners = new Set();

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// Начальную тему ставит public/theme.js ещё до первой отрисовки.
const getTheme = () => (document.documentElement.dataset.theme === "dark" ? "dark" : "light");

export function useTheme() {
  const theme = useSyncExternalStore(subscribe, getTheme);

  function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    writeJsonStorage(THEME_KEY, next);
    listeners.forEach((listener) => listener());
  }

  return { theme, toggleTheme };
}
