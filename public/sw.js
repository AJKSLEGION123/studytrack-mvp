const CACHE = "studytrack-v2";

// Скрипты страница запрашивает с заголовком Origin, а в кэш они попали без него. С ответом «Vary: Origin»
// браузер счёл бы их разными файлами, и без сети открылась бы пустая страница.
const fromCache = (request) => caches.match(request, { ignoreVary: true });

// Кладёт в кэш страницу и файлы, на которые она ссылается: имена файлов сборки меняются, поэтому список берётся
// из неё самой. Страница попадает в кэш последней, иначе без сети новая версия открылась бы без своих скриптов.
async function savePage(response) {
  const cache = await caches.open(CACHE);
  const html = await response.clone().text();
  const files = [...new Set([...html.matchAll(/(?:src|href)="(\/[^"]+\.(?:js|css|svg|webmanifest))"/g)].map((match) => match[1]))];
  const saved = await Promise.all(files.map(fromCache));
  await cache.addAll(files.filter((_, index) => !saved[index]));
  await cache.put("/", response);

  const isOld = ({ url }) => /^\/assets\/.+\.(js|css)$/.test(new URL(url).pathname) && !files.includes(new URL(url).pathname);
  await Promise.all((await cache.keys()).filter(isOld).map((request) => cache.delete(request)));
}

const isPage = (response) => response.ok && !response.redirected && (response.headers.get("content-type") ?? "").includes("text/html");

self.addEventListener("install", (event) => {
  const saved = fetch("/", { cache: "no-cache" }).then((response) => isPage(response) && savePage(response));
  event.waitUntil(saved.then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  const removeOld = caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))));
  event.waitUntil(removeOld.then(() => self.clients.claim()));
});

// Страница берётся из сети, а без сети из кэша: новая версия сайта видна сразу.
async function openPage(event) {
  try {
    const response = await fetch(event.request);
    if (isPage(response)) event.waitUntil(savePage(response.clone()).catch(() => {}));
    return response;
  } catch {
    return (await fromCache("/")) ?? Response.error();
  }
}

// У файлов сборки хеш в имени, поэтому содержимое по одному адресу не меняется.
async function openAsset(request) {
  const cached = await fromCache(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) (await caches.open(CACHE)).put(request, response.clone());
  return response;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;
  if (request.mode === "navigate") event.respondWith(openPage(event));
  else if (url.pathname.startsWith("/assets/")) event.respondWith(openAsset(request));
  else event.respondWith(fetch(request).catch(async () => (await fromCache(request)) ?? Response.error()));
});

self.addEventListener("push", (event) => {
  const { title, body, url } = event.data.json();
  event.waitUntil(
    self.registration.showNotification(title, { body, data: { url }, icon: "/icon-192.png", badge: "/badge-96.png", tag: url, renotify: true })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data.url, self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window" }).then(async (windows) => {
      const [opened] = windows;
      if (!opened) return self.clients.openWindow(url);
      // Адрес меняет сама страница, без перезагрузки: в ней может быть открыта недописанная форма.
      await opened.focus();
      return opened.postMessage({ type: "open", url });
    })
  );
});
