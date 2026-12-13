-- Service catalogue codes are not guaranteed unique; keep catalogue records out of the unique-number lookup index.
drop trigger if exists erp_reference_sync on public.services;
delete from public.erp_record_references where module_key='service';
