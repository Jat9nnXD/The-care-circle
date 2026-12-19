-- The Care Circle: Supabase Postgres Schema
-- Applied to project: zjnxmvnrdyyjooonfdqv (eu-central-1)
-- RLS is enabled on every table and direct anon/authenticated access is revoked.
-- The FastAPI backend accesses tables server-side using SUPABASE_SERVICE_ROLE_KEY.

create table if not exists public.profiles (
  id text primary key,
  role text not null check (role in ('older_adult', 'family', 'caregiver')),
  initials text not null,
  name text not null,
  role_label text not null,
  subtitle text not null,
  phone text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.medical_histories (
  patient_id text primary key references public.profiles(id) on delete cascade,
  patient_name text not null,
  age integer not null check (age > 0 and age < 130),
  blood_group text not null,
  weight text not null,
  primary_doctor text not null,
  clinic_name text not null,
  doctor_phone text not null,
  allergies jsonb not null default '[]'::jsonb,
  conditions jsonb not null default '[]'::jsonb,
  medicines jsonb not null default '[]'::jsonb,
  recent_visits jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.authorised_people (
  id text primary key,
  initials text not null,
  name text not null,
  relation text not null,
  role text not null,
  phone text not null,
  permissions text not null,
  "primary" boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.care_requests (
  id text primary key,
  patient_id text not null references public.profiles(id) on delete cascade,
  category text not null,
  title text not null,
  details text not null default '',
  destination text not null,
  preferred_time text not null,
  urgency text not null default 'Normal' check (urgency in ('Normal', 'Important', 'Urgent')),
  status text not null default 'pending' check (status in ('pending', 'assigned', 'accepted', 'completed', 'escalated')),
  assigned_person_id text references public.authorised_people(id) on delete set null,
  assigned_to text not null default 'Not assigned yet',
  escalated_to text,
  status_note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.check_ins (
  id text primary key,
  patient_id text not null references public.profiles(id) on delete cascade,
  patient_name text not null,
  state text not null check (state in ('fine', 'need_check')),
  note text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id text primary key,
  target_role text not null check (target_role in ('older_adult', 'family', 'caregiver')),
  request_id text references public.care_requests(id) on delete cascade,
  severity text not null default 'info' check (severity in ('info', 'warning', 'urgent', 'success')),
  title text not null,
  message text not null,
  read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_care_requests_patient_id on public.care_requests(patient_id);
create index if not exists idx_care_requests_assigned_person_id on public.care_requests(assigned_person_id);
create index if not exists idx_care_requests_status on public.care_requests(status);
create index if not exists idx_care_requests_created_at on public.care_requests(created_at desc);
create index if not exists idx_check_ins_patient_id on public.check_ins(patient_id);
create index if not exists idx_check_ins_created_at on public.check_ins(created_at desc);
create index if not exists idx_notifications_request_id on public.notifications(request_id);
create index if not exists idx_notifications_role_read_created on public.notifications(target_role, read, created_at desc);

alter table public.profiles enable row level security;
alter table public.medical_histories enable row level security;
alter table public.authorised_people enable row level security;
alter table public.care_requests enable row level security;
alter table public.check_ins enable row level security;
alter table public.notifications enable row level security;

revoke all on public.profiles from anon, authenticated;
revoke all on public.medical_histories from anon, authenticated;
revoke all on public.authorised_people from anon, authenticated;
revoke all on public.care_requests from anon, authenticated;
revoke all on public.check_ins from anon, authenticated;
revoke all on public.notifications from anon, authenticated;

create table if not exists public.pharmacies (
  id text primary key,
  name text not null,
  area text not null,
  phone text not null,
  distance_label text not null,
  hours_label text not null,
  supports_delivery boolean not null default true,
  is_test_partner boolean not null default true,
  available_medicines jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.pharmacy_orders (
  id text primary key,
  patient_id text not null references public.profiles(id) on delete cascade,
  pharmacy_id text not null references public.pharmacies(id) on delete restrict,
  pharmacy_name text not null,
  medicines jsonb not null default '[]'::jsonb,
  fulfillment text not null check (fulfillment in ('delivery', 'pickup')),
  status text not null default 'sent' check (status in ('sent', 'confirmed', 'preparing', 'ready', 'delivered', 'cancelled')),
  notes text not null default '',
  is_test_order boolean not null default true,
  status_note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_pharmacy_orders_pharmacy_id on public.pharmacy_orders(pharmacy_id);
create index if not exists idx_pharmacy_orders_patient_id on public.pharmacy_orders(patient_id);
create index if not exists idx_pharmacy_orders_status on public.pharmacy_orders(status);
create index if not exists idx_pharmacy_orders_created_at on public.pharmacy_orders(created_at desc);

alter table public.pharmacies enable row level security;
alter table public.pharmacy_orders enable row level security;

revoke all on public.pharmacies from anon, authenticated;
revoke all on public.pharmacy_orders from anon, authenticated;

grant select, insert, update, delete on table
  public.profiles,
  public.medical_histories,
  public.authorised_people,
  public.care_requests,
  public.check_ins,
  public.notifications,
  public.pharmacies,
  public.pharmacy_orders
to service_role;

-- Phase 2: Medications, Medication Logs, and Appointments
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

-- Phone + OTP Authentication & Sessions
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
