import { expect } from "@playwright/test";

export const PASSWORD = "зимняя-сессия-26";

export function uniqueEmail(name) {
  return `${name}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
}

/** Срок через `days` дней в формате поля datetime-local. */
export function deadlineIn(days) {
  const date = new Date(Date.now() + days * 24 * 3600 * 1000);
  return `${date.toLocaleDateString("sv-SE", { timeZone: "Asia/Almaty" })}T18:00`;
}

/** Регистрируется через интерфейс и возвращает код восстановления. */
export async function register(page, email) {
  await page.goto("/register");
  await page.getByLabel("Имя").fill("Аня");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Пароль", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Создать аккаунт" }).click();
  const code = await page.locator(".recovery-code").textContent();
  await page.getByLabel("Код сохранён").check();
  await page.getByRole("button", { name: "Продолжить" }).click();
  await expect(page.getByRole("heading", { name: "Мои дедлайны" })).toBeVisible();
  return code;
}

export async function login(page, email, password = PASSWORD) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Пароль", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Войти", exact: true }).click();
}

export async function addTask(page, { title, subject, days = 3, hours = "2" }) {
  await page.getByRole("button", { name: "Добавить задание" }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Что сдать").fill(title);
  await dialog.getByLabel("Предмет").fill(subject);
  await dialog.getByLabel("Дедлайн").fill(deadlineIn(days));
  await dialog.getByLabel("Сколько часов займёт").fill(hours);
  await dialog.getByRole("button", { name: "Добавить задание" }).click();
  await expect(dialog).toBeHidden();
}

export function taskRow(page, title) {
  return page.locator(".group .task-card", { hasText: title });
}

/** Индикатор показан и в боковой панели, и в шапке телефона; виден один из них. */
export async function expectSaved(page) {
  await expect(page.locator(".sync:visible")).toHaveText("Сохранено");
}
