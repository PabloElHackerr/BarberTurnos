-- =============================================================================
-- 010 · Límites de texto también en la base
-- =============================================================================
-- Estos campos solo se limitaban en los formularios: quien usara la API con su sesión
-- podía guardar textos enormes. Los valores son los de src/lib/limits.ts.
-- =============================================================================
alter table public.barbershops
  add constraint barbershops_description_length check (char_length(description) <= 500),
  add constraint barbershops_address_length check (char_length(address) <= 200),
  add constraint barbershops_city_length check (char_length(city) <= 80),
  add constraint barbershops_email_length check (char_length(email) <= 254),
  add constraint barbershops_instagram_url check (instagram_url ~ '^https://' and char_length(instagram_url) <= 200);

alter table public.services
  add constraint services_description_length check (char_length(description) <= 300);

alter table public.customers
  add constraint customers_email_length check (char_length(email) <= 254),
  add constraint customers_notes_length check (char_length(notes) <= 2000);

alter table public.bookings
  add constraint bookings_cancel_reason_length check (char_length(cancel_reason) <= 500);

alter table public.schedule_overrides
  add constraint schedule_overrides_reason_length check (char_length(reason) <= 200);

alter table public.time_blocks
  add constraint time_blocks_reason_length check (char_length(reason) <= 200);
