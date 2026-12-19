import { FINISH_NAMES } from './finishes';
import { hiddenFromStock, lineOf, StockWheel, systemModel } from './stockSearch';

/**
 * Relatório no mesmo formato do RGM568 do sistema (colunas de largura fixa separadas por ";"),
 * com os dados do site: acabamento padronizado, saldo PR e SC livres, preços e defeito do PR.
 */
const HEADER = 'Produto;Descricao;Modelo;Aro;Acabamento;OFFSET;Quantidade;Preco;PrecoJogo;Qtde SC;Qtde Com Defeito;';

const left = (text: string, width: number) => text.slice(0, width).padEnd(width, ' ');
const right = (text: string, width: number) => text.padStart(width, ' ');
const money = (n?: number) => n == null || !Number.isFinite(n) ? '' : n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function finishText(w: StockWheel) {
    const name = FINISH_NAMES[w.acabSigla];
    const base = !w.acabSigla || !name ? w.acabamento : w.acabSigla === 'P' || w.acabSigla === name ? name : `${w.acabSigla} (${name})`;
    return w.foraDeLinha ? `${base} F.L` : base;
}

/** Só as rodas MKR (sem pneus e sem outras marcas), na ordem do site, que é a do relatório */
export function buildReportCsv(wheels: StockWheel[]): string {
    const rows = wheels.filter(w => w.kind === 'roda' && lineOf(w) !== 'OUTRAS' && !hiddenFromStock(w)).map(w => {
        const defeito = w.extra?.PR?.d || 0;
        return [
            left(String(w.codigo).trim(), 18),
            left(w.descricao.trim(), 40),
            left(systemModel(w.model), 40),
            left(w.medida || w.aro, 40),
            left(finishText(w), 40),
            left(w.et, 40),
            right(String(w.qty.PR || 0), 11),
            right(money(w.preco?.unit), 14),
            right(money(w.preco?.jogo), 14),
            right(String(w.qty.SC || 0), 11),
            right(defeito ? money(defeito) : '', 14),
        ].join(';') + ';';
    });
    return [HEADER, ...rows].join('\n') + '\n';
}

export function downloadReportCsv(wheels: StockWheel[]) {
    const blob = new Blob([buildReportCsv(wheels)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ESTOQUE-MKR-${new Date().toLocaleDateString('sv-SE')}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
