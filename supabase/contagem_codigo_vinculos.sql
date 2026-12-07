-- Contagem: vínculo de um código lido (ex.: A1010) com a roda do nosso estoque (ex.: B2121).
-- Ao bipar um código vinculado, a contagem já registra a roda certa.
create table if not exists public.contagem_codigo_vinculos (
  codigo_lido text primary key,
  codigo_estoque text not null,
  descricao_estoque text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.contagem_codigo_vinculos enable row level security;

-- Mesmo padrão das demais tabelas de vínculo do app (leitura e escrita por todos os aparelhos).
drop policy if exists "contagem_codigo_vinculos_select" on public.contagem_codigo_vinculos;
create policy "contagem_codigo_vinculos_select" on public.contagem_codigo_vinculos
  for select using (true);

drop policy if exists "contagem_codigo_vinculos_insert" on public.contagem_codigo_vinculos;
create policy "contagem_codigo_vinculos_insert" on public.contagem_codigo_vinculos
  for insert with check (true);

drop policy if exists "contagem_codigo_vinculos_update" on public.contagem_codigo_vinculos;
create policy "contagem_codigo_vinculos_update" on public.contagem_codigo_vinculos
  for update using (true) with check (true);
