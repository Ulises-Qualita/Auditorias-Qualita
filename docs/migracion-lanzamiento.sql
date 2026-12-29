-- Lanzamiento: el interruptor "producto público" y la cuenta de Mercado Pago
-- cargada desde la consola. Correr una sola vez en el SQL editor de Supabase.
-- Se puede volver a correr: no borra nada.

-- 1. Ajustes de la consola. La tabla ya existe si se eligió un modelo en
--    Configuración; esto solo la crea si falta.
create table if not exists public.app_settings (
  key text primary key,
  value text,
  updated_by text,
  updated_at timestamptz not null default now()
);
alter table public.app_settings enable row level security;
-- Si las policies del equipo todavía no estaban, se pueden crear después con
-- docs/rls-dominio-equipo.sql.

-- 2. Claves de servicios externos (hoy, la cuenta de Mercado Pago que cobra).
--    `valor` va cifrado por el servidor; `detalle` es lo que se muestra en la
--    consola (a qué cuenta pertenece), nunca la clave.
--    Solo la lee y la escribe el servidor: nadie con sesión, ni del equipo.
create table if not exists public.secretos (
  clave text primary key,
  valor text not null,
  detalle jsonb,
  updated_by text,
  updated_at timestamptz not null default now()
);
alter table public.secretos enable row level security;
revoke all on public.secretos from anon, authenticated;
grant select, insert, update, delete on public.secretos to service_role;
