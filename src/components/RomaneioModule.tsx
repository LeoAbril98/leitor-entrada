import React, { useState, useEffect, useMemo } from 'react';
import { isDoubleBox } from '../utils/volumeRules';
import { ArrowLeft, ArrowUp, ChevronDown, Clock, Download, MapPin, Printer, RefreshCw, Search, SearchX, TriangleAlert, Truck } from 'lucide-react';
import { cn } from '../utils';
import { LogoCarregando } from './ui/LogoCarregando';
import {
    Romaneio,
    RomaneioItem,
    getRomaneios,
    exportRomaneioToExcel,
    fetchAndSyncRomaneios
} from '../services/romaneioService';
import { getInventoryWithStateStock } from '../lib/supabase';
import { matchesStockFilter, type StockFilter } from '../utils/stockFilters';
import { extractAro, extractModel, extractFuracao, matchesSearchTerms } from '../utils/wheelVariations';
import { getWheelPhotoUrl } from '../utils/photoUtils';
import { dataCurta } from '../services/homeSummary';
import { FlagPR, FlagSC } from './StateFlags';
import { FlagCM } from './FlagCM';
import { RomaneioPrint } from './RomaneioPrint';
import { AppShell, ShellMode } from './ui/AppShell';
import { Stripes } from './ui/parts';

interface RomaneioModuleProps {
    onBackToMenu: () => void;
    onOpenSCOrder?: () => void;
    onOpenCMOrder?: () => void;
    onNavigate: (mode: ShellMode) => void;
}

type TipoFiltro = 'PR' | 'SC' | 'CM' | 'TODOS';

export type RomaneioLinha = RomaneioItem & {
    boxInfo: ReturnType<typeof calculateItemBoxes>;
    estoquePR: number;
    estoqueSC: number | null; // estoque de SC ou, na aba CM, de Campinas
    qtdPR: number;
    qtdSC: number;
    origemEstado: 'PR' | 'SC' | 'AMBOS';
    photoUrl: string;
};
export type RomaneioGrupo = { aro: string; itens: RomaneioLinha[] };

const FLAGS = { PR: FlagPR, SC: FlagSC, CM: FlagCM };
const ESTADOS = { PR: 'Paraná', SC: 'Santa Catarina', CM: 'Campinas' };
const nf = (n: number) => n.toLocaleString('pt-BR');
const temLocal = (it: RomaneioItem) => !!it.local && !/^(n\/a|sem local)$/i.test(it.local.trim());
const nomeAro = (aro: string) => (aro === 'OUTROS' ? 'Outros' : `Aro ${aro.replace('"', '')}`);

/** Data do estoque de cada filial, com aviso quando passa de 24 horas */
const EstoqueData = ({ uf, data, disponivel }: { uf: string; data: string | null; disponivel: boolean }) => {
    const [agora, setAgora] = useState(Date.now);
    useEffect(() => {
        const t = window.setInterval(() => setAgora(Date.now()), 60000);
        return () => window.clearInterval(t);
    }, []);
    const texto = dataCurta(data);
    const velho = disponivel && !!texto && agora - Date.parse(data!) > 24 * 60 * 60 * 1000;
    const Icon = velho ? TriangleAlert : Clock;
    return (
        <span className={cn(velho && 'mk-warn')}>
            <Icon size={14} aria-hidden="true" />
            Estoque {uf}: {!disponivel ? 'indisponível' : texto || 'sem data'}{velho && ', mais de 24h'}
        </span>
    );
};

const Foto = ({ it }: { it: RomaneioLinha }) => (
    <span className="mk-th">
        <img src={it.photoUrl} alt="" loading="lazy" onError={e => {
            const img = e.currentTarget;
            if (!img.src.endsWith('logo%202.svg')) img.src = '/logo 2.svg';
        }} />
    </span>
);

const Origem = ({ it }: { it: RomaneioLinha }) => (
    <>
        {(['PR', 'SC'] as const).filter(uf => it.origemEstado === uf || it.origemEstado === 'AMBOS').map(uf => {
            const Flag = FLAGS[uf];
            return <span key={uf} className="mk-org"><Flag className="mk-flag" />{it.origemEstado === 'AMBOS' ? `${uf}: ${uf === 'PR' ? it.qtdPR : it.qtdSC} un` : `Carga ${uf}`}</span>;
        })}
    </>
);

