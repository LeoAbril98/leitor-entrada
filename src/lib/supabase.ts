/// <reference types="vite/client" />
import { createClient } from '@supabase/supabase-js'
import { romaneioOrigin } from '../utils/romaneioOrigin';

export const clearLocalInventoryCache = () => {
    localStorage.removeItem('@MK_INVENTORY_CACHE');
    localStorage.removeItem('@MK_INVENTORY_LAST_SYNC');
    localStorage.removeItem('inventory_cache');
    window.location.reload();
};

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || ''
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || ''

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  global: {
    headers: {
      'Cache-Control': 'no-cache',
      'Pragma': 'no-cache',
    },
  },
})

// Toggle para Banco de Dados Local (CSV + LocalStorage) para desenvolvimento
export const USE_LOCAL_DB = false; // Forçado para testes finais em Cloud

// Importações dinâmicas/condicionais para evitar carregar localDb se não necessário
// Nota: Em Vite, import.meta.env é substituído em tempo de build, permitindo Tree Shaking
import * as localDb from './localDb';

export async function getInventory() {
  let allData: any[] = []
  let hasMore = true
  let page = 0
  const pageSize = 1000

  // The PostgREST API limits single queries to 1000 rows by default.
  // We need to paginate to get all items.
  try {
    if (USE_LOCAL_DB) {
      return await localDb.getLocalInventory();
    }

    // Sabe quantas linhas são e baixa todas as páginas ao mesmo tempo (antes: uma depois da outra)
    const { count, error: countError } = await supabase
      .from('inventario_itens')
      .select('*', { count: 'exact', head: true });
    if (!countError && count != null) {
      const pages = Math.max(1, Math.ceil(count / pageSize));
      const results = await Promise.all(Array.from({ length: pages }, (_, p) =>
        supabase.from('inventario_itens').select('*').order('id').range(p * pageSize, (p + 1) * pageSize - 1)
      ));
      for (const { data, error } of results) {
        if (error) throw error;
        allData.push(...(data || []));
      }
      // Se entrou linha nova entre a contagem e as páginas, busca o resto
      page = pages;
      hasMore = allData.length === pages * pageSize;
    }

    while (hasMore) {
      const { data, error } = await supabase
        .from('inventario_itens')
        .select('*')
        .order('id')
        .range(page * pageSize, (page + 1) * pageSize - 1)

      if (error) {
        throw error;
      }

      if (data && data.length > 0) {
        allData = [...allData, ...data]
        page++
        hasMore = data.length === pageSize
      } else {
        hasMore = false
      }
    }

    const mapped = mapData(allData);
    // Salvar cache local para modo offline
    localStorage.setItem('@MK_INVENTORY_CACHE', JSON.stringify(mapped));
    localStorage.setItem('@MK_INVENTORY_LAST_SYNC', new Date().toISOString());
    return mapped;

  } catch (error: any) {
    console.warn('Erro ao buscar inventário online (Supabase). Tentando cache local...', error);
    
    // Tentar carregar do cache offline
    const cached = localStorage.getItem('@MK_INVENTORY_CACHE');
    if (cached) {
      try {
        return JSON.parse(cached);
      } catch (e) {
        console.error('Cache local corrompido.');
        return [];
      }
    }
    
    return [];
  }
}

function mapData(data: any[]) {
  return data.map(item => {
    let localFormatado = String(item.local || '').trim();
    
    // Se for vazio ou contiver sequências de traços ou underscores
    if (!localFormatado || /^[-_]+$/.test(localFormatado)) {
      localFormatado = 'Sem local';
    }

    const qtd = Number(item.quantidade) || 0;
    const estMk = Number(item.est_mk) || 0;
    const estMoleri = Number(item.est_moleri) || 0;
    const estSc = Number(item.est_sc ?? item.est_moleri ?? 0) || 0;
    const estPr = Number(item.est_pr ?? item.est_mk ?? qtd) || 0;

    return {
      codigo: String(item.codigo || '').trim(),
      descricao: String(item.descricao || 'Sem descrição').trim(),
      local: localFormatado,
      quantidade: qtd,
      est_mk: estMk,
      est_moleri: estMoleri,
      est_cm: Number(item.est_cm) || 0,
      est_olimpo: Number(item.est_olimpo) || 0,
      est_pr: estPr,
      est_sc: estSc,
      inventario_id: item.inventario_id ? String(item.inventario_id) : undefined
    };
  })
}

/** Busca a tabela inteira pedindo 4 páginas de 1000 de uma vez (em vez de uma por vez). */
async function fetchAllPages<T>(table: string, columns: string, orderBy: string): Promise<T[]> {
  const PAGE = 1000, BATCH = 4;
  const rows: T[] = [];
  for (let first = 0; ; first += BATCH) {
    const pages = await Promise.all(Array.from({ length: BATCH }, (_, i) =>
      supabase.from(table).select(columns).order(orderBy)
        .range((first + i) * PAGE, (first + i + 1) * PAGE - 1)));
    for (const { data, error } of pages) {
      if (error) throw error;
      rows.push(...((data || []) as T[]));
    }
    if ((pages[BATCH - 1].data?.length ?? 0) < PAGE) return rows;
  }
}

/** Reservadas (r), com defeito (d) e em consignado (c) de uma filial (supabase/estoque_detalhes.sql). */
export type StockExtra = { r: number; d: number; c: number };
/** PR/SC/SP = rodas livres (saldo do ALMOX menos as reservadas). */
export interface StockSnapshotRow {
  codigo: string; descricao: string; PR: number; SC: number; SP: number;
  extra?: Partial<Record<'PR' | 'SC' | 'SP', StockExtra>>;
}

/**
 * Leitura rápida para a página de Estoque: só as colunas usadas e as três filiais em paralelo.
 * PR = saldo da Localização (inventario_itens), SC e SP = estoque do romaneio.
 */
export async function getStockSnapshot(): Promise<{ rows: StockSnapshotRow[]; updatedAt: string | null }> {
  type Row = { codigo: string; descricao?: string; quantidade: number; atualizado_em?: string; reservado?: number; defeito?: number; consignado?: number };
  // Com as colunas de detalhe quando já existem; senão, como antes.
  const withExtra = (table: string, columns: string, orderBy: string) =>
    fetchAllPages<Row>(table, `${columns}, reservado, defeito, consignado`, orderBy)
      .catch(() => fetchAllPages<Row>(table, columns, orderBy));
  const [pr, sc, sp, prDate] = await Promise.all([
    withExtra('inventario_itens', 'codigo, descricao, quantidade', 'id'),
    withExtra('romaneio_estoque_sc', 'codigo, quantidade, atualizado_em', 'codigo').catch(() => [] as Row[]),
    withExtra('romaneio_estoque_cm', 'codigo, quantidade, atualizado_em', 'codigo').catch(() => [] as Row[]),
    supabase.from('inventarios').select('criado_em').order('criado_em', { ascending: false }).limit(1)
      .then(({ data }) => data?.[0]?.criado_em as string | undefined, () => undefined),
  ]);
  // Data de cada filial = a atualização mais recente dela; o aviso usa a mais antiga das três.
  const latest = (rows: Row[]) => rows.reduce<number>((m, r) => Math.max(m, Date.parse(r.atualizado_em || '') || 0), 0);
  const dates = [Date.parse(prDate || '') || 0, latest(sc), latest(sp)].filter(Boolean);
  const updatedAt = dates.length ? new Date(Math.min(...dates)).toISOString() : null;
  const key = (r: Row) => String(r.codigo || '').trim().toUpperCase();
  const free = (r?: Row) => r ? Math.max(0, (Number(r.quantidade) || 0) - (Number(r.reservado) || 0)) : 0;
  const extraOf = (r?: Row): StockExtra | undefined => {
    const e = { r: Number(r?.reservado) || 0, d: Number(r?.defeito) || 0, c: Number(r?.consignado) || 0 };
    return e.r || e.d || e.c ? e : undefined;
  };
  const scMap = new Map(sc.map(r => [key(r), r])), spMap = new Map(sp.map(r => [key(r), r]));
  const rows = pr.map(r => {
    const code = key(r), s = scMap.get(code), p = spMap.get(code);
    const extra = Object.fromEntries(([['PR', r], ['SC', s], ['SP', p]] as const)
      .map(([k, row]) => [k, extraOf(row)]).filter(([, e]) => e));
    return {
      codigo: r.codigo, descricao: r.descricao || '', PR: free(r), SC: free(s), SP: free(p),
      ...(Object.keys(extra).length ? { extra } : {}),
    };
  });
  return { rows, updatedAt };
}

/**
 * Busca inventário mapeando estoques separados para Paraná (PR) e Santa Catarina (SC)
 */
export async function getInventoryWithStateStock(): Promise<{
  inventory: import('../types').StockItem[];
  prMap: Map<string, number>;
  scMap: Map<string, number>;
  scStockAvailable: boolean;
  stockUpdatedPR: string | null;
  stockUpdatedSC: string | null;
  cmMap: Map<string, number>;
  cmStockAvailable: boolean;
  stockUpdatedCM: string | null;
}> {
  const inv = await getInventory();
  const prMap = new Map<string, number>();
  const scMap = new Map<string, number>();
  let stockUpdatedPR: string | null = null;
  let stockUpdatedSC: string | null = null;
  const cmMap = new Map<string, number>();
  let cmStockAvailable = false;
  let stockUpdatedCM: string | null = null;
  try {
    const ids = [...new Set((inv || []).map(item => item.inventario_id).filter((id): id is string => !!id))];
    if (ids.length) {
      const { data, error } = await supabase.from('inventarios').select('criado_em')
        .in('id', ids).order('criado_em', { ascending: false }).limit(1);
      if (!error) stockUpdatedPR = data?.[0]?.criado_em || null;
    }
  } catch (error) { console.warn('Data do estoque PR indisponivel:', error); }

  if (inv && Array.isArray(inv)) {
    inv.forEach((it: any) => {
      const code = String(it.codigo || '').trim().toUpperCase();
      if (!code) return;

      // Mesmo saldo exibido em Localizacao, atualizado pelo inventario MK.
      prMap.set(code, Number(it.quantidade) || 0);
    });
  }

  try {
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await supabase.from('romaneio_estoque_cm')
        .select('codigo, quantidade, atualizado_em').order('codigo').range(offset, offset + 999);
      if (error) throw error;
      data?.forEach(item => {
        const code = String(item.codigo || '').trim().toUpperCase();
        if (code) cmMap.set(code, Number(item.quantidade) || 0);
        if (item.atualizado_em && Number.isFinite(Date.parse(item.atualizado_em)) &&
          (!stockUpdatedCM || Date.parse(item.atualizado_em) > Date.parse(stockUpdatedCM))) stockUpdatedCM = item.atualizado_em;
      });
      if (!data || data.length < 1000) break;
    }
    cmStockAvailable = true;
  } catch (error) {
    console.warn('Estoque CM do romaneio indisponivel:', error);
    cmMap.clear(); stockUpdatedCM = null;
  }
  try {
    const pageSize = 1000;
    for (let page = 0; ; page++) {
      const { data, error } = await supabase
        .from('romaneio_estoque_sc')
        .select('codigo, quantidade, atualizado_em')
        .order('codigo')
        .range(page * pageSize, (page + 1) * pageSize - 1);
      if (error) throw error;
      data?.forEach(item => {
        const code = String(item.codigo || '').trim().toUpperCase();
        if (code) scMap.set(code, Number(item.quantidade) || 0);
        if (item.atualizado_em && Number.isFinite(Date.parse(item.atualizado_em)) &&
          (!stockUpdatedSC || Date.parse(item.atualizado_em) > Date.parse(stockUpdatedSC))) {
          stockUpdatedSC = item.atualizado_em;
        }
      });
      if (!data || data.length < pageSize) break;
    }
    return { inventory: inv || [], prMap, scMap, scStockAvailable: true, stockUpdatedPR, stockUpdatedSC, cmMap, cmStockAvailable, stockUpdatedCM };
  } catch (error) {
    console.warn('Estoque SC do romaneio indisponivel:', error);
    return { inventory: inv || [], prMap, scMap: new Map<string, number>(), scStockAvailable: false, stockUpdatedPR, stockUpdatedSC: null, cmMap, cmStockAvailable, stockUpdatedCM };
  }
}

