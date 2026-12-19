from dotenv import load_dotenv
import os
import re
import traceback
import argparse
from pathlib import Path
from datetime import datetime, timezone
import xml.etree.ElementTree as ET
import requests

load_dotenv(Path(__file__).resolve().with_name(".env"))

from playwright.sync_api import sync_playwright

# =========================
# MK (ENV)
# =========================
MK_LOGIN = os.getenv("MK_LOGIN", "http://mkrodas.ddns.net/web/view/app/ger/GER800V.php")
MK_EMPRESA = os.getenv("MK_EMPRESA", "TREINAMENTO - MKRODAS")
MK_USUARIO = os.getenv("MK_USUARIO", "LEO")
MK_SENHA = os.getenv("MK_SENHA", "")
SC_EMPRESA = os.getenv("MK_SC_EMPRESA", "TREINAMENTO - MOLERI")
SC_USUARIO = os.getenv("MK_SC_USUARIO", "LEO")
SC_SENHA = os.getenv("MK_SC_SENHA", "")
TBL_SC = "romaneio_estoque_sc"
CM_EMPRESA = os.getenv("MK_CM_EMPRESA", "TREINAMENTO - CM")
CM_USUARIO = os.getenv("MK_CM_USUARIO", "LEO")
CM_SENHA = os.getenv("MK_CM_SENHA", "")
TBL_CM = "romaneio_estoque_cm"

DOWNLOAD_DIR = Path(os.getenv("MK_DOWNLOAD_DIR", "/tmp" if os.name != 'nt' else str(Path.home() / "Downloads")))

# =========================
# Supabase (ENV)
# =========================
SUPABASE_URL = os.getenv("SUPABASE_URL", "").rstrip("/")
SUPABASE_SERVICE_ROLE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")
TBL_INV = os.getenv("SB_TBL_INV", "inventarios")
TBL_ITENS = os.getenv("SB_TBL_ITENS", "inventario_itens")
BATCH_SIZE = int(os.getenv("SB_BATCH_SIZE", "500"))

def _sb_headers():
    if not SUPABASE_URL or not SUPABASE_SERVICE_ROLE_KEY:
        raise RuntimeError("Faltou SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY (env).")
    return {
        "apikey": SUPABASE_SERVICE_ROLE_KEY,
        "Authorization": f"Bearer {SUPABASE_SERVICE_ROLE_KEY}",
        "Content-Type": "application/json",
    }

def _chunks(lst, n):
    for i in range(0, len(lst), n):
        yield lst[i:i+n]

# =========================
# 1) GERAR e BAIXAR XML
# =========================
def abrir_relatorio_estoque(page, programa_id="#SGM428_008", timeout=60000):
    cartao = page.locator(programa_id)
    cartao.wait_for(state="visible", timeout=timeout)
    cartao.click()
    iframe = page.frame_locator('iframe[name="iframe_tab2"]')
    iframe.get_by_role("textbox", name="Grupo", exact=True).wait_for(
        state="visible", timeout=timeout
    )
    return iframe


