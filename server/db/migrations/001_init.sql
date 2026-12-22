-- Сроки хранятся как местное время (timestamp без пояса), а пояс — у пользователя.
-- Так «сдать в 18:00» остаётся 18:00 при любом поясе сервера.
create table users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  name text not null,
  study_group text not null default '',
  password_hash text not null,
  recovery_hash text not null,
  time_zone text not null default 'Asia/Almaty',
  daily_hours numeric(3, 1) not null default 3 check (daily_hours between 0.5 and 16),
  remind_hours smallint not null default 24 check (remind_hours in (3, 12, 24, 48)),
  calendar_token text not null unique,
  telegram_chat_id bigint unique,
  telegram_name text not null default '',
  created_at timestamptz not null default now()
);

create table sessions (
  token_hash text primary key,
  user_id uuid not null references users (id) on delete cascade,
  device text not null default '',
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create index sessions_user_idx on sessions (user_id);

-- id предметов и заданий создаёт клиент (нужно для работы без сети), поэтому ключ составной:
-- чужой id нельзя ни занять, ни перезаписать.
create table subjects (
  user_id uuid not null references users (id) on delete cascade,
  id text not null,
  name text not null check (length(name) between 1 and 60),
  name_key text not null,
  color text not null check (color in ('blue', 'cyan', 'terra', 'violet', 'green', 'amber', 'pink', 'slate')),
  teacher text not null default '' check (length(teacher) <= 80),
  created_at timestamptz not null default now(),
  primary key (user_id, id),
  unique (user_id, name_key)
);

create table tasks (
  user_id uuid not null references users (id) on delete cascade,
  id text not null,
  subject_id text not null,
  title text not null check (length(title) between 3 and 120),
  deadline timestamp not null,
  estimated_hours numeric(5, 2) not null check (estimated_hours between 0.5 and 100),
  spent_minutes integer not null default 0 check (spent_minutes >= 0),
  status text not null check (status in ('TODO', 'IN_PROGRESS', 'DONE')),
  url text not null default '',
  notes text not null default '' check (length(notes) <= 1000),
  remind boolean not null default true,
  repeat text not null default 'NONE' check (repeat in ('NONE', 'WEEKLY', 'BIWEEKLY')),
  steps jsonb not null default '[]',
  grade smallint check (grade between 1 and 12),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id),
  foreign key (user_id, subject_id) references subjects (user_id, id)
);

create index tasks_subject_idx on tasks (user_id, subject_id);
create index tasks_active_deadline_idx on tasks (deadline) where status <> 'DONE' and remind;

create table push_subscriptions (
  endpoint text primary key,
  user_id uuid not null references users (id) on delete cascade,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

create index push_subscriptions_user_idx on push_subscriptions (user_id);

-- Одна строка — одно отправленное напоминание. Срок входит в ключ: если его перенести, напоминание придёт снова.
create table reminders_sent (
  user_id uuid not null,
  task_id text not null,
  kind text not null check (kind in ('lead', 'start')),
  deadline timestamp not null,
  sent_at timestamptz not null default now(),
  primary key (user_id, task_id, kind, deadline),
  foreign key (user_id, task_id) references tasks (user_id, id) on delete cascade
);

create table shares (
  token text primary key,
  user_id uuid not null,
  subject_id text not null,
  created_at timestamptz not null default now(),
  unique (user_id, subject_id),
  foreign key (user_id, subject_id) references subjects (user_id, id) on delete cascade
);

create table telegram_links (
  token_hash text primary key,
  user_id uuid not null references users (id) on delete cascade,
  expires_at timestamptz not null
);

create table rate_limits (
  key text primary key,
  hits integer not null,
  resets_at timestamptz not null
);
