import { expect, test } from "@playwright/test";
import { addTask, taskRow } from "./helpers.js";

test("калькулятор на главной считает, когда садиться за работу", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Открыл и видишь, что сдавать первым");
  const calculator = page.getByRole("region", { name: "Когда садиться за работу" });
  await calculator.getByLabel("Сдать до").fill("2030-05-20T18:00");
  await calculator.getByLabel("Работы, часов").fill("4");
  await expect(calculator.locator("output")).toContainText("пн, 20 мая, 12:00");
  await calculator.getByLabel("Работы, часов").clear();
  await calculator.getByLabel("Работы, часов").pressSequentially("2,5");
  await expect(calculator.locator("output"), "запятая не превращает 2,5 в 25").toContainText("пн, 20 мая, 13:30");
});

test("демо открывается без регистрации, правки остаются после перезагрузки", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Открыть демо" }).click();
  await expect(page.getByText("Это демо с примерами")).toBeVisible();

  await addTask(page, { title: "Реферат по истории", subject: "История" });
  await expect(taskRow(page, "Реферат по истории")).toContainText(/через [23] дн\./);
  await page.reload();
  await expect(taskRow(page, "Реферат по истории")).toBeVisible();

  await page.goto("/");
  await expect(page, "вернувшегося человека главная ведёт сразу к заданиям").toHaveURL(/\/app$/);
});

test("«сдано» и удаление можно отменить", async ({ page }) => {
  await page.goto("/app");
  const title = "Работа с AI-ассистентом в коде (часть 2)";
  await page.getByRole("button", { name: `Отметить сданным: ${title}` }).click();
  await expect(page.getByRole("button", { name: `Вернуть в работу: ${title}` })).toBeVisible();
  await page.getByRole("button", { name: "Отменить" }).click();
  await expect(page.getByRole("button", { name: `Отметить сданным: ${title}` })).toBeVisible();

  await taskRow(page, title).getByRole("button", { name: title }).last().click();
  await page.getByRole("dialog").getByRole("button", { name: "Удалить" }).click();
  await expect(taskRow(page, title)).toHaveCount(0);
  await page.getByRole("button", { name: "Вернуть", exact: true }).click();
  await expect(taskRow(page, title)).toHaveCount(1);
});

test("форма объясняет ошибки и не теряет введённое", async ({ page }) => {
  await page.goto("/app");
  await expect(page.getByRole("heading", { name: "Мои дедлайны" })).toBeVisible();
  await page.keyboard.press("n");
  const dialog = page.getByRole("dialog", { name: "Новое задание" });
  await expect(dialog.getByLabel("Что сдать"), "можно сразу печатать").toBeFocused();
  await dialog.getByLabel("Что сдать").fill("Эссе");
  await dialog.getByRole("button", { name: "Добавить задание" }).click();
  await expect(dialog.getByText("Укажите предмет.")).toBeVisible();
  await expect(dialog.getByText("Выберите дату и время дедлайна.")).toBeVisible();
  await expect(dialog.getByLabel("Предмет"), "курсор в первом поле с ошибкой").toBeFocused();
  await expect(dialog.getByLabel("Что сдать")).toHaveValue("Эссе");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});

test("шаги, таймер и повтор работают в карточке задания", async ({ page }) => {
  await page.clock.install({ time: new Date() });
  await page.goto("/app?task=st-4");
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Написать запросы").check();
  await dialog.getByRole("button", { name: "Запустить таймер" }).click();
  await page.clock.fastForward("25:00");
  await dialog.getByRole("button", { name: "Остановить таймер" }).click();
  await expect(dialog.getByText("Потрачено 0,4 ч из 2,5 ч")).toBeVisible();
  await dialog.getByRole("button", { name: "Отметить сданным" }).click();
  await expect(page.getByText(/Сдано\. Следующее задание серии/)).toBeVisible();
  await expect(taskRow(page, "Лабораторная №4")).toHaveCount(2);
});

