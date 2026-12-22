import { createToken } from "./tokens.js";

/** Запросы, которые отключают все устройства, кроме текущего. */
export function closeOtherDevices(userId, { sessionHash = "", endpoint = "" } = {}) {
  return [
    ["delete from sessions where user_id = $1 and token_hash <> $2", [userId, sessionHash]],
    ["delete from push_subscriptions where user_id = $1 and endpoint <> $2", [userId, String(endpoint)]],
  ];
}

/** То же и всё, что открывает аккаунт без пароля: адрес календаря и Telegram. Нужно после смены пароля. */
export function revokeAccess(userId, current) {
  return [
    ...closeOtherDevices(userId, current),
    ["delete from telegram_links where user_id = $1", [userId]],
    ["update users set calendar_token = $2, telegram_chat_id = null, telegram_name = '' where id = $1", [userId, createToken(24)]],
  ];
}