def gerar_xml_e_baixar(grupo_ini="050", grupo_fin="051", situacao="A", headless=False,
                      empresa=MK_EMPRESA, usuario=MK_USUARIO, senha=MK_SENHA,
                      nome_arquivo="inventario_pr.xml", programa_id="#SGM428_008",
                      marcar_obsoletos=False):
    if not senha:
        raise RuntimeError(f"Configure a senha no .env para {empresa}.")
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=headless, slow_mo=80)
        context = browser.new_context(ignore_https_errors=True, accept_downloads=True)
        page = context.new_page()
        page.set_default_timeout(60000)

        try:
            print("1) Fazendo login no MK...", flush=True)
            page.goto(MK_LOGIN, wait_until="domcontentloaded")
            
            page.get_by_text(empresa, exact=True).click()
            page.get_by_role("textbox", name="Usuário", exact=True).fill(usuario)
            page.get_by_role("textbox", name="Senha do Usuário").fill(senha)
            page.get_by_role("button", name="Acessar").click()

            print(f"2) Abrindo relatorio {programa_id.lstrip('#')}...", flush=True)
            iframe = abrir_relatorio_estoque(page, programa_id=programa_id)

            print(f"3) Preenchendo filtros (Grupo: {grupo_ini} a {grupo_fin}, Situação: {situacao or '-'})...", flush=True)
            iframe.get_by_role("textbox", name="Grupo", exact=True).click()
            iframe.get_by_role("textbox", name="Grupo", exact=True).fill(grupo_ini)
            
            iframe.get_by_title("Grupo Fin", exact=True).click()
            iframe.get_by_title("Grupo Fin", exact=True).fill(grupo_fin)
            
            if situacao:
                iframe.get_by_label("Situação Item - Ambos A -").select_option(situacao)
            if marcar_obsoletos:
                iframe.locator("label").filter(has_text="Imprime Itens Obsoletos?").locator("i").click()

            print("4) Clicando em Gerar e aguardando processamento...", flush=True)
            iframe.get_by_role("button", name="Gerar").click()

            print("5) Aguardando o relatório carregar e o link XML aparecer...", flush=True)
            link_xml = iframe.get_by_role("link", name="Download no formato XML")
            link_xml.wait_for(state="visible", timeout=300000)
            
            page.wait_for_timeout(2000)

            print("5.1) Acionando o link de Download XML...", flush=True)
            with page.expect_download(timeout=120000) as download_info:
                link_xml.click()
            
            download = download_info.value
            
            print(f"Nome original do arquivo gerado pelo MK: {download.suggested_filename}", flush=True)
            
            xml_path = DOWNLOAD_DIR / nome_arquivo
            xml_path.parent.mkdir(parents=True, exist_ok=True)
            download.save_as(str(xml_path))
            
            print(f"✅ Arquivo baixado com sucesso em: {xml_path}", flush=True)
            return xml_path

        finally:
            browser.close()

# =========================
# 2) PARSE XML
# =========================
def _get_text(el) -> str:
    if el is None or el.text is None:
        return ""
    return el.text.strip()

def parse_qty_br(qty_str: str) -> int:
    s = (qty_str or "").strip()
    if not s:
        return 0
    s = s.replace(".", "")
    if "," in s:
        s = s.split(",")[0]
    s = re.sub(r"[^\d-]", "", s)
    try:
        return int(s) if s else 0
    except:
        return 0

def parse_xml_items(xml_path: Path):
    try:
        tree = ET.parse(str(xml_path))
        root = tree.getroot()
    except Exception as e:
        print(f"❌ ERRO CRÍTICO AO LER O XML: {e}", flush=True)
        # Na nuvem os logs sao publicos: nao mostrar o conteudo do relatorio.
        if not os.getenv("GITHUB_ACTIONS"):
            with open(xml_path, 'r', encoding='utf-8', errors='ignore') as f:
                conteudo = f.read(500)
            print(f"⚠️ CONTEÚDO DO ARQUIVO BAIXADO:\n{conteudo}", flush=True)
        raise RuntimeError(f"Falha ao ler XML. Arquivo inválido ou corrompido.")

    header = root.find("header")
    empresa = _get_text(header.find("cab-empresa")) if header is not None else ""
    filial = _get_text(header.find("cab-filial")) if header is not None else ""
    equipe = "" 
    depositos_xml = "" 

    items = []
    detail = root.find("detail")
    if detail is None:
        return (empresa, filial, equipe, depositos_xml, items)

    records = detail.findall("record")
    return (empresa, filial, equipe, depositos_xml, parse_records(records))


def _campo(rec, *tags):
    """Primeiro campo preenchido entre os nomes possiveis (SGM428 ou RGM961)."""
    for tag in tags:
        valor = _get_text(rec.find(tag))
        if valor:
            return valor
    return ""


def _locais(rec):
    """Junta todas as prateleiras do item (RGM961 tem det-prateleira e det-prateleira2..6),
    sem repetir e ignorando as vazias (\"__________\")."""
    vistos = []
    tags = ["det-localizacao-1", "det-prateleira"] + [f"det-prateleira{n}" for n in range(2, 7)]
    for tag in tags:
        for parte in _get_text(rec.find(tag)).split(","):
            parte = parte.strip()
            if parte and not re.fullmatch(r"[-_ ]+", parte) and parte not in vistos:
                vistos.append(parte)
    return ", ".join(vistos)


# Deposito -> campo enviado ao Supabase (supabase/estoque_detalhes.sql).
# ALMOX = rodas boas (quantidade, ja inclui as reservadas); DEF = com defeito; CONS = consignado.
DEPOSITOS = {"ALMOX": "quantidade", "DEF": "defeito", "CONS": "consignado"}
CAMPOS_DETALHE = ("reservado", "defeito", "consignado")


