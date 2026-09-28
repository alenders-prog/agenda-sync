-- Agenda Sync – databaseschema voor Supabase (Postgres).
-- Uitvoeren in Supabase: SQL Editor -> New query -> plakken -> Run.
-- Het script kan veilig opnieuw worden uitgevoerd.

-- OAuth-tokens (Google, Microsoft), versleuteld door de app (AES-256-GCM).
create table if not exists public.oauth_tokens (
  provider   text primary key,
  data       text not null,
  updated_at timestamptz not null default now()
);

-- Boekingen via de boekingspagina.
create table if not exists public.bookings (
  id               uuid primary key default gen_random_uuid(),
  slot_start       timestamptz not null,
  slot_end         timestamptz not null,
  name             text not null check (char_length(name) between 1 and 100),
  email            text not null check (char_length(email) between 3 and 254),
  status           text not null default 'pending'
                   check (status in ('pending', 'confirmed', 'failed', 'cancelled')),
  outlook_event_id text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint bookings_slot_valid check (slot_end > slot_start),
  -- Kern van de dubbele-boekingsbeveiliging: twee actieve boekingen mogen
  -- elkaar nooit overlappen. Postgres dwingt dit af, ook bij gelijktijdige
  -- verzoeken; de tweede insert faalt met foutcode 23P01.
  constraint bookings_no_overlap exclude using gist (
    tstzrange(slot_start, slot_end) with &&
  ) where (status in ('pending', 'confirmed'))
);

create index if not exists bookings_slot_start_idx on public.bookings (slot_start);

-- Row Level Security aan, zonder policies: de publieke (anon/publishable) sleutel
-- kan niets lezen of schrijven. Alleen de server met de secret key heeft toegang.
alter table public.oauth_tokens enable row level security;
alter table public.bookings enable row level security;
