import test from "node:test";
import assert from "node:assert/strict";
import { emailError, initials, isTimeZone, passwordError, settingsError } from "../src/domain/account.js";
import { buildMonth, groupByDay } from "../src/domain/calendar.js";
import { formatHours, plural } from "../src/domain/dates.js";
import { buildCalendarFile } from "../src/domain/ics.js";
import { acknowledge, EMPTY_OUTBOX, enqueue, overlay, pendingCount, takeBatch } from "../src/domain/outbox.js";
import { changeStatus, nextOccurrence } from "../src/domain/repeat.js";
import { buildStatistics } from "../src/domain/stats.js";
import { missingSubjects, pickSubjectColor } from "../src/domain/subjects.js";
import { CSV_TEMPLATE, decodeText, exportToJson, parseDeadlineText, parseImport, tasksToCsv } from "../src/domain/transfer.js";
import { toStoredTask } from "../src/domain/validation.js";
import { parseDecimal } from "../src/utils/number.js";

const now = new Date(2026, 11, 14, 14, 0);
let counter = 0;
const NOTHING = { tasks: [], subjects: [] };
const createId = () => `id-${(counter += 1)}`;
const task = (extra = {}) =>
  toStoredTask({ id: "t1", title: "Лабораторная", subject: "Базы данных", deadline: "2026-12-16T18:00", estimatedHours: 2, status: "TODO", ...extra });

test("a weekly task passes the series to the next one when it is done", () => {
  const steps = [{ id: "s1", title: "Написать запросы", done: true }];
  const { task: done, next } = changeStatus(task({ repeat: "WEEKLY", steps, spentMinutes: 60 }), "DONE", () => "t2", now);
  assert.equal(done.status, "DONE");
  assert.equal(done.repeat, "NONE");
  assert.equal(done.completedAt, now.toISOString());
  assert.equal(next.id, "t2");
  assert.equal(next.deadline, "2026-12-23T18:00");
  assert.equal(next.repeat, "WEEKLY");
  assert.equal(next.spentMinutes, 0);
  assert.deepEqual(next.steps, [{ id: "s1", title: "Написать запросы", done: false }]);
  assert.equal(changeStatus(done, "DONE", createId, now).next, null, "повторное «сдано» не создаёт дубль");
});

test("a repeated task finished very late gets a future deadline", () => {
  assert.equal(nextOccurrence(task({ repeat: "BIWEEKLY", deadline: "2026-11-01T09:00" }), "t2", now).deadline, "2026-12-27T09:00");
  assert.equal(nextOccurrence(task(), "t2", now), null);
});

test("returning a task to work clears the completion time", () => {
  const { task: done } = changeStatus(task(), "DONE", createId, now);
  assert.equal(changeStatus(done, "TODO", createId, now).task.completedAt, null);
});

test("outbox keeps the last version of each record and survives edits during a request", () => {
  let outbox = enqueue(EMPTY_OUTBOX, { tasks: [["a", { id: "a", v: 1 }], ["b", { id: "b", v: 1 }]] }, NOTHING);
  const known = { tasks: [{ id: "a", v: 1 }, { id: "b", v: 1 }], subjects: [{ id: "s" }] };
  outbox = enqueue(outbox, { tasks: [["a", { id: "a", v: 2 }]], subjects: [["s", null]] }, known);
  assert.equal(pendingCount(outbox), 3);
  const batch = takeBatch(outbox);
  assert.deepEqual(batch.request, { tasks: [{ id: "a", v: 2 }, { id: "b", v: 1 }], deletedTasks: [], subjects: [], deletedSubjects: ["s"] });

  outbox = acknowledge(enqueue(outbox, { tasks: [["b", null]] }, known), batch.sent);
  assert.deepEqual(takeBatch(outbox).request, { tasks: [], deletedTasks: ["b"], subjects: [], deletedSubjects: [] });
  assert.deepEqual(overlay({ tasks: [{ id: "a", v: 2 }, { id: "b", v: 1 }], subjects: [] }, outbox).tasks, [{ id: "a", v: 2 }]);
});

