import { api } from "../api/client.js";

export function isPushSupported() {
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

async function getSubscription() {
  if (!isPushSupported()) return null;
  const registration = await navigator.serviceWorker.getRegistration();
  return (await registration?.pushManager.getSubscription()) ?? null;
}

/** Адрес этого устройства, чтобы при отключении остальных его уведомления остались. */
export async function getPushEndpoint() {
  return (await getSubscription().catch(() => null))?.endpoint ?? "";
}

export async function isPushEnabled() {
  return isPushSupported() && Notification.permission === "granted" && Boolean(await getSubscription());
}

export async function enablePush(publicKey) {
  if ((await Notification.requestPermission()) !== "granted") {
    throw new Error("Браузер запретил уведомления. Разрешите их для этого сайта: значок слева от адреса → «Уведомления».");
  }
  const registration = await navigator.serviceWorker.ready;
  // Подписка с другим ключом сервера не заменяется сама: сначала её нужно снять.
  await (await registration.pushManager.getSubscription())?.unsubscribe();
  const subscription = await registration.pushManager
    .subscribe({ userVisibleOnly: true, applicationServerKey: publicKey })
    .catch(() => {
      throw new Error("Браузер не смог подключить уведомления. Попробуйте ещё раз или откройте сайт в другом браузере.");
    });
  const { endpoint, keys } = subscription.toJSON();
  await api.post("/push/subscriptions", { endpoint, keys });
}

export async function disablePush() {
  const subscription = await getSubscription();
  if (!subscription) return;
  await subscription.unsubscribe();
  await api.delete("/push/subscriptions", { endpoint: subscription.endpoint });
}
