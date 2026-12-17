-- Preços protegidos por login (Estoque e tela Preços do admin).
-- Só quem entrou com e-mail e senha (Supabase Auth) lê ou grava preços.
-- Rodar uma vez no SQL Editor do Supabase. Os valores entram depois, com o arquivo
-- de carga que não fica no GitHub (precos_dados.sql).
--
-- IMPORTANTE: em Authentication > Sign In / Providers, desligue
-- "Allow new users to sign up"; senão qualquer um cria uma conta e vê os preços.
-- Os usuários são criados à mão em Authentication > Users > Add user.

-- Preços do PDF "Estoque réplicas" (antes em src/data/precos.json)
create table if not exists public.precos_pdf (
  codigo text primary key,
  preco_unit numeric not null check (preco_unit >= 0),
  preco_jogo numeric not null check (preco_jogo >= 0),
  updated_at timestamptz not null default now()
);

-- Tabela de preços por linha da aba Preços (antes em src/data/tabelaPrecos.ts).
-- Uma linha só, id 'atual': secoes = [{ linha, itens: [{ desc, valor, unitario?, obs? }] }]
create table if not exists public.precos_tabela (
  id text primary key,
  titulo text not null,
  secoes jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.precos_pdf enable row level security;
alter table public.precos_tabela enable row level security;
alter table public.item_precos enable row level security;

-- Tira as regras antigas, que deixavam qualquer um ler e gravar item_precos
drop policy if exists "item_precos_select" on public.item_precos;
drop policy if exists "item_precos_insert" on public.item_precos;
drop policy if exists "item_precos_update" on public.item_precos;
drop policy if exists "item_precos_delete" on public.item_precos;

drop policy if exists "precos_login" on public.item_precos;
create policy "precos_login" on public.item_precos
  for all to authenticated using (true) with check (true);

drop policy if exists "precos_login" on public.precos_pdf;
create policy "precos_login" on public.precos_pdf
  for all to authenticated using (true) with check (true);

drop policy if exists "precos_login" on public.precos_tabela;
create policy "precos_login" on public.precos_tabela
  for all to authenticated using (true) with check (true);

-- Sem login, nada: nem leitura
drop policy if exists "precos_leitura_publica" on public.item_precos;
drop policy if exists "precos_leitura_publica" on public.precos_pdf;
drop policy if exists "precos_leitura_publica" on public.precos_tabela;
revoke all on public.item_precos, public.precos_pdf, public.precos_tabela from anon;
grant select, insert, update, delete on public.item_precos, public.precos_pdf, public.precos_tabela to authenticated;
