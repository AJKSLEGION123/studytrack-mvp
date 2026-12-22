import test from "node:test";
import assert from "node:assert/strict";
import { findStoredTaskError, findSubjectError, normalizeTaskPayload, validateTaskInput } from "../src/domain/validation.js";

test("validateTaskInput rejects empty fields, bad hours, and invalid URLs", () => {
  const res = validateTaskInput({
    title: " ",
    subject: "",
    deadline: "",
    estimatedHours: 0,
    url: "ftp://bad-host",
  });

  assert.equal(res.isValid, false);
  assert.ok(res.errors.title);
  assert.ok(res.errors.subject);
  assert.ok(res.errors.deadline);
  assert.ok(res.errors.estimatedHours);
  assert.ok(res.errors.url);
});

test("validateTaskInput rejects a URL longer than 2048 characters", () => {
  const res = validateTaskInput({
    title: "Сдать проект",
    subject: "Vibe Coding",
    deadline: "2026-12-10T18:00",
    estimatedHours: 2,
    url: `https://mystat.itstep.org/${"a".repeat(2048)}`,
  });

  assert.equal(res.errors.url, "Ссылка не длиннее 2048 символов.");
});

test("validateTaskInput accepts valid complete task payload", () => {
  const res = validateTaskInput({
    title: "Сдать проект в MyStat",
    subject: "Vibe Coding",
    deadline: "2026-12-10T18:00",
    estimatedHours: 3.5,
    url: "https://mystat.itstep.org/homework",
  });

  assert.equal(res.isValid, true);
  assert.deepEqual(res.errors, {});
});

test("normalizeTaskPayload trims strings and casts numeric/boolean fields", () => {
  const normalized = normalizeTaskPayload({
    title: "  Лабораторная работа  ",
    subject: " GitHub Actions ",
    deadline: "2026-12-11T20:00",
    estimatedHours: "4",
    url: " https://github.com/AJKSLEGION123 ",
    notes: " Проверить автотесты ",
    remindInTg: 1,
  });

  assert.equal(normalized.title, "Лабораторная работа");
  assert.equal(normalized.subject, "GitHub Actions");
  assert.equal(normalized.estimatedHours, 4);
  assert.equal(normalized.url, "https://github.com/AJKSLEGION123");
  assert.equal(normalized.notes, "Проверить автотесты");
  assert.equal(normalized.remind, true, "старое поле remindInTg читается как remind");
});

test("validateTaskInput rejects malformed or impossible deadlines and long notes", () => {
  const base = { title: "Лабораторная", subject: "Базы данных", estimatedHours: 2 };
  const deadlineError = (deadline) => validateTaskInput({ ...base, deadline }).errors.deadline;

  assert.equal(deadlineError("2026-12-10T18:00"), undefined);
  for (const bad of ["2026", "12/25/2026", "2026-02-31T10:00", "2026-13-01T10:00", "завтра"]) {
    assert.equal(deadlineError(bad), "Неверный формат даты дедлайна.", bad);
  }
  assert.match(deadlineError("2040-01-01T10:00"), /реальный год/);
  assert.ok(validateTaskInput({ ...base, deadline: "2026-12-10T18:00", notes: "N".repeat(1001) }).errors.notes);
  assert.equal(validateTaskInput({ ...base, deadline: "2026-12-10T18:00", notes: "N".repeat(1000) }).errors.notes, undefined);
});

test("validateTaskInput and normalizeTaskPayload do not crash on non-string fields", () => {
  const { isValid, errors } = validateTaskInput({ title: 5, subject: ["SQL"], deadline: 20261224, estimatedHours: 2, url: 5, notes: {} });
  assert.equal(isValid, false);
  assert.equal(errors.title, "Введите название задания.");
  assert.equal(errors.subject, "Укажите предмет.");
  assert.equal(errors.deadline, "Выберите дату и время дедлайна.");
  assert.equal(validateTaskInput(null).errors.title, "Введите название задания.");
  assert.deepEqual(normalizeTaskPayload({ title: 5, url: 5, estimatedHours: "2" }), {
    title: "",
    subject: "",
    deadline: "",
    estimatedHours: 2,
    url: "",
    notes: "",
    spentMinutes: 0,
    remind: true,
    repeat: "NONE",
    steps: [],
    grade: null,
  });
});

const stored = {
  id: "t-1",
  title: "Лабораторная",
  subject: "Базы данных",
  deadline: "2026-12-24T18:00",
  estimatedHours: 2,
  status: "TODO",
};

test("findStoredTaskError checks id, status, steps, grade and repeat", () => {
  assert.equal(findStoredTaskError(stored), "");
  assert.equal(findStoredTaskError({ ...stored, status: "DONE", completedAt: "2026-12-20T10:00:00.000Z", grade: 12 }), "");
  for (const bad of [
    null,
    "task",
    { ...stored, id: "" },
    { ...stored, id: "../etc" },
    { ...stored, id: "a".repeat(65) },
    { ...stored, status: "FINISHED" },
    { ...stored, completedAt: "вчера" },
    { ...stored, repeat: "DAILY" },
    { ...stored, grade: 13 },
    { ...stored, grade: 4.5 },
    { ...stored, spentMinutes: -5 },
    { ...stored, steps: [{ id: "не-id", title: "Шаг" }] },
    { ...stored, steps: Array.from({ length: 31 }, (_, i) => ({ id: `s${i}`, title: "Шаг" })) },
  ]) {
    assert.ok(findStoredTaskError(bad), JSON.stringify(bad)?.slice(0, 80));
  }
});

test("findSubjectError accepts only known colours and non-empty names", () => {
  const subject = { id: "s-1", name: "AI Core", color: "blue", teacher: "" };
  assert.equal(findSubjectError(subject), "");
  assert.ok(findSubjectError({ ...subject, name: "  " }));
  assert.ok(findSubjectError({ ...subject, color: "red; background: url(x)" }));
  assert.ok(findSubjectError({ ...subject, teacher: "N".repeat(81) }));
});