def parse_records(records):
    """Le o SGM428 (det-produto, det-qtde...) e o RGM961 (det-material-a, det-quantidade...).
    Com o deposito preenchido, separa ALMOX/DEF/CONS e os reservados; com ele vazio,
    a quantidade e o total, como sempre foi. O custo dos relatorios nunca e lido."""
    linhas = []
    for rec in records:
        codigo = _campo(rec, "det-produto", "det-material-a")
        if not codigo:
            continue
        linhas.append({
            "codigo": codigo,
            "descricao": _campo(rec, "det-desc-produto", "det-descricao"),
            "quantidade": parse_qty_br(_campo(rec, "det-qtde", "det-quantidade")),
            "local": _locais(rec),
            "deposito": _campo(rec, "det-deposito").upper(),
            "reservado": parse_qty_br(_campo(rec, "det-qtde-reservada", "det-reservados")),
        })
    if not any(l["deposito"] for l in linhas):
        return [{k: l[k] for k in ("codigo", "descricao", "quantidade", "local")} for l in linhas]

    items, ignorados = [], set()
    for l in linhas:
        # Sem deposito = erro de cadastro no MK; conta como ALMOX (ex.: LING000037).
        campo = DEPOSITOS.get(l["deposito"] or "ALMOX")
        if not campo:
            ignorados.add(l["deposito"] or "(vazio)")
            continue
        item = {"codigo": l["codigo"], "descricao": l["descricao"], "local": l["local"],
                "quantidade": 0, "reservado": 0, "defeito": 0, "consignado": 0}
        item[campo] = l["quantidade"]
        if campo == "quantidade":
            item["reservado"] = l["reservado"]
        items.append(item)
    if ignorados:
        print(f"⚠️ Depositos ignorados: {', '.join(sorted(ignorados))}", flush=True)
    return items


def somar_por_codigo(items, origem):
    """Junta as linhas do mesmo codigo (o RGM961 traz uma por deposito)."""
    por_codigo = {}
    for item in items:
        codigo = item["codigo"].strip().upper()
        if not codigo:
            raise RuntimeError(f"Codigo {origem} vazio. Estoque anterior preservado.")
        campos = ("quantidade",) + tuple(c for c in CAMPOS_DETALHE if c in item)
        for campo in campos:
            if item[campo] < 0:
                raise RuntimeError(f"Quantidade {origem} negativa para {codigo}. Revise o XML.")
        atual = por_codigo.get(codigo)
        if atual is None:
            por_codigo[codigo] = {**item, "codigo": codigo}
            continue
        for campo in campos:
            atual[campo] = atual.get(campo, 0) + item[campo]
        if not atual.get("local") and item.get("local"):
            atual["local"] = item["local"]
    return list(por_codigo.values())

# =========================
# 3) ENVIAR SUPABASE
# =========================
def _sb_insert_one(table: str, payload: dict) -> dict:
    url = f"{SUPABASE_URL}/rest/v1/{table}"
    h = _sb_headers()
    h["Prefer"] = "return=representation"
    r = requests.post(url, headers=h, json=[payload], timeout=60)
    r.raise_for_status()
    data = r.json()
    if not data:
        raise RuntimeError("Supabase não retornou registro inserido.")
    return data[0]

def _sb_upsert_batch(table: str, rows: list[dict], on_conflict: str):
    if not rows:
        return
    url = f"{SUPABASE_URL}/rest/v1/{table}?on_conflict={on_conflict}"
    h = _sb_headers()
    h["Prefer"] = "resolution=merge-duplicates,return=minimal"
    r = requests.post(url, headers=h, json=rows, timeout=120)
    r.raise_for_status()

def _sb_delete_all_itens():
    # Apaga APENAS os itens da tabela inventario_itens usando um filtro válido no Supabase
    url = f"{SUPABASE_URL}/rest/v1/{TBL_ITENS}?inventario_id=not.is.null"
    h = _sb_headers()
    h["Prefer"] = "return=minimal"
    r = requests.delete(url, headers=h, timeout=60)
    if r.status_code >= 400 and r.status_code != 404:
        raise RuntimeError(f"Falha ao limpar itens antigos: {r.text}")

