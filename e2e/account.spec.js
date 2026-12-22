import { expect, test } from "@playwright/test";
import { addTask, expectSaved, login, PASSWORD, register, taskRow, uniqueEmail } from "./helpers.js";

test("задание, созданное на ноутбуке, видно на телефоне", async ({ page, browser }) => {
  const email = uniqueEmail("sync");
  await register(page, email);
  await expect(page.getByRole("heading", { name: "Заданий пока нет" })).toBeVisible();
  await addTask(page, { title: "Лабораторная по сетям", subject: "Сети" });
  await expectSaved(page);

  const phone = await (await browser.newContext()).newPage();
  await login(phone, email);
  await expect(taskRow(phone, "Лабораторная по сетям")).toBeVisible();
  await phone.getByRole("button", { name: "Отметить сданным: Лабораторная по сетям" }).click();
  await expectSaved(phone);

  await page.reload();
  await expect(page.getByRole("button", { name: "Вернуть в работу: Лабораторная по сетям" })).toBeVisible();
});

test("правки с двух устройств складываются, а не затирают друг друга", async ({ page, browser }) => {
  const email = uniqueEmail("merge");
  await register(page, email);
  await addTask(page, { title: "Реферат", subject: "Право" });
  await expectSaved(page);

  const phone = await (await browser.newContext()).newPage();
  await login(phone, email);
  await taskRow(phone, "Реферат").getByRole("button", { name: "Реферат" }).last().click();
  await phone.getByRole("dialog").getByRole("button", { name: "Изменить" }).click();
  await phone.getByRole("dialog").getByText("Ссылка, заметка, шаги и повтор").click();
  await phone.getByRole("dialog").getByLabel("Заметка").fill("Объём 10 страниц");
  await phone.getByRole("dialog").getByRole("button", { name: "Сохранить" }).click();
  await expectSaved(phone);

  // Ноутбук заметку ещё не видел.
  await page.getByRole("button", { name: "Отметить сданным: Реферат" }).click();
  await expectSaved(page);
  await taskRow(page, "Реферат").getByRole("button", { name: "Реферат" }).last().click();
  await expect(page.getByRole("dialog").getByText("Объём 10 страниц")).toBeVisible();
});

test("без сети приложение открывается, правки уходят, когда сеть вернулась", async ({ page, context }) => {
  await register(page, uniqueEmail("offline"));
  await addTask(page, { title: "До отключения", subject: "Сети" });
  await expectSaved(page);
  await page.evaluate(() => navigator.serviceWorker.ready);

  await context.setOffline(true);
  await page.reload();
  await expect(taskRow(page, "До отключения")).toBeVisible();
  await addTask(page, { title: "Без сети", subject: "Сети" });
  await expect(page.locator(".sync:visible")).toContainText("Нет сети");

  await context.setOffline(false);
  await expectSaved(page);
  await page.reload();
  await expect(taskRow(page, "Без сети")).toBeVisible();
});

test("задания из режима без аккаунта переносятся в аккаунт", async ({ page }) => {
  await page.goto("/app");
  await addTask(page, { title: "Моё задание", subject: "Этика" });
  await register(page, uniqueEmail("import"));
  await page.getByRole("button", { name: "Перенести в аккаунт" }).click();
  await expect(page.locator(".group .task-card"), "примеры из демо не переносятся").toHaveCount(1);
  await expectSaved(page);
  await page.reload();
  await expect(taskRow(page, "Моё задание")).toBeVisible();
  await expect(page.getByRole("button", { name: "Перенести в аккаунт" })).toBeHidden();
});

