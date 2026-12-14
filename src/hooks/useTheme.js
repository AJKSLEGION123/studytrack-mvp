import { useEffect, useState } from "react";
import { writeJsonStorage } from "../utils/storage.js";

const THEME_KEY = "studytrack_theme_v1";

function getInitialTheme() {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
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
