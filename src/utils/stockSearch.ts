import { StockItem } from '../types';
import { extractAcabamento, extractAro, extractET, extractFuracao, extractMedida, extractModel } from './wheelVariations';

export type StockState = 'PR' | 'SC' | 'SP';
export type StockKind = 'roda' | 'pneu';

export interface StockWheel {
    kind: StockKind;
    codigo: string;
    descricao: string;
    model: string;
    aro: string;          // '14'
    medida: string;       // '14X6'
    et: string;
    furacao: string;      // como aparece: '4X100/108'
    furacaoKeys: string[]; // ['4X100', '4X108'] para o filtro
    pneu: string;         // pneus: '175/80'
    preco?: { unit: number; jogo: number }; // admin (item_precos) ou PDF "Estoque réplicas"
    precoManual?: boolean;
    acabamento: string;
    qty: Record<StockState, number>;   // livres (sem as reservadas)
    total: number;
    extra?: Partial<Record<StockState, { r: number; d: number; c: number }>>; // reservadas, defeito, consignado
    search: string;
}

const normalize = (text: string) =>
    text.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();

// Descrição de pneu vem cortada do sistema ("LETRAS BRAN"): completa o que dá para ler.
const fixTireText = (text: string) => text
    .replace(/\bLETRAS?\s+BRAN[A-Z]*\b\.?/g, 'LETRAS BRANCAS')
    .replace(/\s+/g, ' ').trim();

// '5X114,3' e '5X114.3' viram '5X114', para quem digita só 5x114.
const furacaoKey = (furos: string, pcd: string) => `${furos}X${pcd.split(/[.,]/)[0]}`;

export function splitFuracao(furacao: string): string[] {
    const match = furacao.match(/^([3-8])X(.+)$/);
    if (!match) return [];
    return match[2].split('/').filter(Boolean).map(pcd => furacaoKey(match[1], pcd));
}

export function buildStockWheels(
    inventory: StockItem[],
    maps: Record<StockState, Map<string, number>>,
    manualPrices: Record<string, { unit: number; jogo: number }> = {},
    pdfPrices: Record<string, { unit: number; jogo: number }> = {}
): StockWheel[] {
    const wheels: StockWheel[] = [];
    for (const item of inventory) {
        const descricao = item.descricao || '';
        const code = String(item.codigo || '').trim().toUpperCase();
        const qty = {
            PR: maps.PR.get(code) ?? 0,
            SC: maps.SC.get(code) ?? 0,
            SP: maps.SP.get(code) ?? 0,
        };
        const total = Math.max(0, qty.PR) + Math.max(0, qty.SC) + Math.max(0, qty.SP);
        const extra = (item as { extra?: StockWheel['extra'] }).extra;
        const search = normalize(`${item.codigo} ${descricao}`);

        const tire = parseTire(descricao);
        if (tire) {
            const acabamento = fixTireText(tire.rest);
            wheels.push({
                kind: 'pneu', codigo: item.codigo, descricao,
                model: `${tire.size} R${tire.aro}`,
                aro: tire.aro, medida: `${tire.size} R${tire.aro}`, et: '', furacao: '', furacaoKeys: [],
                pneu: tire.size, acabamento, qty, total, extra, search: `${search} ${normalize(acabamento)}`,
            });
            continue;
        }
        if (/^\s*PNEU/i.test(descricao)) continue;
        const aro = extractAro(descricao).replace('"', '');
        if (!aro) continue;
        const furacao = extractFuracao(descricao);
        wheels.push({
            kind: 'roda',
            codigo: item.codigo,
            descricao,
            model: extractModel(descricao, item.codigo),
            aro,
            medida: extractMedida(descricao),
            et: extractET(descricao),
            furacao,
            furacaoKeys: splitFuracao(furacao),
            pneu: '',
            // O que vem depois do ET é o acabamento por extenso; se não houver ET, usa o reconhecido.
            acabamento: descricao.match(/\bET\s*[+-]?\s*\d+\s+(.+)$/i)?.[1].trim() || extractAcabamento(descricao),
            qty,
            total,
            extra,
            search,
        });
    }
    // Preço do admin vale por cima do importado do PDF.
    for (const w of wheels) {
        const manual = manualPrices[w.codigo];
        const p = pdfPrices[w.codigo];
        if (manual) { w.preco = manual; w.precoManual = true; }
        else if (p) w.preco = p;
    }
    return wheels.sort(compareWheels);
}

/**
 * Pneus: "PNEU 175/80R13 86S N-605", "PNEU AUTO T125/80R17", "PNEU 215/60R 14" ou "22 265 30 ZR22 97W".
 * Devolve a medida (175/80), o aro e o resto da descrição (carga, linha, faixa).
 */
export function parseTire(descricao: string) {
    const upper = normalize(descricao).replace(/\s+/g, ' ').trim();
    const m = upper.match(/\b[A-Z]?(\d{3})\/(\d{2})\s*Z?R\s*(\d{2})\b/)
        || (/^(?:PNEU\s+)?(?:1[2-9]|2[0-8])\s/.test(upper) ? upper.match(/\b(\d{3})\s(\d{2})\s+Z?R(\d{2})\b/) : null);
    if (!m) return null;
    const rest = upper.slice((m.index ?? 0) + m[0].length)
        .replace(/^\s*/, '').trim();
    return { size: `${m[1]}/${m[2]}`, aro: m[3], rest };
}

