import { subjectKey } from "../src/domain/subjects.js";
import {
  findStoredTaskError,
  findSubjectError,
  isValidId,
  normalizeSubject,
  normalizeTaskPayload,
  toStoredTask,
} from "../src/domain/validation.js";
import { HttpError } from "./http.js";

const MAX_CHANGES = 500;
export const MAX_TASKS_PER_USER = 2000;
const MAX_SUBJECTS_PER_USER = 100;
const MAX_TEXT_PER_USER = 1_000_000;

const TASK_COLUMNS = `
  t.id, t.title, s.name as subject, to_char(t.deadline, 'YYYY-MM-DD"T"HH24:MI') as deadline,
  t.estimated_hours::float8 as "estimatedHours", t.spent_minutes as "spentMinutes", t.status, t.url, t.notes,
  t.remind, t.repeat, t.steps, t.grade,
  to_char(t.completed_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "completedAt"`;

const SELECT_TASKS = `
  select ${TASK_COLUMNS} from tasks t join subjects s on s.user_id = t.user_id and s.id = t.subject_id
  where t.user_id = $1 order by t.deadline, t.created_at`;
const SELECT_SUBJECTS = "select id, name, color, teacher from subjects where user_id = $1 order by created_at, name";

const DELETE_TASKS = "delete from tasks where user_id = $1 and id in (select jsonb_array_elements_text($2::jsonb))";

// Предмет с заданиями не удаляется: иначе задания остались бы без предмета.
const DELETE_SUBJECTS = `
  delete from subjects s where s.user_id = $1 and s.id in (select jsonb_array_elements_text($2::jsonb))
    and not exists (select 1 from tasks t where t.user_id = s.user_id and t.subject_id = s.id)`;

// Названия уникальны, поэтому предметы из пачки сначала освобождают свои: иначе «Физика → Физика 2» и новая
// «Физика» в одной пачке мешали бы друг другу. Название, занятое предметом не из пачки, не трогаем.
const RELEASE_NAMES = `
  with x as (select id, key from jsonb_to_recordset($2::jsonb) as r(id text, key text))
  update subjects s set name_key = '~' || s.id from x
  where s.user_id = $1 and s.id = x.id and s.name_key <> x.key
    and not exists (
      select 1 from subjects o where o.user_id = $1 and o.name_key = x.key and o.id not in (select id from x))`;

// Меняет только поля из changed. Название, занятое другим предметом, остаётся прежним.
const UPDATE_SUBJECTS = `
  update subjects s set
    name = case when x.free then x.name else s.name end, name_key = case when x.free then x.key else s.name_key end,
    color = case when x.changed ? 'color' then x.color else s.color end,
    teacher = case when x.changed ? 'teacher' then x.teacher else s.teacher end
  from (
    select r.*, r.changed ? 'name' and not exists (
      select 1 from subjects o where o.user_id = $1 and o.name_key = r.key and o.id <> r.id) as free
    from jsonb_to_recordset($2::jsonb) as r(id text, name text, key text, color text, teacher text, changed jsonb)
  ) x
  where s.user_id = $1 and s.id = x.id`;

// Если предмет с таким названием уже создан на другом устройстве, остаётся он, а задания привяжутся по названию.
const UPSERT_SUBJECTS = `
  insert into subjects (user_id, id, name, name_key, color, teacher)
  select $1::uuid, x.id, x.name, x.key, x.color, x.teacher
  from jsonb_to_recordset($2::jsonb) as x(id text, name text, key text, color text, teacher text)
  where not exists (select 1 from subjects s where s.user_id = $1 and s.name_key = x.key and s.id <> x.id)
  on conflict (user_id, id) do update set
    name = excluded.name, name_key = excluded.name_key, color = excluded.color, teacher = excluded.teacher`;

const CREATE_MISSING_SUBJECTS = `
  insert into subjects (user_id, id, name, name_key, color)
  select distinct on (x."subjectKey") $1::uuid, gen_random_uuid()::text, x.subject, x."subjectKey", 'slate'
  from jsonb_to_recordset($2::jsonb) as x(subject text, "subjectKey" text)
  on conflict (user_id, name_key) do nothing`;

const TASK_RECORDS = `jsonb_to_recordset($2::jsonb) as x(
    id text, "subjectKey" text, title text, deadline timestamp, "estimatedHours" numeric, "spentMinutes" int, status text,
    url text, notes text, remind boolean, repeat text, steps jsonb, grade int, "completedAt" timestamptz, changed jsonb)`;

