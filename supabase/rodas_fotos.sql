-- Fotos extras de cada roda (além da principal): etiqueta, foto real, na caixa e outras.
-- Uma linha por código + tipo. A foto principal continua em photo_overrides.
-- Todo mundo lê (inclusive a versão cliente) e o app grava sem login, como em photo_overrides
-- (o login do app não é obrigatório).
-- Rodar uma vez no SQL Editor do Supabase.
create table if not exists public.rodas_fotos (
  codigo text not null,
  tipo text not null,          -- etiqueta, real, caixa, outra-<n>
  url text not null,
  ordem integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (codigo, tipo)
);

alter table public.rodas_fotos enable row level security;

drop policy if exists "rodas_fotos_leitura" on public.rodas_fotos;
create policy "rodas_fotos_leitura" on public.rodas_fotos for select to anon, authenticated using (true);
drop policy if exists "rodas_fotos_grava" on public.rodas_fotos;
create policy "rodas_fotos_grava" on public.rodas_fotos for all to anon, authenticated using (true) with check (true);

grant select on public.rodas_fotos to anon;
grant select, insert, update, delete on public.rodas_fotos to anon, authenticated;