/**
 * Busca o estoque exclusivo das PENDÊNCIAS (carregado via Excel)
 */
export async function getPendenciasInventory() {
  const pageSize = 1000;

  try {
    if (USE_LOCAL_DB) {
      console.log('Modo Desenvolvimento: Carregando inventário do CSV local...');
      return await localDb.getLocalPendenciasInventory();
    }

    // Carregar tabelas em paralelo para otimizar o carregamento e evitar gargalo de rede no iPad
    const fetchPendenciasEstoque = async () => {
      let allData: any[] = [];
      let hasMore = true;
      let page = 0;
      while (hasMore) {
        const { data, error } = await supabase
          .from('pendencias_estoque')
          .select('*')
          .range(page * pageSize, (page + 1) * pageSize - 1);

        if (error) throw error;
        if (data && data.length > 0) {
          allData = [...allData, ...data];
          page++;
          hasMore = data.length === pageSize;
        } else {
          hasMore = false;
        }
      }
      return allData;
    };

    const [allData, baseRows] = await Promise.all([
      fetchPendenciasEstoque(),
      getPendenciaCompletaBaseRows()
    ]);

    if (baseRows && baseRows.length > 0) {
      const stockByCode = new Map(allData.map((item) => [String(item.codigo || '').trim(), item]));

      return baseRows.map((row: any) => {
        const codigo = String(row.codigo || '').trim();
        const stockRow = stockByCode.get(codigo) || {};

        return {
          codigo,
          descricao: String(row.descricao || stockRow.descricao || '').trim(),
          local: row.ordem_origem === 'temporaria' ? 'TEMPORARIA' : (stockRow.local || 'SISTEMA'),
          quantidade: Number(stockRow.quantidade) || 0,
          est_mk: Number(stockRow.est_mk) || 0,
          pend_mk: Number(stockRow.pend_mk) || 0,
          est_moleri: Number(stockRow.est_moleri) || 0,
          pend_moleri: Number(stockRow.pend_moleri) || 0,
          est_cm: Number(stockRow.est_cm) || 0,
          pend_cm: Number(stockRow.pend_cm) || 0,
          est_olimpo: Number(stockRow.est_olimpo) || 0,
          pend_olimpo: Number(stockRow.pend_olimpo) || 0,
          preco: Number(row.custo ?? stockRow.preco) || 0
        };
      });
    }

    return allData;
  } catch (error) {
    console.warn('Erro ao buscar estoque de pendências:', error);
    return null; // Retorna null em vez de [] para sinalizar falha no carregamento
  }
}

/**
 * Sincroniza o estoque das PENDÊNCIAS em tabela separada
 */
export async function syncPendenciasToCloud(data: import('../types').StockItem[], fileName: string) {
  try {
    if (USE_LOCAL_DB) {
      console.log('Modo Desenvolvimento: Simulando sucesso no sync cloud...');
      return true;
    }

    // 1. Criar cabeçalho para registro de data e nome do arquivo
    const { data: invData, error: invError } = await supabase
      .from('inventarios')
      .insert({ 
        criado_em: new Date().toISOString()
      })
      .select('id')
      .single();

    if (invError) throw invError;
    const inventario_id = invData.id;

    // 2. Recriar APENAS a tabela de pendências (o robô fica em outra tabela)
    await supabase.from('pendencias_estoque').delete().neq('codigo', 'dummy_val');

    // 3. Batch insert
    const batchSize = 500;
    for (let i = 0; i < data.length; i += batchSize) {
      const batch = data.slice(i, i + batchSize).map(item => ({
        codigo: item.codigo,
        descricao: item.descricao,
        local: item.fixa === false ? 'TEMPORARIA' : item.local,
        quantidade: item.quantidade || 0,
        est_mk: item.est_mk || 0,
        pend_mk: item.pend_mk || 0,
        est_moleri: item.est_moleri || 0,
        pend_moleri: item.pend_moleri || 0,
        est_cm: item.est_cm || 0,
        pend_cm: item.pend_cm || 0,
        est_olimpo: item.est_olimpo || 0,
        pend_olimpo: item.pend_olimpo || 0,
        preco: item.preco || 0,
        inventario_id: inventario_id
      }));

      const { error } = await supabase
        .from('pendencias_estoque')
        .insert(batch);

      if (error) throw error;
    }
    return true;
  } catch (error) {
    console.error('Erro sync pendências:', error);
    throw error;
  }
}

export async function clearPendenciasInventory() {
  try {
    localStorage.removeItem('inventory_cache');

    if (USE_LOCAL_DB) {
      return true;
    }

    const { error: pendenciasError } = await supabase
      .from('pendencias_estoque')
      .delete()
      .eq('local', 'TEMPORARIA');

    if (pendenciasError) throw pendenciasError;

    const { error: completaError } = await supabase
      .from('pendencia_completa_base_fixa')
      .delete()
      .eq('ordem_origem', 'temporaria');

    if (completaError) throw completaError;
    return true;
  } catch (error) {
    console.error('Erro ao limpar rodas temporárias de pendências:', error);
    return false;
  }
}

export interface PendenciaCompletaBaseRow {
  codigo: string;
  descricao: string;
  custo?: number | null;
  ordem?: number | null;
  ordem_origem?: string | null;
  fixa?: boolean | null;
}

export async function getPendenciaCompletaBaseRows(): Promise<PendenciaCompletaBaseRow[]> {
  if (USE_LOCAL_DB) return [];

  try {
    let allData: PendenciaCompletaBaseRow[] = [];
    let hasMore = true;
    let page = 0;
    const pageSize = 1000;

    while (hasMore) {
      const { data, error } = await supabase
        .from('pendencia_completa_base_fixa')
        .select('codigo, descricao, custo, ordem, ordem_origem')
        .order('ordem', { ascending: true })
        .range(page * pageSize, (page + 1) * pageSize - 1);

      if (error) throw error;

      if (data && data.length > 0) {
        allData = [...allData, ...data];
        page++;
        hasMore = data.length === pageSize;
      } else {
        hasMore = false;
      }
    }

    return allData;
  } catch (error) {
    console.error('Erro ao buscar base fixa da Pendência Completa:', error);
    return [];
  }
}

export async function savePendenciaCompletaBaseRows(rows: PendenciaCompletaBaseRow[]) {
  if (USE_LOCAL_DB) return true;

  try {
    const seenCodes = new Set<string>();
    const payload: any[] = [];
    rows
      .filter((row) => row.codigo && row.descricao)
      .forEach((row, index) => {
        const codigo = String(row.codigo).trim();
        if (seenCodes.has(codigo)) return;
        seenCodes.add(codigo);
        payload.push({
          codigo,
          descricao: String(row.descricao).trim(),
          custo: Number(row.custo) || 0,
          ordem: Number(row.ordem ?? index),
          ordem_origem: row.ordem_origem || (row.fixa === false ? 'temporaria' : 'fixa'),
          updated_at: new Date().toISOString()
        });
      });

    const { error: deleteError } = await supabase
      .from('pendencia_completa_base_fixa')
      .delete()
      .neq('codigo', '__dummy__');

    if (deleteError) throw deleteError;
    if (payload.length === 0) return true;

    const batchSize = 500;
    for (let i = 0; i < payload.length; i += batchSize) {
      const batch = payload.slice(i, i + batchSize);
      const { error } = await supabase
        .from('pendencia_completa_base_fixa')
        .upsert(batch, { onConflict: 'codigo' });

      if (error) throw error;
    }

    return true;
  } catch (error) {
    console.error('Erro ao salvar base fixa da Pendência Completa:', error);
    return false;
  }
}

export async function clearAllPedidosFabrica() {
  try {
    if (USE_LOCAL_DB) {
      return await localDb.clearLocalPedidosFabrica();
    }

    const { error } = await supabase
      .from('pedidos_fabrica')
      .delete()
      .neq('codigo', 'dummy');

    if (error) {
      console.error('Erro ao limpar pedidos de fábrica:', error.message);
      throw error;
    }
  } catch (error) {
    console.error('Erro crítico ao limpar pedidos de fábrica:', error);
    throw error;
  }
}

export async function getLastUpdate(): Promise<{ date: string, fileName?: string } | null> {
  try {
    if (USE_LOCAL_DB) {
      const date = await localDb.getLocalLastUpdate();
      return { date };
    }

    const { data, error } = await supabase
      .from('inventarios')
      .select('criado_em')
      .order('criado_em', { ascending: false })
      .limit(1);
    
    if (error) {
        console.warn('Erro ao buscar última atualização (Supabase Pode não existir a tabela/coluna):', error);
        return null;
    }
    
    if (!data || data.length === 0) return null;

    return { 
        date: data[0].criado_em
    };
  } catch (error) {
    console.error('Erro ao buscar última atualização do inventário (Supabase):', error);
    return null;
  }
}