test("неверный пароль, занятый email и слабый пароль объясняются словами", async ({ page, browser }) => {
  const email = uniqueEmail("errors");
  await register(page, email);
  const other = await (await browser.newContext()).newPage();
  await login(other, email, "не тот пароль");
  await expect(other.getByRole("alert")).toHaveText("Неверный email или пароль.");

  await other.goto("/register");
  await other.getByLabel("Имя").fill("Боря");
  await other.getByLabel("Email").fill(email);
  await other.getByLabel("Пароль", { exact: true }).fill("123");
  await other.getByRole("button", { name: "Создать аккаунт" }).click();
  await expect(other.getByText("Придумайте пароль не короче 8 символов.")).toBeVisible();
  await other.getByLabel("Пароль", { exact: true }).fill(PASSWORD);
  await other.getByRole("button", { name: "Создать аккаунт" }).click();
  await expect(other.getByRole("alert")).toContainText("уже есть");
});

test("код восстановления меняет пароль и закрывает старые сессии", async ({ page, browser }) => {
  const email = uniqueEmail("recover");
  const code = await register(page, email);
  await addTask(page, { title: "Осталось в аккаунте", subject: "Сети" });
  await expectSaved(page);

  const other = await (await browser.newContext()).newPage();
  await other.goto("/recover");
  await other.getByLabel("Email").fill(email);
  await other.getByLabel("Код восстановления").fill(code.toLowerCase());
  await other.getByLabel("Новый пароль").fill("совсем-новый-пароль");
  await other.getByRole("button", { name: "Сменить пароль и войти" }).click();
  await expect(other.locator(".recovery-code")).not.toHaveText(code);
  await other.getByLabel("Код сохранён").check();
  await other.getByRole("button", { name: "Продолжить" }).click();
  await expect(taskRow(other, "Осталось в аккаунте")).toBeVisible();

  await page.reload();
  await expect(page.getByText("Сессия закончилась")).toBeVisible();
  await addTask(page, { title: "Правка после конца сессии", subject: "Сети" });
  await page.getByRole("link", { name: "Войти", exact: true }).click();
  await expect(page.getByLabel("Email")).toHaveValue(email);
  await page.getByLabel("Пароль", { exact: true }).fill("совсем-новый-пароль");
  await page.getByRole("button", { name: "Войти", exact: true }).click();
  await expect(taskRow(page, "Правка после конца сессии")).toBeVisible();
  await expectSaved(page);
});

test("ссылка на предмет: одногруппник забирает сроки, владелец отключает доступ", async ({ page, browser }) => {
  await register(page, uniqueEmail("share"));
  await addTask(page, { title: "Курсовая по физике", subject: "Физика", days: 10 });
  await page.getByRole("link", { name: "Предметы" }).click();
  await page.getByRole("button", { name: "Поделиться" }).click();
  await page.getByRole("button", { name: "Создать ссылку" }).click();
  const url = await page.getByLabel("Ссылка на сроки").inputValue();

  const friend = await (await browser.newContext()).newPage();
  await friend.goto(url);
  await expect(friend.getByText("Сроками делится Аня")).toBeVisible();
  await friend.getByRole("button", { name: "Добавить себе (1)" }).click();
  await expect(taskRow(friend, "Курсовая по физике")).toBeVisible();
  await expect(friend.locator(".group .task-card"), "без примеров вперемешку").toHaveCount(1);

  await page.getByRole("button", { name: "Отключить ссылку" }).click();
  await expect(page.getByRole("button", { name: "Создать ссылку" })).toBeVisible();
  await friend.goto(url);
  await expect(friend.getByText("Ссылка не работает")).toBeVisible();
});

test("предмет переименовывается вместе с заданиями", async ({ page }) => {
  await register(page, uniqueEmail("rename"));
  await addTask(page, { title: "Лабораторная №1", subject: "Базы" });
  await page.getByRole("link", { name: "Предметы" }).click();
  await page.getByRole("button", { name: "Изменить предмет Базы" }).click();
  await page.getByRole("dialog").getByLabel("Название").fill("Базы данных");
  await page.getByRole("dialog").getByText("Розовый").click({ force: true });
  await page.getByRole("button", { name: "Сохранить" }).click();
  await expectSaved(page);
  await page.reload();
  await expect(page.locator(".subject-card")).toHaveCount(1);
  await page.getByRole("link", { name: "Базы данных" }).click();
  await expect(taskRow(page, "Лабораторная №1")).toContainText("Базы данных");
});

