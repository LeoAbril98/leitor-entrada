-- Catálogo do sistema: as rodas do relatório SGM568 do MK (o "Estoque" com fotos e preços).
-- O robô (scripts/atualizar_estoques_pr_sc.py) preenche às 8h, 12h e 17h; o PDF de rodas
-- mostra essas rodas (zeradas inclusive) e mais qualquer roda que tenha estoque.
-- Os preços do SGM568 vão para precos_pdf. Rodar uma vez no SQL Editor do Supabase.
create table if not exists public.catalogo_sistema (
  codigo text primary key,
  descricao text not null default '',
  atualizado_em timestamptz not null default now()
);

alter table public.catalogo_sistema enable row level security;

-- Só leitura para o app (a lista de códigos não é sigilosa); quem grava é o robô (service role).
drop policy if exists "catalogo_sistema_select" on public.catalogo_sistema;
create policy "catalogo_sistema_select" on public.catalogo_sistema for select using (true);
grant select on public.catalogo_sistema to anon, authenticated;
