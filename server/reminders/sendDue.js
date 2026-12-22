import { BUFFER_HOURS } from "../../src/domain/planner.js";
import { buildReminder } from "./messages.js";

const USERS_AT_ONCE = 10;

// Напоминаний два: «lead» — за выбранное время до срока, «start» — когда пора садиться за работу
// (срок минус оставшиеся часы и запас). Момент срока считается в часовом поясе пользователя.
const SELECT_DUE = `
  with active as (
    select t.user_id, t.id, t.title, t.deadline, s.name as subject, u.telegram_chat_id, u.remind_hours,
           t.deadline at time zone u.time_zone as deadline_at,
           greatest(t.estimated_hours - t.spent_minutes / 60.0, 0.5)::float8 as hours
    from tasks t
    join users u on u.id = t.user_id
    join subjects s on s.user_id = t.user_id and s.id = t.subject_id
    where t.status <> 'DONE' and t.remind
      and t.deadline between ($1::timestamptz at time zone 'UTC') - interval '1 day'
                         and ($1::timestamptz at time zone 'UTC') + interval '8 days'
      and (u.telegram_chat_id is not null or exists (select 1 from push_subscriptions p where p.user_id = u.id))
  )
  select a.user_id, a.id, a.title, a.subject, a.hours, k.kind, a.telegram_chat_id::text as chat_id,
         to_char(a.deadline, 'YYYY-MM-DD"T"HH24:MI') as deadline,
         (extract(epoch from a.deadline_at) * 1000)::float8 as deadline_ms
  from active a
  cross join lateral (values
    ('lead', a.deadline_at - make_interval(hours => a.remind_hours::int)),
    ('start', a.deadline_at - make_interval(mins => ((a.hours + $2::int) * 60)::int))
  ) as k(kind, remind_at)
  where k.remind_at <= $1::timestamptz and a.deadline_at > $1::timestamptz
    and not exists (
      select 1 from reminders_sent r
      where r.user_id = a.user_id and r.task_id = a.id and r.kind = k.kind and r.deadline = a.deadline)
  order by a.user_id, a.deadline_at`;

// Отметка ставится до отправки: если запуски пересекутся, сообщение уйдёт только из одного.
const CLAIM = `
  insert into reminders_sent (user_id, task_id, kind, deadline)
  select $1::uuid, x.id, x.kind, x.deadline::timestamp
  from jsonb_to_recordset($2::jsonb) as x(id text, kind text, deadline text)
  on conflict do nothing returning task_id as id, kind`;

const RELEASE = `
  delete from reminders_sent r using jsonb_to_recordset($2::jsonb) as x(id text, kind text, deadline text)
  where r.user_id = $1 and r.task_id = x.id and r.kind = x.kind and r.deadline = x.deadline::timestamp`;

async function deliver({ db, push, telegram }, userId, chatId, message) {
  const delivered = [];
  if (push) delivered.push((await push.sendToUser(db, userId, message)) > 0);
  if (telegram && chatId) {
    const isSent = await telegram.sendMessage(chatId, message.text).then(
      () => true,
      (error) => {
        console.error("telegram: send failed", error.message);
        return false;
      }
    );
    delivered.push(isSent);
  }
  return delivered.includes(true);
}

/** Одно задание — одна строка: «пора начинать» важнее обычного «скоро срок». */
function pickOnePerTask(rows) {
  const byTask = new Map();
  for (const row of rows) {
    if (!byTask.has(row.id) || row.kind === "start") byTask.set(row.id, row);
  }
  return [...byTask.values()];
}

function toKeys(rows) {
  return JSON.stringify(rows.map(({ id, kind, deadline }) => ({ id, kind, deadline })));
}

async function remindUser(services, userId, rows, now) {
  const claimed = await services.db.query(CLAIM, [userId, toKeys(rows)]);
  const own = rows.filter((row) => claimed.some((item) => item.id === row.id && item.kind === row.kind));
  if (!own.length) return false;

  const items = pickOnePerTask(own).map((row) => ({ ...row, taskId: row.id, deadlineAt: new Date(row.deadline_ms) }));
  if (await deliver(services, userId, own[0].chat_id, buildReminder(items, now))) return true;
  // Не дошло ни до одного устройства: снимаем отметку, чтобы следующий запуск попробовал снова.
  await services.db.query(RELEASE, [userId, toKeys(own)]);
  return false;
}

export async function sendDueReminders({ db, push, telegram, now = new Date() }) {
  const rows = await db.query(SELECT_DUE, [now.toISOString(), BUFFER_HOURS]);
  const users = [...Map.groupBy(rows, (row) => row.user_id)];
  let sent = 0;
  for (let start = 0; start < users.length; start += USERS_AT_ONCE) {
    const results = await Promise.allSettled(
      users.slice(start, start + USERS_AT_ONCE).map(([userId, userRows]) => remindUser({ db, push, telegram }, userId, userRows, now))
    );
    // Ошибка у одного пользователя не оставляет без напоминаний остальных.
    results.filter((result) => result.reason).forEach(({ reason }) => console.error("reminders: user failed", reason.message));
    sent += results.filter((result) => result.value).length;
  }
  return { due: rows.length, sent };
}

export async function deleteExpired(db) {
  await db.transaction([
    ["delete from sessions where expires_at < now()"],
    ["delete from telegram_links where expires_at < now()"],
    ["delete from rate_limits where resets_at < now()"],
    ["delete from reminders_sent where deadline < now() - interval '30 days'"],
  ]);
}
