import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { register, uniqueEmail } from "./helpers.js";

const PUBLIC = ["/about", "/login", "/register", "/recover", "/privacy"];
const APP = ["/app", "/app?task=st-2", "/app/plan", "/app/calendar", "/app/subjects", "/app/stats", "/app/settings"];

async function expectAccessible(page, url) {
  await page.goto(url);
  await expect(page.getByRole("heading", { level: 1 })).toBeAttached();
  await page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished)));
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(violations.map(({ id, nodes }) => `${url} ${id}: ${nodes.map((node) => node.target).join(", ")}`)).toEqual([]);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, `${url}: горизонтальная прокрутка`).toBeLessThanOrEqual(0);
}

for (const colorScheme of ["light", "dark"]) {
  test.describe(`тема ${colorScheme}`, () => {
    test.use({ colorScheme });

    test("экраны без аккаунта доступны", async ({ page }) => {
      for (const url of [...PUBLIC, ...APP]) await expectAccessible(page, url);
    });

    test("настройки аккаунта доступны", async ({ page }) => {
      await register(page, uniqueEmail("axe"));
      await expectAccessible(page, "/app/settings");
    });
  });
}

test("при загрузке нет ошибок в консоли и нарушений CSP", async ({ page }) => {
  const problems = [];
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("console", (message) => message.type() === "error" && problems.push(message.text()));
  for (const url of [...PUBLIC, ...APP]) {
    await page.goto(url);
    await page.waitForLoadState("networkidle");
  }
  expect(problems).toEqual([]);
});