const UPSERT_TASKS = `
  insert into tasks (user_id, id, subject_id, title, deadline, estimated_hours, spent_minutes, status, url, notes,
                     remind, repeat, steps, grade, completed_at)
  select $1::uuid, x.id, s.id, x.title, x.deadline, x."estimatedHours", x."spentMinutes", x.status, x.url,
         x.notes, x.remind, x.repeat, x.steps, x.grade, x."completedAt"
  from ${TASK_RECORDS}
  join subjects s on s.user_id = $1 and s.name_key = x."subjectKey"
  on conflict (user_id, id) do update set
    subject_id = excluded.subject_id, title = excluded.title, deadline = excluded.deadline,
    estimated_hours = excluded.estimated_hours, spent_minutes = excluded.spent_minutes, status = excluded.status,
    url = excluded.url, notes = excluded.notes, remind = excluded.remind, repeat = excluded.repeat,
    steps = excluded.steps, grade = excluded.grade, completed_at = excluded.completed_at, updated_at = now()`;

const TASK_COLUMN_BY_FIELD = {
  title: "title",
  deadline: "deadline",
  estimatedHours: "estimated_hours",
  spentMinutes: "spent_minutes",
  status: "status",
  url: "url",
  notes: "notes",
  remind: "remind",
  repeat: "repeat",
  steps: "steps",
  grade: "grade",
};
const TASK_FIELDS = [...Object.keys(TASK_COLUMN_BY_FIELD), "subject", "completedAt"];
const SUBJECT_FIELDS = ["name", "color", "teacher"];

// Меняет только поля из changed. Удалённое на другом устройстве задание не возвращается: строки нет, и менять нечего.
const UPDATE_TASKS = `
  update tasks t set
    ${Object.entries(TASK_COLUMN_BY_FIELD)
      .map(([field, column]) => `${column} = case when x.changed ? '${field}' then x."${field}" else t.${column} end`)
      .join(",\n    ")},
    subject_id = case when x.changed ? 'subject' then s.id else t.subject_id end,
    completed_at = case when x.changed ?| array['status', 'completedAt'] then x."completedAt" else t.completed_at end,
    updated_at = now()
  from ${TASK_RECORDS}
  left join subjects s on s.user_id = $1 and s.name_key = x."subjectKey"
  where t.user_id = $1 and t.id = x.id`;

// Пачки одного пользователя идут по очереди, поэтому параллельные запросы не обойдут лимит.
const LOCK_USER = "select id from users where id = $1 for update";
const OVER_QUOTA = "22012";
// Транзакция уходит в базу целиком, вернуться и проверить счётчик нельзя. При превышении деление на ноль откатывает всё.
const ENFORCE_QUOTA = `
  select 1 / (case when count(*) > ${MAX_TASKS_PER_USER}
                     or coalesce(sum(length(url) + length(notes) + length(steps::text)), 0) > ${MAX_TEXT_PER_USER}
                     or (select count(*) from subjects where user_id = $1) > ${MAX_SUBJECTS_PER_USER}
              then 0 else 1 end) from tasks where user_id = $1`;

export async function loadPlanner(db, userId) {
  const [tasks, subjects] = await db.transaction([
    [SELECT_TASKS, [userId]],
    [SELECT_SUBJECTS, [userId]],
  ]);
  return { tasks, subjects };
}

function readList(body, field) {
  const list = body[field] ?? [];
  if (!Array.isArray(list)) throw new HttpError(400, `Поле ${field} должно быть массивом.`);
  if (list.length > MAX_CHANGES) throw new HttpError(400, `За один запрос не больше ${MAX_CHANGES} записей в ${field}.`);
  return list;
}

function checkRecords(records, findError, kind) {
  const ids = new Set();
  records.forEach((record, index) => {
    const name = String(record?.title ?? record?.name ?? "").trim().slice(0, 40);
    const label = `${kind} №${index + 1}${name ? ` «${name}»` : ""}`;
    const error = findError(record) || (ids.has(record.id) ? "Повторяющийся id." : "");
    if (error) throw new HttpError(400, `${label}: ${error}`);
    ids.add(record.id);
  });
}

/** Возвращает список изменённых полей или null, если запись отправлена целиком. */
function readChanged({ changed }, fields) {
  if (changed === undefined || changed === null) return null;
  if (!Array.isArray(changed) || !changed.every((field) => fields.includes(field))) {
    throw new HttpError(400, "Неизвестное поле в списке изменений.");
  }
  return changed;
}

