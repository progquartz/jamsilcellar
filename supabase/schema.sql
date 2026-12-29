-- Cellar Notes v2: User Cloud State Table + Strict Row Level Security (RLS)
-- Supabase Dashboard > SQL Editor 에서 한 번만 실행해 주세요.

create table if not exists public.user_cellar_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  entries jsonb not null default '[]'::jsonb,
  deleted jsonb not null default '{}'::jsonb,
  wishlist jsonb not null default '{"items":{},"deleted":{}}'::jsonb,
  cellar jsonb not null default '{"items":{},"deleted":{}}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.user_cellar_state enable row level security;

grant usage on schema public to authenticated;
grant select, insert, update, delete on public.user_cellar_state to authenticated;

drop policy if exists "Users can read own cellar state" on public.user_cellar_state;
create policy "Users can read own cellar state"
  on public.user_cellar_state
  for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own cellar state" on public.user_cellar_state;
create policy "Users can insert own cellar state"
  on public.user_cellar_state
  for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own cellar state" on public.user_cellar_state;
create policy "Users can update own cellar state"
  on public.user_cellar_state
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own cellar state" on public.user_cellar_state;
create policy "Users can delete own cellar state"
  on public.user_cellar_state
  for delete
  using (auth.uid() = user_id);