test("an edited record is sent with the list of changed fields, a new one as a whole", () => {
  const old = { id: "a", title: "Было", notes: "", steps: [{ id: "s", done: false }] };
  const known = { tasks: [old], subjects: [] };
  let outbox = enqueue(EMPTY_OUTBOX, { tasks: [["a", { ...old, title: "Стало" }]] }, known);
  outbox = enqueue(outbox, { tasks: [["a", { ...old, title: "Стало", steps: [{ id: "s", done: true }] }]] }, { ...known, tasks: [{ ...old, title: "Стало" }] });
  assert.deepEqual(takeBatch(outbox).request.tasks[0].changed, ["title", "steps"]);

  const fromServer = { ...old, title: "С телефона", notes: "С телефона" };
  assert.deepEqual(overlay({ tasks: [fromServer], subjects: [] }, outbox).tasks, [
    { id: "a", title: "Стало", notes: "С телефона", steps: [{ id: "s", done: true }] },
  ]);
  assert.deepEqual(overlay(NOTHING, outbox).tasks, [], "удалённое на другом устройстве не возвращается");

  const restored = enqueue(enqueue(EMPTY_OUTBOX, { tasks: [["a", null]] }, known), { tasks: [["a", old]] }, NOTHING);
  assert.equal(takeBatch(restored).request.tasks[0].changed, undefined, "возвращённое после удаления уходит целиком");
});

test("a large outbox is sent in parts: subjects first, deleted subjects last", () => {
  const changes = { tasks: [["t1", { id: "t1" }], ["t2", null]], subjects: [["old", null], ["new", { id: "new" }]] };
  const outbox = enqueue(EMPTY_OUTBOX, changes, NOTHING);
  const first = takeBatch(outbox, 2);
  assert.deepEqual(first.sent.map((item) => item.id), ["new", "t1"]);
  const second = takeBatch(acknowledge(outbox, first.sent), 2);
  assert.deepEqual(second.request, { tasks: [], deletedTasks: ["t2"], subjects: [], deletedSubjects: ["old"] });
});

test("the month grid starts on Monday and covers the whole month", () => {
  const weeks = buildMonth(new Date(2026, 11, 14));
  assert.equal(weeks[0][0].key, "2026-11-30");
  assert.equal(weeks.at(-1)[6].key, "2027-01-03");
  assert.equal(weeks.flat().filter((day) => day.inMonth).length, 31);
  assert.deepEqual(Object.keys(groupByDay([task(), task({ id: "t2", deadline: "2026-12-15T09:00" })])), ["2026-12-15", "2026-12-16"]);
});

test("statistics count on-time work, grades and how far estimates are off", () => {
  const tasks = [
    task({ id: "1", status: "DONE", completedAt: new Date(2026, 11, 14, 10).toISOString(), grade: 12, spentMinutes: 180 }),
    task({ id: "2", status: "DONE", completedAt: new Date(2026, 11, 8, 10).toISOString(), deadline: "2026-12-07T10:00", grade: 9, spentMinutes: 60 }),
    task({ id: "3", spentMinutes: 30 }),
  ];
  const stats = buildStatistics(tasks, [{ id: "s", name: "базы данных ", color: "green", teacher: "" }], now);
  assert.equal(stats.onTimeRate, 0.5);
  assert.equal(stats.averageGrade, 10.5);
  assert.equal(stats.estimateRatio, 1);
  assert.deepEqual(stats.weeks.slice(-2).map((week) => week.count), [1, 1]);
  assert.equal(stats.subjects[0].total, 3);
  assert.equal(stats.subjects[0].hoursLeft, 1.5);
  assert.equal(buildStatistics([], [], now).onTimeRate, null);
});

test("calendar file folds long Cyrillic lines and escapes special characters", () => {
  const file = buildCalendarFile(
    [{ ...task({ title: "Отчёт; часть 1, черновик", notes: "Длинная заметка ".repeat(12) }), deadlineAt: new Date("2026-12-16T13:00:00Z") }],
    { remindHours: 12, now: new Date("2026-12-14T09:00:00Z") }
  );
  assert.match(file, /SUMMARY:Сдать: Отчёт\\; часть 1\\, черновик\r\n/);
  assert.match(file, /DTSTART:20261216T123000Z\r\nDTEND:20261216T130000Z/);
  assert.match(file, /TRIGGER;RELATED=END:-PT12H/);
  assert.ok(file.split("\r\n").every((line) => Buffer.byteLength(line) <= 75));
});

