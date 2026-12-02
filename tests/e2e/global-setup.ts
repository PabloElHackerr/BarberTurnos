import { SLUG, STAFF, resetStaffUser, sql } from "./helpers";

export default function globalSetup() {
  // Todas las pruebas salen de la misma conexión: sin esto agotarían el límite por IP.
  sql(`update barbershops set max_bookings_per_ip_hour = 1000 where slug = '${SLUG}'`);

  sql(`
    do $$
    declare v_id uuid := gen_random_uuid();
    begin
      if exists (select 1 from auth.users where email = '${STAFF.email}') then return; end if;
      insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
        raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
        confirmation_token, email_change, email_change_token_new, recovery_token)
      values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', '${STAFF.email}',
        '', now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Barbero Prueba"}', now(), now(), '', '', '', '');
      insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
      values (gen_random_uuid(), v_id, v_id::text,
        jsonb_build_object('sub', v_id::text, 'email', '${STAFF.email}', 'email_verified', true), 'email', now(), now(), now());
      insert into barbershop_members (barbershop_id, user_id, role)
      select id, v_id, 'staff' from barbershops where slug = '${SLUG}';
    end $$;`);
  resetStaffUser();
}