export async function loadPedidosFabrica() {
  try {
    if (USE_LOCAL_DB) {
      return await localDb.loadLocalPedidosFabrica();
    }

    const { data, error } = await supabase
      .from('pedidos_fabrica')
      .select('codigo, factory, quantidade')

    if (error) throw error;
    
    return data || [];
  } catch (error) {
    console.error('Erro ao buscar pedidos do Supabase:', error);
    return [];
  }
}

export async function upsertPedidoFabrica(codigo: string, factory: string, quantidade: number) {
  try {
    if (USE_LOCAL_DB) {
      return await localDb.upsertLocalPedidoFabrica(codigo, factory, quantidade);
    }

    const { error } = await supabase
      .from('pedidos_fabrica')
      .upsert(
        { 
          codigo: String(codigo).trim(), 
          factory, 
          quantidade, 
          updated_at: new Date().toISOString() 
        },
        { onConflict: 'codigo, factory' }
      )

    if (error) {
      console.error('Erro detalhado do Supabase:', error.message, error.details, error.hint);
      throw error;
    }
    return true;
  } catch (error: any) {
    console.error('Falha ao sincronizar com a nuvem:', error);
    return false;
  }
}

export async function archiveAndClearPedidos(
  metadata?: { 
    tags?: Record<string, string[]>, 
    sketches?: Record<string, string>, 
    audios?: Record<string, string>,
    inventorySnapshot?: any[]
  }
) {
  try {
    if (USE_LOCAL_DB) {
      return await localDb.archiveAndClearLocalPedidos(metadata);
    }

    const factories = [
      { name: 'MK', estoqueKey: 'est_mk', pendenciaKey: 'pend_mk' },
      { name: 'MOLERI', estoqueKey: 'est_moleri', pendenciaKey: 'pend_moleri' },
      { name: 'CM', estoqueKey: 'est_cm', pendenciaKey: 'pend_cm' },
      { name: 'OLIMPO', estoqueKey: 'est_olimpo', pendenciaKey: 'pend_olimpo' }
    ];

    // 1. Buscar dados atuais
    const { data: currentData, error: fetchError } = await supabase
      .from('pedidos_fabrica')
      .select('codigo, factory, quantidade')

    if (fetchError) throw fetchError;

    // 2. Buscar descrições, preços, estoque e pendência para o histórico
    const { data: cloudStockData } = await supabase
      .from('pendencias_estoque')
      .select('codigo, descricao, preco, quantidade, est_mk, pend_mk, est_moleri, pend_moleri, est_cm, pend_cm, est_olimpo, pend_olimpo');
    const stockData = metadata?.inventorySnapshot || cloudStockData || [];

    if ((!currentData || currentData.length === 0) && (!stockData || stockData.length === 0)) return true;

    const stockMap = new Map<string, any>(stockData?.map(s => [String(s.codigo).trim(), s]) || []);
    const orderMap = new Map<string, number>(
      currentData?.map(item => [`${String(item.codigo).trim()}__${String(item.factory).trim()}`, Number(item.quantidade) || 0]) || []
    );
    const codesToArchive = new Set<string>([
      ...(currentData?.map(item => String(item.codigo).trim()) || []),
      ...(stockData?.map(item => String(item.codigo).trim()) || [])
    ]);

    // 3. Preparar dados para o histórico com metadados
    const now = new Date();
    const batchName = `Semana de ${now.toLocaleDateString('pt-BR')} ${now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
    const historyData = Array.from(codesToArchive).flatMap(codigo => {
      const details = stockMap.get(codigo);

      return factories
        .map(factory => {
          const estoque = Number(details?.[factory.estoqueKey] ?? (factory.name === 'MK' ? details?.quantidade : 0)) || 0;
          const pendencia = Number(details?.[factory.pendenciaKey]) || 0;
          const quantidade = orderMap.get(`${codigo}__${factory.name}`) || 0;

          const baseItem = {
            codigo,
            descricao: details?.descricao || 'N/A',
            preco: details?.preco || 0,
            lote_nome: batchName,
            arquivado_em: new Date().toISOString(),
            tags: metadata?.tags?.[codigo] || null,
            sketch_data: metadata?.sketches?.[codigo] || null,
            audio_data: metadata?.audios?.[codigo] || null
          };

          return [
            { ...baseItem, factory: factory.name, quantidade },
            { ...baseItem, factory: `${factory.name}_ESTOQUE`, quantidade: estoque },
            { ...baseItem, factory: `${factory.name}_PENDENCIA`, quantidade: pendencia }
          ];
        })
        .flat()
        .filter(item => item.quantidade > 0 || item.tags || item.sketch_data || item.audio_data);
    });

    if (historyData.length === 0) return true;

    // 3. Inserir no histórico
    const { error: historyError } = await supabase
      .from('pedidos_fabrica_historico')
      .insert(historyData);

    if (historyError) {
      console.error('Falha ao inserir no histórico:', historyError);
      throw new Error(`Erro no arquivamento: ${historyError.message}`);
    }

    const codigosParaLimpar = Array.from(new Set(currentData?.map(d => d.codigo) || []));
    console.log(`Limpando ${codigosParaLimpar.length} códigos das tabelas ativas...`);

    // 4. Limpar metadados ativos (Etiquetas, Rascunhos, Áudios)
    try {
      if (codigosParaLimpar.length > 0) {
        await supabase.from('item_tags').delete().in('codigo', codigosParaLimpar);
        await supabase.from('stock_sketches').delete().in('codigo', codigosParaLimpar);
        await supabase.from('stock_audios').delete().in('codigo', codigosParaLimpar);
      }
    } catch (e) {
      console.warn('Falha parcial ao limpar metadados:', e);
    }

    // 5. Limpar tabela principal de pedidos
    if (codigosParaLimpar.length > 0) {
      const { error: deleteError } = await supabase
        .from('pedidos_fabrica')
        .delete()
        .in('codigo', codigosParaLimpar);

      if (deleteError) {
        console.error('Erro ao deletar pedidos principais:', deleteError);
        throw new Error(`Erro na limpeza: ${deleteError.message}`);
      }
    }

    return true;
  } catch (error) {
    console.error('Erro ao arquivar e limpar pedidos:', error);
    return false;
  }
}

export async function getHistoryBatches() {
  if (USE_LOCAL_DB) return localDb.getHistoryBatches();

  try {
    const pageSize = 1000;
    let page = 0;
    let hasMore = true;
    const batchMap = new Map<string, { lote_nome: string; arquivado_em: string }>();

    while (hasMore) {
      const { data, error } = await supabase
        .from('pedidos_fabrica_historico')
        .select('lote_nome, arquivado_em')
        .order('arquivado_em', { ascending: false })
        .range(page * pageSize, (page + 1) * pageSize - 1);

      if (error) throw error;

      (data || []).forEach(curr => {
        if (!batchMap.has(curr.lote_nome)) {
          batchMap.set(curr.lote_nome, { lote_nome: curr.lote_nome, arquivado_em: curr.arquivado_em });
        }
      });

      if (!data || data.length < pageSize) {
        hasMore = false;
      } else {
        page++;
      }
    }

    return Array.from(batchMap.values()).sort((a, b) => new Date(b.arquivado_em).getTime() - new Date(a.arquivado_em).getTime());
  } catch (err) {
    console.error('Erro ao buscar lotes de histórico:', err);
    return [];
  }
}

export async function getHistoryItems(lote_nome: string) {
  if (USE_LOCAL_DB) return localDb.getHistoryItems(lote_nome);

  try {
    const pageSize = 1000;
    let page = 0;
    let hasMore = true;
    let allData: any[] = [];

    while (hasMore) {
      const { data, error } = await supabase
        .from('pedidos_fabrica_historico')
        .select('*')
        .eq('lote_nome', lote_nome)
        .order('codigo', { ascending: true })
        .range(page * pageSize, (page + 1) * pageSize - 1);

      if (error) throw error;

      allData = [...allData, ...(data || [])];
      if (!data || data.length < pageSize) {
        hasMore = false;
      } else {
        page++;
      }
    }

    return allData;
  } catch (err) {
    console.error('Erro ao buscar itens do histórico:', err);
    return [];
  }
}

export async function restoreHistoryBatch(lote_nome: string): Promise<{ success: boolean, items: any[] }> {
  if (USE_LOCAL_DB) return localDb.restoreHistoryBatch(lote_nome);

  try {
    // 1. Buscar itens do lote
    const items = await getHistoryItems(lote_nome);
    if (!items || items.length === 0) return { success: false, items: [] };

    // 2. Limpar pedidos atuais antes de restaurar o lote
    await clearAllPedidosFabrica();
    
    // 3. Restaurar metadados se existirem
    const tagsToRestore: Record<string, string[]> = {};
    const sketchesToRestore: Record<string, string> = {};
    const audiosToRestore: Record<string, string> = {};

    items.forEach((it: any) => {
        if (it.tags) tagsToRestore[it.codigo] = it.tags;
        if (it.sketch_data) sketchesToRestore[it.codigo] = it.sketch_data;
        if (it.audio_data) audiosToRestore[it.codigo] = it.audio_data;
    });

    // Salvar tags (função já existente)
    if (Object.keys(tagsToRestore).length > 0) await saveItemTags(tagsToRestore);
    
    // Salvar sketches/audios (precisamos garantir que o frontend receba e salve no sketchStore ou via nova API cloud)
    // Para simplificar, o restoreHistoryBatch retornará os metadados para o frontend salvar localmente
    // ou usaremos novas funções syncCloud
    for (const [codigo, data] of Object.entries(sketchesToRestore)) await saveCloudSketch(codigo, data);
    for (const [codigo, data] of Object.entries(audiosToRestore)) await saveCloudAudio(codigo, data);

    // 4. Restaurar pedidos. Upsert evita conflito caso algum pedido atual ainda exista.
    const now = new Date().toISOString();
    const restoredByKey = new Map<string, { codigo: string; factory: string; quantidade: number; updated_at: string }>();

    items.forEach((it: any) => {
      const codigo = String(it.codigo || '').trim();
      const factory = String(it.factory || '').trim();
      if (!codigo || !factory) return;
      if (!['MK', 'MOLERI', 'CM', 'OLIMPO'].includes(factory)) return;

      const quantidade = Number(it.quantidade) || 0;
      if (quantidade <= 0) return;

      restoredByKey.set(`${codigo}__${factory}`, {
        codigo,
        factory,
        quantidade,
        updated_at: now
      });
    });

    const batchToInsert = Array.from(restoredByKey.values());
    if (batchToInsert.length > 0) {
      const { error: insertError } = await supabase
        .from('pedidos_fabrica')
        .upsert(batchToInsert, { onConflict: 'codigo, factory' });
      if (insertError) throw insertError;
    }

    return { success: true, items };
  } catch (err) {
    console.error('Erro ao restaurar lote:', err);
    return { success: false, items: [] };
  }
}

// Funções Auxiliares de Sincronização de Mídia (Persistência em tabelas dedicadas)
export async function saveCloudSketch(codigo: string, dataUrl: string) {
    if (USE_LOCAL_DB) return true;
    const { error } = await supabase
        .from('stock_sketches')
        .upsert({ 
            codigo: String(codigo).trim(), 
            data_url: dataUrl,
            updated_at: new Date().toISOString()
        }, { onConflict: 'codigo' });
    return !error;
}

export async function getCloudSketch(codigo: string): Promise<string | null> {
    if (USE_LOCAL_DB) return null;
    const { data, error } = await supabase
        .from('stock_sketches')
        .select('data_url')
        .eq('codigo', codigo)
        .single();
    if (error) return null;
    return data?.data_url || null;
}

export async function deleteCloudSketch(codigo: string) {
    if (USE_LOCAL_DB) return true;
    const { error } = await supabase.from('stock_sketches').delete().eq('codigo', codigo);
    return !error;
}

export async function getAllCloudSketches(): Promise<Record<string, string>> {
    if (USE_LOCAL_DB) return {};
    const { data, error } = await supabase.from('stock_sketches').select('codigo, data_url');
    if (error) return {};
    
    const map: Record<string, string> = {};
    data?.forEach(row => {
        map[row.codigo] = row.data_url;
    });
    return map;
}

export async function saveCloudAudio(codigo: string, audioBase64: string) {
    if (USE_LOCAL_DB) return true;
    const { error } = await supabase
        .from('stock_audios')
        .upsert({ 
            codigo: String(codigo).trim(), 
            audio_data: audioBase64,
            updated_at: new Date().toISOString()
        }, { onConflict: 'codigo' });
    return !error;
}

export async function getCloudAudio(codigo: string): Promise<string | null> {
    if (USE_LOCAL_DB) return null;
    const { data, error } = await supabase
        .from('stock_audios')
        .select('audio_data')
        .eq('codigo', codigo)
        .single();
    if (error) return null;
    return data?.audio_data || null;
}

export async function deleteCloudAudio(codigo: string) {
    if (USE_LOCAL_DB) return true;
    const { error } = await supabase.from('stock_audios').delete().eq('codigo', codigo);
    return !error;
}

export async function getAllCloudAudios(): Promise<Record<string, string>> {
    if (USE_LOCAL_DB) return {};
    const { data, error } = await supabase.from('stock_audios').select('codigo, audio_data');
    if (error) return {};
    
    const map: Record<string, string> = {};
    data?.forEach(row => {
        map[row.codigo] = row.audio_data;
    });
    return map;
}

/**
 * Funções para Etiquetas (Tags) de Itens
 */
export async function getItemTags(): Promise<Record<string, string[]>> {
  if (USE_LOCAL_DB) {
    return await localDb.getLocalItemTags();
  }
  
  try {
    const { data, error } = await supabase.from('item_tags').select('codigo, tags');
    if (error) throw error;

    const tagsMap: Record<string, string[]> = {};
    data?.forEach(row => {
      tagsMap[row.codigo] = row.tags;
    });
    return tagsMap;
  } catch (err) {
    console.error('Erro ao buscar etiquetas do Supabase:', err);
    return {};
  }
}

export async function saveItemTags(tagsMap: Record<string, string[]>) {
  if (USE_LOCAL_DB) {
    return await localDb.saveLocalItemTags(tagsMap);
  }

  try {
    // Transformar o mapa em array para upsert individual ou batch
    // Para simplificar e garantir precisão, faremos upsert dos itens que mudaram.
    // No contexto do App, geralmente salvamos o mapa inteiro.
    const entries = Object.entries(tagsMap).map(([codigo, tags]) => ({
      codigo,
      tags,
      updated_at: new Date().toISOString()
    }));

    if (entries.length === 0) return true;

    // Supabase upsert lida com conflitos de código se definido como PK
    const { error } = await supabase.from('item_tags').upsert(entries, { onConflict: 'codigo' });
    if (error) throw error;

    return true;
  } catch (err) {
    console.error('Erro ao salvar etiquetas no Supabase:', err);
    return false;
  }
}

/**
 * Funções para Custos de Itens
 */
export async function getItemCosts(): Promise<Record<string, number>> {
  if (USE_LOCAL_DB) {
    return await localDb.getLocalItemCosts();
  }
  
  try {
    let allData: { codigo: string; custo: number | null }[] = [];
    let page = 0;
    let hasMore = true;
    const pageSize = 1000;

    while (hasMore) {
      const { data, error } = await supabase
        .from('item_costs')
        .select('codigo, custo')
        .range(page * pageSize, (page + 1) * pageSize - 1);

      if (error) throw error;
      allData = [...allData, ...(data || [])];
      hasMore = (data || []).length === pageSize;
      page++;
    }

    const costsMap: Record<string, number> = {};
    allData.forEach(row => {
      costsMap[row.codigo] = Number(row.custo) || 0;
    });
    return costsMap;
  } catch (err: any) {
    console.warn('Erro ao buscar custos do Supabase (caindo para LocalStorage):', err);
    return await localDb.getLocalItemCosts();
  }
}

export async function saveItemCosts(costsMap: Record<string, number>) {
  // Sempre salva cópia no LocalStorage
  await localDb.saveLocalItemCosts(costsMap);

  if (USE_LOCAL_DB) {
    return true;
  }

  try {
    const entries = Object.entries(costsMap).map(([codigo, custo]) => ({
      codigo,
      custo: Number(custo) || 0,
      updated_at: new Date().toISOString()
    }));

    if (entries.length === 0) return true;

    const { error } = await supabase.from('item_costs').upsert(entries, { onConflict: 'codigo' });
    if (error) throw error;

    return true;
  } catch (err: any) {
    console.warn('Erro ao salvar custos no Supabase:', err);
    return false;
  }
}


/**
 * Preços colocados à mão no admin (tabela item_precos, ver supabase/item_precos.sql).
 * available=false quando a tabela ainda não foi criada ou não respondeu.
 */
export type ItemPrice = { unit: number; jogo: number };

export async function getItemPrices(): Promise<{ prices: Record<string, ItemPrice>; available: boolean }> {
  const prices: Record<string, ItemPrice> = {};
  try {
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase.from('item_precos')
        .select('codigo, preco_unit, preco_jogo').order('codigo').range(from, from + 999);
      if (error) throw error;
      (data || []).forEach(row => {
        prices[String(row.codigo).trim()] = { unit: Number(row.preco_unit) || 0, jogo: Number(row.preco_jogo) || 0 };
      });
      if (!data || data.length < 1000) break;
    }
    return { prices, available: true };
  } catch (err) {
    console.warn('Preços manuais indisponíveis (rodou supabase/item_precos.sql?):', err);
    return { prices, available: false };
  }
}

/**
 * Preços protegidos (supabase/precos_protegidos.sql): só voltam com login.
 * Sem login o Supabase devolve vazio ou erro de permissão, e fica tudo vazio aqui.
 */
export type PriceLine = { desc: string; valor: number; unitario?: boolean; obs?: string };
export type PriceSection = { linha: string; itens: PriceLine[] };
export type PriceTable = { titulo: string; secoes: PriceSection[] };

/**
 * Rodas do catálogo do sistema (SGM568, tabela catalogo_sistema, ver supabase/catalogo_sistema.sql).
 * null quando a tabela ainda não existe ou está vazia: aí o PDF não filtra.
 */
export async function getSystemCatalog(): Promise<Set<string> | null> {
  const codes = new Set<string>();
  try {
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase.from('catalogo_sistema')
        .select('codigo').order('codigo').range(from, from + 999);
      if (error) throw error;
      (data || []).forEach(row => codes.add(String(row.codigo).trim().toUpperCase()));
      if (!data || data.length < 1000) break;
    }
  } catch (err) {
    console.warn('Catálogo do sistema indisponível (rodou supabase/catalogo_sistema.sql?):', err);
    return null;
  }
  return codes.size ? codes : null;
}

/** Preços do PDF "Estoque réplicas" (tabela precos_pdf). */
export async function getPdfPrices(): Promise<Record<string, ItemPrice>> {
  const prices: Record<string, ItemPrice> = {};
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from('precos_pdf')
      .select('codigo, preco_unit, preco_jogo').order('codigo').range(from, from + 999);
    if (error) throw error;
    (data || []).forEach(row => {
      prices[String(row.codigo).trim()] = { unit: Number(row.preco_unit) || 0, jogo: Number(row.preco_jogo) || 0 };
    });
    if (!data || data.length < 1000) break;
  }
  return prices;
}

/** Tabela de preços por linha da aba Preços (tabela precos_tabela, id 'atual'). */
export async function getPriceTable(): Promise<PriceTable | null> {
  const { data, error } = await supabase.from('precos_tabela').select('titulo, secoes').eq('id', 'atual').maybeSingle();
  if (error) throw error;
  return data ? { titulo: data.titulo, secoes: (data.secoes || []) as PriceSection[] } : null;
}

/** Grava a tabela da aba Preços inteira (tela Tabela de preços no admin). */
export async function savePriceTable(table: PriceTable) {
  const { error } = await supabase.from('precos_tabela')
    .upsert({ id: 'atual', titulo: table.titulo, secoes: table.secoes, updated_at: new Date().toISOString() }, { onConflict: 'id' });
  if (error) throw error;
}

/** Ficha técnica da roda (supabase/rodas_ficha.sql). aro '' = vale para todos os aros do modelo. */
export interface WheelSpec {
  modelo: string; aro: string; furacao: string;
  cubo: number | null; cubo_tipo: 'especifico' | 'anel' | null; aneis: string | null;
  carga_kg: number | null; assentamento: 'conico' | 'esferico' | 'plano' | null; obs: string | null;
}

/** Ficha técnica do pneu (supabase/pneus_ficha.sql), por código do item. */
export interface TireSpec {
  codigo: string; modelo: string | null; indice: string | null; carga: string | null;
  velocidade_kmh: number | null; eficiencia: string | null; aderencia: string | null;
  ruido_db: number | null; obs: string | null;
}

export async function getTireSpecs(): Promise<TireSpec[]> {
  const { data, error } = await supabase.from('pneus_ficha')
    .select('codigo, modelo, indice, carga, velocidade_kmh, eficiencia, aderencia, ruido_db, obs').limit(5000);
  if (error) throw error;
  return (data || []) as TireSpec[];
}

export async function getWheelSpecs(): Promise<WheelSpec[]> {
  const { data, error } = await supabase.from('rodas_ficha')
    .select('modelo, aro, furacao, cubo, cubo_tipo, aneis, carga_kg, assentamento, obs').limit(5000);
  if (error) throw error;
  return (data || []).map(r => ({ ...r, cubo: r.cubo == null ? null : Number(r.cubo) })) as WheelSpec[];
}

export async function saveWheelSpec(spec: WheelSpec) {
  const { error } = await supabase.from('rodas_ficha')
    .upsert({ ...spec, updated_at: new Date().toISOString() }, { onConflict: 'modelo,aro,furacao' });
  if (error) throw error;
}

/** Anel de centralização cadastrado (supabase/rodas_aneis.sql): furo interno em mm + cor */
export interface Ring { medida: number; cor: string }

export async function getRings(): Promise<Ring[]> {
  const { data, error } = await supabase.from('rodas_aneis').select('medida, cor').order('medida').limit(500);
  if (error) throw error;
  return (data || []).map(r => ({ medida: Number(r.medida), cor: r.cor }));
}

export async function saveRing(ring: Ring) {
  const { error } = await supabase.from('rodas_aneis')
    .upsert({ ...ring, updated_at: new Date().toISOString() }, { onConflict: 'medida' });
  if (error) throw error;
}

export async function deleteRing(medida: number) {
  const { error } = await supabase.from('rodas_aneis').delete().eq('medida', medida);
  if (error) throw error;
}

export async function deleteWheelSpec(spec: Pick<WheelSpec, 'modelo' | 'aro' | 'furacao'>) {
  const { error } = await supabase.from('rodas_ficha').delete()
    .eq('modelo', spec.modelo).eq('aro', spec.aro).eq('furacao', spec.furacao);
  if (error) throw error;
}

/** Grava vários preços de uma vez (envio do CSV do sistema na tela Preços). */
export async function saveItemPricesBulk(items: { codigo: string; unit: number; jogo: number }[]) {
  const now = new Date().toISOString();
  for (let i = 0; i < items.length; i += 500) {
    const { error } = await supabase.from('item_precos').upsert(
      items.slice(i, i + 500).map(p => ({ codigo: p.codigo, preco_unit: p.unit, preco_jogo: p.jogo, updated_at: now })),
      { onConflict: 'codigo' });
    if (error) throw error;
  }
}

/** Grava o preço de um código; price=null apaga e volta a valer o do PDF. */
export async function saveItemPrice(codigo: string, price: ItemPrice | null) {
  const query = price
    ? supabase.from('item_precos').upsert(
        { codigo, preco_unit: price.unit, preco_jogo: price.jogo, updated_at: new Date().toISOString() },
        { onConflict: 'codigo' })
    : supabase.from('item_precos').delete().eq('codigo', codigo);
  const { error } = await query;
  if (error) throw error;
}

export interface PendenciaExportCodeMapping {
  codigo_base: string;
  codigo_original: string;
  descricao_original?: string | null;
}

export interface PendenciaImportCodeMapping {
  codigo_importado: string;
  codigo_base: string;
  descricao_importada?: string | null;
}

export async function getPendenciaImportCodeMappings(): Promise<Record<string, string>> {
  if (USE_LOCAL_DB) return {};

  try {
    let allData: PendenciaImportCodeMapping[] = [];
    let page = 0;
    let hasMore = true;
    const pageSize = 1000;

    while (hasMore) {
      const { data, error } = await supabase
        .from('pendencia_codigo_import_mappings')
        .select('codigo_importado, codigo_base')
        .range(page * pageSize, (page + 1) * pageSize - 1);

      if (error) throw error;
      allData = [...allData, ...(data || [])];
      hasMore = (data || []).length === pageSize;
      page++;
    }

    const mappings: Record<string, string> = {};
    allData.forEach((row: PendenciaImportCodeMapping) => {
      mappings[row.codigo_importado] = row.codigo_base;
    });

    return mappings;
  } catch (err) {
    console.error('Erro ao buscar vínculos de importação:', err);
    return {};
  }
}

export async function savePendenciaImportCodeMappings(
  mappings: Record<string, string>,
  descriptions: Record<string, string | undefined> = {}
) {
  if (USE_LOCAL_DB) return true;

  try {
    const entries = Object.entries(mappings)
      .filter(([codigo_importado, codigo_base]) => codigo_importado && codigo_base && codigo_importado !== codigo_base)
      .map(([codigo_importado, codigo_base]) => ({
        codigo_importado,
        codigo_base,
        descricao_importada: descriptions[codigo_importado] || null,
        updated_at: new Date().toISOString()
      }));

    if (entries.length === 0) return true;

    const { error } = await supabase
      .from('pendencia_codigo_import_mappings')
      .upsert(entries, { onConflict: 'codigo_importado' });

    if (error) throw error;
    return true;
  } catch (err) {
    console.error('Erro ao salvar vínculos de importação:', err);
    return false;
  }
}

export async function deletePendenciaImportCodeMapping(codigoImportado: string) {
  if (USE_LOCAL_DB) return true;

  try {
    const { error } = await supabase
      .from('pendencia_codigo_import_mappings')
      .delete()
      .eq('codigo_importado', codigoImportado);

    if (error) throw error;
    return true;
  } catch (err) {
    console.error('Erro ao excluir vínculo de importação:', err);
    return false;
  }
}

export async function deletePendenciaImportCodeMappingsBatch(codigosImportados: string[]) {
  if (USE_LOCAL_DB || codigosImportados.length === 0) return true;

  try {
    const { error } = await supabase
      .from('pendencia_codigo_import_mappings')
      .delete()
      .in('codigo_importado', codigosImportados);

    if (error) throw error;
    return true;
  } catch (err) {
    console.error('Erro ao excluir lote de vínculos de importação:', err);
    return false;
  }
}

export async function clearAllPendenciaImportCodeMappings() {
  if (USE_LOCAL_DB) return true;

  try {
    const { error } = await supabase
      .from('pendencia_codigo_import_mappings')
      .delete()
      .neq('codigo_importado', '__dummy__');

    if (error) throw error;
    return true;
  } catch (err) {
    console.error('Erro ao limpar todos os vínculos de importação:', err);
    return false;
  }
}

export async function getPendenciaExportCodeMappings(): Promise<Record<string, { codigo: string; descricao?: string }>> {
  if (USE_LOCAL_DB) return {};

  try {
    let allData: PendenciaExportCodeMapping[] = [];
    let page = 0;
    let hasMore = true;
    const pageSize = 1000;

    while (hasMore) {
      const { data, error } = await supabase
        .from('pendencia_codigo_export_mappings')
        .select('codigo_base, codigo_original, descricao_original')
        .range(page * pageSize, (page + 1) * pageSize - 1);

      if (error) throw error;
      allData = [...allData, ...(data || [])];
      hasMore = (data || []).length === pageSize;
      page++;
    }

    const mappings: Record<string, { codigo: string; descricao?: string }> = {};
    allData.forEach((row: PendenciaExportCodeMapping) => {
      mappings[row.codigo_base] = {
        codigo: row.codigo_original,
        descricao: row.descricao_original || undefined
      };
    });

    return mappings;
  } catch (err) {
    console.error('Erro ao buscar vínculos de exportação:', err);
    return {};
  }
}

export async function savePendenciaExportCodeMappings(
  mappings: Record<string, { codigo: string; descricao?: string }>
) {
  if (USE_LOCAL_DB) return true;

  try {
    const entries = Object.entries(mappings)
      .filter(([, mapping]) => mapping.codigo)
      .map(([codigo_base, mapping]) => ({
        codigo_base,
        codigo_original: mapping.codigo,
        descricao_original: mapping.descricao || null,
        updated_at: new Date().toISOString()
      }));

    if (entries.length === 0) return true;

    const { error } = await supabase
      .from('pendencia_codigo_export_mappings')
      .upsert(entries, { onConflict: 'codigo_base' });

    if (error) throw error;
    return true;
  } catch (err) {
    console.error('Erro ao salvar vínculos de exportação:', err);
    return false;
  }
}

export async function deletePendenciaExportCodeMapping(codigoBase: string) {
  if (USE_LOCAL_DB) return true;

  try {
    const { error } = await supabase
      .from('pendencia_codigo_export_mappings')
      .delete()
      .eq('codigo_base', codigoBase);

    if (error) throw error;
    return true;
  } catch (err) {
    console.error('Erro ao excluir vínculo de exportação:', err);
    return false;
  }
}

export async function deletePendenciaExportCodeMappingsBatch(codigosBase: string[]) {
  if (USE_LOCAL_DB || codigosBase.length === 0) return true;

  try {
    const { error } = await supabase
      .from('pendencia_codigo_export_mappings')
      .delete()
      .in('codigo_base', codigosBase);

    if (error) throw error;
    return true;
  } catch (err) {
    console.error('Erro ao excluir lote de vínculos de exportação:', err);
    return false;
  }
}

export async function clearAllPendenciaExportCodeMappings() {
  if (USE_LOCAL_DB) return true;

  try {
    const { error } = await supabase
      .from('pendencia_codigo_export_mappings')
      .delete()
      .neq('codigo_base', '__dummy__');

    if (error) throw error;
    return true;
  } catch (err) {
    console.error('Erro ao limpar todos os vínculos de exportação:', err);
    return false;
  }
}

/**
 * Funções para Catálogo Global de Etiquetas (Tags)
 */
export async function getGlobalTags(): Promise<string[]> {
    if (USE_LOCAL_DB) return ['VÍDEO', 'PEDIR', 'FOTO', 'WILLIAM', 'SP'];
    
    try {
        const { data, error } = await supabase
            .from('tags_disponiveis')
            .select('nome')
            .order('nome', { ascending: true });
        
        if (error) throw error;
        return data?.map(row => row.nome) || [];
    } catch (err) {
        console.error('Erro ao buscar catálogo de tags:', err);
        return ['VÍDEO', 'PEDIR', 'FOTO', 'WILLIAM', 'SP'];
    }
}

export async function addGlobalTag(nome: string): Promise<boolean> {
    if (USE_LOCAL_DB) return false;
    try {
        const { error } = await supabase
            .from('tags_disponiveis')
            .insert([{ nome: nome.toUpperCase() }]);
        
        if (error) throw error;
        return true;
    } catch (err) {
        console.error('Erro ao adicionar tag global:', err);
        return false;
    }
}

export async function deleteGlobalTag(nome: string): Promise<boolean> {
    if (USE_LOCAL_DB) return false;
    try {
        const { error } = await supabase
            .from('tags_disponiveis')
            .delete()
            .eq('nome', nome);
        
        if (error) throw error;
        return true;
    } catch (err) {
        console.error('Erro ao excluir tag global:', err);
        return false;
    }
}

/**
 * Funções para Inventário Sincronizado (Contagem Cloud)
 */
export async function saveCloudReading(codigo: string, quantidade: number): Promise<boolean> {
    try {
        if (USE_LOCAL_DB) return true;

        const { error } = await supabase
            .from('leituras_estoque')
            .insert([{ codigo, quantidade }]);

        if (error) throw error;
        return true;
    } catch (error) {
        console.error('Erro ao salvar leitura na nuvem:', error);
        return false;
    }
}

export async function getCloudReadings(): Promise<{ codigo: string, quantidade: number }[]> {
    try {
        if (USE_LOCAL_DB) return [];

        // Só considera bipes de hoje: contagem de outro dia nunca volta para a tela.
        const startOfToday = new Date();
        startOfToday.setHours(0, 0, 0, 0);

        // Busca e agrupa por código somando as quantidades (ajustes de remoção entram como negativos)
        // Paginado: o Supabase devolve no máximo 1000 linhas por consulta e cada bipe é uma linha.
        const data: { codigo: string; quantidade: number }[] = [];
        const pageSize = 1000;
        for (let page = 0; ; page++) {
            const { data: rows, error } = await supabase
                .from('leituras_estoque')
                .select('codigo, quantidade')
                .gte('criado_em', startOfToday.toISOString())
                .order('id')
                .range(page * pageSize, (page + 1) * pageSize - 1);
            if (error) throw error;
            if (!rows || rows.length === 0) break;
            data.push(...rows);
            if (rows.length < pageSize) break;
        }

        // Consolidação local dos bipes
        const consolidated: Record<string, number> = {};
        data.forEach((row: any) => {
            consolidated[row.codigo] = (consolidated[row.codigo] || 0) + Number(row.quantidade);
        });

        return Object.entries(consolidated)
            .filter(([, quantidade]) => quantidade > 0)
            .map(([codigo, quantidade]) => ({
                codigo,
                quantidade
            }));
    } catch (error) {
        console.error('Erro ao buscar leituras da nuvem:', error);
        return [];
    }
}

/**
 * Ajusta a quantidade de um código na contagem da nuvem (delta positivo ou negativo).
 * Tenta registrar o ajuste como uma linha; se o banco recusar quantidade negativa,
 * regrava o código com o total final informado.
 */
export async function adjustCloudReading(codigo: string, delta: number, finalQty: number): Promise<boolean> {
    if (USE_LOCAL_DB || delta === 0) return true;
    try {
        const { error } = await supabase.from('leituras_estoque').insert([{ codigo, quantidade: delta }]);
        if (!error) return true;
        if (delta > 0) throw error;

        const { error: delError } = await supabase.from('leituras_estoque').delete().eq('codigo', codigo);
        if (delError) throw delError;
        if (finalQty > 0) {
            const { error: insError } = await supabase.from('leituras_estoque').insert([{ codigo, quantidade: finalQty }]);
            if (insError) throw insError;
        }
        return true;
    } catch (error) {
        console.error('Erro ao ajustar leitura na nuvem:', error);
        return false;
    }
}

export async function clearCloudReadings(): Promise<boolean> {
    try {
        if (USE_LOCAL_DB) return true;

        const { error } = await supabase
            .from('leituras_estoque')
            .delete()
            .neq('id', '00000000-0000-0000-0000-000000000000'); // Deleta tudo na tabela

        if (error) throw error;
        return true;
    } catch (error) {
        console.error('Erro ao limpar leituras da nuvem:', error);
        return false;
    }
}

export async function getPhotoOverrides() {
    if (USE_LOCAL_DB) return [];
    try {
        const { data, error } = await supabase.from('photo_overrides').select('*');
        if (error) throw error;
        return data || [];
    } catch (err) {
        console.warn('Erro ao buscar overrides de fotos:', err);
        return [];
    }
}

export async function savePhotoOverride(model: string, finish: string, photo_url: string, item_codigo?: string) {
    if (USE_LOCAL_DB) return true;
    try {
        // Para o Supabase Upsert funcionar com chaves compostas que incluem nulos, 
        // usamos '' (vazio) como padrão para o nível de grupo.
        const targetCodigo = item_codigo || '';
        const payload = { 
            model, 
            finish, 
            photo_url, 
            item_codigo: targetCodigo,
            updated_at: new Date().toISOString() 
        };
        
        const { error } = await supabase
            .from('photo_overrides')
            .upsert(payload, { onConflict: 'model, finish, item_codigo' });
        
        if (error) throw error;
        return true;
    } catch (err) {
        console.error('Erro ao salvar override de foto:', err);
        return false;
    }
}

export async function deletePhotoOverride(params: { model?: string; finish?: string; item_codigo?: string }) {
    if (USE_LOCAL_DB) return true;
    try {
        let query = supabase.from('photo_overrides').delete();
        if (params.item_codigo) {
            query = query.eq('item_codigo', params.item_codigo);
        } else if (params.model && params.finish) {
            query = query.eq('model', params.model).eq('finish', params.finish).or('item_codigo.is.null,item_codigo.eq.');
        } else {
            return false;
        }
        const { error } = await query;
        if (error) throw error;
        return true;
    } catch (err) {
        console.error('Erro ao deletar override de foto:', err);
        return false;
    }
}

/** Fotos extras das rodas (supabase/rodas_fotos.sql): etiqueta, foto real, na caixa e outras. */
export interface ExtraPhoto { codigo: string; tipo: string; url: string; ordem: number }

export async function getExtraPhotos(): Promise<ExtraPhoto[]> {
    if (USE_LOCAL_DB) return [];
    try {
        const { data, error } = await supabase.from('rodas_fotos').select('codigo, tipo, url, ordem').limit(20000);
        if (error) throw error;
        return (data || []) as ExtraPhoto[];
    } catch (err) {
        console.warn('Fotos extras indisponíveis (rodou rodas_fotos.sql?):', err);
        return [];
    }
}

/** Grava a mesma foto extra (mesmo tipo) em várias rodas de uma vez */
export async function saveExtraPhoto(codigos: string[], tipo: string, url: string, ordem: number) {
    if (USE_LOCAL_DB) return true;
    const now = new Date().toISOString();
    const { error } = await supabase.from('rodas_fotos')
        .upsert(codigos.map(codigo => ({ codigo, tipo, url, ordem, updated_at: now })), { onConflict: 'codigo,tipo' });
    if (error) { console.error('Erro ao salvar foto extra:', error); return false; }
    return true;
}

export async function deleteExtraPhoto(codigos: string[], tipo: string) {
    if (USE_LOCAL_DB) return true;
    const { error } = await supabase.from('rodas_fotos').delete().in('codigo', codigos).eq('tipo', tipo);
    if (error) { console.error('Erro ao remover foto extra:', error); return false; }
    return true;
}

/** Nova ordem das fotos extras (tipo → ordem) nas rodas dadas */
export async function setExtraPhotoOrder(codigos: string[], ordens: { tipo: string; ordem: number }[]) {
    if (USE_LOCAL_DB) return true;
    const results = await Promise.all(ordens.map(o =>
        supabase.from('rodas_fotos').update({ ordem: o.ordem, updated_at: new Date().toISOString() }).in('codigo', codigos).eq('tipo', o.tipo)));
    const failed = results.find(r => r.error);
    if (failed) { console.error('Erro ao reordenar fotos:', failed.error); return false; }
    return true;
}

/** Foto principal escolhida para várias rodas de uma vez (uma linha por código em photo_overrides) */
export async function savePhotoOverrideMany(items: { codigo: string; model: string; finish: string }[], photo_url: string) {
    if (USE_LOCAL_DB) return true;
    const now = new Date().toISOString();
    const { error } = await supabase.from('photo_overrides').upsert(
        items.map(i => ({ model: i.model, finish: i.finish, photo_url, item_codigo: i.codigo, updated_at: now })),
        { onConflict: 'model, finish, item_codigo' }
    );
    if (error) { console.error('Erro ao salvar fotos:', error); return false; }
    return true;
}

export async function deletePhotoOverrideMany(codigos: string[]) {
    if (USE_LOCAL_DB) return true;
    const { error } = await supabase.from('photo_overrides').delete().in('item_codigo', codigos);
    if (error) { console.error('Erro ao remover fotos:', error); return false; }
    return true;
}

/**
 * Vídeo da roda: vai como está (sem compactar), na mesma pasta uploads/ das fotos
 * (é a única pasta do bucket que aceita envio sem login). Lança o erro do Supabase se falhar.
 */
/** Vídeo vai para o Cloudflare R2 (sem custo de tráfego); se o R2 não estiver configurado, vai para o Supabase. */
async function uploadVideoToR2(file: File): Promise<string | null> {
    let r: Response;
    try {
        r = await fetch('/api/video-upload', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: file.name, type: file.type || 'video/mp4', size: file.size }),
        });
    } catch { return null; }
    if (r.status === 501 || r.status === 404) return null; // R2 ainda não configurado (ou rodando local)
    const data = await r.json().catch(() => ({}));
    if (!r.ok || !data.uploadUrl) throw new Error(data.message || 'Não deu para preparar o envio do vídeo.');
    const put = await fetch(data.uploadUrl, { method: 'PUT', body: file, headers: { 'Content-Type': file.type || 'video/mp4' } })
        .catch(() => null);
    if (!put || !put.ok) throw new Error('O Cloudflare recusou o vídeo. Confira o CORS do bucket (passo 4).');
    return data.publicUrl as string;
}

export async function uploadVideoToStorage(file: File): Promise<string> {
    const r2 = await uploadVideoToR2(file);
    if (r2) return r2;
    if (USE_LOCAL_DB) throw new Error('Sem Supabase configurado.');
    const ext = (file.name.split('.').pop() || 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '') || 'mp4';
    const base = (file.name.replace(/\.[^.]+$/, '') || 'video').normalize('NFD').replace(/[^\w-]/g, '').slice(0, 40) || 'video';
    const path = `uploads/${Date.now()}_video_${base}.${ext}`;
    const { error } = await supabase.storage.from('fotos')
        .upload(path, file, { cacheControl: '3600', contentType: file.type || 'video/mp4', upsert: false });
    if (error) {
        console.error('Erro ao enviar vídeo:', error);
        throw new Error(/mime|type/i.test(error.message)
            ? 'O Supabase não aceita vídeo na pasta de fotos. Em Storage › fotos › Edit bucket, libere vídeos (ou deixe os tipos em branco).'
            : `O Supabase recusou o vídeo: ${error.message}`);
    }
    return supabase.storage.from('fotos').getPublicUrl(path).data.publicUrl;
}

export async function uploadPhotoToStorage(file: Blob, fileName: string): Promise<string | null> {
    if (USE_LOCAL_DB) return "https://placehold.co/400x400?text=Upload+Simulado";
    try {
        // Garantir que a extensão seja sempre .jpg após compressão
        const cleanName = fileName.substring(0, fileName.lastIndexOf('.')) || fileName;
        const path = `uploads/${Date.now()}_${cleanName}.jpg`;
        
        const { data, error } = await supabase.storage
            .from('fotos')
            .upload(path, file, {
                cacheControl: '3600',
                contentType: 'image/jpeg',
                // Cada envio cria uma foto nova; não precisa de SELECT/UPDATE para sobrescrever.
                upsert: false
            });

        if (error) throw error;

        // Recuperar a URL pública do item recém-enviado
        const { data: publicUrlData } = supabase.storage
            .from('fotos')
            .getPublicUrl(path);

        return publicUrlData.publicUrl;
    } catch (error) {
        console.error('Erro ao fazer upload da imagem para o Supabase Storage:', error);
        return null;
    }
}


/**
 * Funções para Mapeamentos de Códigos da Carga CM (Supabase)
 */
export interface CargaCodeMappingRow {
    doc_text: string;
    stock_code: string;
    stock_desc?: string | null;
    updated_at?: string;
}

export async function getCloudCargaCodeMappings(): Promise<Record<string, string>> {
    if (USE_LOCAL_DB) return {};
    let mappings: Record<string, string> = {};

    try {
        const { data, error } = await supabase
            .from('carga_cm_code_mappings')
            .select('doc_text, stock_code');

        if (!error && data) {
            data.forEach((row: any) => {
                if (row.doc_text && row.stock_code) {
                    mappings[row.doc_text.toUpperCase().trim()] = row.stock_code;
                }
            });
        }
    } catch (err) {
        console.warn('Tabela carga_cm_code_mappings indisponível no Supabase (usando fallback):', err);
    }

    // Mirror no Storage do Supabase (para garantir compatibilidade imediata em todos os aparelhos)
    try {
        const { data: fileData, error: fileError } = await supabase.storage
            .from('fotos')
            .download('sync/code_mappings_data.json');

        if (!fileError && fileData) {
            const text = await fileData.text();
            const parsed = JSON.parse(text);
            if (parsed && typeof parsed === 'object') {
                mappings = { ...parsed, ...mappings };
            }
        }
    } catch (storageErr) {
        // Arquivo de sincronização ainda não criado
    }

    return mappings;
}

export async function saveCloudCargaCodeMapping(doc_text: string, stock_code: string, stock_desc?: string): Promise<boolean> {
    if (USE_LOCAL_DB) return true;
    const cleanDocText = doc_text.toUpperCase().trim();
    let tableSuccess = false;

    try {
        const { error } = await supabase
            .from('carga_cm_code_mappings')
            .upsert({
                doc_text: cleanDocText,
                stock_code: stock_code,
                stock_desc: stock_desc || null,
                updated_at: new Date().toISOString()
            }, { onConflict: 'doc_text' });

        if (!error) tableSuccess = true;
    } catch (err) {
        console.warn('Erro ao salvar vínculo na tabela carga_cm_code_mappings:', err);
    }

    // Salvar também no Storage mirror para sincronização imediata em múltiplos dispositivos
    try {
        const saved = localStorage.getItem('@MK_WHEEL_CODE_MAPPINGS');
        const currentMap = saved ? JSON.parse(saved) : {};
        currentMap[cleanDocText] = stock_code;
        const blob = new Blob([JSON.stringify(currentMap, null, 2)], { type: 'application/json' });
        await supabase.storage
            .from('fotos')
            .upload('sync/code_mappings_data.json', blob, {
                contentType: 'application/json',
                upsert: true
            });
    } catch (storageErr) {
        console.warn('Erro ao espelhar vínculo no storage:', storageErr);
    }

    return tableSuccess;
}

export async function deleteCloudCargaCodeMapping(doc_text: string): Promise<boolean> {
    if (USE_LOCAL_DB) return true;
    try {
        const cleanDocText = doc_text.toUpperCase().trim();
        const { error } = await supabase
            .from('carga_cm_code_mappings')
            .delete()
            .eq('doc_text', cleanDocText);

        if (error) throw error;
        return true;
    } catch (err) {
        console.warn('Erro ao deletar vínculo na nuvem:', err);
        return false;
    }
}

export async function clearAllCloudCargaCodeMappings(): Promise<boolean> {
    if (USE_LOCAL_DB) return true;
    try {
        const { error } = await supabase
            .from('carga_cm_code_mappings')
            .delete()
            .neq('doc_text', '__dummy__');

        if (error) throw error;
        return true;
    } catch (err) {
        console.warn('Erro ao limpar mapeamentos na nuvem:', err);
        return false;
    }
}

/**
 * Funções para Sincronização em Nuvem da Lista do Manifesto CM (Padrão PC -> Celular)
 */
export async function getCloudCargaItems(): Promise<{ items: any[], docName: string } | null> {
    if (USE_LOCAL_DB) return null;
    try {
        const { data, error } = await supabase
            .from('carga_cm_itens')
            .select('*')
            .order('created_at', { ascending: true });

        if (error) {
            console.warn('Tabela carga_cm_itens indisponível ou com erro no Supabase:', error.message);
            return null;
        }
        if (!data || data.length === 0) return null;

        const docName = data[0]?.doc_name || 'CAMINHAO DO DIA (Curitiba p CM)';
        const items = data.map(row => ({
            id: row.id,
            codigo: row.codigo,
            descricao: row.descricao,
            cliente: row.cliente || 'Sem obs',
            qtdEsperada: Number(row.qtd_esperada) || 1,
            qtdConferida: Number(row.qtd_conferida) || 0,
            destino: row.destino || 'CURITIBA P CM'
        }));

        return { items, docName };
    } catch (err: any) {
        console.warn('Exceção ao buscar carga do Supabase (usando local):', err?.message || err);
        return null;
    }
}

export async function saveCloudCargaItems(items: any[], docName: string): Promise<boolean> {
    if (USE_LOCAL_DB) return true;
    try {
        // 1. Limpar lista anterior da nuvem
        const { error: delError } = await supabase.from('carga_cm_itens').delete().neq('id', '__dummy__');
        if (delError) {
            console.warn('Alerta ao limpar carga anterior no Supabase:', delError.message);
        }

        if (items.length === 0) return true;

        // 2. Inserir lote com conversão segura de campos (sem exigir updated_at se a coluna não existir no Supabase)
        const payload = items.map(item => ({
            id: item.id || `item_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
            codigo: String(item.codigo || ''),
            descricao: String(item.descricao || ''),
            cliente: item.cliente ? String(item.cliente) : 'Sem obs',
            qtd_esperada: Number(item.qtdEsperada) || 1,
            qtd_conferida: Number(item.qtdConferida) || 0,
            destino: item.destino ? String(item.destino) : 'CURITIBA P CM',
            doc_name: docName || 'Carga CM'
        }));

        const { error } = await supabase
            .from('carga_cm_itens')
            .insert(payload);

        if (error) {
            console.error('Erro de schema ao inserir no Supabase:', error);
            throw error;
        }
        return true;
    } catch (err: any) {
        console.warn('Erro ao salvar carga no Supabase:', err?.message || err);
        return false;
    }
}

