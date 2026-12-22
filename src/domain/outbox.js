/**
 * Очередь неотправленных изменений. Хранит последнюю версию каждой записи (`null` — запись удалена),
 * поэтому десять правок подряд уходят одним изменением, а повторная отправка безопасна.
 *
 * `changed` — какие поля правили. Сервер меняет только их: отметка «сдано» с ноутбука, который ещё не видел
 * заметку с телефона, эту заметку не сотрёт. У новой записи `changed` = null, она отправляется целиком.
 */
export const EMPTY_OUTBOX = { rev: 0, tasks: {}, subjects: {} };

/** Сколько записей уходит за один запрос. Большой импорт отправляется несколькими запросами. */
const BATCH_SIZE = 200;

function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isOutbox(value) {
  return isRecord(value) && Number.isInteger(value.rev) && isRecord(value.tasks) && isRecord(value.subjects);
}

function changedFields(previous, next) {
  if (!previous || !next) return null;
  return Object.keys(next).filter((field) => JSON.stringify(next[field]) !== JSON.stringify(previous[field]));
}

/**
 * changes: `{ tasks: [[id, task | null]], subjects: [[id, subject | null]] }`
 * known — записи до изменения, `{ tasks, subjects }`.
 */
export function enqueue(outbox, changes, known) {
  const rev = outbox.rev + 1;
  const add = (kind) => {
    const entries = { ...outbox[kind] };
    const previous = new Map(known[kind].map((record) => [record.id, record]));
    for (const [id, value] of changes[kind] ?? []) {
      const pending = entries[id];
      const fields = changedFields(previous.get(id), value);
      const isPatch = fields && (!pending || pending.changed);
      entries[id] = { rev, value, changed: isPatch ? [...new Set([...(pending?.changed ?? []), ...fields])] : null };
    }
    return entries;
  };
  return { rev, tasks: add("tasks"), subjects: add("subjects") };
}

export function pendingCount(outbox) {
  return Object.keys(outbox.tasks).length + Object.keys(outbox.subjects).length;
}

/**
 * Следующая порция для отправки. Порядок важен: сначала предметы, потом задания, которые на них ссылаются,
 * и только потом удаление предметов, когда заданий в них уже нет.
 */
export function takeBatch(outbox, size = BATCH_SIZE) {
  const list = (kind) => Object.entries(outbox[kind]).map(([id, entry]) => ({ kind, id, ...entry }));
  const subjects = list("subjects");
  const batch = [
    ...subjects.filter((entry) => entry.value),
    ...list("tasks"),
    ...subjects.filter((entry) => !entry.value),
  ].slice(0, size);

  const saved = (kind) =>
    batch
      .filter((entry) => entry.kind === kind && entry.value)
      .map(({ value, changed }) => (changed ? { ...value, changed } : value));
  const deleted = (kind) => batch.filter((entry) => entry.kind === kind && !entry.value).map((entry) => entry.id);
  return {
    sent: batch.map(({ kind, id, rev }) => ({ kind, id, rev })),
    request: {
      tasks: saved("tasks"),
      deletedTasks: deleted("tasks"),
      subjects: saved("subjects"),
      deletedSubjects: deleted("subjects"),
    },
  };
}

/** Убирает то, что сервер подтвердил. Правки, сделанные во время запроса, остаются в очереди. */
export function acknowledge(outbox, sent) {
  const next = { ...outbox, tasks: { ...outbox.tasks }, subjects: { ...outbox.subjects } };
  for (const { kind, id, rev } of sent) {
    if (next[kind][id]?.rev === rev) delete next[kind][id];
  }
  return next;
}

function overlayRecord(record, entry) {
  if (!entry) return [record];
  if (!entry.value) return [];
  return [entry.changed ? { ...record, ...Object.fromEntries(entry.changed.map((field) => [field, entry.value[field]])) } : entry.value];
}

function overlayList(list, entries) {
  const known = new Set(list.map((record) => record.id));
  // Правленая запись, которой уже нет в списке, удалена на другом устройстве: возвращать её не нужно.
  const added = Object.entries(entries).filter(([id, { value, changed }]) => value && !changed && !known.has(id));
  return [...list.flatMap((record) => overlayRecord(record, entries[record.id])), ...added.map(([, entry]) => entry.value)];
}

/** Накладывает неотправленные изменения на данные сервера. */
export function overlay(snapshot, outbox) {
  return {
    tasks: overlayList(snapshot.tasks, outbox.tasks),
    subjects: overlayList(snapshot.subjects, outbox.subjects),
  };
}
