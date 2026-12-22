import { useTheme } from "../hooks/useTheme.js";
import { MoonIcon, SunIcon } from "./Icons.jsx";

export function ThemeButton() {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";
  const label = isDark ? "Включить светлую тему" : "Включить тёмную тему";
  return (
    <button type="button" className="btn-icon" onClick={toggleTheme} aria-label={label} title={label}>
      {isDark ? <SunIcon /> : <MoonIcon />}
    </button>
  );
}
