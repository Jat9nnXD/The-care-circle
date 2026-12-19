-- Care Circle Auth Migration: Phone + OTP Verification & Sessions
-- Non-destructive: uses IF NOT EXISTS and preserves all existing tables.

create table if not exists public.otp_codes (
  phone text primary key,
  otp_hash text not null,
  mode text not null check (mode in ('login', 'register')),
  expires_at timestamptz not null,
  attempts integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.user_sessions (
  token text primary key,
  user_id text not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create index if not exists idx_profiles_phone on public.profiles(phone);
create index if not exists idx_user_sessions_user_id on public.user_sessions(user_id);

alter table public.otp_codes enable row level security;
alter table public.user_sessions enable row level security;

revoke all on public.otp_codes from anon, authenticated;
revoke all on public.user_sessions from anon, authenticated;

grant select, insert, update, delete on table
  public.otp_codes,
  public.user_sessions
to service_role;
