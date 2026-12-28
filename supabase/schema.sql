-- PlantShield AI starter schema. Run in the Supabase SQL editor.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now()
);
create table if not exists public.plants (
  id text primary key default gen_random_uuid()::text,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  species text,
  location text,
  setting text check (setting in ('indoor','outdoor')),
  photo_url text,
  health_score integer check (health_score between 0 and 100),
  health_status text not null default 'Not assessed',
  water_schedule text,
  light_preference text,
  card_color text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.scans (
  id text primary key default gen_random_uuid()::text,
  user_id uuid not null references auth.users(id) on delete cascade,
  plant_id text references public.plants(id) on delete set null,
  photo_url text,
  plant_identification text,
  observations jsonb not null default '[]'::jsonb,
  possible_causes jsonb not null default '[]'::jsonb,
  recommendations jsonb not null default '[]'::jsonb,
  severity text check (severity in ('low','moderate','high','unknown')),
  confidence numeric check (confidence between 0 and 1),
  model_name text,
  result jsonb,
  is_demo boolean not null default false,
  is_followup boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists public.care_tasks (
  id text primary key default gen_random_uuid()::text,
  user_id uuid not null references auth.users(id) on delete cascade,
  plant_id text references public.plants(id) on delete cascade,
  title text not null,
  details text,
  task_type text not null default 'other',
  due_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists public.care_logs (
  id text primary key default gen_random_uuid()::text,
  user_id uuid not null references auth.users(id) on delete cascade,
  plant_id text not null references public.plants(id) on delete cascade,
  care_task_id text references public.care_tasks(id) on delete set null,
  action text not null,
  notes text,
  created_at timestamptz not null default now()
);
create table if not exists public.recovery_photos (
  id text primary key default gen_random_uuid()::text,
  user_id uuid not null references auth.users(id) on delete cascade,
  plant_id text not null references public.plants(id) on delete cascade,
  scan_id text references public.scans(id) on delete set null,
  photo_url text not null,
  notes text,
  captured_at timestamptz not null default now()
);

create index if not exists plants_user_id_idx on public.plants(user_id);
create index if not exists scans_plant_created_idx on public.scans(plant_id, created_at desc);
create index if not exists care_tasks_user_due_idx on public.care_tasks(user_id, due_at);
create index if not exists care_logs_plant_created_idx on public.care_logs(plant_id, created_at desc);
create index if not exists recovery_photos_plant_captured_idx on public.recovery_photos(plant_id, captured_at desc);

alter table public.profiles enable row level security;
alter table public.plants enable row level security;
alter table public.scans enable row level security;
alter table public.care_tasks enable row level security;
alter table public.care_logs enable row level security;
alter table public.recovery_photos enable row level security;

create policy "profiles: read own" on public.profiles for select using (auth.uid() = id);
create policy "profiles: update own" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);
create policy "profiles: create own" on public.profiles for insert with check (auth.uid() = id);
create policy "plants: user owns row" on public.plants for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "scans: user owns row" on public.scans for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "tasks: user owns row" on public.care_tasks for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "logs: user owns row" on public.care_logs for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "recovery photos: user owns row" on public.recovery_photos for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Create a private storage bucket for plant photos and scans in the Supabase dashboard.
