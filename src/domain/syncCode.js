export const SYNC_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

const SYNC_CODE_PATTERN = new RegExp(`^ST(-[${SYNC_CODE_ALPHABET}]{4}){3}$`);
const CODE_LENGTH = 12;

function randomValues(array) {
  return crypto.getRandomValues(array);
}

export function createSyncCode(getRandomValues = randomValues) {
  const values = getRandomValues(new Uint32Array(CODE_LENGTH));
  const chars = Array.from(values, (value) => SYNC_CODE_ALPHABET[value % SYNC_CODE_ALPHABET.length]).join("");
  return `ST-${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`;
}

export function normalizeSyncCode(input) {
  return String(input ?? "").trim().toUpperCase();
}

export function isValidSyncCode(code) {
  return typeof code === "string" && SYNC_CODE_PATTERN.test(code);
}

export function validateSyncCode(input) {
  return isValidSyncCode(normalizeSyncCode(input))
    ? ""
    : "Код выглядит так: ST-XXXX-XXXX-XXXX (латинские буквы без I, L, O и цифры 2–9).";
}
