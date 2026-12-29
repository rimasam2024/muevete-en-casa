-- Cada persona escribe solo lo suyo. Quien acompaña solo lee, y solo mientras se comparte.
create table public.profiles (
  id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  data jsonb not null default '{}' check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 4000),
  sharing boolean not null default false,
  updated_at timestamptz not null default now()
);

-- Se rellena a mano desde el panel de Supabase; la app no puede cambiarla.
create table public.viewers (
  viewer_id uuid not null references auth.users(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  primary key (viewer_id, owner_id),
  check (viewer_id <> owner_id)
);
create index viewers_owner on public.viewers (owner_id);

create table public.sessions (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  started_at timestamptz not null,
  finished_at timestamptz,
  pain_before smallint not null check (pain_before between 0 and 10),
  pain_after smallint check (pain_after between 0 and 10),
  pain_next smallint check (pain_next between 0 and 10),
  effort text check (effort in ('facil', 'bien', 'duro')),
  items jsonb not null default '[]' check (jsonb_typeof(items) = 'array' and pg_column_size(items) < 8000),
  blocked boolean not null default false,
  voided boolean not null default false,
  updated_at timestamptz not null default now()
);
create index sessions_user on public.sessions (user_id, started_at desc);

-- En un esquema no expuesto por la API: comprueba el permiso sin abrir las tablas.
create schema private;
create function private.can_view(p_owner uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.viewers v
    join public.profiles p on p.id = v.owner_id
    where v.viewer_id = (select auth.uid()) and v.owner_id = p_owner and p.sharing
  );
$$;
revoke all on function private.can_view(uuid) from public;
grant usage on schema private to authenticated;
grant execute on function private.can_view(uuid) to authenticated;

alter table public.profiles enable row level security;
alter table public.viewers enable row level security;
alter table public.sessions enable row level security;

revoke all on public.profiles, public.viewers, public.sessions from anon, authenticated;
grant select, insert, update on public.profiles, public.sessions to authenticated;
grant select on public.viewers to authenticated;

create policy "leer perfil" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or private.can_view(id));
create policy "crear mi perfil" on public.profiles for insert to authenticated
  with check (id = (select auth.uid()));
create policy "cambiar mi perfil" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "leer mis permisos" on public.viewers for select to authenticated
  using (viewer_id = (select auth.uid()) or owner_id = (select auth.uid()));

create policy "leer sesiones" on public.sessions for select to authenticated
  using (user_id = (select auth.uid()) or private.can_view(user_id));
create policy "crear mis sesiones" on public.sessions for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "cambiar mis sesiones" on public.sessions for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