export async function updateCloudCargaItemQty(id: string, qtdConferida: number): Promise<boolean> {
    if (USE_LOCAL_DB) return true;
    try {
        const { error } = await supabase
            .from('carga_cm_itens')
            .update({ 
                qtd_conferida: qtdConferida
            })
            .eq('id', id);

        if (error) throw error;
        return true;
    } catch (err: any) {
        console.warn('Erro ao atualizar bipagem na nuvem:', err?.message || err);
        return false;
    }
}

export async function clearCloudCargaItems(): Promise<boolean> {
    if (USE_LOCAL_DB) return true;
    try {
        const { error } = await supabase
            .from('carga_cm_itens')
            .delete()
            .neq('id', '__dummy__');

        if (error) throw error;
        return true;
    } catch (err: any) {
        console.warn('Erro ao zerar carga na nuvem:', err?.message || err);
        return false;
    }
}

/**
 * Funções para Sincronização em Nuvem dos Romaneios (Multi-dispositivos: PC, Celular, Tablet)
 * Estratégia Híbrida: Tabela SQL 'romaneios' + Espelho em Storage 'sync/romaneios_data.json'
 */
export async function getCloudRomaneios(): Promise<any[] | null> {
    if (USE_LOCAL_DB) return null;

    // 1. Tentar ler diretamente da tabela SQL 'romaneios' no Supabase
    try {
        const { data, error } = await supabase
            .from('romaneios')
            .select('*')
            .order('data_atualizacao', { ascending: false });

        if (!error && Array.isArray(data)) {
            return data.map((row: any) => ({
                id: row.id,
                numero: row.numero,
                titulo: row.titulo,
                tipo: romaneioOrigin(row),
                clienteOuDestino: row.cliente_ou_destino || '',
                status: row.status || 'pendente',
                totalItens: Number(row.total_itens) || (Array.isArray(row.itens) ? row.itens.length : 0),
                totalPecas: Number(row.total_pecas) || 0,
                totalConferido: Number(row.total_conferido) || 0,
                itens: Array.isArray(row.itens) ? row.itens : [],
                arquivos: Array.isArray(row.arquivos) ? row.arquivos : [],
                dataCriacao: row.data_criacao || row.created_at || new Date().toISOString(),
                dataAtualizacao: row.data_atualizacao || row.updated_at || new Date().toISOString()
            }));
        }

        if (error) {
            console.warn('Tabela romaneios no Supabase não respondeu (tentando Storage mirror):', error.message);
        }
    } catch (err: any) {
        console.warn('Exceção ao consultar tabela romaneios:', err?.message || err);
    }

    // 2. Fallback resiliente via Supabase Storage (permite funcionar instantaneamente mesmo sem migração SQL)
    try {
        const { data: fileData, error: fileError } = await supabase.storage
            .from('fotos')
            .download('sync/romaneios_data.json');

        if (!fileError && fileData) {
            const text = await fileData.text();
            const parsed = JSON.parse(text);
            if (Array.isArray(parsed)) {
                return parsed;
            }
        }
    } catch (storageErr) {
        console.warn('Storage mirror de romaneios ainda não disponível:', storageErr);
    }

    return null;
}

