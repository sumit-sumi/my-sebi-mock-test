-- =========================================================================
-- My SEBI Mock Test — Multi-User Shared Library & Separate Mock Results
-- Run this entire script in your Supabase SQL Editor.
-- =========================================================================

create extension if not exists "pgcrypto";

-- 1. PROFILES (extends auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  email text,
  role text not null default 'member' check (role in ('admin', 'member')),
  created_at timestamptz not null default now()
);

-- Auto-create profile when a new user registers
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, display_name, email, role)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data->>'display_name', ''), split_part(new.email, '@', 1)),
    new.email,
    'member'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 2. FOLDERS (Shared Study Library)
create table if not exists public.folders (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  parent_id uuid references public.folders(id) on delete cascade,
  order_index integer not null default 0,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists idx_folders_parent on public.folders(parent_id);

-- 3. PDFs (Shared Study Materials)
create table if not exists public.pdfs (
  id uuid primary key default gen_random_uuid(),
  folder_id uuid references public.folders(id) on delete cascade,
  name text not null,
  storage_path text,
  raw_text text,
  page_count integer default 0,
  used_ocr boolean default false,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists idx_pdfs_folder on public.pdfs(folder_id);

-- 4. QUESTIONS (Normalized question bank linked to PDFs)
create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  pdf_id uuid not null references public.pdfs(id) on delete cascade,
  number integer not null default 1,
  question_text text not null,
  options jsonb not null default '[]'::jsonb,
  correct_answer text not null default '',
  explanation text not null default '',
  is_ai_generated boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists idx_questions_pdf on public.questions(pdf_id);

-- 5. MOCK TESTS (Shared Mock Definitions — NO single score field!)
create table if not exists public.mock_tests (
  id uuid primary key default gen_random_uuid(),
  folder_id uuid references public.folders(id) on delete cascade,
  title text not null,
  pdf_ids jsonb not null default '[]'::jsonb,
  question_snapshot jsonb not null default '[]'::jsonb,
  duration_minutes integer not null default 30,
  marks_per_correct numeric(6,2) not null default 1.00,
  negative_marks numeric(6,2) not null default 0.25,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists idx_mock_tests_folder on public.mock_tests(folder_id);

-- 6. MOCK ATTEMPTS (Separate record per user & per attempt — NEVER overwritten)
create table if not exists public.mock_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  mock_test_id uuid not null references public.mock_tests(id) on delete cascade,
  folder_id uuid references public.folders(id) on delete set null,
  mock_title text not null,
  score numeric(8,2) not null default 0,
  max_marks numeric(8,2) not null default 0,
  correct integer not null default 0,
  incorrect integer not null default 0,
  skipped integer not null default 0,
  negative_marks numeric(8,2) not null default 0,
  accuracy numeric(6,2) not null default 0,
  time_taken_seconds integer not null default 0,
  marks_per_correct numeric(6,2) not null default 1.00,
  negative_marks_per_wrong numeric(6,2) not null default 0.25,
  auto_submitted boolean not null default false,
  attempted_at timestamptz not null default now()
);
create index if not exists idx_attempts_user on public.mock_attempts(user_id);
create index if not exists idx_attempts_mock on public.mock_attempts(mock_test_id);
create index if not exists idx_attempts_date on public.mock_attempts(attempted_at desc);

-- 7. QUESTION RESPONSES (Per-question answers for each attempt)
create table if not exists public.question_responses (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.mock_attempts(id) on delete cascade,
  question_id uuid,
  question_index integer not null,
  selected_answer text not null default '',
  correct_answer text not null default '',
  is_correct boolean not null default false,
  is_skipped boolean not null default true
);
create index if not exists idx_responses_attempt on public.question_responses(attempt_id);

-- =========================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- =========================================================================
alter table public.profiles enable row level security;
alter table public.folders enable row level security;
alter table public.pdfs enable row level security;
alter table public.questions enable row level security;
alter table public.mock_tests enable row level security;
alter table public.mock_attempts enable row level security;
alter table public.question_responses enable row level security;

-- PROFILES: all authenticated users can read names (for Leaderboard); users update own profile
create policy "Profiles readable by authenticated" on public.profiles
  for select to authenticated using (true);
create policy "Users insert own profile" on public.profiles
  for insert to authenticated with check (auth.uid() = id);
create policy "Users update own profile" on public.profiles
  for update to authenticated using (auth.uid() = id);

-- SHARED LIBRARY: readable by all authenticated users; writable by authenticated users
-- (To restrict writes to admins only, replace `using (true)` / `with check (true)` with:
--  `exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')`)
create policy "Shared folders select" on public.folders for select to authenticated using (true);
create policy "Shared folders insert" on public.folders for insert to authenticated with check (true);
create policy "Shared folders update" on public.folders for update to authenticated using (true);
create policy "Shared folders delete" on public.folders for delete to authenticated using (true);

create policy "Shared pdfs select" on public.pdfs for select to authenticated using (true);
create policy "Shared pdfs insert" on public.pdfs for insert to authenticated with check (true);
create policy "Shared pdfs update" on public.pdfs for update to authenticated using (true);
create policy "Shared pdfs delete" on public.pdfs for delete to authenticated using (true);

create policy "Shared questions select" on public.questions for select to authenticated using (true);
create policy "Shared questions insert" on public.questions for insert to authenticated with check (true);
create policy "Shared questions update" on public.questions for update to authenticated using (true);
create policy "Shared questions delete" on public.questions for delete to authenticated using (true);

create policy "Shared mocks select" on public.mock_tests for select to authenticated using (true);
create policy "Shared mocks insert" on public.mock_tests for insert to authenticated with check (true);
create policy "Shared mocks update" on public.mock_tests for update to authenticated using (true);
create policy "Shared mocks delete" on public.mock_tests for delete to authenticated using (true);

-- MOCK ATTEMPTS: all authenticated users can READ scores (for Leaderboard),
-- but users can ONLY INSERT / DELETE their own attempts (never overwrite another user!)
create policy "Attempts readable by authenticated for leaderboard" on public.mock_attempts
  for select to authenticated using (true);
create policy "Users insert own attempts" on public.mock_attempts
  for insert to authenticated with check (auth.uid() = user_id);
create policy "Users delete own attempts" on public.mock_attempts
  for delete to authenticated using (auth.uid() = user_id);

-- QUESTION RESPONSES: readable by authenticated owner (or change to `using (true)` if shared review needed)
create policy "Users read own question responses" on public.question_responses
  for select to authenticated using (
    exists (
      select 1 from public.mock_attempts a
      where a.id = attempt_id and a.user_id = auth.uid()
    )
  );
create policy "Users insert own question responses" on public.question_responses
  for insert to authenticated with check (
    exists (
      select 1 from public.mock_attempts a
      where a.id = attempt_id and a.user_id = auth.uid()
    )
  );

-- =========================================================================
-- OPTIONAL: STORAGE BUCKET FOR UPLOADED PDFs
-- =========================================================================
insert into storage.buckets (id, name, public)
values ('sebi-pdfs', 'sebi-pdfs', false)
on conflict (id) do nothing;

create policy "Authenticated users read sebi-pdfs" on storage.objects
  for select to authenticated using (bucket_id = 'sebi-pdfs');
create policy "Authenticated users upload sebi-pdfs" on storage.objects
  for insert to authenticated with check (bucket_id = 'sebi-pdfs');
create policy "Authenticated users delete sebi-pdfs" on storage.objects
  for delete to authenticated using (bucket_id = 'sebi-pdfs');
