import { createHmac, timingSafeEqual } from "node:crypto";

/** Клиент Bot API. Без TELEGRAM_BOT_TOKEN возвращает null, и сайт не показывает Telegram вообще. */
export function createTelegramBot({ TELEGRAM_BOT_TOKEN: token }, fetchImpl = fetch) {
  if (!token) return null;
  // Секрет вебхука выводится из токена бота: одной переменной окружения меньше.
  const webhookSecret = createHmac("sha256", token).update("studytrack-webhook").digest("hex");
  let username;

  async function call(method, params = {}) {
    const response = await fetchImpl(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
      signal: AbortSignal.timeout(10_000),
    });
    const data = await response.json();
    if (!data.ok) throw new Error(`Telegram ${method}: ${data.error_code} ${data.description}`);
    return data.result;
  }

  return {
    async getUsername() {
      username ??= (await call("getMe")).username;
      return username;
    },
    sendMessage: (chatId, text) => call("sendMessage", { chat_id: chatId, text, link_preview_options: { is_disabled: true } }),
    setWebhook: (url) =>
      call("setWebhook", { url, secret_token: webhookSecret, allowed_updates: ["message"], drop_pending_updates: true }),
    isWebhookRequest(secret = "") {
      const [given, expected] = [Buffer.from(secret), Buffer.from(webhookSecret)];
      return given.length === expected.length && timingSafeEqual(given, expected);
    },
  };
}