export async function saveCloudRomaneio(romaneio: any, fullListSnapshot?: any[]): Promise<boolean> {
    if (USE_LOCAL_DB) return true;
    let savedInTable = false;

    // 1. Tentar salvar/atualizar na tabela 'romaneios' do Supabase
    try {
        const payload: any = {
            id: romaneio.id,
            numero: romaneio.numero,
            titulo: romaneio.titulo,
            tipo: romaneioOrigin(romaneio),
            cliente_ou_destino: romaneio.clienteOuDestino || '',
            status: romaneio.status || 'pendente',
            total_itens: Number(romaneio.totalItens) || (Array.isArray(romaneio.itens) ? romaneio.itens.length : 0),
            total_pecas: Number(romaneio.totalPecas) || 0,
            total_conferido: Number(romaneio.totalConferido) || 0,
            itens: Array.isArray(romaneio.itens) ? romaneio.itens : [],
            arquivos: Array.isArray(romaneio.arquivos) ? romaneio.arquivos : [],
            data_criacao: romaneio.dataCriacao || new Date().toISOString(),
            data_atualizacao: romaneio.dataAtualizacao || new Date().toISOString()
        };

        let { error } = await supabase
            .from('romaneios')
            .upsert(payload, { onConflict: 'id' });

        if (error && error.message?.includes('tipo')) {
            // Se a coluna 'tipo' ainda não existir na tabela SQL, salvar sem ela
            delete payload.tipo;
            const retry = await supabase.from('romaneios').upsert(payload, { onConflict: 'id' });
            error = retry.error;
        }

        if (!error) {
            savedInTable = true;
        } else {
            console.warn('Alerta ao upsert na tabela romaneios:', error.message);
        }
    } catch (err: any) {
        console.warn('Exceção ao salvar na tabela romaneios:', err?.message || err);
    }

    // 2. Sempre espelhar a lista completa no Storage do Supabase para sincronização instantânea
    if (fullListSnapshot && Array.isArray(fullListSnapshot)) {
        await saveCloudRomaneiosMirror(fullListSnapshot);
    }

    return savedInTable;
}

