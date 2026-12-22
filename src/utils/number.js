/** Читает число из поля: «2,5» и «2.5» — одно и то же. Пустое поле даёт NaN. */
export function parseDecimal(text) {
  const value = String(text).trim();
  return value ? Number(value.replace(",", ".")) : NaN;
}

export function toDecimalText(value) {
  return String(value).replace(".", ",");
}
