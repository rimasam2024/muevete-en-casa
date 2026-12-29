# Muévete en casa

App web sin compilación. Los datos se guardan primero en el teléfono y después en Supabase.

## Probar
```
py -m http.server 8080 --bind 127.0.0.1
node --test tests/*.test.mjs
```

## Puesta en marcha (una vez, en el panel de Supabase, proyecto `movimiento`)
1. **Authentication → Sign In / Providers:** desactivar *Allow new users to sign up*.
2. **Authentication → Users → Add user:** crear las dos cuentas, marcando *Auto Confirm User*.
3. **SQL Editor:** enlazar quien acompaña con quien entrena (cambiar los dos correos):

```sql
insert into public.viewers (viewer_id, owner_id)
select v.id, o.id from auth.users v, auth.users o
where v.email = 'CORREO_DE_QUIEN_ACOMPANA' and o.email = 'CORREO_DE_QUIEN_ENTRENA';
```

Debe decir que se ha insertado 1 fila. Mejor hacerlo antes de entrar en la app con la cuenta que acompaña;
si se hace después, basta con cerrar la app y volver a abrirla.

«En pausa» oculta los datos en la app, pero quien administra el proyecto de Supabase puede verlos en su panel.

## Si deja de sincronizar
El plan gratuito pausa el proyecto tras unos días sin actividad: en el panel, *Restore project*.
Lo entrenado mientras tanto sigue en el teléfono y se sube solo.

## Permisos
`supabase/tests/rls.sql` comprueba quién ve qué; pegado en el SQL Editor debe acabar en `RLS OK`.