export async function saveCloudRomaneiosMirror(romaneios: any[]): Promise<boolean> {
    if (USE_LOCAL_DB) return true;
    try {
        const blob = new Blob([JSON.stringify(romaneios, null, 2)], { type: 'application/json' });
        const { error } = await supabase.storage
            .from('fotos')
            .upload('sync/romaneios_data.json', blob, {
                contentType: 'application/json',
                upsert: true,
                cacheControl: '0'
            });

        if (error) {
            console.warn('Aviso ao atualizar mirror de romaneios no storage:', error.message);
            return false;
        }
        return true;
    } catch (err: any) {
        console.warn('Erro ao salvar mirror de romaneios no storage:', err?.message || err);
        return false;
    }
}

export async function saveCloudRomaneiosBatch(romaneios: any[]): Promise<boolean> {
    if (USE_LOCAL_DB) return true;
    try {
        // Salvar espelho em storage
        await saveCloudRomaneiosMirror(romaneios);

        if (romaneios.length === 0) return true;

        const payload = romaneios.map(r => ({
            id: r.id,
            numero: r.numero,
            titulo: r.titulo,
            tipo: romaneioOrigin(r),
            cliente_ou_destino: r.clienteOuDestino || '',
            status: r.status || 'pendente',
            total_itens: Number(r.totalItens) || (Array.isArray(r.itens) ? r.itens.length : 0),
            total_pecas: Number(r.totalPecas) || 0,
            total_conferido: Number(r.totalConferido) || 0,
            itens: Array.isArray(r.itens) ? r.itens : [],
            arquivos: Array.isArray(r.arquivos) ? r.arquivos : [],
            data_criacao: r.dataCriacao || new Date().toISOString(),
            data_atualizacao: r.dataAtualizacao || new Date().toISOString()
        }));

        let { error } = await supabase
            .from('romaneios')
            .upsert(payload, { onConflict: 'id' });

        if (error && error.message?.includes('tipo')) {
            const stripped = payload.map((p: any) => {
                const copy = { ...p };
                delete copy.tipo;
                return copy;
            });
            const retry = await supabase.from('romaneios').upsert(stripped, { onConflict: 'id' });
            error = retry.error;
        }

        if (error) {
            console.warn('Alerta ao salvar lote de romaneios no Supabase:', error.message);
        }
        return true;
    } catch (err: any) {
        console.warn('Erro ao salvar lote de romaneios:', err?.message || err);
        return false;
    }
}

