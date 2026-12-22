import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/inter/wght.css";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/app.css";
import "./styles/public.css";
import { App } from "./App.jsx";
import { navigate } from "./hooks/useRoute.jsx";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App />
  </StrictMode>
);

// В режиме разработки кэш только мешает: страница показывала бы прошлую версию.
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  navigator.serviceWorker.register("/sw.js").catch((error) => console.warn("Офлайн-режим недоступен:", error.message));
  // Нажали на уведомление, когда сайт уже открыт.
  navigator.serviceWorker.addEventListener("message", ({ data }) => {
    if (data?.type === "open") navigate(data.url);
  });
}
