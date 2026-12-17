-- Detalhe do estoque por filial: reservadas, com defeito (depósito DEF) e em consignado (depósito CONS).
-- quantidade continua sendo o saldo do ALMOX (já inclui as reservadas);
-- o site mostra como livres: quantidade - reservado.
-- Rodar uma vez no SQL Editor do Supabase. Pode rodar de novo sem problema.
alter table public.inventario_itens    add column if not exists reservado  integer not null default 0;
alter table public.inventario_itens    add column if not exists defeito    integer not null default 0;
alter table public.inventario_itens    add column if not exists consignado integer not null default 0;
alter table public.romaneio_estoque_sc add column if not exists reservado  integer not null default 0;
alter table public.romaneio_estoque_sc add column if not exists defeito    integer not null default 0;
alter table public.romaneio_estoque_sc add column if not exists consignado integer not null default 0;
alter table public.romaneio_estoque_cm add column if not exists reservado  integer not null default 0;
alter table public.romaneio_estoque_cm add column if not exists defeito    integer not null default 0;
alter table public.romaneio_estoque_cm add column if not exists consignado integer not null default 0;