export async function getCloudDeletedRomaneioIds(): Promise<Record<string, number>> {
    if (USE_LOCAL_DB) return {};
    try {
        const { data: fileData, error } = await supabase.storage
            .from('fotos')
            .download('sync/romaneios_deleted_ids.json');

        if (!error && fileData) {
            const text = await fileData.text();
            const parsed = JSON.parse(text);
            if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
                return parsed;
            }
        }
    } catch {
        // Silencioso se o arquivo de tombstones ainda não existir
    }
    return {};
}

export async function saveCloudDeletedRomaneioIds(deletedMap: Record<string, number>): Promise<boolean> {
    if (USE_LOCAL_DB) return true;
    try {
        const blob = new Blob([JSON.stringify(deletedMap, null, 2)], { type: 'application/json' });
        const { error } = await supabase.storage
            .from('fotos')
            .upload('sync/romaneios_deleted_ids.json', blob, {
                contentType: 'application/json',
                upsert: true,
                cacheControl: '0'
            });
        return !error;
    } catch {
        return false;
    }
}

export async function recordCloudRomaneioDeleted(id: string): Promise<void> {
    if (USE_LOCAL_DB) return;
    try {
        const current = await getCloudDeletedRomaneioIds();
        current[id] = Date.now();
        // Manter histórico dos últimos 60 dias
        const cutoff = Date.now() - 60 * 24 * 60 * 60 * 1000;
        const pruned: Record<string, number> = {};
        for (const [k, v] of Object.entries(current)) {
            if (typeof v === 'number' && v > cutoff) {
                pruned[k] = v;
            }
        }
        await saveCloudDeletedRomaneioIds(pruned);
    } catch (err) {
        console.warn('Aviso ao registrar tombstone de romaneio:', err);
    }
}

