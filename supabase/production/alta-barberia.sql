-- =============================================================================
-- Alta de una barbería REAL. Se ejecuta UNA vez en Supabase → SQL Editor.
-- =============================================================================
-- Antes: Authentication → Users → Add user → Create new user (con "Auto Confirm").
-- La contraseña se escribe allí, nunca en este archivo.
-- Después: logo, textos, servicios y horario se ajustan desde el panel.
-- Si algo falla no queda nada a medias. No guardes en el repositorio la copia con datos reales.
-- =============================================================================
do $$
declare
  v_email    text := 'CAMBIAR@ejemplo.com';   -- el del usuario creado en Authentication
  v_slug     text := 'cambiar-slug';          -- dirección pública: /reservar/<slug>. No cambiarla después
  v_name     text := 'CAMBIAR nombre de la barbería';
  v_barber   text := 'CAMBIAR nombre del barbero';
  v_address  text := 'CAMBIAR dirección';
  v_city     text := 'Bogotá';
  v_phone    text := '+57CAMBIAR';            -- con +57 y sin espacios

  v_user_id  uuid;
  v_shop_id  uuid;
  v_staff_id uuid;
begin
  if concat(v_email, v_slug, v_name, v_barber, v_address, v_phone) ilike '%cambiar%' then
    raise exception 'Faltan datos por cambiar';
  end if;
  select id into v_user_id from auth.users where email = lower(v_email);
  if v_user_id is null then
    raise exception 'No existe ese usuario en Authentication';
  end if;

  insert into public.barbershops (slug, name, address, city, phone, whatsapp_phone)
  values (v_slug, v_name, v_address, v_city, v_phone, v_phone) returning id into v_shop_id;
  insert into public.barbershop_members (barbershop_id, user_id, role) values (v_shop_id, v_user_id, 'owner');
  insert into public.staff (barbershop_id, user_id, display_name) values (v_shop_id, v_user_id, v_barber)
  returning id into v_staff_id;

  -- Servicios y precios iniciales (COP): se cambian desde el panel.
  insert into public.services (barbershop_id, name, price, duration_min, sort_order) values
    (v_shop_id, 'Corte', 25000, 30, 1),
    (v_shop_id, 'Arreglo de barba', 15000, 20, 2),
    (v_shop_id, 'Corte y barba', 40000, 60, 3);
  insert into public.staff_services (barbershop_id, staff_id, service_id)
  select v_shop_id, v_staff_id, id from public.services where barbershop_id = v_shop_id;

  -- Lunes a sábado, 9:00–13:00 y 14:00–19:00: se cambia desde el panel.
  insert into public.working_hours (barbershop_id, staff_id, weekday, start_time, end_time)
  select v_shop_id, v_staff_id, d, t.s, t.e
  from generate_series(1, 6) d, (values (time '09:00', time '13:00'), (time '14:00', time '19:00')) t(s, e);
end;
$$;
