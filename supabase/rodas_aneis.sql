-- Anéis de centralização cadastrados (furo interno + cor), escolhidos na ficha técnica.
-- Todo mundo lê; só quem entrou com login cadastra. Rodar uma vez no SQL Editor do Supabase.
create table if not exists public.rodas_aneis (
  medida numeric primary key check (medida > 0),
  cor text not null,
  updated_at timestamptz not null default now()
);

alter table public.rodas_aneis enable row level security;

drop policy if exists "aneis_leitura" on public.rodas_aneis;
create policy "aneis_leitura" on public.rodas_aneis for select to anon, authenticated using (true);
drop policy if exists "aneis_grava" on public.rodas_aneis;
create policy "aneis_grava" on public.rodas_aneis for all to authenticated using (true) with check (true);

grant select on public.rodas_aneis to anon;
grant select, insert, update, delete on public.rodas_aneis to authenticated;

-- Anéis do catálogo (cor da legenda). Não sobrescreve se já tiver sido mudado no site.
insert into public.rodas_aneis (medida, cor) values
  (56.6, 'azul'),
  (57.1, 'laranja'),
  (63.4, 'verde'),
  (64.1, 'preto')
on conflict (medida) do nothing;