export async function deleteCloudRomaneio(id: string, updatedListSnapshot?: any[]): Promise<boolean> {
    if (USE_LOCAL_DB) return true;
    let sqlSuccess = false;
    try {
        const { error } = await supabase
            .from('romaneios')
            .delete()
            .eq('id', id);

        if (error) {
            console.warn('Alerta ao deletar romaneio do Supabase (SQL):', error.message);
        } else {
            sqlSuccess = true;
        }
    } catch (err: any) {
        console.warn('Erro ao deletar romaneio do Supabase:', err?.message || err);
    }

    // Registrar o ID deletado no arquivo de tombstones da nuvem
    try {
        await recordCloudRomaneioDeleted(id);
    } catch (err) {
        console.warn('Erro ao gravar tombstone de romaneio:', err);
    }

    // Atualizar o espelho de romaneios no storage
    let mirrorSuccess = false;
    if (updatedListSnapshot && Array.isArray(updatedListSnapshot)) {
        mirrorSuccess = await saveCloudRomaneiosMirror(updatedListSnapshot);
    }

    return sqlSuccess || mirrorSuccess;
}


// ---------------------------------------------------------------------------
// Contagem: vínculo de código lido -> roda do estoque.
// Ex.: a roda chega com o código A1010, mas no nosso estoque ela é a B2121.
// Fica na nuvem (vale para todos os aparelhos) com cópia local para funcionar offline.
// Tabela: supabase/contagem_codigo_vinculos.sql
// ---------------------------------------------------------------------------
const COUNT_CODE_LINKS_CACHE_KEY = '@MK_COUNT_CODE_LINKS';

export type CountingCodeLinks = Record<string, string>;

export function getCachedCountingCodeLinks(): CountingCodeLinks {
  try {
    return JSON.parse(localStorage.getItem(COUNT_CODE_LINKS_CACHE_KEY) || '{}') || {};
  } catch {
    return {};
  }
}

function cacheCountingCodeLinks(links: CountingCodeLinks) {
  try { localStorage.setItem(COUNT_CODE_LINKS_CACHE_KEY, JSON.stringify(links)); } catch { /* sem espaço */ }
}

export async function getCountingCodeLinks(): Promise<CountingCodeLinks> {
  const cached = getCachedCountingCodeLinks();
  if (USE_LOCAL_DB) return cached;
  try {
    const { data, error } = await supabase
      .from('contagem_codigo_vinculos')
      .select('codigo_lido, codigo_estoque')
      .limit(5000);
    if (error) throw error;
    const links: CountingCodeLinks = {};
    (data || []).forEach((row: { codigo_lido: string; codigo_estoque: string }) => {
      links[row.codigo_lido] = row.codigo_estoque;
    });
    // vínculos feitos sem internet ainda não enviados continuam valendo
    const merged = { ...cached, ...links };
    cacheCountingCodeLinks(merged);
    return merged;
  } catch (err) {
    console.warn('Vínculos da contagem indisponíveis na nuvem (usando cópia local):', err);
    return cached;
  }
}

/** Salva o vínculo; devolve false se não conseguiu gravar na nuvem (a cópia local fica salva mesmo assim). */
export async function saveCountingCodeLink(codigoLido: string, codigoEstoque: string, descricaoEstoque?: string): Promise<boolean> {
  cacheCountingCodeLinks({ ...getCachedCountingCodeLinks(), [codigoLido]: codigoEstoque });
  if (USE_LOCAL_DB) return true;
  try {
    const { error } = await supabase
      .from('contagem_codigo_vinculos')
      .upsert({
        codigo_lido: codigoLido,
        codigo_estoque: codigoEstoque,
        descricao_estoque: descricaoEstoque || null,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'codigo_lido' });
    if (error) throw error;
    return true;
  } catch (err) {
    console.error('Erro ao salvar vínculo da contagem:', err);
    return false;
  }
}