test("поиск, фильтры и пустой результат", async ({ page }) => {
  await page.goto("/app");
  await page.getByRole("button", { name: "Базы данных", exact: true }).click();
  await expect(page.locator(".group .task-card")).toHaveCount(3);
  await page.getByLabel("Поиск по заданиям").fill("курсовой");
  await expect(page.locator(".group .task-card")).toHaveCount(1);
  await page.getByLabel("Поиск по заданиям").fill("нет такого");
  await page.getByRole("button", { name: "Сбросить фильтры" }).click();
  await expect(page.locator(".group .task-card")).toHaveCount(8);
});

test("план показывает нехватку времени и пересчитывается", async ({ page }) => {
  await page.goto("/app");
  await addTask(page, { title: "Огромный проект", subject: "Проект", days: 2, hours: "40" });
  await page.getByRole("link", { name: "План" }).click();
  await expect(page.getByText(/Огромный проект: не помещается/)).toBeVisible();
  await page.getByRole("button", { name: "Больше на полчаса" }).click();
  await expect(page.locator(".stepper output")).toHaveText("3,5 ч");
});

test("календарь добавляет задание на выбранный день", async ({ page }) => {
  await page.goto("/app/calendar");
  await page.getByRole("button", { name: "Следующий месяц" }).click();
  await page.locator(".day:not(.is-outside)").filter({ hasText: /^15/ }).click();
  await page.getByRole("button", { name: "Добавить на этот день" }).click();
  await expect(page.getByRole("dialog").getByLabel("Дедлайн")).toHaveValue(/-15T23:59$/);
});

test("CSV загружается с проверкой строк и скачивается обратно", async ({ page }) => {
  await page.goto("/app/settings");
  const csv = "Название;Предмет;Дедлайн;Часы\nДоклад по экологии;Экология;25.12.2030 18:00;1,5\nБез даты;Экология;потом;2\n";
  await page.getByLabel("Файл с заданиями").setInputFiles({ name: "tasks.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Строка 3 («Без даты»)")).toBeVisible();
  await dialog.getByRole("button", { name: "Загрузить 1 задание" }).click();

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "CSV", exact: true }).click();
  expect((await download).suggestedFilename()).toMatch(/^studytrack-\d{4}-\d{2}-\d{2}\.csv$/);
  await page.getByRole("link", { name: "Дедлайны" }).click();
  await expect(taskRow(page, "Доклад по экологии")).toBeVisible();
});

test("CSV из русского Excel читается", async ({ page }) => {
  await page.goto("/app/settings");
  // «Название;Срок» и «Эссе;25.12.2030 18:00» в кодировке windows-1251.
  const encode = (text) => Buffer.from([...text].map((char) => (char >= "А" && char <= "я" ? char.charCodeAt(0) - 0x350 : char.charCodeAt(0))));
  await page.getByLabel("Файл с заданиями").setInputFiles({
    name: "excel.csv",
    mimeType: "text/csv",
    buffer: encode("Название;Срок\r\nЭссе;25.12.2030 18:00\r\n"),
  });
  await page.getByRole("dialog").getByRole("button", { name: "Загрузить 1 задание" }).click();
  await page.getByRole("link", { name: "Дедлайны" }).click();
  await expect(taskRow(page, "Эссе")).toBeVisible();
});