def enviar_para_supabase(meta, items):
    if not items:
        raise RuntimeError("XML PR sem itens. Estoque anterior preservado.")
    empresa, filial, equipe, depositos = meta
    criado_em = datetime.now(timezone.utc).isoformat()

    url_inv = f"{SUPABASE_URL}/rest/v1/{TBL_INV}"
    h = _sb_headers()
    h["Prefer"] = "return=representation"

    # Pega o inventário existente ou cria um se não houver nenhum
    r_busca = requests.get(f"{url_inv}?select=id&limit=1", headers=h, timeout=30)
    r_busca.raise_for_status()
    
    if r_busca.status_code < 400 and r_busca.json():
        inv_id = r_busca.json()[0]["id"]
        print(f"🔄 Reaproveitando inventário ID: {inv_id}", flush=True)
        # Atualiza a data do cabeçalho
        r_update = requests.patch(
            f"{url_inv}?id=eq.{inv_id}",
            headers=h,
            json={"criado_em": criado_em, "empresa": empresa, "filial": filial},
            timeout=30
        )
        r_update.raise_for_status()
    else:
        print("✨ Criando registro de inventário...", flush=True)
        inv_row = _sb_insert_one(
            TBL_INV,
            {
                "empresa": empresa,
                "filial": filial,
                "equipe": equipe,
                "depositos": depositos,
                "criado_em": criado_em,
            },
        )
        inv_id = inv_row["id"]

    # Limpa APENAS os itens antigos para evitar duplicação, mantendo o ID e as pendências intactas
    print("🧹 Limpando itens antigos de inventario_itens...", flush=True)
    _sb_delete_all_itens()

    # Prepara os novos itens vinculados ao mesmo ID (uma linha por codigo)
    rows = [
        {
            "inventario_id": inv_id,
            "codigo": it["codigo"],
            "descricao": it["descricao"],
            "quantidade": it["quantidade"],
            "local": it.get("local", ""),
            **{c: it[c] for c in CAMPOS_DETALHE if c in it},
        }
        for it in (somar_por_codigo(items, "PR") if any(c in it for it in items for c in CAMPOS_DETALHE) else items)
    ]

    # Insere os itens novos em lotes
    sent = 0
    for batch in _chunks(rows, BATCH_SIZE):
        _sb_upsert_batch(TBL_ITENS, batch, on_conflict="inventario_id,codigo")
        sent += len(batch)

    return inv_id, sent
# =========================
# PIPELINE COMPLETO
# =========================
def pipeline_atualizar(grupo_ini="050", grupo_fin="051", situacao=None, deposito="ALMOX", headless=False):
    try:
        # PR: relatorio RGM961 (atalho SGM961_005), marcando "Imprime Itens Obsoletos?".
        xml_path = gerar_xml_e_baixar(grupo_ini=grupo_ini, grupo_fin=grupo_fin, situacao=situacao, headless=headless,
                                      programa_id=os.getenv("MK_PR_PROGRAMA", "#SGM961_005"),
                                      marcar_obsoletos=True)
        
        print("6) Fazendo o parse do XML...", flush=True)
        empresa, filial, equipe, depositos_xml, items = parse_xml_items(xml_path)
        
        print("7) Enviando dados para o Supabase...", flush=True)
        inv_id, sent = enviar_para_supabase((empresa, filial, equipe, deposito), items)
        
        return {
            "inventario_id": inv_id,
            "itens": sent,
            "empresa": empresa,
            "filial": filial,
            "equipe": equipe,
            "depositos": deposito,
            "xml_path": str(xml_path),
        }
    except Exception as e:
        err_msg = traceback.format_exc()
        print(f"\n❌ ERRO DETALHADO NO PIPELINE:\n{err_msg}", flush=True)
        raise

def preparar_itens_filial(items, arquivo_origem, origem):
    if not items:
        raise RuntimeError(f"XML {origem} sem itens. Estoque anterior preservado.")
    detalhe = [c for c in CAMPOS_DETALHE if any(c in it for it in items)]
    return [
        {
            "codigo": it["codigo"], "descricao": it["descricao"],
            "quantidade": it["quantidade"], "arquivo_origem": arquivo_origem,
            **{c: it.get(c, 0) for c in detalhe},
        }
        for it in somar_por_codigo(items, origem)
    ]


def preparar_itens_sc(items, arquivo_origem):
    return preparar_itens_filial(items, arquivo_origem, "SC")