const isWhole = (record) => !record.changed;
const isPatch = (record) => Boolean(record.changed);
/** Запись целиком или правка, в которой есть это поле. */
const sets = (field) => (record) => isWhole(record) || record.changed.includes(field);

function readChanges(body) {
  const [tasks, subjects] = [readList(body, "tasks"), readList(body, "subjects")];
  checkRecords(subjects, findSubjectError, "Предмет");
  checkRecords(tasks, findStoredTaskError, "Задание");
  const [deletedTasks, deletedSubjects] = [readList(body, "deletedTasks"), readList(body, "deletedSubjects")];
  if (![...deletedTasks, ...deletedSubjects].every(isValidId)) throw new HttpError(400, "Неверный id удаляемой записи.");
  return {
    tasks: tasks.map((task) => ({
      ...toStoredTask(task),
      subjectKey: subjectKey(normalizeTaskPayload(task).subject),
      changed: readChanged(task, TASK_FIELDS),
    })),
    // Два предмета с одним названием — это один предмет, остаётся последний.
    subjects: [
      ...new Map(
        subjects
          .map((subject) => ({ ...normalizeSubject(subject), changed: readChanged(subject, SUBJECT_FIELDS) }))
          .map((subject) => [sets("name")(subject) ? subjectKey(subject.name) : `id:${subject.id}`, subject])
      ).values(),
    ].map((subject) => ({ ...subject, key: subjectKey(subject.name) })),
    deletedTasks,
    deletedSubjects,
  };
}

async function checkQuota(db, userId, changes) {
  const tasks = changes.tasks.filter(isWhole);
  const names = new Set([
    ...changes.subjects.filter(isWhole).map((subject) => subject.key),
    ...changes.tasks.filter(sets("subject")).map((task) => task.subjectKey),
  ]);
  const [others] = await db.query(
    `select (select count(*)::int from tasks
             where user_id = $1 and id not in (select jsonb_array_elements_text($2::jsonb))) as tasks,
            (select count(*)::int from subjects
             where user_id = $1 and name_key not in (select jsonb_array_elements_text($3::jsonb))) as subjects`,
    [userId, JSON.stringify(tasks.map((task) => task.id)), JSON.stringify([...names])]
  );
  if (tasks.length && others.tasks + tasks.length > MAX_TASKS_PER_USER) {
    throw new HttpError(400, `В аккаунте может быть не больше ${MAX_TASKS_PER_USER} заданий. Удалите старые.`);
  }
  if (names.size && others.subjects + names.size > MAX_SUBJECTS_PER_USER) {
    throw new HttpError(400, `В аккаунте может быть не больше ${MAX_SUBJECTS_PER_USER} предметов.`);
  }
}

async function runWithinQuota(db, queries) {
  try {
    return await db.transaction(queries);
  } catch (error) {
    if (error.code === OVER_QUOTA) throw new HttpError(400, "В аккаунте закончилось место. Удалите старые задания или длинные заметки.");
    throw error;
  }
}

/** Применяет пачку изменений одной транзакцией: либо сохраняется всё, либо ничего. */
export async function applyChanges(db, userId, body) {
  const changes = readChanges(body);
  await checkQuota(db, userId, changes);

  const json = (value) => [userId, JSON.stringify(value)];
  const deleteSubjects = [DELETE_SUBJECTS, json(changes.deletedSubjects)];
  const results = await runWithinQuota(db, [
    [LOCK_USER, [userId]],
    [DELETE_TASKS, json(changes.deletedTasks)],
    deleteSubjects, // освобождает название, если его уже ждёт переименованный предмет
    [RELEASE_NAMES, json(changes.subjects.filter(sets("name")))],
    [UPSERT_SUBJECTS, json(changes.subjects.filter(isWhole))],
    [UPDATE_SUBJECTS, json(changes.subjects.filter(isPatch))],
    [CREATE_MISSING_SUBJECTS, json(changes.tasks.filter(sets("subject")))],
    [UPSERT_TASKS, json(changes.tasks.filter(isWhole))],
    [UPDATE_TASKS, json(changes.tasks.filter(isPatch))],
    deleteSubjects, // а этот мог опустеть только после переноса заданий
    [ENFORCE_QUOTA, [userId]],
    [SELECT_TASKS, [userId]],
    [SELECT_SUBJECTS, [userId]],
  ]);
  const [tasks, subjects] = results.slice(-2);
  return { tasks, subjects };
}
