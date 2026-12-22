import importlib.util
import sys
import types
import unittest
from pathlib import Path
from unittest.mock import Mock, patch


# Os testes nao precisam de navegador, credenciais ou acesso a rede.
dotenv = types.ModuleType('dotenv')
dotenv.load_dotenv = lambda *args, **kwargs: None
playwright = types.ModuleType('playwright.sync_api')
playwright.sync_playwright = Mock()
playwright.TimeoutError = TimeoutError
playwright.Error = RuntimeError
with patch.dict(sys.modules, {
    'dotenv': dotenv, 'requests': types.ModuleType('requests'),
    'playwright': types.ModuleType('playwright'), 'playwright.sync_api': playwright,
}):
    spec = importlib.util.spec_from_file_location(
        'robot', Path(__file__).with_name('atualizar_estoques_pr_sc.py'))
    robot = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(robot)


class StockTests(unittest.TestCase):
    def test_rgm961_separa_deposito_reservados_e_ignora_custo(self):
        import tempfile
        rec = lambda cod, dep, qtd, res='': (
            f'<record><det-material-a><![CDATA[{cod}]]></det-material-a>'
            f'<det-descricao><![CDATA[Roda {cod}]]></det-descricao>'
            f'<det-reservados><![CDATA[{res}]]></det-reservados>'
            f'<det-deposito><![CDATA[{dep}]]></det-deposito>'
            f'<det-quantidade><![CDATA[  {qtd},000]]></det-quantidade>'
            f'<det-prateleira><![CDATA[C2]]></det-prateleira>'
            f'<det-custo-unitario><![CDATA[89,19]]></det-custo-unitario></record>')
        xml = ('<?xml version="1.0" encoding="ISO-8859-1" ?><relatorio><header>'
               '<cab-empresa><![CDATA[MK]]></cab-empresa><cab-filial><![CDATA[PR]]></cab-filial></header><detail>'
               + rec('C9', 'ALMOX', 26) + rec('C9', 'DEF', 1)
               + rec('E55', 'ALMOX', 3, '2,000') + rec('E56', 'ALMOX', 21) + rec('E56', 'CONS', 2)
               + rec('X1', 'OUTRO', 5) + '</detail></relatorio>')
        with tempfile.NamedTemporaryFile('w', suffix='.xml', delete=False, encoding='latin-1') as f:
            f.write(xml)
        _, _, _, _, items = robot.parse_xml_items(Path(f.name))
        rows = {r['codigo']: r for r in robot.preparar_itens_filial(items, 'r.xml', 'SC')}
        self.assertEqual(set(rows), {'C9', 'E55', 'E56'})
        self.assertEqual((rows['C9']['quantidade'], rows['C9']['defeito']), (26, 1))
        self.assertEqual((rows['E55']['quantidade'], rows['E55']['reservado']), (3, 2))
        self.assertEqual((rows['E56']['quantidade'], rows['E56']['consignado']), (21, 2))
        self.assertFalse(any('custo' in k for r in rows.values() for k in r))

    def test_sgm428_sem_deposito_continua_total(self):
        import tempfile
        xml = ('<relatorio><header><cab-empresa><![CDATA[MK]]></cab-empresa></header><detail>'
               '<record><det-tot-codigo><![CDATA[50]]></det-tot-codigo></record>'
               '<record><det-produto><![CDATA[C9]]></det-produto><det-desc-produto><![CDATA[C9]]></det-desc-produto>'
               '<det-deposito><![CDATA[]]></det-deposito><det-qtde-reservada><![CDATA[ ]]></det-qtde-reservada>'
               '<det-qtde><![CDATA[27,000000]]></det-qtde><det-localizacao-1><![CDATA[23E]]></det-localizacao-1>'
               '<det-linha><![CDATA[C  ]]></det-linha></record>'
               '</detail></relatorio>')
        with tempfile.NamedTemporaryFile('w', suffix='.xml', delete=False) as f:
            f.write(xml)
        items = robot.parse_xml_items(Path(f.name))[4]
        self.assertEqual(items, [{'codigo': 'C9', 'descricao': 'C9', 'quantidade': 27, 'local': '23E', 'linha': 'C'}])

    def test_rgm961_pr_uma_linha_por_codigo(self):
        items = [
            {'codigo': 'C9', 'descricao': 'R', 'quantidade': 26, 'reservado': 0, 'defeito': 0, 'consignado': 0, 'local': 'C2'},
            {'codigo': 'C9', 'descricao': 'R', 'quantidade': 0, 'reservado': 0, 'defeito': 1, 'consignado': 0, 'local': ''},
        ]
        get = Mock(status_code=200)
        get.json.return_value = [{'id': 7}]
        with patch.object(robot, '_sb_headers', return_value={}), \
             patch.object(robot.requests, 'get', create=True, return_value=get), \
             patch.object(robot.requests, 'patch', create=True), \
             patch.object(robot, '_sb_delete_all_itens'), \
             patch.object(robot, '_sb_upsert_batch') as upsert:
            robot.enviar_para_supabase(('MK', 'PR', '', 'ALMOX'), items)
        rows = upsert.call_args[0][1]
        self.assertEqual(len(rows), 1)
        self.assertEqual((rows[0]['quantidade'], rows[0]['defeito'], rows[0]['local']), (26, 1, 'C2'))

    def test_normaliza_e_soma_codigos(self):
        rows = robot.preparar_itens_sc([
            {'codigo': ' ab ', 'descricao': 'Roda', 'quantidade': 2},
            {'codigo': 'AB', 'descricao': 'Roda', 'quantidade': 3},
        ], 'sc.xml')
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]['codigo'], 'AB')
        self.assertEqual(rows[0]['quantidade'], 5)

    def test_rejeita_vazio_e_negativo(self):
        with self.assertRaises(RuntimeError):
            robot.preparar_itens_sc([], 'sc.xml')
        with self.assertRaises(RuntimeError):
            robot.preparar_itens_sc([
                {'codigo': 'A', 'descricao': '', 'quantidade': -1}], 'sc.xml')
        with self.assertRaises(RuntimeError):
            robot.enviar_para_supabase(('', '', '', ''), [])

    def test_filiais_isoladas_e_zeram_ausentes(self):
        for origem in ('SC', 'CM'):
            with self.subTest(origem=origem):
                self.verificar_filial(origem)

    def verificar_filial(self, origem):
        page1 = Mock()
        page1.json.return_value = [{'codigo': 'A'}, {'codigo': 'B'}]
        page2 = Mock()
        page2.json.return_value = []
        with patch.object(robot, '_sb_headers', return_value={}), patch.object(
            robot.requests, 'get', create=True, side_effect=[page1, page2]
        ) as get, patch.object(robot, '_sb_upsert_batch') as upsert:
            result = robot.enviar_estoque_filial([
                {'codigo': 'A', 'descricao': 'Roda', 'quantidade': 4}], 'estoque.xml', origem)
            self.assertEqual(result['codigos_zerados'], 1)
            for call in get.call_args_list:
                self.assertTrue(call.args[0].endswith(f'/romaneio_estoque_{origem.lower()}'))
            for call in upsert.call_args_list:
                self.assertEqual(call.args[0], f'romaneio_estoque_{origem.lower()}')
            self.assertEqual(upsert.call_args_list[1].args[1][0]['quantidade'], 0)
            self.assertEqual(upsert.call_args_list[1].args[1][0]['codigo'], 'B')

    def test_falha_envio_nao_zera_ausentes(self):
        page1, page2 = Mock(), Mock()
        page1.json.return_value = [{'codigo': 'B'}]
        page2.json.return_value = []
        with patch.object(robot, '_sb_headers', return_value={}), patch.object(
            robot.requests, 'get', create=True, side_effect=[page1, page2]
        ), patch.object(robot, '_sb_upsert_batch', side_effect=RuntimeError('falha')) as upsert:
            with self.assertRaises(RuntimeError):
                robot.enviar_estoque_sc([
                    {'codigo': 'A', 'descricao': '', 'quantidade': 4}], 'sc.xml')
            self.assertEqual(upsert.call_count, 1)

    def test_sc_usa_empresa_e_arquivo_separados(self):
        with patch.object(robot, 'gerar_xml_e_baixar', return_value=Path('inventario_sc.xml')) as download, patch.object(
            robot, 'parse_xml_items', return_value=('MOLERI', '', '', '', [])
        ), patch.object(robot, 'enviar_estoque_sc', return_value={'itens': 1}):
            robot.pipeline_atualizar_sc()
            self.assertEqual(download.call_args.kwargs['empresa'], 'TREINAMENTO - MOLERI')
            self.assertEqual(download.call_args.kwargs['nome_arquivo'], 'inventario_sc.xml')
            self.assertEqual(download.call_args.kwargs['programa_id'], '#SGM428_000')

    def test_cm_usa_empresa_e_arquivo_separados(self):
        with patch.object(robot, 'gerar_xml_e_baixar', return_value=Path('inventario_cm.xml')) as download, patch.object(
            robot, 'parse_xml_items', return_value=('CM', '', '', '', [])
        ), patch.object(robot, 'enviar_estoque_cm', return_value={'itens': 1}) as send:
            robot.pipeline_atualizar_cm(headless=True)
            self.assertEqual(download.call_args.kwargs['empresa'], 'TREINAMENTO - CM')
            self.assertEqual(download.call_args.kwargs['usuario'], robot.CM_USUARIO)
            self.assertEqual(download.call_args.kwargs['senha'], robot.CM_SENHA)
            self.assertEqual(download.call_args.kwargs['nome_arquivo'], 'inventario_cm.xml')
            self.assertEqual(download.call_args.kwargs['programa_id'], '#SGM428_000')
            self.assertTrue(download.call_args.kwargs['headless'])
            send.assert_called_once_with([], Path('inventario_cm.xml'))

    def test_cm_rejeita_vazio_e_negativo_antes_de_enviar(self):
        for items in ([], [{'codigo': 'A', 'descricao': '', 'quantidade': -1}]):
            with patch.object(robot, '_sb_headers') as headers, self.assertRaises(RuntimeError):
                robot.enviar_estoque_cm(items, 'cm.xml')
            headers.assert_not_called()

    def test_falha_pr_ainda_tenta_sc_e_cm(self):
        with patch.object(robot, 'pipeline_atualizar', side_effect=RuntimeError('PR indisponivel')), patch.object(
            robot, 'pipeline_atualizar_sc', return_value={'itens': 2}
        ) as sc, patch.object(robot, 'pipeline_atualizar_cm', return_value={'itens': 3}) as cm, patch('builtins.print'):
            with self.assertRaisesRegex(RuntimeError, 'Estados concluidos: SC, CM'):
                robot.atualizar_estoques()
            sc.assert_called_once()
            cm.assert_called_once()

    def test_execucao_somente_cm(self):
        with patch.object(robot, 'pipeline_atualizar') as pr, patch.object(robot, 'pipeline_atualizar_sc') as sc, patch.object(
            robot, 'pipeline_atualizar_cm', return_value={'itens': 3}
        ), patch('builtins.print'):
            self.assertEqual(robot.atualizar_estoques('cm')['CM']['itens'], 3)
            pr.assert_not_called()
            sc.assert_not_called()

    def test_ambos_preserva_pr_e_sc_sem_cm(self):
        with patch.object(robot, 'pipeline_atualizar', return_value={'itens': 1}), patch.object(
            robot, 'pipeline_atualizar_sc', return_value={'itens': 2}
        ), patch.object(robot, 'pipeline_atualizar_cm') as cm, patch('builtins.print'):
            self.assertEqual(set(robot.atualizar_estoques('ambos')), {'PR', 'SC'})
            cm.assert_not_called()

    def test_execucao_somente_sc(self):
        with patch.object(robot, 'pipeline_atualizar') as pr, patch.object(
            robot, 'pipeline_atualizar_sc', return_value={'itens': 2}
        ), patch('builtins.print'):
            self.assertEqual(robot.atualizar_estoques('sc')['SC']['itens'], 2)
            pr.assert_not_called()


