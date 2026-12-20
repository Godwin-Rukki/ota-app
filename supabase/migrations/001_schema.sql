-- ============================================================
-- Ota: initial schema
-- Run once in Supabase SQL Editor (project kqdxmlngwzdtpdaglxox)
-- ============================================================

-- ── profiles ────────────────────────────────────────────────
create table if not exists profiles (
  id              uuid primary key references auth.users(id) on delete cascade,
  display_name    text,
  age_band        text not null default 'adult'
                    check (age_band in ('little','kid','tween','teen','adult')),
  level           int  not null default 1,
  xp              int  not null default 0,
  word_level      int  not null default 3,
  daily_goal_min  int  not null default 10,
  reminder_time   time,
  timezone        text,
  spelling        text not null default 'british'
                    check (spelling in ('british','american')),
  calm_mode       bool not null default false,
  nigeria_prompt_share real not null default 0.2,
  streak_current  int  not null default 0,
  streak_best     int  not null default 0,
  streak_freezes  int  not null default 0,
  last_daily_date date,
  created_at      timestamptz not null default now()
);
alter table profiles enable row level security;
create policy "own profile read"   on profiles for select using (auth.uid() = id);
create policy "own profile insert" on profiles for insert with check (auth.uid() = id);
create policy "own profile update" on profiles for update using (auth.uid() = id);

-- auto-create profile row on sign-up
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer as $$
begin
  insert into public.profiles (id) values (new.id)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- ── words ───────────────────────────────────────────────────
create table if not exists words (
  id              uuid primary key default gen_random_uuid(),
  lemma           text not null,
  part_of_speech  text,
  definition      text,
  example         text,
  level           int  not null check (level between 1 and 10),
  frequency_rank  int,
  age_bands       text[] not null default '{adult}',
  tags            text[],
  audio_url       text,
  reviewed        bool not null default false,
  created_at      timestamptz not null default now()
);
alter table words enable row level security;
create policy "signed-in read reviewed words" on words for select
  using (auth.uid() is not null and reviewed = true);

-- ── clues ───────────────────────────────────────────────────
create table if not exists clues (
  id               uuid primary key default gen_random_uuid(),
  word_id          uuid not null references words(id) on delete cascade,
  clue_text        text not null,
  accepted_answers text[] not null,
  age_bands        text[] not null default '{adult}',
  mode             text not null default 'plain'
                     check (mode in ('plain','letter','storm')),
  letter           char(1),
  difficulty       int,
  reviewed         bool not null default false,
  created_at       timestamptz not null default now()
);
alter table clues enable row level security;
create policy "signed-in read reviewed clues" on clues for select
  using (auth.uid() is not null and reviewed = true);

-- ── prompts ─────────────────────────────────────────────────
create table if not exists prompts (
  id           uuid primary key default gen_random_uuid(),
  kind         text not null check (kind in ('speak','quick_fire','use_it','debate')),
  type         text,
  topic        text,
  region       text not null default 'global' check (region in ('global','nigeria')),
  text         text not null,
  prep_words   text[],
  bridge_phrase text,
  level        int,
  age_bands    text[] not null default '{adult}',
  duration_sec int  not null default 60,
  reviewed     bool not null default false,
  active       bool not null default true
);
alter table prompts enable row level security;
create policy "signed-in read active prompts" on prompts for select
  using (auth.uid() is not null and reviewed = true and active = true);

-- ── topic_cards ─────────────────────────────────────────────
create table if not exists topic_cards (
  id         uuid primary key default gen_random_uuid(),
  topic      text not null,
  title      text not null,
  body       text not null,
  new_words  text[],
  source_url text,
  level      int,
  age_bands  text[] not null default '{adult}',
  reviewed   bool not null default false,
  active     bool not null default true
);
alter table topic_cards enable row level security;
create policy "signed-in read active topic cards" on topic_cards for select
  using (auth.uid() is not null and reviewed = true and active = true);

-- ── user_topics ─────────────────────────────────────────────
create table if not exists user_topics (
  user_id     uuid not null references auth.users(id) on delete cascade,
  topic       text not null,
  cards_done  int  not null default 0,
  last_done_at timestamptz,
  primary key (user_id, topic)
);
alter table user_topics enable row level security;
create policy "own user_topics" on user_topics using (auth.uid() = user_id);

-- ── sessions ────────────────────────────────────────────────
create table if not exists sessions (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  kind         text not null check (kind in ('daily','free')),
  started_at   timestamptz not null default now(),
  completed_at timestamptz,
  xp_earned    int  not null default 0
);
alter table sessions enable row level security;
create policy "own sessions" on sessions using (auth.uid() = user_id);