test("CSV round trip keeps quotes, line breaks and formula-like text", () => {
  const source = [task({ title: "=SUM(A1) «тест»; с точкой", notes: 'Строка "в кавычках"\nвторая', status: "IN_PROGRESS", estimatedHours: 2.5 })];
  const csv = tasksToCsv(source);
  assert.match(csv, /"'=SUM\(A1\)/);
  const { tasks, problems, error } = parseImport(csv, "tasks.csv", createId);
  assert.equal(error, "");
  assert.deepEqual(problems, []);
  for (const field of ["title", "subject", "deadline", "estimatedHours", "status", "notes"]) assert.equal(tasks[0][field], source[0][field], field);
});

test("import understands Russian dates, other delimiters, and reports bad rows", () => {
  const text = "Задание,Предмет,Срок,Часы\nЭссе,Философия,25.12.2026 18:00,\"1,5\"\nДоклад,,24.12.2026,\nПлохая,История,скоро,2\n";
  const { tasks, problems } = parseImport(text, "list.csv", createId);
  assert.deepEqual(tasks.map((t) => [t.title, t.subject, t.deadline, t.estimatedHours]), [
    ["Эссе", "Философия", "2026-12-25T18:00", 1.5],
    ["Доклад", "Без предмета", "2026-12-24T23:59", 2],
  ]);
  assert.deepEqual(problems, [{ row: 4, title: "Плохая", problem: "Неверный формат даты дедлайна." }]);
  assert.match(parseImport("a;b\n1;2", "x.csv", createId).error, /столбцы/);
  assert.match(parseImport("{oops", "x.json", createId).error, /JSON/);
  assert.equal(parseDeadlineText("5.1.2027 9:05"), "2027-01-05T09:05");
  assert.equal(parseImport(CSV_TEMPLATE, "obrazec.csv", createId).tasks[0].estimatedHours, 2.5, "образец загружается без ошибок");
});

test("deadlines are read in full or reported, never guessed", () => {
  for (const [text, expected] of [
    ["25.12.2026 18.00", "2026-12-25T18:00"],
    ["25.12.2026 в 18:00", "2026-12-25T18:00"],
    ["25.12.2026, 9:05:30", "2026-12-25T09:05"],
    ["2026-12-25", "2026-12-25T23:59"],
    ["2026-12-25 1800", "2026-12-25 1800"],
    ["25.12.2026 6:00:00 PM", "25.12.2026 6:00:00 PM"],
  ]) assert.equal(parseDeadlineText(text), expected, text);
  const { tasks, problems } = parseImport("Название;Срок\n\nЭссе;25.12.2026 вечером\n", "x.csv", createId);
  assert.deepEqual([tasks.length, problems[0].row], [0, 3], "номер строки как в Excel");
});

test("CSV saved by Russian Excel is readable", () => {
  const windows1251 = Uint8Array.from([0xcd, 0xe0, 0xe7, 0xe2, 0xe0, 0xed, 0xe8, 0xe5]);
  assert.equal(decodeText(windows1251), "Название");
  assert.equal(decodeText(new TextEncoder().encode("Название")), "Название");
});

test("a comma and a dot both separate decimals", () => {
  assert.deepEqual(["2,5", " 2.5 ", "4"].map(parseDecimal), [2.5, 2.5, 4]);
  assert.ok(["", "abc", "1,2,3"].every((text) => Number.isNaN(parseDecimal(text))));
});

test("JSON export can be imported back", () => {
  const { tasks, subjects } = parseImport(exportToJson([task({ grade: 10 })], [{ id: "s", name: "Базы данных", color: "green" }], now), "b.json", createId);
  assert.equal(tasks[0].grade, 10);
  assert.notEqual(tasks[0].id, "t1");
  assert.equal(subjects[0].name, "Базы данных");
});

test("new subjects get unused colours", () => {
  const known = [{ id: "s", name: "AI Core", color: "blue" }];
  assert.equal(pickSubjectColor(known), "cyan");
  const added = missingSubjects([task({ subject: "ai core" }), task({ subject: "Этика" }), task({ subject: "Этика " })], known, () => "n");
  assert.deepEqual(added, [{ id: "n", name: "Этика", color: "cyan", teacher: "" }]);
});

test("account rules reject weak passwords, bad emails and wrong settings", () => {
  assert.equal(emailError(" Student@Example.com "), "");
  for (const bad of ["", "student", "a@b", "a b@c.ru", "a@.ru"]) assert.ok(emailError(bad), bad);
  assert.equal(passwordError("зимняя-сессия-26"), "");
  for (const bad of ["short", "qwerty123", "aaaaaaaaaa", 12345678]) assert.ok(passwordError(bad), String(bad));
  assert.ok(passwordError("me@example.com", "ME@example.com"));

  const settings = { name: "Павел", group: "252/2Р", dailyHours: 3, remindHours: 24, timeZone: "Asia/Almaty" };
  assert.equal(settingsError(settings), "");
  for (const change of [{ name: " " }, { group: 5 }, { dailyHours: "3" }, { dailyHours: 20 }, { remindHours: 5 }, { timeZone: "Mars/Base" }]) {
    assert.ok(settingsError({ ...settings, ...change }), JSON.stringify(change));
  }
  assert.equal(isTimeZone("Europe/Moscow"), true);
  assert.equal(initials("Тё Павел"), "ТП");
});

test("Russian plurals and hours", () => {
  assert.deepEqual([1, 2, 5, 11, 21].map((n) => plural(n, "задание", "задания", "заданий")), ["1 задание", "2 задания", "5 заданий", "11 заданий", "21 задание"]);
  assert.equal(formatHours(2.5), "2,5 ч");
});