class CatalogoEReservasTests(unittest.TestCase):
    def test_sgm428_mantem_detalhe_do_ultimo_961(self):
        items = [{'codigo': 'A1', 'descricao': '', 'quantidade': 10, 'local': ''},
                 {'codigo': 'B2', 'descricao': '', 'quantidade': 3, 'local': ''},
                 {'codigo': 'C3', 'descricao': '', 'quantidade': 1, 'local': ''}]
        anteriores = {'A1': {'reservado': 4, 'defeito': 1, 'consignado': 2},
                      'C3': {'reservado': 0, 'defeito': 5, 'consignado': 0}}
        out = {i['codigo']: i for i in robot.aplicar_detalhe_anterior(items, anteriores)}
        self.assertEqual((out['A1']['quantidade'], out['A1']['reservado'], out['A1']['defeito'], out['A1']['consignado']), (7, 4, 1, 2))
        self.assertEqual((out['B2']['quantidade'], out['B2']['reservado']), (3, 0))
        # Defeito antigo maior que o total de agora: limita ao total
        self.assertEqual((out['C3']['quantidade'], out['C3']['defeito']), (0, 1))

    def test_961_so_com_estoque_zera_quem_nao_veio(self):
        atuais = {'A1': {'quantidade': 7, 'reservado': 4, 'defeito': 1, 'consignado': 2},
                  'B2': {'quantidade': 3, 'reservado': 0, 'defeito': 0, 'consignado': 0},
                  'D4': {'quantidade': 0, 'reservado': 0, 'defeito': 2, 'consignado': 0}}
        items_961 = [{'codigo': 'A1', 'descricao': '', 'local': '', 'quantidade': 8, 'reservado': 2, 'defeito': 0, 'consignado': 0},
                     {'codigo': 'A1', 'descricao': '', 'local': '', 'quantidade': 0, 'reservado': 0, 'defeito': 1, 'consignado': 0}]
        out = {l['codigo']: l for l in robot.detalhe_961(items_961, atuais)}
        self.assertEqual((out['A1']['quantidade'], out['A1']['reservado'], out['A1']['defeito']), (8, 2, 1))
        self.assertNotIn('B2', out)  # nada a mudar
        self.assertEqual((out['D4']['quantidade'], out['D4']['defeito']), (2, 0))

    def test_parse_catalogo_568(self):
        import tempfile
        csv_text = ('Produto;Descricao;Modelo;Aro;Acabamento;OFFSET;Quantidade;Preco;PrecoJogo;Qtde SC;Qtde Com Defeito;\n'
                    'C91540B410P       ;C9 15X4,0 4X100 ET-10 POLIDA ;C09 ;15X4 ;POLIDA ;-10 ;   28;   1.019,75;  4.079,00;  0;  ;\n'
                    'C91540G510P       ;C9 15X4,0 5X114 ET-10 POLIDA ;C09 ;15X4 ;POLIDA ;-10 ;    1;          ;          ;  0;  ;\n')
        with tempfile.NamedTemporaryFile('w', suffix='.csv', delete=False, encoding='latin-1') as f:
            f.write(csv_text)
        itens = {i['codigo']: i for i in robot.parse_catalogo_568(f.name)}
        self.assertEqual(set(itens), {'C91540B410P', 'C91540G510P'})
        self.assertEqual((itens['C91540B410P']['preco_unit'], itens['C91540B410P']['preco_jogo']), (1019.75, 4079.0))
        self.assertEqual(itens['C91540G510P']['preco_jogo'], 0)

    def test_roda_nova_so_entra_com_estoque_e_linha_do_catalogo(self):
        robot.NOVAS_COM_ESTOQUE.clear()
        robot.registrar_com_estoque([
            {'codigo': 'C1', 'descricao': 'C1', 'quantidade': 4, 'linha': 'C'},
            {'codigo': 'S2', 'descricao': 'S2', 'quantidade': 2, 'linha': 'S'},
            {'codigo': 'M3', 'descricao': 'M3', 'quantidade': 0, 'linha': 'M'},
            {'codigo': 'MOR4', 'descricao': 'MORGAN', 'quantidade': 8, 'linha': 'B'},
        ])
        self.assertEqual(set(robot.NOVAS_COM_ESTOQUE), {'C1', 'S2'})
        robot.NOVAS_COM_ESTOQUE.clear()

    def test_hora_do_catalogo_em_brasilia(self):
        from datetime import datetime, timezone
        self.assertTrue(robot.hora_do_catalogo(datetime(2026, 12, 22, 11, 5, tzinfo=timezone.utc)))   # 8h
        self.assertFalse(robot.hora_do_catalogo(datetime(2026, 12, 22, 12, 5, tzinfo=timezone.utc)))  # 9h
        self.assertTrue(robot.hora_do_catalogo(datetime(2026, 12, 22, 20, 5, tzinfo=timezone.utc)))   # 17h

    def test_falha_do_961_e_do_catalogo_nao_derruba_rodada(self):
        with patch.object(robot, 'pipeline_atualizar', return_value={'itens': 1}), patch.object(
            robot, 'pipeline_reservas_961', side_effect=RuntimeError('lento')
        ), patch.object(robot, 'pipeline_catalogo', side_effect=RuntimeError('lento')), patch.object(robot, 'enviar_novas_ao_catalogo', return_value=0), patch('builtins.print'):
            self.assertEqual(set(robot.atualizar_estoques('pr', catalogo='sim')), {'PR'})


if __name__ == '__main__':
    unittest.main()