// Cálculo de caixas pela regra de volumes (padrão: aros 13, 14 e 15x6 são caixa dupla; ajustável em Ajustes)
function calculateItemBoxes(item: { quantidade: number; descricao: string; codigo?: string }) {
    const textoBase = `${item.descricao || ''} ${item.codigo || ''}`.toUpperCase();
    const isCaixaDupla = isDoubleBox(textoBase);
    const caixas = isCaixaDupla ? Math.ceil(item.quantidade / 2) : item.quantidade;

    return {
        caixas,
        unidades: item.quantidade,
        displayQtd: `${item.quantidade} un (${caixas} cx)`,
        isDupla: isCaixaDupla
    };
}

// Função para ordenação inteligente e alfanumérica natural de rodas (ex: 4x98 antes de 4x100, R2 antes de R10)
function sortWheelItems(a: RomaneioItem, b: RomaneioItem): number {
    const descA = (a.descricao || a.codigo || '').trim().toUpperCase();
    const descB = (b.descricao || b.codigo || '').trim().toUpperCase();

    // 1. Extrair modelo para manter itens do mesmo modelo juntos
    const modelA = extractModel(descA, a.codigo);
    const modelB = extractModel(descB, b.codigo);

    if (modelA && modelB && modelA !== modelB) {
        const cmpModel = modelA.localeCompare(modelB, 'pt-BR', { numeric: true, sensitivity: 'base' });
        if (cmpModel !== 0) return cmpModel;
    }

    // 2. Extrair furação (4X98 vem antes de 4X100 pois 98 < 100 numericamente)
    const furacaoA = extractFuracao(descA) || extractFuracao(a.codigo);
    const furacaoB = extractFuracao(descB) || extractFuracao(b.codigo);

    if (furacaoA && furacaoB && furacaoA !== furacaoB) {
        const matchA = furacaoA.match(/([34568])\s*[X\*\-]\s*([\d\.,]+)/i);
        const matchB = furacaoB.match(/([34568])\s*[X\*\-]\s*([\d\.,]+)/i);

        if (matchA && matchB) {
            const holesA = parseInt(matchA[1], 10) || 0;
            const holesB = parseInt(matchB[1], 10) || 0;
            if (holesA !== holesB) return holesA - holesB;

            const pcdA = parseFloat(matchA[2].replace(',', '.')) || 0;
            const pcdB = parseFloat(matchB[2].replace(',', '.')) || 0;
            if (pcdA !== pcdB) return pcdA - pcdB;
        }
    }

    // 3. Ordenação alfanumérica natural completa (compara números como inteiros: 98 < 100)
    const cmpDesc = descA.localeCompare(descB, 'pt-BR', { numeric: true, sensitivity: 'base' });
    if (cmpDesc !== 0) return cmpDesc;

    // 4. Desempate por código com ordenação natural
    return (a.codigo || '').localeCompare(b.codigo || '', 'pt-BR', { numeric: true, sensitivity: 'base' });
}

