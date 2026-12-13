-- Careers and recruitment workflow shared by the public website and ERP HR module.
create sequence if not exists public.hr_job_application_number_seq start 1;

create table if not exists public.hr_job_vacancies (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  department_id uuid references public.hr_departments(id) on delete set null,
  position_id uuid references public.hr_positions(id) on delete set null,
  location text not null default 'Nairobi, Kenya',
  employment_type text not null default 'full_time' check (employment_type in ('full_time','part_time','contract','casual','internship','temporary')),
  workplace_type text not null default 'on_site' check (workplace_type in ('on_site','hybrid','remote')),
  summary text not null default '',
  description text not null default '',
  responsibilities text[] not null default '{}',
  requirements text[] not null default '{}',
  benefits text[] not null default '{}',
  experience_required text,
  education_required text,
  salary_range text,
  openings integer not null default 1 check (openings > 0),
  status text not null default 'draft' check (status in ('draft','published','closed','archived')),
  published_at timestamptz,
  closes_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists hr_job_vacancies_public_idx on public.hr_job_vacancies(status, closes_at, published_at desc);

create table if not exists public.hr_job_applications (
  id uuid primary key default gen_random_uuid(),
  application_number text unique,
  vacancy_id uuid not null references public.hr_job_vacancies(id) on delete restrict,
  applicant_name text not null,
  email text not null,
  phone text not null,
  county text,
  experience_years numeric(4,1) check (experience_years is null or experience_years between 0 and 60),
  highest_qualification text,
  availability_date date,
  cover_letter text,
  cv_file_path text not null,
  status text not null default 'received' check (status in ('received','under_review','shortlisted','interview','selected','rejected','withdrawn')),
  hr_notes text,
  interview_at timestamptz,
  rating smallint check (rating is null or rating between 1 and 5),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint hr_application_name_length check (char_length(btrim(applicant_name)) between 2 and 160),
  constraint hr_application_email_length check (char_length(email) between 5 and 254),
  constraint hr_application_phone_length check (char_length(phone) between 7 and 30),
  constraint hr_application_cover_letter_length check (cover_letter is null or char_length(cover_letter) <= 8000),
  constraint hr_application_cv_path_length check (char_length(cv_file_path) between 5 and 500)
);

create index if not exists hr_job_applications_vacancy_idx on public.hr_job_applications(vacancy_id, created_at desc);
create index if not exists hr_job_applications_status_idx on public.hr_job_applications(status, created_at desc);
create index if not exists hr_job_applications_email_idx on public.hr_job_applications(lower(email));

create or replace function public.set_hr_job_application_number()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if new.application_number is null then
    new.application_number := 'CCS-APP-' || lpad(nextval('public.hr_job_application_number_seq')::text, 5, '0');
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_hr_job_application_number on public.hr_job_applications;
create trigger trg_hr_job_application_number before insert on public.hr_job_applications
for each row execute function public.set_hr_job_application_number();

create or replace function public.touch_hr_job_vacancy_updated_at()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  if new.status = 'published' and old.status is distinct from 'published' then
    new.published_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists trg_hr_job_vacancy_updated_at on public.hr_job_vacancies;
create trigger trg_hr_job_vacancy_updated_at before update on public.hr_job_vacancies
for each row execute function public.touch_hr_job_vacancy_updated_at();

alter table public.hr_job_vacancies enable row level security;
alter table public.hr_job_applications enable row level security;

drop policy if exists "Public can view open published vacancies" on public.hr_job_vacancies;
create policy "Public can view open published vacancies" on public.hr_job_vacancies for select to anon, authenticated
using (status = 'published' and (closes_at is null or closes_at >= now()));

drop policy if exists "HR admins manage vacancies" on public.hr_job_vacancies;
create policy "HR admins manage vacancies" on public.hr_job_vacancies for all to authenticated
using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Public can submit applications for open vacancies" on public.hr_job_applications;
create policy "Public can submit applications for open vacancies" on public.hr_job_applications for insert to anon, authenticated
with check (
  status = 'received' and hr_notes is null and reviewed_by is null and reviewed_at is null
  and exists (select 1 from public.hr_job_vacancies v where v.id = vacancy_id and v.status = 'published' and (v.closes_at is null or v.closes_at >= now()))
);

drop policy if exists "HR admins view applications" on public.hr_job_applications;
create policy "HR admins view applications" on public.hr_job_applications for select to authenticated using (public.is_admin());

drop policy if exists "HR admins update applications" on public.hr_job_applications;
create policy "HR admins update applications" on public.hr_job_applications for update to authenticated
using (public.is_admin()) with check (public.is_admin());

grant select on public.hr_job_vacancies to anon, authenticated;
grant insert on public.hr_job_applications to anon, authenticated;
grant select, update on public.hr_job_applications to authenticated;
grant usage, select on sequence public.hr_job_application_number_seq to anon, authenticated;
grant all on public.hr_job_vacancies to authenticated;
grant all on public.hr_job_applications to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('hr-applicant-documents','hr-applicant-documents',false,10485760,array['application/pdf','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
on conflict (id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists "Applicants can upload private CV files" on storage.objects;
create policy "Applicants can upload private CV files" on storage.objects for insert to anon, authenticated
with check (bucket_id='hr-applicant-documents' and lower(storage.extension(name)) in ('pdf','doc','docx') and (auth.role()='anon' or public.is_admin()));

drop policy if exists "HR admins can read applicant CV files" on storage.objects;
create policy "HR admins can read applicant CV files" on storage.objects for select to authenticated using (bucket_id='hr-applicant-documents' and public.is_admin());

drop policy if exists "HR admins can delete applicant CV files" on storage.objects;
create policy "HR admins can delete applicant CV files" on storage.objects for delete to authenticated using (bucket_id='hr-applicant-documents' and public.is_admin());

revoke all on function public.set_hr_job_application_number() from public, anon, authenticated;
revoke all on function public.touch_hr_job_vacancy_updated_at() from public, anon, authenticated;