// Mesma ordem do relatório "Estoque sem preço": polidas primeiro,
// depois as linhas C, E, F, G, I, M, R, S, L, K e por fim as demais marcas.
export const LINE_ORDER = ['C', 'E', 'F', 'G', 'I', 'M', 'R', 'S', 'L', 'K'];

export const LINE_FILTERS = ['POLIDAS', ...LINE_ORDER, 'OUTRAS'];

/** Linha da roda no relatório: 'POLIDAS', a letra da linha (C, E…) ou 'OUTRAS'. */
export function lineOf(w: StockWheel) {
    if (/POLID/.test(normalize(w.acabamento))) return 'POLIDAS';
    const line = w.model.match(/^([A-Z])\d/)?.[1];
    return line && LINE_ORDER.includes(line) ? line : 'OUTRAS';
}

export const lineLabel = (l: string) => l === 'POLIDAS' ? 'Polidas' : l === 'OUTRAS' ? 'Outras marcas' : `Linha ${l}`;

// Nome do modelo como deve aparecer (o sistema grava sem acento)
const MODEL_NAMES: Record<string, string> = { GAUCHA: 'GAÚCHA' };
export const modelName = (model: string) => MODEL_NAMES[model] ?? model;

function lineRank(w: StockWheel) {
    return LINE_FILTERS.indexOf(lineOf(w));
}

const byText = (a: string, b: string) => a.localeCompare(b, 'pt-BR', { numeric: true });
const talaNumber = (medida: string) => Number(medida.split('X')[1]?.replace(',', '.').split('-')[0]) || 0;

export function compareWheels(a: StockWheel, b: StockWheel) {
    if (a.kind === 'pneu' || b.kind === 'pneu') {
        return (a.kind === b.kind ? 0 : a.kind === 'roda' ? -1 : 1)
            || Number(a.aro) - Number(b.aro)
            || byText(a.pneu, b.pneu)
            || byText(a.descricao, b.descricao);
    }
    return lineRank(a) - lineRank(b)
        || byText(a.model, b.model)
        || byText(a.acabamento, b.acabamento)
        || Number(a.aro) - Number(b.aro)
        || talaNumber(a.medida) - talaNumber(b.medida)
        || byText(a.furacao, b.furacao)
        || (Number(a.et) || 0) - (Number(b.et) || 0)
        || byText(a.codigo, b.codigo);
}

export interface ParsedQuery {
    aros: string[];
    furacoes: string[];
    medidas: string[];
    pneus: string[];
    words: string[];
}

/**
 * Entende buscas como "14 15 4x100", "14 4x100 4x108" ou "aro 15 5x114 preto".
 * Números de 12 a 28 são aro, NxNNN é furação, 15x6 é medida; o resto é texto livre.
 */
export function parseStockQuery(query: string): ParsedQuery {
    const parsed: ParsedQuery = { aros: [], furacoes: [], medidas: [], pneus: [], words: [] };
    const tokens = normalize(query).replace(/["”']/g, ' ').split(/[\s;]+/).filter(Boolean);
    for (const raw of tokens) {
        const token = raw.replace(/^R(?=\d{2}$)/, '').replace(/\*/g, 'X');
        if (token === 'ARO' || token === ',') continue;
        if (/^(1[2-9]|2[0-8])$/.test(token)) { parsed.aros.push(token); continue; }
        const pneu = token.match(/^(\d{3})\/(\d{2})(?:Z?R(\d{2}))?$/);
        if (pneu) { parsed.pneus.push(`${pneu[1]}/${pneu[2]}`); if (pneu[3]) parsed.aros.push(pneu[3]); continue; }
        const fura = token.match(/^([3-8])X(\d{2,3}(?:[.,]\d+)?(?:\/\d{2,3}(?:[.,]\d+)?)*)$/);
        if (fura) { parsed.furacoes.push(...splitFuracao(`${fura[1]}X${fura[2]}`)); continue; }
        const medida = token.match(/^(1[2-9]|2[0-8])X(\d{1,2}(?:[.,]\d)?)$/);
        if (medida) { parsed.medidas.push(`${medida[1]}X${medida[2].replace('.', ',').replace(/,0$/, '')}`); continue; }
        parsed.words.push(token);
    }
    return parsed;
}

export function matchesStockQuery(wheel: StockWheel, q: ParsedQuery, extraAros: string[], extraFuras: string[]) {
    const aros = [...q.aros, ...extraAros];
    const furas = wheel.kind === 'roda' ? [...q.furacoes, ...extraFuras] : [];
    const pneus = wheel.kind === 'pneu' ? [...q.pneus, ...extraFuras] : q.pneus;
    // Aro e medida somam: "14 15x6" mostra todo aro 14 e as 15x6.
    if (aros.length || q.medidas.length) {
        const byAro = aros.includes(wheel.aro);
        const byMedida = q.medidas.includes(wheel.medida.replace('.', ','));
        if (!byAro && !byMedida) return false;
    }
    if (furas.length && !wheel.furacaoKeys.some(key => furas.includes(key))) return false;
    if (pneus.length && !pneus.includes(wheel.pneu)) return false;
    return q.words.every(word => wheel.search.includes(word));
}
