-- Migración mínima de ClinScribe Cloud (Cero datos clínicos)
-- Ejecutar en el SQL Editor de Supabase

-- 1. Tabla de plantillas personalizadas del usuario
create table if not exists public.user_templates (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  content text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.user_templates enable row level security;

create policy "Users can view their own templates"
  on public.user_templates for select
  using (auth.uid() = user_id);

create policy "Users can insert their own templates"
  on public.user_templates for insert
  with check (auth.uid() = user_id);

create policy "Users can update their own templates"
  on public.user_templates for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete their own templates"
  on public.user_templates for delete
  using (auth.uid() = user_id);

-- 2. Tabla de preferencias del usuario (sin datos clínicos)
create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  llm_provider text not null default 'gemini',
  llm_model text not null default 'gemini-4-neon',
  audio_mode text not null default 'prerecorded',
  encrypted_deepgram_key text,
  encrypted_llm_key text,
  updated_at timestamptz not null default now()
);

alter table public.user_settings enable row level security;

create policy "Users can view their own settings"
  on public.user_settings for select
  using (auth.uid() = user_id);

create policy "Users can insert their own settings"
  on public.user_settings for insert
  with check (auth.uid() = user_id);

create policy "Users can update their own settings"
  on public.user_settings for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
