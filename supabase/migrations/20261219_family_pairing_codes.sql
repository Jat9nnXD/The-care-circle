-- Care Circle Family Pairing Migration: Senior <-> Family/Caregiver Connect Codes
-- Non-destructive: uses IF NOT EXISTS and preserves all existing tables.

create table if not exists public.family_codes (
  patient_id text primary key references public.profiles(id) on delete cascade,
  code text unique not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.family_links (
  id text primary key,
  patient_id text not null references public.profiles(id) on delete cascade,
  member_user_id text not null references public.profiles(id) on delete cascade,
  member_name text not null,
  member_role text not null check (member_role in ('family', 'caregiver')),
  member_phone text not null default '',
  created_at timestamptz not null default now(),
  unique (patient_id, member_user_id)
);

create index if not exists idx_family_codes_code on public.family_codes(code);
create index if not exists idx_family_links_patient_id on public.family_links(patient_id);
create index if not exists idx_family_links_member_id on public.family_links(member_user_id);

alter table public.family_codes enable row level security;
alter table public.family_links enable row level security;

revoke all on public.family_codes from anon, authenticated;
revoke all on public.family_links from anon, authenticated;

grant select, insert, update, delete on table
  public.family_codes,
  public.family_links
to service_role;
