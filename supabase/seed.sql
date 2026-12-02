-- =============================================================================
-- Datos iniciales SOLO para desarrollo local (npm run db:reset).
-- NO ejecutar en producción: crea un usuario con contraseña conocida.
-- =============================================================================
-- Acceso al panel en local:
--   correo:      admin@barberia.local
--   contraseña:  barberia-local-123
-- =============================================================================

do $$
declare
  v_user_id  uuid := '11111111-1111-4111-8111-111111111111';
  v_shop_id  uuid := '22222222-2222-4222-8222-222222222222';
  v_staff_id uuid := '33333333-3333-4333-8333-333333333333';
  v_email    text := 'admin@barberia.local';
begin
  -- Usuario administrador (Supabase Auth)
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, email_change, email_change_token_new, recovery_token
  ) values (
    '00000000-0000-0000-0000-000000000000', v_user_id, 'authenticated', 'authenticated', v_email,
    extensions.crypt('barberia-local-123', extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}', '{"full_name":"Administrador"}', now(), now(),
    '', '', '', ''
  );

  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), v_user_id, v_user_id::text,
          jsonb_build_object('sub', v_user_id::text, 'email', v_email, 'email_verified', true),
          'email', now(), now(), now());

  -- Barbería
  insert into public.barbershops (id, slug, name, description, address, city, phone, whatsapp_phone)
  values (v_shop_id, 'barberia-el-estilo', 'Barbería El Estilo',
          'Cortes clásicos y modernos, arreglo de barba y atención personalizada.',
          'Calle 10 # 20-30', 'Bogotá', '+573001234567', '+573001234567');

  insert into public.barbershop_members (barbershop_id, user_id, role)
  values (v_shop_id, v_user_id, 'owner');

  -- Barbero
  insert into public.staff (id, barbershop_id, user_id, display_name, sort_order)
  values (v_staff_id, v_shop_id, v_user_id, 'Barbero principal', 0);

  -- Servicios (precios en COP)
  insert into public.services (barbershop_id, name, description, price, duration_min, sort_order) values
    (v_shop_id, 'Corte tradicional', 'Corte clásico con tijera y máquina.', 25000, 30, 1),
    (v_shop_id, 'Corte degradado', 'Fade bajo, medio o alto con acabado a navaja.', 30000, 45, 2),
    (v_shop_id, 'Arreglo de barba', 'Perfilado, rebaje y toalla caliente.', 15000, 20, 3),
    (v_shop_id, 'Corte y barba', 'Servicio completo de corte y arreglo de barba.', 40000, 60, 4),
    (v_shop_id, 'Cejas', 'Perfilado de cejas.', 8000, 15, 5);

  insert into public.staff_services (barbershop_id, staff_id, service_id)
  select v_shop_id, v_staff_id, s.id from public.services s where s.barbershop_id = v_shop_id;

  -- Horario: lunes (1) a sábado (6), 9:00–13:00 y 14:00–19:00 (almuerzo 13–14)
  insert into public.working_hours (barbershop_id, staff_id, weekday, start_time, end_time)
  select v_shop_id, v_staff_id, d, t.start_time, t.end_time
  from generate_series(1, 6) as d
  cross join (values (time '09:00', time '13:00'), (time '14:00', time '19:00')) as t(start_time, end_time);
end;
$$;
