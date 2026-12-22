// Ставит тему до первой отрисовки, чтобы страница не мигала. Отдельный файл нужен из-за CSP: встроенные скрипты запрещены.
try {
  const saved = JSON.parse(localStorage.getItem("studytrack_theme_v1"));
  const system = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  document.documentElement.dataset.theme = saved === "dark" || saved === "light" ? saved : system;
} catch {
  // Хранилище закрыто: останется светлая тема.
}