def enviar_estoque_filial(items, xml_path, origem):
    tabelas = {"SC": TBL_SC, "CM": TBL_CM}
    if origem not in tabelas:
        raise ValueError("Origem deve ser SC ou CM.")
    tabela = tabelas[origem]
    rows = preparar_itens_filial(items, Path(xml_path).name, origem)
    h = _sb_headers()
    # Leia todos os codigos anteriores antes de alterar qualquer saldo.
    anteriores = set()
    offset = 0
    while True:
        r = requests.get(
            f"{SUPABASE_URL}/rest/v1/{tabela}", headers=h,
            params={"select": "codigo", "order": "codigo", "offset": offset, "limit": 1000},
            timeout=60,
        )
        r.raise_for_status()
        page = r.json()
        anteriores.update(item["codigo"] for item in page)
        if not page:
            break
        offset += len(page)
    for batch in _chunks(rows, BATCH_SIZE):
        _sb_upsert_batch(tabela, batch, on_conflict="codigo")

    # Somente depois do envio, zere itens ausentes do novo relatorio.
    ausentes = sorted(anteriores - {row["codigo"] for row in rows})
    detalhe = {c: 0 for c in CAMPOS_DETALHE if rows and c in rows[0]}
    zeros = [
        {"codigo": codigo, "quantidade": 0, "arquivo_origem": Path(xml_path).name, **detalhe}
        for codigo in ausentes
    ]
    for batch in _chunks(zeros, BATCH_SIZE):
        _sb_upsert_batch(tabela, batch, on_conflict="codigo")
    return {"itens": len(rows), "codigos_zerados": len(zeros), "xml_path": str(xml_path)}


def enviar_estoque_sc(items, xml_path):
    return enviar_estoque_filial(items, xml_path, "SC")


def enviar_estoque_cm(items, xml_path):
    return enviar_estoque_filial(items, xml_path, "CM")


def pipeline_atualizar_sc(headless=False):
    xml_path = gerar_xml_e_baixar(
        headless=headless, empresa=SC_EMPRESA, usuario=SC_USUARIO,
        senha=SC_SENHA, nome_arquivo="inventario_sc.xml", programa_id="#SGM428_000",
    )
    empresa, filial, equipe, depositos, items = parse_xml_items(xml_path)
    resultado = enviar_estoque_sc(items, xml_path)
    resultado.update({"empresa": empresa, "filial": filial})
    return resultado


def pipeline_atualizar_cm(headless=False):
    xml_path = gerar_xml_e_baixar(
        headless=headless, empresa=CM_EMPRESA, usuario=CM_USUARIO,
        senha=CM_SENHA, nome_arquivo="inventario_cm.xml", programa_id="#SGM428_000",
    )
    empresa, filial, equipe, depositos, items = parse_xml_items(xml_path)
    resultado = enviar_estoque_cm(items, xml_path)
    resultado.update({"empresa": empresa, "filial": filial})
    return resultado


def atualizar_estoques(estado="todos", headless=False):
    if estado not in ("todos", "ambos", "pr", "sc", "cm"):
        raise ValueError("Estado deve ser todos, ambos, pr, sc ou cm.")
    if BATCH_SIZE <= 0:
        raise ValueError("SB_BATCH_SIZE deve ser maior que zero.")
    resultados = {}
    falhas = {}
    tarefas = {
        "PR": lambda: pipeline_atualizar(headless=headless),
        "SC": lambda: pipeline_atualizar_sc(headless=headless),
        "CM": lambda: pipeline_atualizar_cm(headless=headless),
    }
    for uf, tarefa in tarefas.items():
        if estado == "ambos" and uf == "CM":
            continue
        if estado not in ("todos", "ambos") and estado.upper() != uf:
            continue
        print(f"Atualizando estoque {uf}...", flush=True)
        for tentativa in (1, 2):
            try:
                resultados[uf] = tarefa()
                falhas.pop(uf, None)
                print(f"Estoque {uf} atualizado: {resultados[uf]['itens']} itens.", flush=True)
                break
            except Exception:
                falhas[uf] = traceback.format_exc()
                print(f"Falha no estoque {uf} (tentativa {tentativa}/2):\n{falhas[uf]}", flush=True)
    if falhas:
        raise RuntimeError(
            "Atualizacao incompleta. Estados com falha: " + ", ".join(falhas)
            + ". Estados concluidos: " + (", ".join(resultados) or "nenhum")
            + ". Execute novamente apenas o estado com falha."
        )
    return resultados


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Atualiza PR, SC e CM separadamente no Supabase.")
    parser.add_argument("--estado", choices=["todos", "ambos", "pr", "sc", "cm"], default="todos",
                        help="todos: PR + SC + CM (padrao); ambos: somente PR + SC")
    parser.add_argument("--headless", action="store_true")
    args = parser.parse_args()
    atualizar_estoques(estado=args.estado, headless=args.headless)
