import { StockItem } from '../types';
import { extractAcabamento, extractAro, extractET, extractFuracao, extractMedida, extractModel } from './wheelVariations';
import { FINISH_NAMES, finishFromCode, hasFL } from './finishes';
import { getModelAndFinish } from './photoUtils';
import ordemRelatorio from '../data/ordemRelatorio.json';

// Posição de cada código no relatório RGM568 (dez/2026); código novo fica sem posição
const REPORT_POS = new Map((ordemRelatorio as string[]).map((c, i) => [c, i]));
const reportPos = (codigo: string) => REPORT_POS.get(String(codigo).toUpperCase().trim()) ?? Infinity;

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
    acabamento: string;   // nome padrão (BLACK DIAMOND), pela sigla do código
    acabSigla: string;    // BD, HG, P… ('' se não reconheceu)
    foraDeLinha?: boolean; // "F.L" no fim da descrição
    qty: Record<StockState, number>;   // livres (sem as reservadas)
    total: number;
    extra?: Partial<Record<StockState, { r: number; d: number; c: number }>>; // reservadas, defeito, consignado
    search: string;
}

/**
 * Acabamento padronizado: a sigla do fim do código manda (ver finishes.ts); sem ela,
 * a sigla reconhecida na descrição; sem nenhuma, o texto depois do ET como veio.
 */
function finishOf(codigo: string, descricao: string, model: string) {
    const sigla = finishFromCode(codigo, model) || getModelAndFinish(descricao).finishAbbr;
    const raw = (descricao.match(/\bET\s*[+-]?\s*\d+\s+(.+)$/i)?.[1].trim() || extractAcabamento(descricao))
        .replace(/\s*\bF\.?\s?L\.?\*?\s*$/i, '').trim();
    // O "F.L" (fora de linha) vira etiqueta no card, não parte do nome
    return { sigla: FINISH_NAMES[sigla] ? sigla : '', name: FINISH_NAMES[sigla] || raw };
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
                pneu: tire.size, acabamento, acabSigla: '', qty, total, extra, search: `${search} ${normalize(acabamento)}`,
            });
            continue;
        }
        if (/^\s*PNEU/i.test(descricao)) continue;
        const aro = extractAro(descricao).replace('"', '');
        if (!aro) continue;
        const furacao = extractFuracao(descricao);
        const model = extractModel(descricao, item.codigo);
        const finish = finishOf(String(item.codigo || ''), descricao, model);
        wheels.push({
            kind: 'roda',
            codigo: item.codigo,
            descricao,
            model,
            aro,
            medida: extractMedida(descricao),
            et: extractET(descricao),
            furacao,
            furacaoKeys: splitFuracao(furacao),
            pneu: '',
            acabamento: finish.name,
            acabSigla: finish.sigla,
            foraDeLinha: hasFL(descricao),
            qty,
            total,
            extra,
            // Busca acha também pelo nome padrão e pela sigla (ex.: "black diamond" ou "bd")
            search: `${search} ${normalize(finish.name)} ${finish.sigla}${hasFL(descricao) ? ' FORA DE LINHA' : ''}`,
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
/** Rodas tiradas do Estoque (catálogo do cliente e da equipe) e do CSV */
export const CATALOG_HIDDEN = new Set([
    'F2501870S863HD', // F250 18X7 8X170 HD
    'F2502085S875HD', // F250 20X8,5 8X170 HD
    'F25022878170HD', // F250 22X8,7 8X170 HD
    'F841570499SD',   // F84 15X7 4X99 SD
]);

/** Ocultas do Estoque (cliente e equipe) e do CSV: os códigos acima, a GAÚCHA e as rodas brutas */
export const hiddenFromStock = (w: StockWheel) =>
    CATALOG_HIDDEN.has(String(w.codigo).toUpperCase().trim()) ||
    w.kind === 'roda' && (/^GAUCHA/i.test(w.model) || w.acabSigla === 'BRUTA' || /\bBRUTA\b/i.test(w.acabamento || ''));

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

/**
 * Ordem do relatório do sistema (RGM568): polidas da linha C primeiro, depois as linhas
 * (C E F G I M R S L K); em cada linha o modelo como o sistema grava (C09, G130 antes de G15),
 * a sigla do acabamento em ordem alfabética, aro, tala e, por fim, furação e ET como texto
 * (4X100 antes de 4X98, igual ao relatório).
 */
function lineRank(w: StockWheel) {
    const line = lineOf(w);
    if (line === 'POLIDAS') return w.model.startsWith('C') ? 0 : LINE_FILTERS.indexOf(w.model.match(/^([A-Z])\d/)?.[1] || 'OUTRAS');
    return LINE_FILTERS.indexOf(line);
}

const byText = (a: string, b: string) => a.localeCompare(b, 'pt-BR', { numeric: true });
// Como o relatório: caractere a caractere, sem tratar número como número
const byRaw = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const talaNumber = (medida: string) => Number(medida.split('X')[1]?.replace(',', '.').split('-')[0]) || 0;
// 'C9' → 'C09', como no cadastro
export const systemModel = (model: string) => model.toUpperCase().replace(/^([A-Z]+)(\d)(?!\d)/, '$10$2');

export function compareWheels(a: StockWheel, b: StockWheel) {
    if (a.kind === 'pneu' || b.kind === 'pneu') {
        return (a.kind === b.kind ? 0 : a.kind === 'roda' ? -1 : 1)
            || Number(a.aro) - Number(b.aro)
            || byText(a.pneu, b.pneu)
            || byText(a.descricao, b.descricao);
    }
    return lineRank(a) - lineRank(b)
        || byRaw(systemModel(a.model), systemModel(b.model))
        || byRaw(a.acabSigla || a.acabamento, b.acabSigla || b.acabamento)
        // Dentro do modelo e acabamento: a ordem exata do relatório; as que não estão nele vão por último
        || (reportPos(a.codigo) === reportPos(b.codigo) ? 0 : reportPos(a.codigo) < reportPos(b.codigo) ? -1 : 1)
        || Number(a.aro) - Number(b.aro)
        || talaNumber(a.medida) - talaNumber(b.medida)
        || byRaw(a.furacao, b.furacao)
        || byRaw(a.et, b.et)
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
        // "R15" = aro 15 (como no pneu); "R72" é o modelo R72, não vira o número 72
        const token = raw.replace(/^R(?=(1[2-9]|2[0-8])$)/, '').replace(/\*/g, 'X');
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
    return q.words.every(word => matchesWord(wheel, word));
}

/**
 * Modelo ou código ("R72", "M41", "M411560B4A32BDS"): o modelo começa com ele, ou alguma palavra
 * começa com ele — "R72" não acha um número 72 no meio de outro código.
 * Número solto ("72"): só no começo de uma palavra (ET, tala). Texto ("BLAC"): em qualquer lugar.
 */
function matchesWord(wheel: StockWheel, word: string) {
    if (/^[A-Z]+\d/.test(word)) {
        if (wheel.model && (wheel.model.startsWith(word) || systemModel(wheel.model).startsWith(word))) return true;
        return new RegExp(`(^|[^A-Z0-9])${escapeRe(word)}`).test(wheel.search);
    }
    if (/^\d/.test(word)) return new RegExp(`(^|[^0-9,])${escapeRe(word)}`).test(wheel.search);
    return wheel.search.includes(word);
}
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
