import { useEffect, useState } from "react";
import { readJsonStorage, writeJsonStorage } from "../utils/storage.js";

const THEME_KEY = "studytrack_theme_v1";

function isTheme(value) {
  return value === "light" || value === "dark";
}

function getInitialTheme() {
  const saved = readJsonStorage(THEME_KEY, null, isTheme);
  if (saved) return saved;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function useTheme() {
  const [theme, setTheme] = useState(getInitialTheme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    writeJsonStorage(THEME_KEY, next);
  }

  return { theme, toggleTheme };
}
