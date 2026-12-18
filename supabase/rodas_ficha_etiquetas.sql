-- Fichas tiradas das etiquetas das caixas (álbum de fotos de 19/10 a 03/12/2026).
-- Cubo e carga por modelo + aro + furação. Só preenche o que está vazio: ficha já preenchida fica como está.
-- Anel: cubo 72,6 aberto para o anel da etiqueta. Assentamento vem da ficha geral do modelo, quando existe.
-- Rodar uma vez no SQL Editor do Supabase.
insert into public.rodas_ficha (modelo, aro, furacao, cubo, cubo_tipo, aneis, carga_kg, assentamento) values
  ('C63', '15', '5X139,7', 93.1, 'especifico', null, 820, null),  -- 0 un · p03_0, p75_0, p77_0
  ('F1', '15', '4X100', 72.6, 'anel', '57,1', 450, null),  -- 4 un · p15_0, p24_0, p60_1
  ('K58', '17', '5X114,3', 60.1, 'especifico', null, 710, null),  -- 1 un · p55_1
  ('K58', '17', '5X120', 72.6, 'especifico', null, 710, null),  -- 1 un · p34_0
  ('K72', '15', '4X100', 72.6, 'anel', '57,1', 450, null),  -- 1 un · p74_0
  ('K72', '15', '5X100', 72.6, 'anel', '57,1', 450, null),  -- 1 un · p30_0
  ('K73', '18', '5X112', 72.6, 'anel', '57,1', 450, null),  -- 1 un · p19_0
  ('K76', '15', '4X100', 72.6, 'anel', '57,1', 450, null),  -- 3 un · p42_0
  ('K77', '18', '4X100', 72.6, 'anel', '57,1', 450, null),  -- 5 un · p14_0, p16_0, p70_1
  ('K77', '18', '5X100', 72.6, 'anel', '57,1', 450, null),  -- 5 un · p06_1, p10_1, p18_1, p52_1, p53_1, p76_0
  ('K77', '18', '5X105', 72.6, 'anel', '56,6', 560, null),  -- 3 un · p67_1
  ('K77', '18', '5X108', 72.6, 'anel', '63,4', 560, null),  -- 4 un · p23_1, p44_1, p59_0, p62_1, p75_1
  ('K77', '18', '5X110', 72.6, 'anel', '65,1', 560, null),  -- 3 un · p22_0, p31_2, p61_0
  ('K77', '18', '5X112', 72.6, 'anel', '57,1', 560, null),  -- 4 un · p04_1, p11_2, p30_1, p56_1, p73_1
  ('K77', '18', '5X114,3', 72.6, 'anel', '64,1', 560, null),  -- 3 un · p47_1
  ('M10', '14', '5X112', null, null, null, 450, null),  -- 2 un · p02_0, p74_1
  ('M10', '15', '5X114', null, null, null, 450, null),  -- 5 un · p43_0
  ('M10', '15', '5X114,3', null, null, null, 450, null),  -- 1 un · p43_0
  ('M15', '16', '5X114', 70.6, 'especifico', null, 975, null),  -- 2 un · p12_1
  ('M15', '16', '5X114,3', 70.6, 'especifico', null, 975, null),  -- 1 un · p12_1
  ('M16', '17', '5X100', 72.6, 'anel', '56,6', 450, null),  -- 1 un · p50_1
  ('M16', '17', '5X114', 72.6, 'anel', '64,1', 450, null),  -- 2 un · p55_0
  ('M17', '15', '4X100/108', 72.6, 'anel', '57,1', 450, null),  -- 2 un · p59_1
  ('M19', '15', '4X100/108', 72.6, 'anel', '57,1', 450, null),  -- 1 un · p35_1
  ('M2', '15', '4X98', 72.6, 'anel', '58,1', 560, null),  -- 1 un · p65_0
  ('M25', '15', '4X100', 72.6, 'anel', '57,1', 450, null),  -- 2 un · p48_0
  ('M25', '18', '5X100', 72.6, 'anel', '57,1', 560, null),  -- 4 un · p47_0
  ('M25', '18', '5X112', 72.6, 'anel', '57,1', 560, null),  -- 2 un · p26_1, p69_0
  ('M29', '18', '6X139,7', 106.1, 'especifico', null, 875, null),  -- 6 un · p22_1, p28_1, p32_0, p45_1
  ('M29', '18', '6X139', 106.1, 'especifico', null, 875, null),  -- 1 un · p22_1, p28_1, p32_0, p45_1
  ('M30', '18', '5X100', 72.6, 'anel', '57,1', 560, null),  -- 3 un · p07_0
  ('M30', '18', '5X108', 72.6, 'anel', '63,4', 560, null),  -- 5 un · p73_0
  ('M30', '20', '5X112', 72.6, 'anel', '57,1', 560, null),  -- 4 un · p17_1, p33_0, p67_0
  ('M31', '17', '6X139', 106.1, 'especifico', null, 875, null),  -- 1 un · p09_1, p13_0, p51_0
  ('M31', '17', '6X139,7', 106.1, 'especifico', null, 875, null),  -- 6 un · p09_1, p13_0, p51_0
  ('M33', '18', '5X110', 65.1, 'especifico', null, 875, null),  -- 1 un · p08_1, p69_1
  ('M33', '18', '6X139,7', 106.1, 'especifico', null, 875, null),  -- 6 un · p40_0
  ('M33', '18', '6X139', 106.1, 'especifico', null, 875, null),  -- 1 un · p40_0
  ('M35', '18', '6X139,7', null, null, null, 875, null),  -- 1 un · p21_0, p70_0
  ('M35', '18', '6X139', null, null, null, 875, null),  -- 1 un · p21_0, p70_0
  ('M37', '20', '5X110', 65.1, 'especifico', null, 875, null),  -- 2 un · p36_0
  ('M37', '20', '6X139,7', 106.1, 'especifico', null, 875, null),  -- 7 un · p40_1
  ('M37', '22', '5X108', 72.6, 'anel', '63,4', 615, null),  -- 4 un · p61_1
  ('M37', '22', '5X110', 65.1, 'especifico', null, 615, null),  -- 2 un · p31_0
  ('M37', '22', '6X139,7', 106.1, 'especifico', null, 875, null),  -- 5 un · p52_0
  ('M38', '15', '4X100', 72.6, 'anel', '57,1', 450, null),  -- 6 un · p46_1, p50_0
  ('M38', '15', '5X114', 72.6, 'anel', '64,1', 450, null),  -- 2 un · p63_0
  ('M41', '15', '4X108', 72.6, 'anel', '63,4', 450, null),  -- 2 un · p21_1, p27_1
  ('M41', '15', '4X98', 72.6, 'anel', '58,1', 450, null),  -- 1 un · p37_0
  ('M41', '18', '5X100', 72.6, 'anel', '57,1', 560, null),  -- 4 un · p53_0
  ('M41', '18', '5X105', 72.6, 'anel', '56,6', 560, null),  -- 3 un · p29_1
  ('M41', '18', '5X108', 72.6, 'anel', '63,4', 560, null),  -- 4 un · p11_0, p60_0
  ('M41', '18', '5X110', 72.6, 'anel', '65,1', 560, null),  -- 4 un · p06_0, p07_1, p19_1, p56_0, p57_1
  ('M41', '18', '5X112', 72.6, 'anel', '57,1', 560, null),  -- 9 un · p01_1, p32_1, p46_0, p54_0, p66_0
  ('M41', '18', '5X120', 72.6, 'especifico', null, 560, null),  -- 3 un · p16_1
  ('M43', '22', '5X108', 72.6, 'anel', '63,4', 615, null),  -- 4 un · p10_0, p11_1, p14_1, p31_1, p36_1
  ('M43', '22', '5X114', 72.6, 'anel', '64,1', 615, null),  -- 1 un · p09_0
  ('M43', '22', '5X114,3', 72.6, 'anel', '64,1', 615, null),  -- 2 un · p09_0
  ('M43', '22', '6X139,7', 106.1, 'especifico', null, 875, null),  -- 4 un · p02_1, p05_0, p05_1
  ('M5', '17', '5X110', 72.6, 'anel', '65,1', 450, null),  -- 1 un · p18_0
  ('R26', '14', '4X100', 56.6, 'especifico', null, 500, null),  -- 2 un · p34_2
  ('R42', '14', '4X100', 56.6, 'especifico', null, 500, null),  -- 1 un · p58_0
  ('R54', '18', '5X120', 72.6, 'especifico', null, 615, null),  -- 2 un · p71_0
  ('R74', '15', '4X100', 57.1, 'especifico', null, 450, null),  -- 1 un · p20_1, p41_1
  ('R93', '17', '4X100', 57.1, 'especifico', null, 450, null),  -- 2 un · p23_0
  ('S02', '16', '5X110', 58.1, 'especifico', null, 850, null),  -- 2 un · p03_1, p45_0
  ('S03', '17', '4X98', 58.1, 'especifico', null, 450, null),  -- 3 un · p72_0
  ('S04', '15', '4X100', 54.1, 'especifico', null, 450, null),  -- 1 un · p08_0, p77_1
  ('S18', '15', '4X100', 57.1, 'especifico', null, 450, null),  -- 2 un · p26_0
  ('S18', '17', '4X100', 57.1, 'especifico', null, 450, null),  -- 2 un · p48_1
  ('S18', '17', '5X112', 57.1, 'especifico', null, 800, null),  -- 2 un · p41_0
  ('S19', '15', '5X100', 72.6, 'anel', '57,1', 450, null),  -- 1 un · p24_1, p72_1
  ('S20', '15', '4X100', 54.1, 'especifico', null, 450, null),  -- 3 un · p33_1
  ('S21', '17', '4X100', 72.6, 'anel', '56,6', 450, null),  -- 3 un · p12_0
  ('S24', '17', '5X105', 56.5, 'especifico', null, 560, null),  -- 2 un · p44_0
  ('S29', '15', '4X98', 58.1, 'especifico', null, 560, null),  -- 1 un · p39_1
  ('S30', '18', '6X139', 100.1, 'especifico', null, 975, null),  -- 3 un · p76_1
  ('S31', '17', '6X139', 106.1, 'especifico', null, 975, null),  -- 1 un · p25_0
  ('S34', '16', '5X110', 65.1, 'especifico', null, 775, null),  -- 3 un · p17_0
  ('S36', '18', '6X139', 67.1, 'especifico', null, 975, null),  -- 1 un · p64_0
  ('S38', '15', '4X108', 65.1, 'especifico', null, 560, null),  -- 3 un · p63_1
  ('S39', '22', '6X139', 106.1, 'especifico', null, 975, null),  -- 1 un · p57_0
  ('S45', '18', '4X98', 72.6, 'anel', '58,1', 450, null),  -- 2 un · p37_1, p39_0, p49_0
  ('S47', '15', '4X100', 72.6, 'anel', '56,6', 450, null),  -- 1 un · p27_0, p38_1
  ('S48', '15', '5X100', 72.6, 'anel', '57,1', 450, null),  -- 1 un · p49_1
  ('S50', '17', '6X139,7', 93.1, 'especifico', null, 875, null),  -- 3 un · p04_0, p68_1
  ('S50', '18', '6X139', 93.1, 'especifico', null, 875, null),  -- 2 un · p15_1
  ('S50', '18', '6X139,7', 93.1, 'especifico', null, 875, null),  -- 1 un · p15_1
  ('S50', '20', '6X139', 93.1, 'especifico', null, 975, null),  -- 3 un · p13_1
  ('S53', '20', '6X139,7', 106.1, 'especifico', null, 975, null),  -- 1 un · p38_0
  ('S53', '20', '6X139', 106.1, 'especifico', null, 975, null),  -- 1 un · p38_0
  ('S57', '18', '6X139', 100.1, 'especifico', null, 875, null),  -- 2 un · p35_0
  ('S58', '20', '5X120', 65.1, 'especifico', null, 875, null),  -- 3 un · p29_0, p62_0
  ('S62', '17', '5X105', 56.6, 'especifico', null, 560, null),  -- 3 un · p42_1
  ('T1', '15', '4X130', 80.9, 'especifico', null, 690, null)  -- 0 un · p20_0, p65_1
on conflict (modelo, aro, furacao) do update set
  cubo = coalesce(public.rodas_ficha.cubo, excluded.cubo),
  cubo_tipo = coalesce(public.rodas_ficha.cubo_tipo, excluded.cubo_tipo),
  aneis = coalesce(public.rodas_ficha.aneis, excluded.aneis),
  carga_kg = coalesce(public.rodas_ficha.carga_kg, excluded.carga_kg),
  updated_at = now();
