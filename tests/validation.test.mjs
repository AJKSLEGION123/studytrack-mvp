import test from "node:test";
import assert from "node:assert/strict";
import { validateTaskInput } from "../src/domain/validation.js";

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
