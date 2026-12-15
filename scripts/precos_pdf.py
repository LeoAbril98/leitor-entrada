"""Extrai as linhas do relatório "ESTOQUE RÉPLICAS PR E SC" (PDF do ERP) para JSON.

Uso: python scripts/precos_pdf.py "ESTOQUE RÉPLICAS PR E SC.pdf" saida.json
Depois: npx tsx scripts/importar-precos.mts saida.json  (gera src/data/precos.json)

Cada linha do PDF: MODELO ARO PCD ET ACABAMENTO PREÇO_UNIT PREÇO_JOGO QTDE QTDE
Ex.: C09 15X4 4X100 -10 POLIDA 1.019,75 4.079,00 30 0
Requer: pip install pypdf
"""
import json
import re
import sys

from pypdf import PdfReader

LINE = re.compile(
    r'^(\S+)\s+(\d{2}[xX][\d,.]+)\s+(\S+)\s+(-?\d+)\+?\s+(.+?)\s+'
    r'([\d.]+,\d{2})\s+([\d.]+,\d{2})\s+(-?\d+)\s+(-?\d+)$'
)


def money(text: str) -> float:
    return float(text.replace('.', '').replace(',', '.'))


def main(pdf_path: str, out_path: str) -> None:
    rows, skipped = [], []
    for page_no, page in enumerate(PdfReader(pdf_path).pages, start=1):
        for line in page.extract_text().splitlines():
            m = LINE.match(line.strip())
            if m:
                rows.append({
                    'page': page_no, 'model': m[1], 'medida': m[2].upper().rstrip(','),
                    'pcd': m[3].upper(), 'et': m[4], 'acab': m[5],
                    'unit': money(m[6]), 'jogo': money(m[7]),
                })
            elif re.match(r'^[A-Z]\S*\s+\d{2}[xX]', line):
                skipped.append(line)
    with open(out_path, 'w', encoding='utf-8') as f:
        json.dump(rows, f, ensure_ascii=False)
    print(f'{len(rows)} linhas lidas, {len(skipped)} ignoradas')
    for line in skipped[:10]:
        print('  ignorada:', line)


if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
