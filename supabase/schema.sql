-- Agenda Sync – databaseschema voor Supabase (Postgres).
-- Uitvoeren in Supabase: SQL Editor -> New query -> plakken -> Run.
-- Het script kan veilig opnieuw worden uitgevoerd.
--
-- Afspraken zelf staan in Google Agenda; de database bewaart alleen de
-- (door de app versleutelde) Google-tokens. Gebruikers staan in Supabase Auth.

create table if not exists public.oauth_tokens (
  provider   text primary key,
  data       text not null, -- versleuteld met AES-256-GCM (TOKEN_ENCRYPTION_KEY)
  updated_at timestamptz not null default now()
);

-- Row Level Security aan, zonder policies: met de publishable key (in de
-- browser) is deze tabel onbereikbaar. Alleen de server (secret key) kan erbij.
alter table public.oauth_tokens enable row level security;

-- Expliciete rechten (nodig als "Automatically expose new tables" uit staat):
-- alleen de serverrol (secret key) mag bij de tabel; browserrollen niet.
revoke all on table public.oauth_tokens from anon, authenticated;
grant select, insert, update, delete on table public.oauth_tokens to service_role;

-- Opruimen van de tabel uit de eerdere opzet (eigen boekingen), als die bestaat.
drop table if exists public.bookings;
