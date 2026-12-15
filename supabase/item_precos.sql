-- Preços colocados à mão no admin (tela "Preços").
-- Valem por cima dos preços importados do PDF "Estoque réplicas" (src/data/precos.json).
-- Rodar uma vez no SQL Editor do Supabase.
create table if not exists public.item_precos (
  codigo text primary key,
  preco_unit numeric not null check (preco_unit >= 0),
  preco_jogo numeric not null check (preco_jogo >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.item_precos enable row level security;

drop policy if exists "item_precos_select" on public.item_precos;
create policy "item_precos_select"
on public.item_precos
for select
using (true);

drop policy if exists "item_precos_insert" on public.item_precos;
create policy "item_precos_insert"
on public.item_precos
for insert
with check (true);

drop policy if exists "item_precos_update" on public.item_precos;
create policy "item_precos_update"
on public.item_precos
for update
using (true)
with check (true);

drop policy if exists "item_precos_delete" on public.item_precos;
create policy "item_precos_delete"
on public.item_precos
for delete
using (true);
