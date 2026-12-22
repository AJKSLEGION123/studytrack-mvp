import { sendNotification } from "web-push";

const GONE = new Set([404, 410]);
const PUSH_HOSTS = ["fcm.googleapis.com", "web.push.apple.com"];
const PUSH_HOST_SUFFIXES = [".push.services.mozilla.com", ".notify.windows.com", ".push.apple.com"];
const SITE_URL = "https://studytrack-mvp.vercel.app";

/** Адрес подписки присылает браузер, а запрос по нему делает сервер. Разрешены только настоящие push-сервисы. */
export function isPushEndpoint(value) {
  if (typeof value !== "string" || value.length > 1000 || !URL.canParse(value)) return false;
  const { protocol, hostname, port } = new URL(value);
  return (
    protocol === "https:" &&
    port === "" &&
    (PUSH_HOSTS.includes(hostname) || PUSH_HOST_SUFFIXES.some((suffix) => hostname.endsWith(suffix)))
  );
}

export function createPushSender({ VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY }, send = sendNotification) {
  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) return null;
  const vapidDetails = { subject: SITE_URL, publicKey: VAPID_PUBLIC_KEY, privateKey: VAPID_PRIVATE_KEY };
  return {
    publicKey: VAPID_PUBLIC_KEY,

    /** Отправляет на все устройства пользователя. Возвращает, сколько приняли; отписанные устройства удаляет. */
    async sendToUser(db, userId, message) {
      const rows = await db.query("select endpoint, p256dh, auth from push_subscriptions where user_id = $1", [userId]);
      const payload = JSON.stringify({ title: message.title, body: message.body, url: message.url });
      const options = { vapidDetails, TTL: 3 * 3600, urgency: "high", timeout: 10_000 };
      const results = await Promise.all(
        rows.map(async ({ endpoint, p256dh, auth }) => {
          try {
            await send({ endpoint, keys: { p256dh, auth } }, payload, options);
            return true;
          } catch (error) {
            if (GONE.has(error.statusCode)) {
              await db.query("delete from push_subscriptions where endpoint = $1", [endpoint]);
            } else {
              console.error("push: send failed", error.statusCode ?? error.message);
            }
            return false;
          }
        })
      );
      return results.filter(Boolean).length;
    },
  };
}