-- ── attempts ────────────────────────────────────────────────
create table if not exists attempts (
  id              uuid primary key default gen_random_uuid(),
  session_id      uuid references sessions(id) on delete cascade,
  user_id         uuid not null references auth.users(id) on delete cascade,
  game            text not null check (game in ('word_hunt','use_it','speak','talk_around','quick_fire','topic_roulette')),
  topic_card_id   uuid references topic_cards(id),
  clue_id         uuid references clues(id),
  prompt_id       uuid references prompts(id),
  word_id         uuid references words(id),
  start_latency_ms int,
  guessed_in_ms   int,
  input_mode      text not null default 'text' check (input_mode in ('text','voice')),
  answer_text     text,
  is_correct      bool,
  score           int  not null default 0,
  time_ms         int,
  hints_used      int  not null default 0,
  feedback        jsonb,
  created_at      timestamptz not null default now()
);
alter table attempts enable row level security;
create policy "own attempts" on attempts using (auth.uid() = user_id);

-- ── speech_reports ──────────────────────────────────────────
create table if not exists speech_reports (
  id               uuid primary key default gen_random_uuid(),
  attempt_id       uuid not null references attempts(id) on delete cascade,
  transcript       text,
  duration_sec     real,
  words_per_min    real,
  filler_count     int,
  fillers          jsonb,
  unique_words     int,
  target_words_used text[],
  structure_score  int,
  grammar_notes    jsonb,
  rewrite          text,
  overall          int
);
alter table speech_reports enable row level security;
create policy "own speech reports read" on speech_reports for select
  using (exists (
    select 1 from attempts a
    where a.id = speech_reports.attempt_id and a.user_id = auth.uid()
  ));
create policy "own speech reports insert" on speech_reports for insert
  with check (exists (
    select 1 from attempts a
    where a.id = speech_reports.attempt_id and a.user_id = auth.uid()
  ));

-- ── user_words ──────────────────────────────────────────────
create table if not exists user_words (
  user_id        uuid not null references auth.users(id) on delete cascade,
  word_id        uuid not null references words(id) on delete cascade,
  status         text not null default 'seen'
                   check (status in ('seen','recalled','used','spoken')),
  box            int  not null default 1 check (box between 1 and 5),
  next_review_at date,
  times_correct  int  not null default 0,
  times_wrong    int  not null default 0,
  added_manually bool not null default false,
  updated_at     timestamptz not null default now(),
  primary key (user_id, word_id)
);
alter table user_words enable row level security;
create policy "own user_words" on user_words using (auth.uid() = user_id);

-- ── daily_sets ──────────────────────────────────────────────
create table if not exists daily_sets (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  date         date not null,
  items        jsonb not null default '[]',
  completed    bool not null default false,
  completed_at timestamptz,
  unique (user_id, date)
);
alter table daily_sets enable row level security;
create policy "own daily_sets" on daily_sets using (auth.uid() = user_id);

-- ── achievements ────────────────────────────────────────────
create table if not exists achievements (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique,
  title       text not null,
  description text
);
alter table achievements enable row level security;
create policy "read all achievements" on achievements for select using (true);

-- ── user_achievements ───────────────────────────────────────
create table if not exists user_achievements (
  user_id        uuid not null references auth.users(id) on delete cascade,
  achievement_id uuid not null references achievements(id) on delete cascade,
  earned_at      timestamptz not null default now(),
  primary key (user_id, achievement_id)
);
alter table user_achievements enable row level security;
create policy "own achievements read"   on user_achievements for select using (auth.uid() = user_id);
create policy "own achievements insert" on user_achievements for insert with check (auth.uid() = user_id);

-- ── PostgREST table-level grants ────────────────────────────
-- RLS policies alone are not enough; the roles also need Postgres GRANT.
grant select on words to anon, authenticated;
grant select on clues to anon, authenticated;
grant select on prompts to anon, authenticated;
grant select, insert, update on profiles to authenticated;
grant select, insert, update, delete on user_words to authenticated;
grant select, insert, update, delete on attempts to authenticated;
grant select, insert, update, delete on achievements to authenticated;
grant select, insert, update, delete on user_topics to authenticated;
grant select, insert, update, delete on daily_sets to authenticated;
grant select, insert, update, delete on user_achievements to authenticated;
grant select, insert, update, delete on sessions to authenticated;
grant select on achievements to anon, authenticated;
