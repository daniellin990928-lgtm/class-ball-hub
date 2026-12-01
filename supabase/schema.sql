-- Run this SQL in your Supabase SQL Editor if deploying with Supabase persistence.
-- If Supabase env vars are not set, the app automatically falls back to local JSON storage (data/db.json).

create table if not exists public.class_ball_store (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

-- Enable RLS and allow service role full access
alter table public.class_ball_store enable row level security;
