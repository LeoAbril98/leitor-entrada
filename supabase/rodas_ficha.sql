-- Ficha técnica das rodas (toque na foto no Estoque): cubo, anéis, carga máxima e assentamento.
-- Uma ficha por modelo + furação, para um aro ou para todos (aro = '').
-- Todo mundo lê (inclusive a versão cliente); só quem entrou com login grava.
-- Rodar uma vez no SQL Editor do Supabase.
create table if not exists public.rodas_ficha (
  id bigint generated always as identity primary key,
  modelo text not null,
  aro text not null default '',
  furacao text not null,
  cubo numeric check (cubo > 0),
  cubo_tipo text check (cubo_tipo in ('especifico', 'anel')),
  aneis text,
  carga_kg integer check (carga_kg > 0),
  assentamento text check (assentamento in ('conico', 'esferico', 'plano')),
  obs text,
  updated_at timestamptz not null default now(),
  unique (modelo, aro, furacao)
);

alter table public.rodas_ficha enable row level security;

drop policy if exists "ficha_leitura" on public.rodas_ficha;
create policy "ficha_leitura" on public.rodas_ficha for select to anon, authenticated using (true);
drop policy if exists "ficha_grava" on public.rodas_ficha;
create policy "ficha_grava" on public.rodas_ficha for all to authenticated using (true) with check (true);

grant select on public.rodas_ficha to anon;
grant select, insert, update, delete on public.rodas_ficha to authenticated;
