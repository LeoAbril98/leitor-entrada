-- Ficha técnica dos pneus (toque na foto do pneu no Estoque), tirada do catálogo MKR.
-- Uma ficha por código do item. Todo mundo lê (inclusive a versão cliente); só quem entrou com login grava.
-- Rodar uma vez no SQL Editor do Supabase.
create table if not exists public.pneus_ficha (
  codigo text primary key,
  modelo text,                -- desenho: N-729, XR-611, RA1100...
  indice text,                -- índice de carga / velocidade: 98H WL, 112/110N WS
  carga text,                 -- carga máxima em kg (texto: o CW-20 tem 1120/1060)
  velocidade_kmh integer check (velocidade_kmh > 0),
  eficiencia text check (eficiencia ~ '^[A-G]$'),
  aderencia text check (aderencia ~ '^[A-G]$'),
  ruido_db integer check (ruido_db > 0),
  obs text,                   -- WL letra branca, WR faixa branca, XL, uso temporário...
  updated_at timestamptz not null default now()
);

alter table public.pneus_ficha enable row level security;

drop policy if exists "pneus_ficha_leitura" on public.pneus_ficha;
create policy "pneus_ficha_leitura" on public.pneus_ficha for select to anon, authenticated using (true);
drop policy if exists "pneus_ficha_grava" on public.pneus_ficha;
create policy "pneus_ficha_grava" on public.pneus_ficha for all to authenticated using (true) with check (true);

grant select on public.pneus_ficha to anon;
grant select, insert, update, delete on public.pneus_ficha to authenticated;

insert into public.pneus_ficha (codigo, modelo, indice, carga, velocidade_kmh, eficiencia, aderencia, ruido_db, obs) values
  ('LING000037',  'T010',      '99M',          '775',       130, null, null, null, 'Uso temporário · radial · largura 125 mm'),
  ('LEAO000002',  'T010',      '114M',         '1180',      130, null, null, null, 'Uso temporário · radial · largura 155 mm'),
  ('LING000038',  'Green-Max HP010', '75V XL', '387',       240, 'E',  'C',  71,   'Extra load'),
  ('ROADC000157', 'RA1100',    '85T',          '515',       190, 'D',  'D',  71,   'Extra load · letra branca'),
  ('ROADC000158', 'RA1100',    '107T XL',      '975',       190, 'D',  'D',  73,   'Extra load'),
  ('NA009',       'N-729',     '98H WL',       '710',       210, 'D',  'B',  71,   'Letra branca'),
  ('NA0010',      'N-729',     '102H WL',      '850',       210, 'D',  'B',  72,   'Letra branca'),
  ('NA000028',    'N-729',     '107H WL',      '975',       210, 'D',  'B',  72,   'Letra branca'),
  ('NA0011',      'N-729',     '108H WL',      '1000',      210, 'D',  'B',  72,   'Letra branca'),
  ('NA006',       'N-729',     '94H WL',       '710',       240, 'D',  'B',  71,   'Letra branca'),
  ('NA0000007',   'N-729',     '96H WL',       '710',       210, 'D',  'B',  71,   'Letra branca'),
  ('NA008',       'N-729',     '98H WL',       '710',       210, 'D',  'B',  71,   'Letra branca'),
  ('NA004',       'N-729',     '94H WL',       '615',       210, 'D',  'B',  71,   'Letra branca'),
  ('NA000007',    'N-605',     '98H WR',       '750',       210, 'E',  'C',  71,   'Faixa branca'),
  ('NA003',       'N-605',     '86S WR',       '530',       180, 'D',  'C',  70,   'Faixa branca'),
  ('NA001',       'XR-611',    '96V WL',       '710',       240, 'E',  'C',  71,   'Letra branca'),
  ('NA0002',      'XR-611',    '91H WL',       '615',       210, 'E',  'C',  71,   'Letra branca'),
  ('NA000026',    'CW-20',     '112/110N WS',  '1120/1060', 190, 'D',  'C',  72,   'NK Van · faixa branca'),
  ('NA0019',      'NA-1',      '98T WR',       '750',       190, 'C',  'B',  70,   'Faixa branca'),
  ('NA0001',      'RX-615',    '91H WL',       '615',       210, 'F',  'C',  69,   'Letra branca')
on conflict (codigo) do update set
  modelo = excluded.modelo, indice = excluded.indice, carga = excluded.carga,
  velocidade_kmh = excluded.velocidade_kmh, eficiencia = excluded.eficiencia,
  aderencia = excluded.aderencia, ruido_db = excluded.ruido_db, obs = excluded.obs, updated_at = now();
