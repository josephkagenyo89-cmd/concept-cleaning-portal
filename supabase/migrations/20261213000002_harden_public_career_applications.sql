-- Harden anonymous recruitment submissions and allow signed-in applicants to apply too.
create or replace function public.set_hr_job_application_number()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.application_number := 'CCS-APP-' || lpad(nextval('public.hr_job_application_number_seq')::text, 5, '0');
  new.updated_at := now();
  return new;
end;
$$;

drop policy if exists "Public can submit applications for open vacancies" on public.hr_job_applications;
create policy "Public can submit applications for open vacancies"
on public.hr_job_applications for insert to anon, authenticated
with check (
  status = 'received' and hr_notes is null and reviewed_by is null and reviewed_at is null
  and rating is null and interview_at is null
  and exists (select 1 from public.hr_job_vacancies v where v.id=vacancy_id and v.status='published' and (v.closes_at is null or v.closes_at >= now()))
);

drop policy if exists "Applicants can upload private CV files" on storage.objects;
create policy "Applicants can upload private CV files" on storage.objects for insert to anon, authenticated
with check (bucket_id='hr-applicant-documents' and lower(storage.extension(name)) in ('pdf','doc','docx') and auth.role() in ('anon','authenticated'));
