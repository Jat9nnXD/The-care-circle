-- Care Circle Phase 2 Migration: Medications, Medication Logs, and Appointments
-- Non-destructive: uses IF NOT EXISTS and preserves all existing tables.

create table if not exists public.medications (
  id text primary key,
  patient_id text not null references public.profiles(id) on delete cascade,
  name text not null,
  dosage text not null,
  frequency text not null,
  schedule_time text not null,
  schedule_label text not null,
  purpose text not null default '',
  instructions text not null default '',
  is_critical boolean not null default true,
  prescribed_by text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.medication_logs (
  id text primary key,
  medication_id text not null references public.medications(id) on delete cascade,
  patient_id text not null references public.profiles(id) on delete cascade,
  log_date text not null,
  status text not null check (status in ('taken', 'missed', 'skipped')),
  taken_at timestamptz,
  confirmed_by text not null default 'Asha Mehta',
  note text not null default '',
  caregiver_notified boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.appointments (
  id text primary key,
  patient_id text not null references public.profiles(id) on delete cascade,
  doctor_name text not null,
  specialty text not null default '',
  clinic_name text not null default '',
  appointment_date text not null,
  appointment_time text not null,
  details text not null default '',
  status text not null default 'upcoming' check (status in ('upcoming', 'completed', 'cancelled')),
  reminder_sent boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_medications_patient_id on public.medications(patient_id);
create index if not exists idx_medications_schedule_time on public.medications(schedule_time);
create index if not exists idx_medication_logs_patient_date on public.medication_logs(patient_id, log_date desc);
create index if not exists idx_medication_logs_med_date on public.medication_logs(medication_id, log_date);
create index if not exists idx_appointments_patient_date on public.appointments(patient_id, appointment_date asc, appointment_time asc);

alter table public.medications enable row level security;
alter table public.medication_logs enable row level security;
alter table public.appointments enable row level security;

revoke all on public.medications from anon, authenticated;
revoke all on public.medication_logs from anon, authenticated;
revoke all on public.appointments from anon, authenticated;

grant select, insert, update, delete on table
  public.medications,
  public.medication_logs,
  public.appointments
to service_role;
