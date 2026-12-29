import { getPendenciasInventory, getStockSnapshot, getSystemCatalog, supabase } from './supabase';
import { buildStockWheels, hiddenFromStock, lineOf, type StockState } from '../utils/stockSearch';
import { romaneioOrigin } from '../utils/romaneioOrigin';

/** Números da entrada do admin. Só leitura; cada bloco falha sozinho (nunca vira zero por erro). */

export type FactoryKey = 'PR' | 'SC' | 'CM' | 'RS';
const PEND_COLUMN: Record<FactoryKey, string> = { PR: 'pend_mk', SC: 'pend_moleri', CM: 'pend_cm', RS: 'pend_olimpo' };
const FACTORIES = Object.keys(PEND_COLUMN) as FactoryKey[];

export interface BranchStock {
    uf: StockState; rodas: number; pneus: number; reservadas: number; defeito: number;
    /** null = a filial não respondeu ou nunca foi importada */
    updatedAt: string | null;
}
export interface EmptyWheel { codigo: string; descricao: string; foraDeLinha: boolean }
export interface StockSummary { branches: BranchStock[]; modelos: number; zeradas: EmptyWheel[]; complete: boolean }
export interface PendencySummary {
    total: number; itens: number; updatedAt: string | null;
    byFactory: { key: FactoryKey; pecas: number }[];
    byCode: Map<string, number>;
}
export interface RecentOrder { id: string; origem: string; carga: string; data: string; pecas: number; modelos: number }
export interface LoadSummary { id: string; numero: string; titulo: string; origem: string; pecas: number; conferido: number; percent: number; concluido: boolean }

const codeKey = (code: unknown) => String(code || '').trim().toUpperCase();

/** Data em que o inventário ligado a esta tabela foi gravado. */
async function inventoryDate(table: 'inventario_itens' | 'pendencias_estoque'): Promise<string | null> {
    const { data } = await supabase.from(table).select('inventario_id').not('inventario_id', 'is', null).limit(1);
    const id = data?.[0]?.inventario_id;
    if (!id) return null;
    const { data: inv } = await supabase.from('inventarios').select('criado_em').eq('id', id).limit(1);
    return inv?.[0]?.criado_em ?? null;
}

async function branchDate(table: 'romaneio_estoque_sc' | 'romaneio_estoque_cm'): Promise<string | null> {
    const { data } = await supabase.from(table).select('atualizado_em').order('atualizado_em', { ascending: false }).limit(1);
    return data?.[0]?.atualizado_em ?? null;
}

export async function getStockSummary(): Promise<StockSummary> {
    const [{ rows }, catalog, pr, sc, sp] = await Promise.all([
        getStockSnapshot(), getSystemCatalog(),
        inventoryDate('inventario_itens'), branchDate('romaneio_estoque_sc'), branchDate('romaneio_estoque_cm'),
    ]);
    if (!rows.length) throw new Error('Estoque vazio');
    const map = (uf: StockState) => new Map(rows.map(r => [codeKey(r.codigo), r[uf]]));
    const all = buildStockWheels(rows as any, { PR: map('PR'), SC: map('SC'), SP: map('SP') });
    // Mesmos filtros da tela de Estoque, para os números baterem
    const rodas = all.filter(w => w.kind === 'roda' && lineOf(w) !== 'OUTRAS' && !hiddenFromStock(w)
        && (!catalog || catalog.has(codeKey(w.codigo))));
    const pneus = all.filter(w => w.kind === 'pneu');
    const dates: Record<StockState, string | null> = { PR: pr, SC: sc, SP: sp };
    const branches = (['PR', 'SC', 'SP'] as const).map(uf => ({
        uf,
        rodas: rodas.reduce((n, w) => n + w.qty[uf], 0),
        pneus: pneus.reduce((n, w) => n + w.qty[uf], 0),
        reservadas: rodas.reduce((n, w) => n + (w.extra?.[uf]?.r || 0), 0),
        defeito: rodas.reduce((n, w) => n + (w.extra?.[uf]?.d || 0), 0),
        updatedAt: dates[uf],
    }));
    return {
        branches,
        modelos: rodas.length,
        zeradas: rodas.filter(w => w.total === 0)
            .map(w => ({ codigo: codeKey(w.codigo), descricao: w.descricao, foraDeLinha: !!w.foraDeLinha })),
        complete: branches.every(b => b.updatedAt),
    };
}

export async function getPendencySummary(): Promise<PendencySummary> {
    const [rows, updatedAt] = await Promise.all([getPendenciasInventory(), inventoryDate('pendencias_estoque')]);
    if (!rows) throw new Error('Pendências indisponíveis');
    const byCode = new Map<string, number>();
    const totals: Record<FactoryKey, number> = { PR: 0, SC: 0, CM: 0, RS: 0 };
    for (const row of rows as Record<string, unknown>[]) {
        let sum = 0;
        for (const key of FACTORIES) {
            const pecas = Math.max(0, Number(row[PEND_COLUMN[key]]) || 0);
            totals[key] += pecas;
            sum += pecas;
        }
        if (sum) byCode.set(codeKey(row.codigo), (byCode.get(codeKey(row.codigo)) || 0) + sum);
    }
    return {
        total: FACTORIES.reduce((n, k) => n + totals[k], 0), itens: byCode.size, updatedAt, byCode,
        byFactory: FACTORIES.map(key => ({ key, pecas: totals[key] })),
    };
}

export async function getRecentOrders(limit = 5): Promise<RecentOrder[]> {
    const { data, error } = await supabase.from('pedidos_romaneio')
        .select('id, origem, carga_numero, itens, data_criacao').order('data_criacao', { ascending: false }).limit(limit);
    if (error) throw error;
    return (data || []).map(row => {
        const itens = (Array.isArray(row.itens) ? row.itens : []).filter((i: any) => Number(i?.quantidade) > 0);
        return {
            id: row.id, origem: row.origem, carga: row.carga_numero, data: row.data_criacao,
            modelos: itens.length, pecas: itens.reduce((n: number, i: any) => n + Number(i.quantidade), 0),
        };
    });
}

export async function getLoads(): Promise<LoadSummary[]> {
    const { data, error } = await supabase.from('romaneios')
        .select('id, numero, titulo, tipo, status, total_pecas, total_conferido').order('data_atualizacao', { ascending: false });
    if (error) throw error;
    return (data || []).map(row => {
        const pecas = Number(row.total_pecas) || 0, conferido = Number(row.total_conferido) || 0;
        const percent = pecas ? Math.min(100, Math.round(conferido / pecas * 100)) : 0;
        return {
            id: row.id, numero: row.numero, titulo: row.titulo || '', origem: romaneioOrigin(row),
            pecas, conferido, percent, concluido: row.status === 'concluido' || (pecas > 0 && conferido >= pecas),
        };
    });
}
