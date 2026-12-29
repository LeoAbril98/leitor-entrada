import { useEffect, useState } from 'react';
import { getCloudDeletedRomaneioIds, getLastUpdate, getPendenciasInventory, getStockSnapshot, getSystemCatalog, supabase } from '../lib/supabase';

// Números do Início. Só leitura: nada aqui grava na nuvem.
// Ficam guardados no aparelho para aparecer na hora e também sem internet.
type Filial = 'PR' | 'SC' | 'SP';
export type Fabrica = 'mk' | 'moleri' | 'cm' | 'olimpo';
export interface HomeSummary {
    /** null = a filial não respondeu */
    estoque?: Record<Filial, number | null>;
    cargas?: { total: number; rodas: number };
    pendencias?: Record<Fabrica, number>;
    atualizado?: string;
    /** quando estoque e pendências foram buscados (são as consultas pesadas) */
    buscadoEm?: number;
}

const KEY = '@MK_HOME_RESUMO_v1';
const VALIDADE = 5 * 60 * 1000;

const readSaved = (): HomeSummary => {
    try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { return {}; }
};

async function loadEstoque(): Promise<HomeSummary['estoque']> {
    const [{ rows }, catalogo, { buildStockWheels, hiddenFromStock }] = await Promise.all([getStockSnapshot(), getSystemCatalog(), import('../utils/stockSearch')]);
    const codigo = (c: string) => String(c || '').trim().toUpperCase();
    const mapa = (f: Filial) => new Map(rows.map(r => [codigo(r.codigo), r[f]]));
    // Mesma leitura da tela Estoque: rodas livres do catálogo, sem pneus.
    const rodas = buildStockWheels(rows as any, { PR: mapa('PR'), SC: mapa('SC'), SP: mapa('SP') })
        .filter(w => w.kind === 'roda' && !hiddenFromStock(w) && (!catalogo || catalogo.has(codigo(w.codigo))));
    // SC e SP voltam zeradas quando a consulta falha; filial inteira em zero é tratada como sem resposta.
    const soma = (f: Filial) => rodas.reduce((t, w) => t + Math.max(0, w.qty[f]), 0) || null;
    return { PR: soma('PR'), SC: soma('SC'), SP: soma('SP') };
}

async function loadCargas(): Promise<HomeSummary['cargas']> {
    const [{ data, error }, apagadas] = await Promise.all([
        supabase.from('romaneios').select('id, total_pecas, data_atualizacao'),
        getCloudDeletedRomaneioIds(),
    ]);
    if (error || !data) throw error || new Error('sem resposta');
    const ativas = data.filter(r => {
        const apagada = apagadas[r.id];
        return !apagada || Date.parse(r.data_atualizacao || '') > apagada;
    });
    return { total: ativas.length, rodas: ativas.reduce((t, r) => t + (Number(r.total_pecas) || 0), 0) };
}

async function loadPendencias(): Promise<HomeSummary['pendencias']> {
    const itens = await getPendenciasInventory();
    if (!itens?.length) throw new Error('sem resposta');
    const soma = (f: Fabrica) => itens.reduce((t: number, i: any) => t + (Number(i[`pend_${f}`]) || 0), 0);
    return { mk: soma('mk'), moleri: soma('moleri'), cm: soma('cm'), olimpo: soma('olimpo') };
}

export function useHomeSummary() {
    const [summary, setSummary] = useState<HomeSummary>(readSaved);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let active = true;
        const patch = (parte: HomeSummary) => {
            const novo = { ...readSaved(), ...parte };
            try { localStorage.setItem(KEY, JSON.stringify(novo)); } catch { /* sem espaço: só não guarda */ }
            if (active) setSummary(novo);
        };
        // O que falhar fica com o último número guardado.
        const carregar = <T,>(p: Promise<T>, aplicar: (v: T) => void) =>
            p.then(v => { aplicar(v); return true; }).catch(e => { console.warn('Início: número indisponível', e); return false; });

        const jobs = [
            carregar(getLastUpdate(), v => { if (v?.date) patch({ atualizado: v.date }); }),
            carregar(loadCargas(), cargas => patch({ cargas })),
        ];
        const buscadoEm = readSaved().buscadoEm || 0;
        if (Date.now() - buscadoEm > VALIDADE) {
            const pesados = [
                carregar(loadEstoque(), estoque => {
                    if (!estoque || estoque.PR === null) throw new Error('sem resposta');
                    patch({ estoque });
                    // Filial sem resposta: tenta de novo na próxima abertura.
                    if (estoque.SC === null || estoque.SP === null) throw new Error('filial sem resposta');
                }),
                carregar(loadPendencias(), pendencias => patch({ pendencias })),
            ];
            jobs.push(...pesados);
            Promise.all(pesados).then(ok => { if (ok.every(Boolean)) patch({ buscadoEm: Date.now() }); });
        }
        Promise.all(jobs).then(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, []);

    return { summary, loading };
}

/** Bipes da contagem aberta hoje neste aparelho. */
export function bipesDeHoje(): { total: number; origem: string } | null {
    try {
        const hoje = new Date().toDateString();
        const lidos = JSON.parse(localStorage.getItem('@MK_SAVED_READINGS') || '[]') as { timestamp?: number }[];
        const total = lidos.filter(r => r.timestamp && new Date(r.timestamp).toDateString() === hoje).length;
        return total ? { total, origem: localStorage.getItem('@MK_SAVED_ORIGIN') || '' } : null;
    } catch { return null; }
}

/** "hoje, 16:16" ou "20/08, 16:16" */
export function dataCurta(value?: string | null): string | null {
    const d = value ? new Date(value) : null;
    if (!d || !Number.isFinite(d.getTime())) return null;
    const hora = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    const dia = d.toDateString() === new Date().toDateString() ? 'hoje' : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
    return `${dia}, ${hora}`;
}
