export const SUBJECT_COLOR_KEYS = ["blue", "cyan", "terra", "violet", "green", "amber", "pink", "slate"];

export const SUBJECT_COLOR_LABELS = {
  blue: "Синий",
  cyan: "Бирюзовый",
  terra: "Терракотовый",
  violet: "Фиолетовый",
  green: "Зелёный",
  amber: "Янтарный",
  pink: "Розовый",
  slate: "Серый",
};

export function subjectKey(name) {
  return name.trim().toLowerCase();
}

export function findSubject(subjects, name) {
  const key = subjectKey(name);
  return subjects.find((subject) => subjectKey(subject.name) === key);
}

export function subjectColor(subjects, name) {
  return `var(--subject-${findSubject(subjects, name)?.color ?? "slate"})`;
}

/** Первый ещё не занятый цвет, а когда заняты все — по кругу. */
export function pickSubjectColor(subjects) {
  const used = new Set(subjects.map((subject) => subject.color));
  return SUBJECT_COLOR_KEYS.find((color) => !used.has(color)) ?? SUBJECT_COLOR_KEYS[subjects.length % SUBJECT_COLOR_KEYS.length];
}

/** Дополняет список предметов теми, что встречаются в заданиях. Возвращает только новые. */
export function missingSubjects(tasks, subjects, createId) {
  const known = [...subjects];
  const added = [];
  for (const task of tasks) {
    if (findSubject(known, task.subject)) continue;
    const subject = { id: createId(), name: task.subject.trim(), color: pickSubjectColor(known), teacher: "" };
    known.push(subject);
    added.push(subject);
  }
  return added;
}