test("настройки, выход и удаление аккаунта", async ({ page }) => {
  const email = uniqueEmail("settings");
  await register(page, email);
  await page.goto("/app/settings");
  await page.getByLabel("Группа").fill("252/2Р");
  await page.getByLabel("Часов учёбы в день").fill("5");
  await page.getByRole("button", { name: "Сохранить" }).click();
  await expect(page.getByText("Настройки сохранены")).toBeVisible();
  await page.goto("/app/plan");
  await expect(page.locator(".stepper output")).toHaveText("5 ч");

  await page.goto("/app/settings");
  await expect(page.getByText("это устройство", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Выйти", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Открыл и видишь, что сдавать первым");
  expect(await page.evaluate(() => Object.keys(localStorage).filter((key) => key.includes("_v2"))), "данные стёрты с устройства").toEqual([]);

  await login(page, email);
  await expect(page.getByRole("heading", { name: "Мои дедлайны" })).toBeVisible();
  await page.goto("/app/settings");
  await page.getByRole("button", { name: "Удалить аккаунт" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Введите пароль").fill("не тот пароль");
  await dialog.getByRole("button", { name: "Удалить аккаунт" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Неверный текущий пароль.");
  await dialog.getByLabel("Введите пароль").fill(PASSWORD);
  await dialog.getByRole("button", { name: "Удалить аккаунт" }).click();
  await expect(page).toHaveURL(/\/$/);
  await login(page, email);
  await expect(page.getByRole("alert")).toHaveText("Неверный email или пароль.");
});

test("без связи выйти нельзя: вход не остаётся открытым незаметно", async ({ page }) => {
  await register(page, uniqueEmail("logout"));
  await page.goto("/app/settings");
  await page.route("**/api/auth/logout", (route) => route.abort());
  await page.getByRole("button", { name: "Выйти", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Вы ещё не вышли");
  await page.unroute("**/api/auth/logout");
  await page.getByRole("button", { name: "Выйти", exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  expect((await (await page.request.get("/api/auth/session")).json()).user).toBeNull();
});

test("вкладки не смешивают двух пользователей", async ({ page, context }) => {
  const second = uniqueEmail("second");
  await register(page, second);
  await page.goto("/app/settings");
  await page.getByRole("button", { name: "Выйти", exact: true }).click();
  await expect(page).toHaveURL(/\/$/);

  await register(page, uniqueEmail("first"));
  await addTask(page, { title: "Задание первого", subject: "Сети" });
  await expectSaved(page);

  const tab = await context.newPage();
  await tab.goto("/app/settings");
  await tab.getByRole("button", { name: "Выйти", exact: true }).click();
  await expect(tab).toHaveURL(/\/$/);
  await login(tab, second);
  await expect(tab.getByRole("heading", { name: "Заданий пока нет" })).toBeVisible();

  await expect(taskRow(page, "Задание первого")).toBeHidden();
  await expect(page.getByRole("heading", { name: "Заданий пока нет" })).toBeVisible();
});

test("смена пароля выдаёт новый код восстановления", async ({ page }) => {
  const email = uniqueEmail("password");
  const oldCode = await register(page, email);
  await page.goto("/app/settings");
  await page.getByRole("button", { name: "Сменить пароль" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Текущий пароль").fill(PASSWORD);
  await dialog.getByLabel("Новый пароль").fill("совсем-другой-1");
  await dialog.getByRole("button", { name: "Сменить пароль" }).click();
  await expect(dialog.locator(".recovery-code")).toBeVisible();
  await expect(dialog.locator(".recovery-code")).not.toHaveText(oldCode);
  await dialog.getByLabel("Код сохранён").check();
  await dialog.getByRole("button", { name: "Продолжить" }).click();
  await expect(dialog).toBeHidden();
});
