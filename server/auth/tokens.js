import { createHash, randomBytes, randomInt } from "node:crypto";

// Без похожих знаков: 0/O, 1/I/L
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const CODE_GROUPS = 4;
const CODE_GROUP_LENGTH = 5;

export function createToken(bytes = 32) {
  return randomBytes(bytes).toString("base64url");
}

/** Токены и коды случайные и длинные, поэтому для хранения достаточно быстрого хеша без соли. */
export function hashToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

export function createRecoveryCode() {
  return Array.from({ length: CODE_GROUPS }, () =>
    Array.from({ length: CODE_GROUP_LENGTH }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("")
  ).join("-");
}

export function hashRecoveryCode(code) {
  return hashToken(String(code).toUpperCase().replace(/[^A-Z0-9]/g, ""));
}
