import { useTheme } from "../hooks/useTheme.js";
import { MoonIcon, SunIcon } from "./Icons.jsx";

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";

  return (
    <button
      type="button"
      className="theme-toggle"
      aria-pressed={isDark}
      aria-label="Тёмная тема"
      onClick={toggleTheme}
    >
      <span>Тёмная тема</span>
      <span className="theme-switch" aria-hidden="true">
        <span className="theme-knob">{isDark ? <MoonIcon size={12} /> : <SunIcon size={12} />}</span>
      </span>
    </button>
  );
}