export const RomaneioModule: React.FC<RomaneioModuleProps> = ({ onBackToMenu, onOpenSCOrder, onOpenCMOrder, onNavigate }) => {
    const [romaneios, setRomaneios] = useState<Romaneio[]>([]);
    const [selectedRomaneioId, setSelectedRomaneioId] = useState<string | null>(null);
    const [tipoFilter, setTipoFilter] = useState<TipoFiltro>('PR');
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedAroFilter, setSelectedAroFilter] = useState<string>('todos');
    const [dbStockMapPR, setDbStockMapPR] = useState<Map<string, number>>(new Map());
    const [dbStockMapSC, setDbStockMapSC] = useState<Map<string, number>>(new Map());
    const [scStockAvailable, setSCStockAvailable] = useState(false);
    const [cmStockAvailable, setCMStockAvailable] = useState(false);
    const [dbStockMapCM, setDbStockMapCM] = useState<Map<string, number>>(new Map());
    const [stockUpdatedCM, setStockUpdatedCM] = useState<string | null>(null);
    const foreignOrigin = tipoFilter === 'CM' ? 'CM' : 'SC';
    const [stockUpdatedPR, setStockUpdatedPR] = useState<string | null>(null);
    const [stockUpdatedSC, setStockUpdatedSC] = useState<string | null>(null);
    const [stockFilter, setStockFilter] = useState<StockFilter>('all');
    const [isSyncing, setIsSyncing] = useState<boolean>(false);
    const [boxRulesVersion, setBoxRulesVersion] = useState(0); // Ajustes mudou a regra de caixas: recalcula
    const [showScrollTop, setShowScrollTop] = useState(false);

    useEffect(() => {
        const handleScroll = () => {
            setShowScrollTop(window.scrollY > 400);
        };
        window.addEventListener('scroll', handleScroll, { passive: true });
        return () => window.removeEventListener('scroll', handleScroll);
    }, []);

    const scrollToTop = () => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    // Contadores por tipo (PR e SC)
    const countPR = useMemo(() => romaneios.filter(r => (r.tipo || 'PR') === 'PR').length, [romaneios]);
    const countSC = useMemo(() => romaneios.filter(r => (r.tipo || 'PR') === 'SC').length, [romaneios]);

    const countCM = useMemo(() => romaneios.filter(r => r.tipo === 'CM').length, [romaneios]);

    // Romaneios filtrados pelo tipo selecionado (PR ou SC)
    const filteredRomaneios = useMemo(() => {
        if (tipoFilter === 'TODOS') return romaneios;
        return romaneios.filter(r => (r.tipo || 'PR') === tipoFilter);
    }, [romaneios, tipoFilter]);

    // Trocar aba de tipo e sincronizar o romaneio selecionado
    const handleSelectTipo = (tipo: TipoFiltro) => {
        setTipoFilter(tipo);
        setSearchTerm('');
        setSelectedAroFilter('todos');
        setStockFilter('all');
        if (tipo === 'TODOS') {
            setSelectedRomaneioId('consolidado-pr-sc');
        } else {
            const subset = romaneios.filter(r => (r.tipo || 'PR') === tipo);
            if (subset.length > 0) {
                setSelectedRomaneioId(subset[0].id);
            } else {
                setSelectedRomaneioId(null);
            }
        }
    };

    // Carregar romaneios salvos do cache local
    const loadRomaneios = () => {
        const list = getRomaneios();
        setRomaneios(list);
    };

    // Sincronizar com a nuvem (Supabase)
    const handleManualSync = async () => {
        setIsSyncing(true);
        try {
            const [list, { prMap, scMap, scStockAvailable, stockUpdatedPR, stockUpdatedSC, cmMap, cmStockAvailable, stockUpdatedCM }] = await Promise.all([
                fetchAndSyncRomaneios(),
                getInventoryWithStateStock()
            ]);
            setRomaneios(list);
            setDbStockMapPR(prMap);
            setDbStockMapSC(scMap);
            setSCStockAvailable(scStockAvailable);
            setDbStockMapCM(cmMap); setCMStockAvailable(cmStockAvailable); setStockUpdatedCM(stockUpdatedCM);
            setStockUpdatedPR(stockUpdatedPR); setStockUpdatedSC(stockUpdatedSC);
        } catch (e) {
            console.warn('Erro na sincronização com Supabase:', e);
        } finally {
            setIsSyncing(false);
        }
    };

    useEffect(() => {
        loadRomaneios();
        // Buscar novidades da nuvem ao abrir
        handleManualSync();

        const handleUpdate = () => loadRomaneios();
        window.addEventListener('mkr_romaneios_updated', handleUpdate);
        return () => window.removeEventListener('mkr_romaneios_updated', handleUpdate);
    }, []);

    // Se só houver cargas de SC, alternar automaticamente para SC
    useEffect(() => {
        if (romaneios.length > 0) {
            const hasPR = romaneios.some(r => (r.tipo || 'PR') === 'PR');
            const hasSC = romaneios.some(r => (r.tipo || 'PR') === 'SC');
            if (!hasPR && tipoFilter === 'PR') {
                setTipoFilter(hasSC ? 'SC' : romaneios.some(r => r.tipo === 'CM') ? 'CM' : 'PR');
            }
        }
    }, [romaneios]);

    // Romaneio consolidado combinando Paraná e Santa Catarina
    const consolidatedRomaneio = useMemo<Romaneio | null>(() => {
        if (romaneios.length === 0) return null;

        const prRomaneios = romaneios.filter(r => (r.tipo || 'PR') === 'PR');
        const scRomaneios = romaneios.filter(r => (r.tipo || 'PR') === 'SC');
        if (!prRomaneios.length && !scRomaneios.length) return null;

        // Mapear por estado + código para não juntar a mesma roda entre PR e SC.
        const map = new Map<string, {
            item: RomaneioItem;
            qtdPR: number;
            qtdSC: number;
            total: number;
            localPR: string;
        }>();

        const addRomaneioItem = (it: RomaneioItem, estado: 'PR' | 'SC') => {
            const codigoKey = it.codigo.trim().toUpperCase();
            const key = `${estado}:${codigoKey}`;
            const quantidade = it.quantidade;

            if (!map.has(key)) {
                map.set(key, {
                    item: {
                        ...it,
                        local: estado === 'PR' ? (it.local || '') : ''
                    },
                    qtdPR: estado === 'PR' ? quantidade : 0,
                    qtdSC: estado === 'SC' ? quantidade : 0,
                    total: quantidade,
                    localPR: estado === 'PR' ? (it.local || '') : ''
                });
                return;
            }

            const cur = map.get(key)!;
            cur.total += quantidade;
            if (estado === 'PR') {
                cur.qtdPR += quantidade;
                if (!cur.localPR && it.local) cur.localPR = it.local;
            } else {
                cur.qtdSC += quantidade;
            }
        };

        prRomaneios.forEach(r => {
            r.itens?.forEach(it => {
                addRomaneioItem(it, 'PR');
            });
        });

        scRomaneios.forEach(r => {
            r.itens?.forEach(it => {
                addRomaneioItem(it, 'SC');
            });
        });

        const itensConsolidados: RomaneioItem[] = Array.from(map.values()).map(({ item, qtdPR, qtdSC, total, localPR }) => {
            const origemEstado: 'PR' | 'SC' = qtdSC > 0 ? 'SC' : 'PR';
            return {
                ...item,
                id: `consolidated-${origemEstado}-${item.codigo}`,
                quantidade: total,
                qtdPR,
                qtdSC,
                origemEstado,
                local: localPR
            };
        });

        const totalPecas = itensConsolidados.reduce((acc, it) => acc + it.quantidade, 0);

        return {
            id: 'consolidado-pr-sc',
            numero: 'PR + SC',
            titulo: 'Cargas Consolidadas (Paraná + Santa Catarina)',
            clienteOuDestino: `${prRomaneios.length} carga(s) PR • ${scRomaneios.length} carga(s) SC`,
            dataCriacao: new Date().toISOString(),
            dataAtualizacao: new Date().toISOString(),
            status: 'pendente',
            totalItens: itensConsolidados.length,
            totalPecas,
            totalConferido: 0,
            itens: itensConsolidados,
            arquivos: []
        };
    }, [romaneios]);

    // Romaneio ativo selecionado
    const activeRomaneio = useMemo(() => {
        if (tipoFilter === 'TODOS') {
            return consolidatedRomaneio;
        }
        const list = romaneios.filter(r => (r.tipo || 'PR') === tipoFilter);
        if (list.length === 0) return null;

        if (selectedRomaneioId) {
            const found = list.find(r => r.id === selectedRomaneioId);
            if (found) return found;
        }
        return list[0] || null;
    }, [tipoFilter, romaneios, selectedRomaneioId, consolidatedRomaneio]);

    // Agrupamento dos itens por ARO
    const { groupsByAro, totalRodas, totalCaixas, availableAros } = useMemo(() => {
        if (!activeRomaneio || !activeRomaneio.itens) {
            return { groupsByAro: [], totalRodas: 0, totalCaixas: 0, availableAros: [] };
        }

        const isSC = tipoFilter === 'SC';
        const isPR = tipoFilter === 'PR';

        let sumRodas = 0;
        let sumCaixas = 0;
        const map = new Map<string, RomaneioGrupo>();

        activeRomaneio.itens.forEach(it => {
            // Palavras em qualquer ordem; número sozinho é o aro ou, se for só ele, também o local (16D)
            const q = searchTerm.trim().toLowerCase();
            const texto = `${it.codigo} ${it.descricao || ''} ${it.local || ''}`.toLowerCase();
            const matchesSearch = !q ||
                matchesSearchTerms(q.split(/\s+/), it.descricao || '', t => texto.includes(t)) ||
                (/^\d+$/.test(q) && new RegExp(`(^|\\D)${q}(?!\\d)`).test(it.local || ''));

            const boxInfo = calculateItemBoxes(it);
            sumRodas += it.quantidade;
            sumCaixas += boxInfo.caixas;

            if (!matchesSearch) return;

            let rawAro = extractAro(it.descricao) || extractAro(it.codigo);
            const aroKey = rawAro ? rawAro : 'OUTROS';

            if (selectedAroFilter !== 'todos' && aroKey !== selectedAroFilter) {
                return;
            }

            const codigoKey = it.codigo.trim().toUpperCase();
            const estoquePR = dbStockMapPR.get(codigoKey) ?? 0;
            const estoqueSC = (tipoFilter === 'CM' ? cmStockAvailable : scStockAvailable)
                ? (tipoFilter === 'CM' ? dbStockMapCM : dbStockMapSC).get(codigoKey) ?? 0 : null;
            if (!matchesStockFilter(stockFilter, estoquePR, estoqueSC)) return;

            const qtdPR = it.qtdPR !== undefined
                ? it.qtdPR
                : (isPR ? it.quantidade : 0);

            const qtdSC = it.qtdSC !== undefined
                ? it.qtdSC
                : (isSC ? it.quantidade : 0);

            const origemEstado: 'PR' | 'SC' | 'AMBOS' = it.origemEstado || (
                qtdPR > 0 && qtdSC > 0 ? 'AMBOS' : (qtdSC > 0 ? 'SC' : 'PR')
            );

            const photoUrl = getWheelPhotoUrl(it.descricao, it.codigo);

            if (!map.has(aroKey)) {
                map.set(aroKey, { aro: aroKey, itens: [] });
            }

            map.get(aroKey)!.itens.push({
                ...it,
                boxInfo,
                estoquePR,
                estoqueSC,
                qtdPR,
                qtdSC,
                origemEstado,
                photoUrl
            });
        });

        // Ordenar itens dentro de cada Aro de forma alfanumérica natural (4x98 antes de 4x100)
        map.forEach(group => {
            group.itens.sort(sortWheelItems);
        });

        // Ordenar os grupos por Aro numericamente (13", 14", 15", ..., OUTROS no fim)
        const sortedGroups = Array.from(map.values()).sort((a, b) => {
            if (a.aro === 'OUTROS') return 1;
            if (b.aro === 'OUTROS') return -1;
            const numA = parseInt(a.aro.replace(/[^0-9]/g, ''), 10) || 0;
            const numB = parseInt(b.aro.replace(/[^0-9]/g, ''), 10) || 0;
            return numA - numB;
        });

        const allArosSet = new Set<string>();
        activeRomaneio.itens.forEach(it => {
            const a = extractAro(it.descricao) || extractAro(it.codigo) || 'OUTROS';
            allArosSet.add(a);
        });
        const sortedArosList = Array.from(allArosSet).sort((a, b) => {
            if (a === 'OUTROS') return 1;
            if (b === 'OUTROS') return -1;
            return (parseInt(a, 10) || 0) - (parseInt(b, 10) || 0);
        });

        return {
            groupsByAro: sortedGroups,
            totalRodas: sumRodas,
            totalCaixas: sumCaixas,
            availableAros: sortedArosList
        };
    }, [activeRomaneio, searchTerm, selectedAroFilter, dbStockMapPR, dbStockMapSC, scStockAvailable, tipoFilter, stockFilter, cmStockAvailable, dbStockMapCM, boxRulesVersion]);

    const conta = { PR: countPR, SC: countSC, CM: countCM };
    const carga = (n: number, uf: 'PR' | 'SC' | 'CM') => `${n} ${n === 1 ? 'carga' : 'cargas'} ${uf === 'PR' ? 'do Paraná' : uf === 'SC' ? 'de Santa Catarina' : 'de Campinas'}`;
    const criada = activeRomaneio?.dataCriacao && tipoFilter !== 'TODOS' ? new Date(activeRomaneio.dataCriacao).toLocaleDateString('pt-BR') : '';
    const chooseLoad = (id: string) => {
        setSelectedRomaneioId(id);
        setSearchTerm('');
        setSelectedAroFilter('todos');
    };
    const temFiltro = !!searchTerm || selectedAroFilter !== 'todos' || stockFilter !== 'all';
    const stockLabel = { all: 'Estoque', sc: `Com ${foreignOrigin}`, pr: 'Com PR', none: 'Zeradas' }[stockFilter];
    const semCarga = !activeRomaneio;
    const outras = (['PR', 'SC', 'CM'] as const).filter(uf => uf !== tipoFilter && conta[uf] > 0);
    const estoqueFora = (it: RomaneioLinha) => (it.estoqueSC === null ? 'Indisponível' : nf(it.estoqueSC));
    const ForeignFlag = FLAGS[foreignOrigin];

    const pedidos = (onOpenSCOrder || onOpenCMOrder) && (
        <div className="mk-two">
            {onOpenSCOrder && <button type="button" className="mk-line" onClick={onOpenSCOrder}><FlagSC className="mk-flag" />Pedir de SC</button>}
            {onOpenCMOrder && <button type="button" className="mk-line" onClick={onOpenCMOrder}><FlagCM className="mk-flag" />Pedir de CM</button>}
        </div>
    );

    return (
        <>
            <AppShell active="romaneio" onNavigate={onNavigate} onRulesChange={() => setBoxRulesVersion(v => v + 1)}>
                <div className="mk-top">
                    <button type="button" className="mk-back" onClick={onBackToMenu} aria-label="Voltar ao Início"><ArrowLeft size={25} /></button>
                    <div className="mk-ttl">
                        <h1>Romaneio</h1>
                        <p aria-live="polite">{isSyncing ? 'Atualizando' : criada ? `Carga de ${criada}` : tipoFilter === 'TODOS' ? 'Cargas somadas' : 'O que vem chegando'}</p>
                    </div>
                    <button type="button" className="mk-ic" onClick={handleManualSync} disabled={isSyncing} title="Atualizar da nuvem" aria-label="Atualizar da nuvem">
                        <RefreshCw size={21} className={cn(isSyncing && 'animate-spin')} /><span>Atualizar</span>
                    </button>
                    <button type="button" className="mk-ic" onClick={() => window.print()} title="Imprimir" aria-label="Imprimir"><Printer size={21} /><span>Imprimir</span></button>
                    {activeRomaneio && (
                        <button type="button" className="mk-ic" onClick={() => exportRomaneioToExcel(activeRomaneio)} title="Baixar Excel" aria-label="Baixar Excel"><Download size={21} /><span>Excel</span></button>
                    )}
                </div>

                <div className="mk-cmd">
                    <div className="mk-cmd-tabs">
                        <div className="mk-tabs" role="group" aria-label="Origem da carga">
                            {(['PR', 'SC', 'CM'] as const).map(uf => {
                                const Flag = FLAGS[uf];
                                return (
                                    <button key={uf} type="button" aria-pressed={tipoFilter === uf} aria-label={`${ESTADOS[uf]}, ${carga(conta[uf], uf)}`}
                                        className={cn(tipoFilter === uf && 'mk-sel')} onClick={() => handleSelectTipo(uf)}>
                                        <Flag className="mk-flag" />{uf}<small>{conta[uf]}</small>
                                    </button>
                                );
                            })}
                            <button type="button" aria-pressed={tipoFilter === 'TODOS'} aria-label="Paraná e Santa Catarina juntos"
                                className={cn(tipoFilter === 'TODOS' && 'mk-sel')} onClick={() => handleSelectTipo('TODOS')}>PR + SC</button>
                        </div>
                    </div>

                    {activeRomaneio && (
                        <div className="mk-cmd-panel">
                            <section className="mk-panel mk-red">
                                <Stripes />
                                <Truck className="mk-ghost" size={132} strokeWidth={1.6} aria-hidden="true" />
                                <h2>{tipoFilter === 'TODOS' ? 'Nos caminhões' : activeRomaneio.numero ? `No caminhão ${activeRomaneio.numero}` : 'No caminhão'}</h2>
                                <div>
                                    <strong>{nf(totalRodas)}</strong><span>{totalRodas === 1 ? 'roda' : 'rodas'}</span>
                                    <strong>{nf(totalCaixas)}</strong><span>{totalCaixas === 1 ? 'caixa' : 'caixas'}</span>
                                </div>
                                <p>{tipoFilter === 'TODOS'
                                    ? [countPR && carga(countPR, 'PR'), countSC && carga(countSC, 'SC')].filter(Boolean).join(' e ')
                                    : [activeRomaneio.titulo || `Carga de ${ESTADOS[tipoFilter]}`, activeRomaneio.clienteOuDestino].filter(Boolean).join(', ')}</p>
                            </section>
                            {pedidos}
                        </div>
                    )}

                    {activeRomaneio && (
                        <div className="mk-cmd-filters">
                            {tipoFilter !== 'TODOS' && filteredRomaneios.length > 1 && (
                                <div className="mk-loads no-scrollbar" role="group" aria-label="Escolher a carga">
                                    {filteredRomaneios.map(r => (
                                        <button key={r.id} type="button" aria-pressed={r.id === activeRomaneio.id} title={r.titulo}
                                            className={cn(r.id === activeRomaneio.id && 'mk-sel')} onClick={() => chooseLoad(r.id)}>
                                            <b>{r.numero || r.titulo}</b><small>{nf(r.totalPecas)} rodas</small>
                                        </button>
                                    ))}
                                </div>
                            )}
                            <div className="mk-ff">
                                <label className="mk-in">
                                    <Search size={20} aria-hidden="true" />
                                    <input type="search" placeholder="Buscar" aria-label="Buscar no romaneio" value={searchTerm} onChange={e => setSearchTerm(e.target.value)} />
                                </label>
                                <label className={cn('mk-pick', selectedAroFilter !== 'todos' && 'mk-sel')}>
                                    <span aria-hidden="true">{selectedAroFilter === 'todos' ? 'Aro' : nomeAro(selectedAroFilter)}</span><ChevronDown size={18} aria-hidden="true" />
                                    <select aria-label="Filtrar por aro" value={selectedAroFilter} onChange={e => setSelectedAroFilter(e.target.value)}>
                                        <option value="todos">Todos os aros</option>
                                        {availableAros.map(aro => <option key={aro} value={aro}>{nomeAro(aro)}</option>)}
                                    </select>
                                </label>
                                <label className={cn('mk-pick', stockFilter !== 'all' && 'mk-sel')}>
                                    <span aria-hidden="true">{stockLabel}</span><ChevronDown size={18} aria-hidden="true" />
                                    <select aria-label="Filtrar pelo estoque" value={stockFilter} onChange={e => setStockFilter(e.target.value as StockFilter)}>
                                        <option value="all">Todos os estoques</option>
                                        <option value="sc">Com estoque {foreignOrigin}</option>
                                        <option value="pr">Com estoque PR</option>
                                        <option value="none">Sem estoque PR e {foreignOrigin}</option>
                                    </select>
                                </label>
                            </div>
                            <div className="mk-fresh">
                                <EstoqueData uf="PR" data={stockUpdatedPR} disponivel />
                                <EstoqueData uf={foreignOrigin} data={tipoFilter === 'CM' ? stockUpdatedCM : stockUpdatedSC} disponivel={isSyncing || (tipoFilter === 'CM' ? cmStockAvailable : scStockAvailable)} />
                            </div>
                        </div>
                    )}
                </div>

                {semCarga && (isSyncing && !romaneios.length ? (
                    <LogoCarregando texto="Carregando as cargas" />
                ) : (
                    <div className="mk-empty">
                        <span><Truck size={42} /></span>
                        <h2>{!romaneios.length ? 'Nenhuma carga cadastrada' : tipoFilter === 'TODOS' ? 'Nenhuma carga de PR ou SC' : `Nenhuma carga ${tipoFilter === 'PR' ? 'do Paraná' : `de ${ESTADOS[tipoFilter]}`}`}</h2>
                        <p>{navigator.onLine ? 'Quando a planilha for importada na Administração, as rodas aparecem aqui.' : 'O aparelho está sem internet. Conecte e toque em Atualizar.'}</p>
                        {outras.map(uf => <button key={uf} type="button" className="mk-line" onClick={() => handleSelectTipo(uf)}>Ver {carga(conta[uf], uf)}</button>)}
                        <button type="button" className="mk-line" onClick={handleManualSync} disabled={isSyncing}><RefreshCw size={20} className={cn(isSyncing && 'animate-spin')} />Atualizar</button>
                    </div>
                ))}
                {semCarga && pedidos}

                {activeRomaneio && !groupsByAro.length && (
                    <div className="mk-empty">
                        <span><SearchX size={42} /></span>
                        <h2>{temFiltro ? 'Nenhuma roda com esse filtro' : 'Carga sem rodas'}</h2>
                        {temFiltro && <>
                            <p>Confira a busca ou limpe os filtros.</p>
                            <button type="button" className="mk-line" onClick={() => { setSearchTerm(''); setSelectedAroFilter('todos'); setStockFilter('all'); }}>Limpar filtros</button>
                        </>}
                    </div>
                )}

                {activeRomaneio && groupsByAro.map(group => {
                    const rodas = group.itens.reduce((t, i) => t + i.quantidade, 0);
                    const caixas = group.itens.reduce((t, i) => t + i.boxInfo.caixas, 0);
                    const linhas = tipoFilter === 'TODOS' ? ['linha', 'linhas'] : ['modelo', 'modelos'];
                    return (
                        <section key={group.aro} aria-label={nomeAro(group.aro)}>
                            <div className="mk-gh">
                                <h2>{nomeAro(group.aro)}</h2>
                                <small>{group.itens.length} {linhas[group.itens.length === 1 ? 0 : 1]}</small>
                                <span>{nf(rodas)} rodas, {nf(caixas)} cx</span>
                            </div>

                            <ul className="mk-li mk-list-phone">
                                {group.itens.map(it => (
                                    <li key={it.id}>
                                        <Foto it={it} />
                                        <div className="mk-rd">
                                            <b>{it.descricao || it.codigo}</b>
                                            <span className="mk-cod">{it.codigo}</span>
                                            {tipoFilter === 'TODOS' && <Origem it={it} />}
                                            <p>
                                                {tipoFilter === 'PR' ? (
                                                    <span className={cn(!temLocal(it) && 'mk-warn')}>
                                                        {temLocal(it) && <MapPin size={15} className="mk-pin" aria-label="Local" />}<strong>{temLocal(it) ? it.local : 'Sem local'}</strong>
                                                    </span>
                                                ) : (
                                                    <span className={cn(it.estoqueSC === 0 && 'mk-warn')}><ForeignFlag className="mk-flag" />Estoque {foreignOrigin} <strong>{estoqueFora(it)}</strong></span>
                                                )}
                                                <span className={cn(it.estoquePR <= 0 && 'mk-warn')}>
                                                    {tipoFilter !== 'PR' && <FlagPR className="mk-flag" />}{tipoFilter === 'PR' ? 'Estoque PR' : 'PR'} <strong>{nf(it.estoquePR)}</strong>
                                                </span>
                                            </p>
                                        </div>
                                        <div className="mk-q"><b>{nf(it.quantidade)}</b><small>{nf(it.boxInfo.caixas)} cx</small></div>
                                    </li>
                                ))}
                            </ul>

                            <table className="mk-tb">
                                <thead>
                                    <tr><th scope="col">Roda</th><th scope="col">No caminhão</th><th scope="col">Caixas</th><th scope="col">{tipoFilter === 'PR' ? 'Local' : `Estoque ${foreignOrigin}`}</th><th scope="col">Estoque PR</th></tr>
                                </thead>
                                <tbody>
                                    {group.itens.map(it => (
                                        <tr key={it.id}>
                                            <td><div>
                                                <Foto it={it} />
                                                <div className="mk-rd">
                                                    <b>{it.descricao || it.codigo}</b>
                                                    <span className="mk-cod">{it.codigo}</span>
                                                    {tipoFilter === 'TODOS' && <Origem it={it} />}
                                                </div>
                                            </div></td>
                                            <td className="mk-big">{nf(it.quantidade)}</td>
                                            <td className="mk-soft">{nf(it.boxInfo.caixas)}</td>
                                            {tipoFilter === 'PR'
                                                ? <td className={cn(!temLocal(it) && 'mk-warn mk-word')}>{temLocal(it) ? it.local : 'Sem local'}</td>
                                                : <td className={cn(it.estoqueSC === 0 && 'mk-warn', it.estoqueSC === null && 'mk-word')}>{estoqueFora(it)}</td>}
                                            <td className={cn(it.estoquePR <= 0 && 'mk-warn')}>{nf(it.estoquePR)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </section>
                    );
                })}

                {showScrollTop && <button type="button" className="mk-up" onClick={scrollToTop} aria-label="Voltar ao topo"><ArrowUp size={22} /></button>}
            </AppShell>

            {activeRomaneio && (
                <RomaneioPrint activeRomaneio={activeRomaneio} tipoFilter={tipoFilter} foreignOrigin={foreignOrigin}
                    groupsByAro={groupsByAro} totalRodas={totalRodas} totalCaixas={totalCaixas} />
            )}
        </>
    );
};