test("тема переключается и сохраняется", async ({ page }) => {
  await page.goto("/app");
  await page.getByRole("button", { name: "Включить тёмную тему" }).click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("неизвестный адрес и нерабочая ссылка объясняют, что делать", async ({ page }) => {
  await page.goto("/nope");
  await expect(page.getByRole("heading", { name: "Такой страницы нет" })).toBeVisible();
  await page.goto("/share/unknown-token");
  await expect(page.getByText("Ссылка не работает")).toBeVisible();
});

test("сданное задание останавливает таймер и записывает время", async ({ page }) => {
  await page.clock.install({ time: new Date() });
  await page.goto("/app");
  const next = page.getByRole("region", { name: "С чего начать" });
  const title = await next.getByRole("heading").textContent();
  await next.getByRole("button", { name: "Начать работу" }).click();
  await expect(page.locator(".timer-chip:visible")).toContainText(title);
  await page.clock.fastForward("45:00");
  await next.getByRole("button", { name: "Сдано" }).click();
  await expect(page.getByText(`Записано 45 мин: ${title}`)).toBeVisible();
  await expect(page.locator(".timer-chip")).toHaveCount(0);
});

test("таймер из двух вкладок записывается один раз", async ({ context, page }) => {
  await page.goto("/app");
  await page.evaluate(() => {
    localStorage.setItem("studytrack_timer_v1", JSON.stringify({ taskId: "st-3", startedAt: Date.now() - 3600_000 }));
  });
  await page.reload();
  const other = await context.newPage();
  await other.goto("/app");
  await page.getByRole("button", { name: "Остановить таймер и записать время" }).click();
  await expect(page.getByText(/Записано 60 мин/)).toBeVisible();
  await expect(other.locator(".timer-chip")).toHaveCount(0);
});

test("форма не отменяет то, что за это время изменили в другой вкладке", async ({ context, page }) => {
  await page.goto("/app");
  await addTask(page, { title: "Общий доклад", subject: "Этика" });
  const other = await context.newPage();
  await other.goto("/app");
  await taskRow(page, "Общий доклад").getByRole("button", { name: "Общий доклад" }).last().click();
  await page.getByRole("dialog").getByRole("button", { name: "Изменить" }).click();
  await other.getByRole("button", { name: "Отметить сданным: Общий доклад" }).click();
  await expect(other.getByRole("button", { name: "Вернуть в работу: Общий доклад" })).toBeVisible();

  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Что сдать").fill("Общий доклад, финал");
  await dialog.getByText("Ссылка, заметка, шаги и повтор").click();
  await dialog.getByLabel("Шаги").fill("Шаг без клавиши Enter");
  await dialog.getByRole("button", { name: "Сохранить" }).click();
  const card = page.getByRole("dialog", { name: "Общий доклад, финал" });
  await expect(card.getByRole("button", { name: "Вернуть в работу" })).toBeVisible();
  await expect(card.getByLabel("Шаг без клавиши Enter")).toBeVisible();
});

test("закрытая карточка возвращает фокус и не засоряет историю", async ({ page }) => {
  await page.goto("/about");
  await page.goto("/app");
  const open = (title) => taskRow(page, title).getByRole("button", { name: title }).last();
  for (const title of ["Лабораторная №4", "Работа с AI-ассистентом"]) {
    await open(title).click();
    await page.getByRole("dialog").getByRole("button", { name: "Закрыть" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(open(title)).toBeFocused();
  }
  await page.goBack();
  await expect(page).toHaveURL(/\/about$/);
});

test("ссылка на удалённое задание объясняет, что случилось", async ({ page }) => {
  await page.goto("/app?task=gone");
  await expect(page.getByText("Не нашли это задание. Возможно, его удалили.")).toBeVisible();
  await expect(page).toHaveURL(/\/app$/);
});

test("«Убрать примеры» оставляет свои задания", async ({ page }) => {
  await page.goto("/app");
  await addTask(page, { title: "Моё эссе", subject: "Этика" });
  await page.getByRole("button", { name: "Убрать примеры" }).click();
  await expect(page.locator(".group .task-card")).toHaveCount(1);
  await expect(taskRow(page, "Моё эссе")).toBeVisible();
});

test("название без пробелов не раздвигает страницу", async ({ page }) => {
  await page.goto("/app");
  await addTask(page, { title: "Ы".repeat(110), subject: "Щ".repeat(60), days: 1 });
  for (const path of ["/app", "/app/plan", "/app/calendar", "/app/subjects", "/app/stats"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(extra, path).toBeLessThanOrEqual(0);
  }
});

test("предупреждает, когда браузер не сохраняет задания", async ({ page }) => {
  await page.goto("/app");
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("full", "QuotaExceededError");
    };
  });
  await addTask(page, { title: "Пропадёт", subject: "Этика" });
  await expect(page.getByText(/Браузер не сохраняет задания/)).toBeVisible();
});
