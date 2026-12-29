-- Prueba de permisos. Termina siempre con un error a propósito para deshacer todo:
-- el resultado correcto es "RLS OK".
do $$
declare
  a uuid := '00000000-0000-4000-8000-00000000000a'; -- quien entrena
  b uuid := '00000000-0000-4000-8000-00000000000b'; -- quien acompaña
  c uuid := '00000000-0000-4000-8000-00000000000c'; -- cuenta ajena
  s uuid := '00000000-0000-4000-8000-000000000001';
  n int;
begin
  insert into auth.users (id, email) values (a, 'a@example.test'), (b, 'b@example.test'), (c, 'c@example.test');
  insert into public.viewers values (b, a);

  -- 1. Ella: crea y lee lo suyo
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  insert into public.profiles (data, sharing) values ('{"x":1}', true);
  insert into public.sessions (id, started_at, pain_before) values (s, now(), 3);
  select count(*) into n from public.sessions; assert n = 1, 'ella no lee su sesión';
  begin insert into public.viewers values (c, a); assert false, 'ella pudo editar viewers';
  exception when insufficient_privilege then null; end;

  -- El guardado real de la app es un upsert con todas las columnas: repetido no duplica
  for i in 1..2 loop
    insert into public.sessions (id, user_id, started_at, finished_at, pain_before, pain_after, pain_next, effort, items, blocked, voided, updated_at)
    values (s, a, now(), now(), 3, 2, null, 'bien', '[]', false, false, now())
    on conflict (id) do update set user_id = excluded.user_id, started_at = excluded.started_at, finished_at = excluded.finished_at,
      pain_before = excluded.pain_before, pain_after = excluded.pain_after, pain_next = excluded.pain_next, effort = excluded.effort,
      items = excluded.items, blocked = excluded.blocked, voided = excluded.voided, updated_at = excluded.updated_at;
    insert into public.profiles (id, data, sharing, updated_at) values (a, '{"x":2}', true, now())
    on conflict (id) do update set id = excluded.id, data = excluded.data, sharing = excluded.sharing, updated_at = excluded.updated_at;
  end loop;
  select count(*) into n from public.sessions; assert n = 1, 'el upsert duplica sesiones';
  select count(*) into n from public.profiles; assert n = 1, 'el upsert duplica perfil';

  -- 2. Acompañante con compartir activo: lee, no escribe
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  select count(*) into n from public.sessions; assert n = 1, 'acompañante no lee';
  select count(*) into n from public.profiles; assert n = 1, 'acompañante no lee perfil';
  update public.sessions set pain_before = 9; get diagnostics n = row_count; assert n = 0, 'acompañante modificó';
  update public.profiles set sharing = true; get diagnostics n = row_count; assert n = 0, 'acompañante cambió compartir';
  begin insert into public.sessions (id, user_id, started_at, pain_before) values (gen_random_uuid(), a, now(), 1); assert false, 'acompañante insertó';
  exception when insufficient_privilege then null; end;
  begin delete from public.sessions; assert false, 'acompañante borró';
  exception when insufficient_privilege then null; end;

  -- 3. En pausa: no ve nada
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  update public.profiles set sharing = false;
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  select count(*) into n from public.sessions; assert n = 0, 'en pausa ve sesiones';
  select count(*) into n from public.profiles; assert n = 0, 'en pausa ve perfil';

  -- Cuenta ajena, aun compartiendo
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  update public.profiles set sharing = true;
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  select count(*) into n from public.sessions; assert n = 0, 'cuenta ajena ve sesiones';
  select count(*) into n from public.profiles; assert n = 0, 'cuenta ajena ve perfil';

  -- 4. Anónimo
  set local role anon;
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  begin select count(*) into n from public.sessions; assert false, 'anónimo lee';
  exception when insufficient_privilege then null; end;
  begin select count(*) into n from public.profiles; assert false, 'anónimo lee perfil';
  exception when insufficient_privilege then null; end;

  raise exception 'RLS OK';
end $$;
