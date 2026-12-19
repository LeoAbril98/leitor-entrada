-- Preços públicos para leitura (o Estoque não pede login). Já rodado no Supabase.
-- Gravar continua exigindo login. Para fechar de novo: rode supabase/precos_protegidos.sql
-- e troque LOGIN_OBRIGATORIO para true em src/lib/auth.ts.
grant select on public.item_precos, public.precos_pdf, public.precos_tabela to anon;

drop policy if exists "precos_leitura_publica" on public.item_precos;
create policy "precos_leitura_publica" on public.item_precos for select to anon using (true);
drop policy if exists "precos_leitura_publica" on public.precos_pdf;
create policy "precos_leitura_publica" on public.precos_pdf for select to anon using (true);
drop policy if exists "precos_leitura_publica" on public.precos_tabela;
create policy "precos_leitura_publica" on public.precos_tabela for select to anon using (true);
