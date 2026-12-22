import { useSyncExternalStore } from "react";

const listeners = new Set();
const notify = () => listeners.forEach((listener) => listener());

function subscribe(listener) {
  listeners.add(listener);
  window.addEventListener("popstate", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("popstate", listener);
  };
}

export function navigate(url, { replace = false, state = null } = {}) {
  const isNewPage = new URL(url, location.href).pathname !== location.pathname;
  history[replace ? "replaceState" : "pushState"](state, "", url);
  notify();
  if (isNewPage) window.scrollTo(0, 0);
}

export function useRoute() {
  const url = useSyncExternalStore(subscribe, () => location.pathname + location.search);
  const { pathname, searchParams } = new URL(url, location.origin);
  return { path: pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname, params: searchParams };
}

/** Обычная ссылка, но без перезагрузки страницы. Ctrl, Shift и средняя кнопка работают как всегда. */
export function Link({ href, onClick, ...props }) {
  function handleClick(event) {
    onClick?.(event);
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate(href);
  }
  return <a href={href} onClick={handleClick} {...props} />;
}
